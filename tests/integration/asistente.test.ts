import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { instanteLocal } from "@/lib/fechas";
import { responderConIA } from "@/server/asistente/conversacion";
import { responderGuiado } from "@/server/asistente/guiado";
import { ejecutarHerramienta, soloLectura } from "@/server/asistente/herramientas";
import type { LlamarModelo, MensajeModelo } from "@/server/asistente/modelo";
import { connect, type Db } from "@/server/db/connect";
import { clientes } from "@/server/db/schema";
import { migrateDb } from "../../scripts/lib/migrate-db";
import { seedDb } from "../../scripts/lib/seed-db";

let db: Db;
let close: () => Promise<void>;
// martes por la mañana
const AHORA = instanteLocal("2026-12-15", "09:00", "Europe/Madrid");

beforeAll(async () => {
  ({ db, close } = await connect("pglite:memory"));
  await migrateDb(db, "pglite");
  await seedDb(db, { ahora: new Date("2026-12-09T12:00:00Z") });
}, 60_000);

afterAll(async () => {
  await close();
});

describe("rol de solo lectura", () => {
  it("no puede leer clientes ni reservas", async () => {
    const e = await soloLectura(db, (tx) => tx.select().from(clientes)).catch((x: Error) => x);
    expect(String((e as Error & { cause?: unknown }).cause ?? e)).toMatch(/permission denied/);
    await expect(soloLectura(db, (tx) => tx.execute(sql`select email from reservas`))).rejects.toThrow();
  });

  it("no puede escribir, ni siquiera en las vistas", async () => {
    await expect(soloLectura(db, (tx) => tx.execute(sql`delete from asistente_servicios`))).rejects.toThrow();
    await expect(soloLectura(db, (tx) => tx.execute(sql`update asistente_servicios set precio_cent = 0`))).rejects.toThrow();
  });

  it("después de la transacción la conexión vuelve a su rol normal", async () => {
    await soloLectura(db, (tx) => tx.execute(sql`select 1`));
    const n = await db.$count(clientes);
    expect(n).toBeGreaterThan(0);
  });
});

describe("herramientas", () => {
  it("servicios y equipo, sin un solo correo o teléfono", async () => {
    const s = await ejecutarHerramienta(db, "ver_servicios", {}, AHORA);
    const e = await ejecutarHerramienta(db, "ver_equipo", {}, AHORA);
    expect(s).toMatch(/Corte con fade \[corte\]: 16/);
    expect(e).toMatch(/Valentina \[valentina\]/);
    expect(s + e).not.toMatch(/@|\+34|\d{9}/);
  });

  it("horario con los cierres del local", async () => {
    const h = await ejecutarHerramienta(db, "ver_horario", {}, AHORA);
    expect(h).toMatch(/Martes a viernes: 10:00–14:00 y 16:00–20:30/i);
  });

  it("busca huecos y valida los argumentos con Zod", async () => {
    const h = await ejecutarHerramienta(db, "buscar_huecos", { servicio: "afeitado-navaja", barbero: "mateo", dias: 2 }, AHORA);
    expect(h).toMatch(/Afeitado a navaja con Mateo/);
    expect(h).toMatch(/martes, 15 de diciembre \(hoy\): /);
    expect(await ejecutarHerramienta(db, "buscar_huecos", { servicio: "corte", dias: 30 }, AHORA)).toMatch(/^Error en los argumentos/);
    expect(await ejecutarHerramienta(db, "buscar_huecos", { servicio: "corte'; drop table clientes;--" }, AHORA)).toMatch(/^Error/);
    expect(await ejecutarHerramienta(db, "borrar_todo", {}, AHORA)).toMatch(/no existe/);
    expect(await ejecutarHerramienta(db, "buscar_huecos", { servicio: "corte-infantil", barbero: "mateo" }, AHORA)).toMatch(/no hace/);
  });
});

describe("conversación con un modelo falso", () => {
  it("usa una herramienta, contesta y no manda datos personales al proveedor", async () => {
    const enviado: MensajeModelo[][] = [];
    const llamar: LlamarModelo = async (m) => {
      enviado.push(structuredClone(m));
      if (enviado.length === 1) {
        return {
          texto: null,
          llamadas: [{ id: "a", type: "function", function: { name: "buscar_huecos", arguments: '{"servicio":"corte","dias":1}' } }],
        };
      }
      return { texto: "**Sí**, a las 10:00.", llamadas: [] };
    };
    const r = await responderConIA(
      db,
      { mensajes: [{ rol: "usuario", texto: "Soy lucia@example.com, 600123456. ¿Hay hueco para corte?" }] },
      llamar,
      AHORA,
    );
    expect(r).toBe("Sí, a las 10:00.");
    const todo = JSON.stringify(enviado);
    expect(todo).not.toMatch(/lucia@|600123456/);
    expect(todo).toContain("[correo]");
    const resultado = enviado[1]!.find((m) => m.role === "tool");
    expect(resultado?.content).toMatch(/Huecos para Corte con fade/);
  });

  it("si el modelo no para de pedir herramientas, corta a las cuatro vueltas", async () => {
    let n = 0;
    const llamar: LlamarModelo = async () => {
      n++;
      return { texto: null, llamadas: [{ id: String(n), type: "function", function: { name: "ver_equipo", arguments: "{}" } }] };
    };
    const r = await responderConIA(db, { mensajes: [{ rol: "usuario", texto: "hola" }] }, llamar, AHORA);
    expect(n).toBe(4);
    expect(r).toMatch(/Me he liado/);
  });

  it("argumentos rotos o herramientas inventadas vuelven al modelo como error, sin romper nada", async () => {
    const vistos: string[] = [];
    let n = 0;
    const llamar: LlamarModelo = async (m) => {
      n++;
      if (n === 1)
        return {
          texto: null,
          llamadas: [
            { id: "x", type: "function", function: { name: "buscar_huecos", arguments: "{no es json" } },
            { id: "y", type: "function", function: { name: "enviar_correo", arguments: "{}" } },
          ],
        };
      vistos.push(...m.filter((x) => x.role === "tool").map((x) => (x as { content: string }).content));
      return { texto: "Vale.", llamadas: [] };
    };
    await responderConIA(db, { mensajes: [{ rol: "usuario", texto: "hola" }] }, llamar, AHORA);
    expect(vistos[0]).toMatch(/no son JSON/);
    expect(vistos[1]).toMatch(/no existe/);
  });
});

describe("modo guiado", () => {
  it("entiende preguntas sencillas por palabras clave", async () => {
    expect(await responderGuiado(db, "¿Cuánto cuesta el rapado?", AHORA)).toMatch(/Rapado a máquina \[rapado\]: 9/);
    expect(await responderGuiado(db, "¿hay hueco para afeitado?", AHORA)).toMatch(/Huecos para Afeitado a navaja/);
    expect(await responderGuiado(db, "¿Hay hueco para corte y barba?", AHORA)).toMatch(/Huecos para Corte y barba/);
    expect(await responderGuiado(db, "¿Hay hueco para un corte?", AHORA)).toMatch(/Huecos para Corte con fade/);
    expect(await responderGuiado(db, "¿Qué horario tenéis el sábado?", AHORA)).toMatch(/Horario habitual/);
    expect(await responderGuiado(db, "¿Dónde estáis?", AHORA)).toMatch(/Rúa do Exemplo/);
    expect(await responderGuiado(db, "cuéntame un chiste", AHORA)).toMatch(/sin IA/);
  });
});
