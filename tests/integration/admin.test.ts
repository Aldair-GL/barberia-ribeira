import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { instanteLocal } from "@/lib/fechas";
import { accionesPosibles, aplicarAccion, citasEntre } from "@/server/admin/agenda";
import {
  citasFueraDeHorario,
  crearCierre,
  guardarBarbero,
  guardarHorario,
  guardarServicio,
  horarioDe,
} from "@/server/admin/catalogo";
import { buscarClientes, fichaCliente, resumen } from "@/server/admin/informes";
import { guardarAdmin } from "@/server/admin/cuentas";
import { adminDeToken, cerrarSesion, iniciarSesion } from "@/server/admin/sesiones";
import { connect, type Db } from "@/server/db/connect";
import { admins, barberos, recordatorios, reservas, servicios } from "@/server/db/schema";
import { calcularDisponibilidad } from "@/server/disponibilidad";
import { ErrorDeDominio } from "@/server/errores";
import { crearReserva } from "@/server/reservas";
import { migrateDb } from "../../scripts/lib/migrate-db";
import { seedDb } from "../../scripts/lib/seed-db";

const Z = "Europe/Madrid";
let db: Db;
let close: () => Promise<void>;
const AHORA = instanteLocal("2027-02-01", "09:00", Z);
const en = (fecha: string, hora: string) => instanteLocal(fecha, hora, Z);
const CONTRA = "una-contraseña-larga-de-prueba";
const ids: Record<string, number> = {};

async function fallo(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof ErrorDeDominio) return e.codigo;
    if ((e as Error).name === "ZodError") return "zod";
    throw e;
  }
}

let n = 0;
function reservar(fecha: string, hora: string, barbero = "mateo") {
  n++;
  return crearReserva(
    db,
    {
      servicio: "corte",
      barbero,
      inicio: en(fecha, hora).toISOString(),
      nombre: `Cliente ${n}`,
      email: `admin${n}@example.com`,
      consentimiento: true,
    },
    AHORA,
  );
}

beforeAll(async () => {
  ({ db, close } = await connect("pglite:memory"));
  await migrateDb(db, "pglite");
  await seedDb(db, { ahora: new Date("2026-12-09T12:00:00Z") });
  await guardarAdmin(db, { email: "Encargada@Example.com", nombre: "Encargada", contrasena: CONTRA });
  for (const b of await db.select().from(barberos)) ids[b.slug] = b.id;
}, 60_000);

afterAll(async () => {
  await close();
});

describe("acceso al panel", () => {
  it("guarda la contraseña como hash Argon2id", async () => {
    const [a] = await db.select().from(admins);
    expect(a!.hashContrasena).toMatch(/^\$argon2id\$/);
    expect(a!.hashContrasena).not.toContain(CONTRA);
  });

  it("entra con el correo en cualquier mayúscula y la sesión vale hasta que se cierra", async () => {
    const { token } = await iniciarSesion(db, { email: " encargada@example.com ", contrasena: CONTRA }, "ip-a", AHORA);
    expect((await adminDeToken(db, token, AHORA))?.nombre).toBe("Encargada");
    expect(await adminDeToken(db, token, new Date(AHORA.getTime() + 9 * 3_600_000))).toBeNull(); // 8 h
    await cerrarSesion(db, token);
    expect(await adminDeToken(db, token, AHORA)).toBeNull();
  });

  it("misma respuesta con contraseña mala o con un correo que no existe", async () => {
    const mala = await iniciarSesion(db, { email: "encargada@example.com", contrasena: "no" }, "ip-b", AHORA).catch(
      (e) => e,
    );
    const nadie = await iniciarSesion(db, { email: "nadie@example.com", contrasena: CONTRA }, "ip-b", AHORA).catch(
      (e) => e,
    );
    expect(mala).toBeInstanceOf(ErrorDeDominio);
    expect(nadie).toBeInstanceOf(ErrorDeDominio);
    expect([mala.codigo, mala.message]).toEqual([nadie.codigo, nadie.message]);
  });

  it("corta tras 5 intentos con el mismo correo, aunque cambie la IP", async () => {
    const t = en("2027-02-01", "12:00");
    for (let i = 0; i < 5; i++) {
      await iniciarSesion(db, { email: "objetivo@example.com", contrasena: "x" }, `ip-${i}`, t).catch(() => {});
    }
    expect(
      await fallo(iniciarSesion(db, { email: "objetivo@example.com", contrasena: "x" }, "ip-otra", t)),
    ).toBe("demasiadas");
  });

  it("cambiar la contraseña cierra las sesiones abiertas", async () => {
    const t = en("2027-02-02", "12:00");
    const { token } = await iniciarSesion(db, { email: "encargada@example.com", contrasena: CONTRA }, "ip-c", t);
    await guardarAdmin(db, { email: "encargada@example.com", nombre: "Encargada", contrasena: `${CONTRA}-2` });
    expect(await adminDeToken(db, token, t)).toBeNull();
  });
});

