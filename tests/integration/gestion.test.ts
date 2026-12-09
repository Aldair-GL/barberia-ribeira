import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { instanteLocal } from "@/lib/fechas";
import { connect, type Db } from "@/server/db/connect";
import { recordatorios, reservas, tokensReserva } from "@/server/db/schema";
import { ErrorDeDominio } from "@/server/errores";
import { cambiarCita, cancelarCita, citaPorToken, huecosParaCambio } from "@/server/gestion";
import { crearReserva } from "@/server/reservas";
import { migrateDb } from "../../scripts/lib/migrate-db";
import { seedDb } from "../../scripts/lib/seed-db";

const Z = "Europe/Madrid";
let db: Db;
let close: () => Promise<void>;

// como en reservas.test.ts: febrero de 2027, lejos de las citas del seed
const AHORA = instanteLocal("2027-02-01", "09:00", Z);
const en = (fecha: string, hora: string) => instanteLocal(fecha, hora, Z);

let n = 0;
function reservar(fecha: string, hora: string, barbero = "valentina") {
  n++;
  return crearReserva(
    db,
    {
      servicio: "corte",
      barbero,
      inicio: en(fecha, hora).toISOString(),
      nombre: `Cliente ${n}`,
      email: `gestion${n}@example.com`,
      consentimiento: true,
    },
    AHORA,
  );
}

async function fallo(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof ErrorDeDominio) return e.codigo;
    throw e;
  }
}

async function filaDe(codigo: string) {
  const [r] = await db.select().from(reservas).where(eq(reservas.codigo, codigo));
  return r!;
}

beforeAll(async () => {
  ({ db, close } = await connect("pglite:memory"));
  await migrateDb(db, "pglite");
  await seedDb(db, { ahora: new Date("2026-12-09T12:00:00Z") });
}, 60_000);

afterAll(async () => {
  await close();
});

describe("abrir el enlace", () => {
  it("muestra la cita sin cambiar nada", async () => {
    const r = await reservar("2027-02-02", "10:00");
    const antes = await filaDe(r.codigo);
    const cita = await citaPorToken(db, r.token, AHORA);
    expect(cita).toMatchObject({ codigo: r.codigo, estado: "confirmada", barbero: "Valentina", gestionable: true });
    expect(cita!.limite).toBe(en("2027-02-02", "08:00").toISOString());
    expect(await filaDe(r.codigo)).toEqual(antes);
  });

  it("un token inventado, mal formado o caducado no da nada (y siempre la misma respuesta)", async () => {
    const r = await reservar("2027-02-02", "11:00");
    expect(await citaPorToken(db, "A".repeat(43), AHORA)).toBeNull();
    expect(await citaPorToken(db, "'; drop table reservas; --", AHORA)).toBeNull();
    expect(await citaPorToken(db, r.token, en("2027-02-03", "11:31"))).toBeNull(); // un día después del fin
    expect(await fallo(cancelarCita(db, "A".repeat(43), AHORA))).toBe("no_encontrado");
  });

  it("dentro del plazo de 2 h ya no se puede gestionar", async () => {
    const r = await reservar("2027-02-02", "12:00");
    const cerca = en("2027-02-02", "10:30");
    expect((await citaPorToken(db, r.token, cerca))!.gestionable).toBe(false);
    expect(await fallo(cancelarCita(db, r.token, cerca))).toBe("no_permitido");
    expect(await fallo(cambiarCita(db, r.token, en("2027-02-03", "12:00"), cerca))).toBe("no_permitido");
  });
});

describe("cancelar", () => {
  it("cancela, anula el recordatorio y libera la hora", async () => {
    const r = await reservar("2027-02-03", "10:00");
    const cita = await cancelarCita(db, r.token, AHORA);
    expect(cita.estado).toBe("cancelada");
    expect(cita.gestionable).toBe(false);

    const fila = await filaDe(r.codigo);
    expect(fila.estado).toBe("cancelada");
    expect(fila.canceladaEn).toEqual(AHORA);
    const [rec] = await db.select().from(recordatorios).where(eq(recordatorios.reservaId, fila.id));
    expect(rec!.estado).toBe("anulado");

    // otra persona puede coger esa hora
    expect((await reservar("2027-02-03", "10:00")).barbero.nombre).toBe("Valentina");
  });

  it("cancelar dos veces no da error, y una cita cancelada ya no se cambia", async () => {
    const r = await reservar("2027-02-03", "11:00");
    await cancelarCita(db, r.token, AHORA);
    expect((await cancelarCita(db, r.token, AHORA)).estado).toBe("cancelada");
    expect(await fallo(cambiarCita(db, r.token, en("2027-02-04", "11:00"), AHORA))).toBe("no_permitido");
  });
});

