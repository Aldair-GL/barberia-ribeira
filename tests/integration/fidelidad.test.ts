import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { instanteLocal } from "@/lib/fechas";
import { aplicarAccion } from "@/server/admin/agenda";
import { connect, type Db } from "@/server/db/connect";
import { clientes, sellosFidelidad } from "@/server/db/schema";
import { ErrorDeDominio } from "@/server/errores";
import { calcularTarjeta, canjearPremio, consultarTarjeta, tarjetaDe } from "@/server/fidelidad";
import { crearReserva } from "@/server/reservas";
import { migrateDb } from "../../scripts/lib/migrate-db";
import { seedDb } from "../../scripts/lib/seed-db";

const Z = "Europe/Madrid";
let db: Db;
let close: () => Promise<void>;
const AHORA = instanteLocal("2027-02-01", "09:00", Z);
const en = (fecha: string, hora: string) => instanteLocal(fecha, hora, Z);

async function fallo(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof ErrorDeDominio) return e.codigo;
    throw e;
  }
}

// un cliente nuevo que viene esos días a esa hora con Mateo y se le marca atendido
async function cliente(email: string, fechas: string[], hora = "10:00") {
  let codigo = "";
  let id = 0;
  for (const f of fechas) {
    const r = await crearReserva(
      db,
      { servicio: "corte", barbero: "mateo", inicio: en(f, hora).toISOString(), nombre: "Noa Vilar", email, consentimiento: true },
      AHORA,
    );
    await aplicarAccion(db, r.codigo, "atendida", en(f, "13:55"));
    codigo = r.clienteCodigo;
  }
  [{ id }] = (await db.select({ id: clientes.id }).from(clientes).where(eq(clientes.codigo, codigo))) as [{ id: number }];
  return { codigo, id };
}

const DIAS = ["2027-02-02", "2027-02-03", "2027-02-04", "2027-02-05", "2027-02-06", "2027-02-09", "2027-02-10", "2027-02-11", "2027-02-12"];

beforeAll(async () => {
  ({ db, close } = await connect("pglite:memory"));
  await migrateDb(db, "pglite");
  await seedDb(db, { ahora: new Date("2026-12-09T12:00:00Z") });
}, 60_000);

afterAll(async () => {
  await close();
});

describe("cuentas de la tarjeta", () => {
  it("cuenta sellos libres, premios listos y casillas a pintar", () => {
    expect(calcularTarjeta(5, 0, 8)).toMatchObject({ libres: 5, premiosListos: 0, enTarjeta: 5 });
    expect(calcularTarjeta(8, 0, 8)).toMatchObject({ premiosListos: 1, enTarjeta: 8 });
    expect(calcularTarjeta(11, 8, 8)).toMatchObject({ libres: 3, premiosListos: 0, enTarjeta: 3 });
    expect(calcularTarjeta(17, 0, 8)).toMatchObject({ premiosListos: 2, enTarjeta: 8 });
    expect(calcularTarjeta(3, 8, 8).libres).toBe(0); // nunca negativo
  });
});

describe("sellos y canjes", () => {
  it("cada cita atendida pone un sello; deshacer o «no vino» lo quita", async () => {
    const { id } = await cliente("noa@example.com", DIAS.slice(0, 2));
    expect((await tarjetaDe(db, id)).libres).toBe(2);

    const [sello] = await db.select().from(sellosFidelidad).where(eq(sellosFidelidad.clienteId, id));
    const r = await crearReserva(
      db,
      { servicio: "corte", barbero: "valentina", inicio: en("2027-02-13", "10:00").toISOString(), nombre: "Noa", email: "noa@example.com", consentimiento: true },
      AHORA,
    );
    const despues = en("2027-02-13", "10:40");
    await aplicarAccion(db, r.codigo, "atendida", despues);
    expect((await tarjetaDe(db, id)).libres).toBe(3);
    await aplicarAccion(db, r.codigo, "ausencia", despues);
    expect((await tarjetaDe(db, id)).libres).toBe(2);
    await aplicarAccion(db, r.codigo, "atendida", despues);
    await aplicarAccion(db, r.codigo, "deshacer", despues);
    expect((await tarjetaDe(db, id)).libres).toBe(2);
    expect(sello).toBeDefined();
  });

  it("con 8 sellos hay premio; canjearlo gasta 8 y no se puede canjear dos veces a la vez", async () => {
    const { codigo, id } = await cliente("joel.f@example.com", DIAS, "11:00");
    expect(await tarjetaDe(db, id)).toMatchObject({ libres: 9, premiosListos: 1 });
    const res = await Promise.allSettled([canjearPremio(db, codigo), canjearPremio(db, codigo)]);
    expect(res.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await tarjetaDe(db, id)).toMatchObject({ libres: 1, premiosListos: 0, enTarjeta: 1 });
    expect(await fallo(canjearPremio(db, codigo))).toBe("no_permitido");
  });
});

describe("consulta pública", () => {
  it("con el código da el nombre de pila y los sellos, sin correo ni teléfono", async () => {
    const { codigo } = await cliente("lois@example.com", ["2027-02-16"], "12:00");
    const r = await consultarTarjeta(db, ` ${codigo.toLowerCase()} `, "ip-1", AHORA);
    expect(r.nombre).toBe("Noa");
    expect(r.tarjeta.libres).toBe(1);
    expect(JSON.stringify(r)).not.toMatch(/@|example/);
  });

  it("un código inventado o mal escrito da el mismo mensaje", async () => {
    const a = await consultarTarjeta(db, "ZZZZZZ", "ip-2", AHORA).catch((e) => e);
    const b = await consultarTarjeta(db, "<script>", "ip-2", AHORA).catch((e) => e);
    expect(a.message).toBe(b.message);
    expect(a.codigo).toBe("no_encontrado");
  });

  it("limita las consultas por IP para que no compense probar códigos", async () => {
    for (let i = 0; i < 20; i++) await consultarTarjeta(db, "ZZZZZZ", "ip-3", AHORA).catch(() => {});
    expect(await fallo(consultarTarjeta(db, "ZZZZZZ", "ip-3", AHORA))).toBe("demasiadas");
  });
});