describe("agenda", () => {
  it("lista las citas del día con cliente, servicio y barbero", async () => {
    const r = await reservar("2027-02-02", "10:00");
    const lista = await citasEntre(db, en("2027-02-02", "00:00"), en("2027-02-03", "00:00"));
    const c = lista.find((x) => x.codigo === r.codigo)!;
    expect(c).toMatchObject({ servicio: "Corte con fade", barbero: "Mateo", estado: "confirmada" });
    expect(c.cliente.email).toBe(`admin${n}@example.com`);
    expect(await citasEntre(db, en("2027-02-02", "00:00"), en("2027-02-03", "00:00"), ids.valentina)).not.toContainEqual(
      expect.objectContaining({ codigo: r.codigo }),
    );
  });

  it("antes de la cita se puede cancelar; después, marcar atendida o ausencia", async () => {
    const c = { estado: "confirmada" as const, inicio: en("2027-02-02", "10:00"), fin: en("2027-02-02", "10:30") };
    expect(accionesPosibles(c, AHORA)).toEqual(["cancelar"]);
    expect(accionesPosibles(c, en("2027-02-02", "10:05"))).toEqual(["atendida", "ausencia"]);
    expect(accionesPosibles({ ...c, estado: "pendiente" }, AHORA)).toEqual(["confirmar", "cancelar"]);
    expect(accionesPosibles({ ...c, estado: "cancelada" }, AHORA)).toEqual([]);
  });

  it("cancelar desde el panel libera la hora, anula el recordatorio y pide correo al cliente", async () => {
    const r = await reservar("2027-02-03", "10:00");
    expect(await aplicarAccion(db, r.codigo, "cancelar", AHORA)).toEqual({ estado: "cancelada", aviso: "cancelacion" });
    const [fila] = await db.select().from(reservas).where(eq(reservas.codigo, r.codigo));
    expect(fila!.canceladaEn).toEqual(AHORA);
    const [rec] = await db.select().from(recordatorios).where(eq(recordatorios.reservaId, fila!.id));
    expect(rec!.estado).toBe("anulado");
    expect(await fallo(aplicarAccion(db, r.codigo, "cancelar", AHORA))).toBe("no_permitido");
  });

  it("atendida, ausencia y deshacer, sin correo", async () => {
    const r = await reservar("2027-02-03", "11:00");
    const despues = en("2027-02-03", "11:40");
    expect(await fallo(aplicarAccion(db, r.codigo, "atendida", AHORA))).toBe("no_permitido"); // aún no ha llegado
    expect(await aplicarAccion(db, r.codigo, "ausencia", despues)).toEqual({ estado: "ausencia", aviso: null });
    expect((await aplicarAccion(db, r.codigo, "atendida", despues)).estado).toBe("completada");
    expect((await aplicarAccion(db, r.codigo, "deshacer", despues)).estado).toBe("confirmada");
  });
});

