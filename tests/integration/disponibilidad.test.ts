import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { instanteLocal } from "@/lib/fechas";
import { connect, type Db } from "@/server/db/connect";
import { barberos, clientes, excepciones, reservas, servicios } from "@/server/db/schema";
import { calcularDisponibilidad } from "@/server/disponibilidad";
import { migrateDb } from "../../scripts/lib/migrate-db";
import { seedDb } from "../../scripts/lib/seed-db";

const Z = "Europe/Madrid";
let db: Db;
let close: () => Promise<void>;

// el seed llena la agenda alrededor de esta fecha; las pruebas van un mes más tarde,
// donde la agenda está vacía y cada caso controla lo que hay
const SEMBRADO = new Date("2026-12-09T12:00:00Z");
const AHORA = instanteLocal("2027-02-01", "09:00", Z); // lunes
const MARTES = "2027-02-02";

const ids: Record<string, number> = {};

beforeAll(async () => {
  ({ db, close } = await connect("pglite:memory"));
  await migrateDb(db, "pglite");
  await seedDb(db, { ahora: SEMBRADO });
  for (const b of await db.select().from(barberos)) ids[b.slug] = b.id;
  for (const s of await db.select().from(servicios)) ids[s.slug] = s.id;
}, 60_000);

afterAll(async () => {
  await close();
});

const consulta = (cambios: Partial<Parameters<typeof calcularDisponibilidad>[1]> = {}) =>
  calcularDisponibilidad(db, {
    servicioId: ids.corte!,
    barberoId: null,
    desde: MARTES,
    dias: 1,
    ahora: AHORA,
    ...cambios,
  });

describe("disponibilidad leída de la base de datos", () => {
  it("usa los horarios sembrados: Joel solo por la tarde", async () => {
    const d = await consulta({ barberoId: ids.joel! });
    const horas = d!.dias.get(MARTES)!.map((h) => h.hora);
    expect(horas[0]).toBe("16:00");
    expect(horas.at(-1)).toBe("20:00"); // corte de 30 min, cierra a las 20:30
  });

  it("solo cuenta a quien hace el servicio", async () => {
    // el corte infantil no lo hace Mateo
    const d = await consulta({ servicioId: ids["corte-infantil"]! });
    expect(d!.barberos.map((b) => b.slug)).toEqual(["valentina", "joel"]);
    expect(await consulta({ servicioId: ids["corte-infantil"]!, barberoId: ids.mateo! })).toBeNull();
  });

  it("devuelve null con un servicio desactivado", async () => {
    await db.update(servicios).set({ activo: false }).where(eq(servicios.id, ids.rapado!));
    expect(await consulta({ servicioId: ids.rapado! })).toBeNull();
    await db.update(servicios).set({ activo: true }).where(eq(servicios.id, ids.rapado!));
  });

  it("descuenta citas, bloqueos y festivos guardados", async () => {
    const [cliente] = await db.select().from(clientes).limit(1);
    await db.insert(reservas).values({
      codigo: "T-DISP-1",
      clienteId: cliente!.id,
      barberoId: ids.mateo!,
      servicioId: ids.corte!,
      inicio: instanteLocal(MARTES, "10:00", Z),
      fin: instanteLocal(MARTES, "10:30", Z),
      estado: "confirmada",
      precioCent: 1600,
    });
    await db.insert(excepciones).values({
      barberoId: ids.valentina!,
      tipo: "bloqueo",
      inicio: instanteLocal(MARTES, "10:00", Z),
      fin: instanteLocal(MARTES, "11:00", Z),
    });

    const d = await consulta();
    const diez = d!.dias.get(MARTES)!.find((h) => h.hora === "10:00");
    expect(diez).toBeUndefined(); // Mateo tiene cita, Valentina bloqueo, Joel no trabaja por la mañana
    const once = d!.dias.get(MARTES)!.find((h) => h.hora === "11:00")!;
    expect(once.barberos).toEqual([ids.mateo, ids.valentina]);

    // el 25 de marzo de 2027 es festivo en el seed
    const festivo = await consulta({ desde: "2027-03-25" });
    expect(festivo!.dias.get("2027-03-25")).toEqual([]);
  });

  it("al cambiar una cita, la propia cita no ocupa su hueco", async () => {
    const [propia] = await db.select().from(reservas).where(eq(reservas.codigo, "T-DISP-1"));
    const d = await consulta({ barberoId: ids.mateo!, excluirReservaId: propia!.id });
    expect(d!.dias.get(MARTES)!.map((h) => h.hora)).toContain("10:00");
  });

  it("una cita cancelada libera el hueco", async () => {
    await db
      .update(reservas)
      .set({ estado: "cancelada", canceladaEn: new Date() })
      .where(and(eq(reservas.codigo, "T-DISP-1")));
    const d = await consulta({ barberoId: ids.mateo! });
    expect(d!.dias.get(MARTES)!.map((h) => h.hora)).toContain("10:00");
  });

  it("calcula varios días de una vez", async () => {
    const d = await consulta({ desde: "2027-02-01", dias: 7 });
    expect(d!.dias.size).toBe(7);
    expect(d!.dias.get("2027-02-01")).toEqual([]); // lunes
    expect(d!.dias.get("2027-02-07")).toEqual([]); // domingo
    expect(d!.dias.get("2027-02-06")!.length).toBeGreaterThan(0); // sábado
  });
});
