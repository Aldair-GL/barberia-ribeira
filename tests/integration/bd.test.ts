import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import siteConfig from "@config";
import { connect, type Db } from "@/server/db/connect";
import { barberos, clientes, horarios, reservas, servicios } from "@/server/db/schema";
import { migrateDb } from "../../scripts/lib/migrate-db";
import { seedDb } from "../../scripts/lib/seed-db";

let db: Db;
let close: () => Promise<void>;

// citas de prueba en una fecha lejana, donde el seed no ha puesto nada
const base = new Date("2030-02-05T09:00:00Z");
const min = (n: number) => new Date(base.getTime() + n * 60000);

let clienteId: number;
let servicioId: number;

beforeAll(async () => {
  ({ db, close } = await connect("pglite:memory"));
  await migrateDb(db, "pglite");
  await seedDb(db, { ahora: new Date("2026-12-09T12:00:00Z") });
  [{ id: clienteId }] = await db.select({ id: clientes.id }).from(clientes).limit(1) as [{ id: number }];
  [{ id: servicioId }] = await db.select({ id: servicios.id }).from(servicios).limit(1) as [{ id: number }];
}, 60_000);

afterAll(async () => {
  await close();
});

let n = 0;
function cita(barberoId: number, desde: number, hasta: number, estado: "confirmada" | "cancelada" = "confirmada") {
  return db.insert(reservas).values({
    codigo: `T-${++n}`,
    clienteId,
    servicioId,
    barberoId,
    inicio: min(desde),
    fin: min(hasta),
    estado,
    precioCent: 1600,
    canceladaEn: estado === "cancelada" ? new Date() : null,
  });
}

// con el tipo genérico de Db, execute() no sabe la forma del resultado
async function filas(consulta: ReturnType<typeof sql>): Promise<unknown[]> {
  return ((await db.execute(consulta)) as { rows: unknown[] }).rows;
}

// Drizzle envuelve el error de Postgres; el código SQLSTATE viene en `cause`
async function codigoError(p: Promise<unknown>): Promise<string | undefined> {
  try {
    await p;
    return undefined;
  } catch (e) {
    const err = e as { code?: string; cause?: { code?: string } };
    return err.cause?.code ?? err.code;
  }
}

describe("seed", () => {
  it("copia el catálogo y el equipo de site.config.ts", async () => {
    const filas = await db.select().from(servicios);
    expect(filas.map((s) => s.slug)).toEqual(siteConfig.servicios.map((s) => s.slug));
    expect(await db.$count(barberos)).toBe(siteConfig.equipo.length);
  });

  it("no deja ninguna cita fuera del horario de su barbero", async () => {
    const rows = await filas(sql`
      select r.id from reservas r
      where not exists (
        select 1 from horarios h
        where h.barbero_id = r.barbero_id
          and h.dia_semana = extract(dow from r.inicio at time zone 'Europe/Madrid')
          and (r.inicio at time zone 'Europe/Madrid')::time >= h.inicio
          and (r.fin at time zone 'Europe/Madrid')::time <= h.fin
      )`);
    expect(rows).toEqual([]);
  });

  it("no pone citas en festivos ni en bloqueos", async () => {
    const rows = await filas(sql`
      select r.id from reservas r join excepciones e
        on (e.barbero_id is null or e.barbero_id = r.barbero_id)
       and tstzrange(r.inicio, r.fin) && tstzrange(e.inicio, e.fin)
      where r.estado <> 'cancelada'`);
    expect(rows).toEqual([]);
  });

  it("solo hay sellos de citas completadas", async () => {
    const rows = await filas(sql`
      select s.id from sellos_fidelidad s join reservas r on r.id = s.reserva_id where r.estado <> 'completada'`);
    expect(rows).toEqual([]);
  });

  it("no vuelve a sembrar si ya hay datos", async () => {
    expect(await seedDb(db)).toBe(false);
  });
});

describe("restricciones contra la doble reserva", () => {
  it("rechaza dos citas solapadas del mismo barbero", async () => {
    await cita(1, 0, 30);
    expect(await codigoError(cita(1, 15, 45))).toBe("23P01");
    expect(await codigoError(cita(1, -10, 5))).toBe("23P01");
    expect(await codigoError(cita(1, 5, 20))).toBe("23P01"); // contenida dentro
  });

  it("permite citas seguidas (una acaba cuando empieza la otra)", async () => {
    expect(await codigoError(cita(1, 30, 60))).toBeUndefined();
    expect(await codigoError(cita(1, -30, 0))).toBeUndefined();
  });

  it("permite la misma hora con otro barbero", async () => {
    expect(await codigoError(cita(2, 0, 30))).toBeUndefined();
  });

  it("una cita cancelada no ocupa el hueco", async () => {
    await cita(3, 100, 130, "cancelada");
    expect(await codigoError(cita(3, 100, 130))).toBeUndefined();
  });

  it("no deja reactivar una cancelada si el hueco ya está cogido", async () => {
    await cita(3, 200, 230, "cancelada");
    const [cancelada] = await db.select().from(reservas).where(eq(reservas.codigo, `T-${n}`));
    await cita(3, 200, 230);
    const reactivar = db
      .update(reservas)
      .set({ estado: "confirmada", canceladaEn: null })
      .where(eq(reservas.id, cancelada!.id));
    expect(await codigoError(reactivar)).toBe("23P01");
  });

  it("con dos peticiones a la vez, solo una se lleva el hueco", async () => {
    const resultados = await Promise.allSettled([cita(2, 300, 330), cita(2, 310, 340), cita(2, 300, 345)]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

describe("otras restricciones", () => {
  it("una cita no puede terminar antes de empezar", async () => {
    expect(await codigoError(cita(1, 500, 480))).toBe("23514");
  });

  it("cancelada y fecha de cancelación van juntas", async () => {
    const p = db.insert(reservas).values({
      codigo: "T-sin-fecha", clienteId, servicioId, barberoId: 1,
      inicio: min(600), fin: min(630), estado: "cancelada", precioCent: 0,
    });
    expect(await codigoError(p)).toBe("23514");
  });

  it("solo acepta estados que existen", async () => {
    const p = db.insert(reservas).values({
      codigo: "T-raro", clienteId, servicioId, barberoId: 1,
      inicio: min(700), fin: min(730), estado: "rarísimo" as "confirmada", precioCent: 0,
    });
    expect(await codigoError(p)).toBe("23503");
  });

  it("no deja dos clientes con el mismo correo (sin distinguir mayúsculas)", async () => {
    const [c] = await db.select().from(clientes).limit(1);
    const p = db.insert(clientes).values({
      nombre: "Copia", email: c!.email.toUpperCase(), codigo: "ZZZZZZ", consentimientoEn: new Date(),
    });
    expect(await codigoError(p)).toBe("23505");
  });

  it("no deja franjas de horario solapadas el mismo día", async () => {
    const p = db.insert(horarios).values({ barberoId: 1, diaSemana: 2, inicio: "13:00", fin: "17:00" });
    expect(await codigoError(p)).toBe("23P01");
  });

  it("servicios con duración múltiplo de 5", async () => {
    const p = db.insert(servicios).values({ slug: "raro", nombre: "Raro", descripcion: "x", duracionMin: 7, precioCent: 100 });
    expect(await codigoError(p)).toBe("23514");
  });

  it("borrar un barbero con citas no se permite", async () => {
    expect(await codigoError(db.execute(sql`delete from barberos where id = 1`))).toBe("23001"); // restrict_violation
  });
});