describe("catálogo", () => {
  it("crea un servicio con su slug, el precio en euros y la duración en la rejilla", async () => {
    const id = await guardarServicio(db, {
      nombre: "Diseño de barba",
      descripcion: "",
      duracionMin: 25,
      precio: "14,50",
      activo: true,
    });
    const [s] = await db.select().from(servicios).where(eq(servicios.id, id));
    expect(s).toMatchObject({ slug: "diseno-de-barba", precioCent: 1450, duracionMin: 25 });
    expect(
      await fallo(guardarServicio(db, { nombre: "Raro", descripcion: "", duracionMin: 22, precio: "5", activo: true })),
    ).toBe("zod");
  });

  it("una persona nueva entra sin foto y con sus servicios; si desactivas un servicio deja de reservarse", async () => {
    const corte = (await db.select().from(servicios).where(eq(servicios.slug, "corte")))[0]!;
    const id = await guardarBarbero(db, {
      nombre: "Antón",
      rol: "Barbero",
      bio: "",
      activo: true,
      servicios: [corte.id],
    });
    const [b] = await db.select().from(barberos).where(eq(barberos.id, id));
    expect(b).toMatchObject({ slug: "anton", foto: "" });

    await guardarServicio(db, { ...corte, id: corte.id, precio: "16", activo: false });
    expect(await calcularDisponibilidad(db, { servicioId: corte.id, barberoId: null, desde: "2027-02-09", dias: 1 })).toBeNull();
    await guardarServicio(db, { ...corte, id: corte.id, precio: "16", activo: true });
  });

  it("el horario no admite franjas que se pisan y avisa de citas que quedan fuera", async () => {
    expect(
      await fallo(
        guardarHorario(db, ids.joel!, [
          { diaSemana: 2, inicio: "16:00", fin: "20:00" },
          { diaSemana: 2, inicio: "19:00", fin: "21:00" },
        ]),
      ),
    ).toBe("zod");

    await reservar("2027-02-09", "17:00", "joel"); // martes por la tarde
    const antes = await horarioDe(db, ids.joel!);
    await guardarHorario(db, ids.joel!, antes.filter((f) => f.diaSemana !== 2));
    expect(await citasFueraDeHorario(db, ids.joel!, AHORA)).toBeGreaterThanOrEqual(1);
    await guardarHorario(db, ids.joel!, antes);
    expect(await citasFueraDeHorario(db, ids.joel!, AHORA)).toBe(0);
  });

  it("un cierre quita los huecos de esos días y cuenta las citas que ya había", async () => {
    await reservar("2027-02-10", "10:00", "valentina");
    const { afectadas } = await crearCierre(db, {
      barberoId: ids.valentina!,
      desde: "2027-02-10",
      hasta: "2027-02-10",
      horaDesde: "",
      horaHasta: "",
      motivo: "Médico",
    });
    expect(afectadas).toBe(1);
    const corte = (await db.select().from(servicios).where(eq(servicios.slug, "corte")))[0]!;
    const d = await calcularDisponibilidad(db, {
      servicioId: corte.id,
      barberoId: ids.valentina!,
      desde: "2027-02-10",
      dias: 1,
      ahora: AHORA,
    });
    expect(d!.dias.get("2027-02-10")).toEqual([]);
  });
});

describe("clientes y números", () => {
  it("busca por nombre o correo (sin que % o _ sirvan de comodín) y enseña la ficha", async () => {
    const r = await reservar("2027-02-11", "10:00");
    const [c] = await buscarClientes(db, `admin${n}@`);
    expect(c!.codigo).toBe(r.clienteCodigo);
    expect(await buscarClientes(db, "%")).toEqual([]);
    const ficha = await fichaCliente(db, r.clienteCodigo);
    expect(ficha!.historial[0]!.codigo).toBe(r.codigo);
  });

  it("el resumen cuenta citas, ausencias e ingresos del periodo", async () => {
    const r = await resumen(db, new Date("2026-11-01T00:00:00Z"), new Date("2026-12-01T00:00:00Z"));
    expect(r.citas).toBeGreaterThan(0);
    expect(r.atendidas + r.ausencias).toBeLessThanOrEqual(r.citas);
    expect(r.ingresosCent).toBeGreaterThan(0);
    expect(r.porBarbero.map((b) => b.nombre)).toEqual(["Mateo", "Valentina", "Joel"]);
  });
});
