import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { instanteLocal } from "@/lib/fechas";
import { avisar, procesarRecordatorios } from "@/server/correo/avisos";
import type { Mensaje, Transporte } from "@/server/correo/enviar";
import { connect, type Db } from "@/server/db/connect";
import { correosEnviados, recordatorios, reservas } from "@/server/db/schema";
import { cancelarCita, citaPorToken } from "@/server/gestion";
import { crearReserva } from "@/server/reservas";
import { migrateDb } from "../../scripts/lib/migrate-db";
import { seedDb } from "../../scripts/lib/seed-db";

const Z = "Europe/Madrid";
let db: Db;
let close: () => Promise<void>;
const AHORA = instanteLocal("2027-02-01", "09:00", Z);
const en = (fecha: string, hora: string) => instanteLocal(fecha, hora, Z);

// transporte de prueba: guarda lo que «envía» y puede fallar a voluntad
function buzon(falla = false): Transporte & { enviados: Mensaje[] } {
  const enviados: Mensaje[] = [];
  return {
    simulado: false,
    enviados,
    async enviar(m) {
      if (falla) throw new Error("Resend respondió 500: caído");
      enviados.push(m);
    },
  };
}

let n = 0;
function reservar(fecha: string, hora: string) {
  n++;
  return crearReserva(
    db,
    {
      servicio: "corte",
      barbero: "mateo",
      inicio: en(fecha, hora).toISOString(),
      nombre: `Cliente ${n}`,
      email: `correo${n}@example.com`,
      consentimiento: true,
    },
    AHORA,
  );
}

const correosDe = async (reservaId: number) =>
  db.select().from(correosEnviados).where(eq(correosEnviados.reservaId, reservaId));
const idDe = async (codigo: string) => (await db.select().from(reservas).where(eq(reservas.codigo, codigo)))[0]!.id;
const recordatorioDe = async (reservaId: number) =>
  (await db.select().from(recordatorios).where(eq(recordatorios.reservaId, reservaId)))[0]!;

beforeAll(async () => {
  ({ db, close } = await connect("pglite:memory"));
  await migrateDb(db, "pglite");
  await seedDb(db, { ahora: new Date("2026-12-09T12:00:00Z") });
}, 60_000);

afterAll(async () => {
  await close();
});

describe("avisar", () => {
  it("manda el correo con el enlace y guarda una copia sin él", async () => {
    const r = await reservar("2027-02-02", "10:00");
    const b = buzon();
    expect(await avisar(db, r.codigo, "confirmacion", r.token, b)).toBe(true);
    expect(b.enviados[0]!.para).toBe(`correo${n}@example.com`);
    expect(b.enviados[0]!.texto).toContain(`/cita/${r.token}`);

    const [copia] = await correosDe(await idDe(r.codigo));
    expect(copia).toMatchObject({ tipo: "confirmacion", simulado: false, error: null });
    expect(copia!.cuerpo).not.toContain(r.token);
  });

  it("si el envío falla no lanza: lo deja anotado con el error", async () => {
    const r = await reservar("2027-02-02", "11:00");
    expect(await avisar(db, r.codigo, "confirmacion", r.token, buzon(true))).toBe(false);
    const [copia] = await correosDe(await idDe(r.codigo));
    expect(copia!.error).toMatch(/500/);
  });
});

describe("recordatorios del cron", () => {
  it("manda los que tocan, con un enlace nuevo que funciona, y no repite", async () => {
    const r = await reservar("2027-02-03", "10:00"); // recordatorio: 2 de febrero a las 10:00
    const id = await idDe(r.codigo);
    const b = buzon();

    await procesarRecordatorios(db, en("2027-02-02", "09:59"), b);
    expect(b.enviados.some((m) => m.texto.includes(r.codigo))).toBe(false); // aún no toca
    await procesarRecordatorios(db, en("2027-02-02", "10:00"), b);
    const mio = b.enviados.find((m) => m.texto.includes(r.codigo))!;
    expect(mio.asunto).toBe("Mañana a las 10:00 · Barbería Ribeira");
    expect((await recordatorioDe(id)).estado).toBe("enviado");

    const nuevo = mio.texto.match(/\/cita\/([A-Za-z0-9_-]{43})/)![1]!;
    expect(nuevo).not.toBe(r.token);
    expect((await citaPorToken(db, nuevo, en("2027-02-02", "10:00")))!.codigo).toBe(r.codigo);

    // el cron vuelve a pasar (o dos a la vez): nadie recibe el correo dos veces
    const otra = buzon();
    await Promise.all([
      procesarRecordatorios(db, en("2027-02-02", "10:05"), otra),
      procesarRecordatorios(db, en("2027-02-02", "10:05"), otra),
    ]);
    expect(otra.enviados.filter((m) => m.texto.includes(r.codigo))).toHaveLength(0);
  });

  it("no recuerda citas canceladas", async () => {
    const r = await reservar("2027-02-04", "10:00");
    await cancelarCita(db, r.token, AHORA);
    const b = buzon();
    await procesarRecordatorios(db, en("2027-02-03", "10:00"), b);
    expect(b.enviados.some((m) => m.texto.includes(r.codigo))).toBe(false);
    expect((await recordatorioDe(await idDe(r.codigo))).estado).toBe("anulado");
  });

  it("si falla, lo reintenta en la siguiente pasada y se rinde al tercer intento", async () => {
    const r = await reservar("2027-02-05", "10:00");
    const id = await idDe(r.codigo);
    const hora = en("2027-02-04", "10:00");
    await procesarRecordatorios(db, hora, buzon(true));
    expect(await recordatorioDe(id)).toMatchObject({ estado: "fallido", intentos: 1 });
    await procesarRecordatorios(db, hora, buzon(true));
    await procesarRecordatorios(db, hora, buzon(true));
    expect(await recordatorioDe(id)).toMatchObject({ estado: "fallido", intentos: 3 });

    const b = buzon();
    await procesarRecordatorios(db, hora, b);
    expect(b.enviados.some((m) => m.texto.includes(r.codigo))).toBe(false);
  });
});
