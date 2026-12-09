import { describe, expect, it } from "vitest";
import { conversacionSchema } from "@/server/asistente/conversacion";
import { configIA, llamadorHttp } from "@/server/asistente/modelo";
import { quitarDatosPersonales } from "@/server/asistente/privacidad";

describe("quitarDatosPersonales", () => {
  it("tapa correos, teléfonos y enlaces privados", () => {
    const t = quitarDatosPersonales(
      "Soy ana.r@correo.es, mi móvil es 600 12 34 56 (o +34 981-000-000). Mi enlace: https://x.app/cita/AbC_123-z",
    );
    expect(t).toBe("Soy [correo], mi móvil es [teléfono] (o [teléfono]). Mi enlace: [enlace privado]");
  });

  it("deja en paz fechas, horas y precios", () => {
    const t = "¿Hay hueco el 2026-12-15 a las 10:30? ¿Cuesta 16 €? Somos 3.";
    expect(quitarDatosPersonales(t)).toBe(t);
  });
});

describe("configuración del proveedor", () => {
  it("sin clave no hay IA, y por defecto es Groq", () => {
    expect(configIA({})).toBeNull();
    expect(configIA({ IA_API_KEY: "k" })).toMatchObject({ proveedor: "groq", modelo: "llama-3.3-70b-versatile" });
    expect(configIA({ IA_API_KEY: "k", IA_PROVEEDOR: "gemini", IA_MODELO: "otro" })).toMatchObject({
      proveedor: "gemini",
      modelo: "otro",
    });
  });

  it("manda las herramientas con su esquema y lee las llamadas", async () => {
    let cuerpo: Record<string, unknown> = {};
    const f = (async (_url: string, init: RequestInit) => {
      cuerpo = JSON.parse(String(init.body));
      return Response.json({
        choices: [{ message: { content: null, tool_calls: [{ id: "1", type: "function", function: { name: "ver_horario", arguments: "{}" } }] } }],
      });
    }) as unknown as typeof fetch;
    const r = await llamadorHttp(configIA({ IA_API_KEY: "k" })!, f)([{ role: "user", content: "hola" }]);
    expect(r.llamadas[0]!.function.name).toBe("ver_horario");
    const tools = cuerpo.tools as { function: { name: string; parameters: Record<string, unknown> } }[];
    expect(tools.map((t) => t.function.name)).toEqual(["ver_servicios", "ver_equipo", "ver_horario", "buscar_huecos"]);
    const huecos = tools.find((t) => t.function.name === "buscar_huecos")!.function.parameters;
    expect(huecos).not.toHaveProperty("$schema");
    expect(huecos.required).toEqual(["servicio"]);
  });
});

describe("límites de la conversación", () => {
  it("el último mensaje es del cliente y no pasa de 500 caracteres", () => {
    expect(conversacionSchema.safeParse({ mensajes: [{ rol: "asistente", texto: "hola" }] }).success).toBe(false);
    expect(conversacionSchema.safeParse({ mensajes: [{ rol: "usuario", texto: "x".repeat(501) }] }).success).toBe(false);
    expect(conversacionSchema.safeParse({ mensajes: [{ rol: "usuario", texto: "¿abrís el sábado?" }] }).success).toBe(true);
  });
});