describe("cambiar de hora", () => {
  it("mueve la cita, el recordatorio y la caducidad del enlace", async () => {
    const r = await reservar("2027-02-04", "10:00");
    const cita = await cambiarCita(db, r.token, en("2027-02-05", "17:00"), AHORA);
    expect(cita.inicio).toBe(en("2027-02-05", "17:00").toISOString());
    expect(cita.fin).toBe(en("2027-02-05", "17:30").toISOString());

    const fila = await filaDe(r.codigo);
    const [rec] = await db.select().from(recordatorios).where(eq(recordatorios.reservaId, fila.id));
    expect(rec!.programadoPara).toEqual(en("2027-02-04", "10:00"));
    expect(rec!.estado).toBe("pendiente");
    const [tok] = await db.select().from(tokensReserva).where(eq(tokensReserva.reservaId, fila.id));
    expect(tok!.caducaEn).toEqual(en("2027-02-06", "17:30"));
    // el mismo enlace sigue sirviendo
    expect((await citaPorToken(db, r.token, AHORA))!.inicio).toBe(cita.inicio);
  });

  it("se puede mover un cuarto de hora aunque se solape con la propia cita", async () => {
    const r = await reservar("2027-02-04", "12:00");
    const huecos = await huecosParaCambio(db, r.token, "2027-02-04", 1, AHORA);
    const horas = huecos[0]!.huecos.map((h) => h.hora);
    expect(horas).toContain("12:15");
    expect(horas).not.toContain("12:00"); // la que ya tiene no se ofrece
    await cambiarCita(db, r.token, en("2027-02-04", "12:15"), AHORA);
    expect((await filaDe(r.codigo)).inicio).toEqual(en("2027-02-04", "12:15"));
  });

  it("no deja moverla a una hora ocupada, fuera del horario o que no cae en la rejilla", async () => {
    const r = await reservar("2027-02-09", "10:00");
    await reservar("2027-02-09", "11:00");
    expect(await fallo(cambiarCita(db, r.token, en("2027-02-09", "11:00"), AHORA))).toBe("ocupado");
    expect(await fallo(cambiarCita(db, r.token, en("2027-02-09", "15:00"), AHORA))).toBe("ocupado");
    expect(await fallo(cambiarCita(db, r.token, en("2027-02-09", "10:40"), AHORA))).toBe("ocupado");
    expect((await filaDe(r.codigo)).inicio).toEqual(en("2027-02-09", "10:00"));
  });

  it("si la cambia a una hora cuya víspera ya pasó, el recordatorio se anula", async () => {
    const r = await reservar("2027-02-10", "10:00");
    const mediodia = en("2027-02-01", "12:00");
    await cambiarCita(db, r.token, en("2027-02-02", "17:30"), mediodia);
    const fila = await filaDe(r.codigo);
    const [rec] = await db.select().from(recordatorios).where(eq(recordatorios.reservaId, fila.id));
    expect(rec!.estado).toBe("anulado");
  });
});

describe("a la vez", () => {
  it("dos personas mueven su cita al mismo hueco libre: solo una lo consigue", async () => {
    const a = await reservar("2027-02-11", "10:00");
    const b = await reservar("2027-02-11", "11:00");
    const destino = en("2027-02-11", "12:00");
    const res = await Promise.allSettled([
      cambiarCita(db, a.token, destino, AHORA),
      cambiarCita(db, b.token, destino, AHORA),
    ]);
    expect(res.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const rechazo = res.find((x) => x.status === "rejected") as PromiseRejectedResult;
    expect((rechazo.reason as ErrorDeDominio).codigo).toBe("ocupado");
  });

  it("cancelar y cambiar a la vez la misma cita acaba siempre cancelada y sin estados raros", async () => {
    const r = await reservar("2027-02-12", "10:00");
    const res = await Promise.allSettled([
      cancelarCita(db, r.token, AHORA),
      cambiarCita(db, r.token, en("2027-02-12", "12:00"), AHORA),
    ]);
    expect(res[0].status).toBe("fulfilled");
    if (res[1].status === "rejected") expect((res[1].reason as ErrorDeDominio).codigo).toBe("no_permitido");
    const fila = await filaDe(r.codigo);
    expect(fila.estado).toBe("cancelada");
    expect(fila.canceladaEn).not.toBeNull();
  });
});
