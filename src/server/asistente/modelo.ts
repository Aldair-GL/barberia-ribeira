import { z } from "zod";
import { herramientas } from "./herramientas";

// Cliente mínimo para proveedores con API compatible con la de OpenAI. Groq y Gemini la
// tienen y los dos ofrecen un plan gratuito, así que basta con cambiar la URL y el modelo.
// Sin dependencias: un fetch y poco más.

const PROVEEDORES = {
  groq: { url: "https://api.groq.com/openai/v1/chat/completions", modelo: "llama-3.3-70b-versatile" },
  gemini: {
    url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    modelo: "gemini-2.5-flash",
  },
} as const;

export type ConfigIA = { url: string; modelo: string; clave: string; proveedor: keyof typeof PROVEEDORES };

/** null si no hay clave: entonces el asistente funciona en modo guiado. */
export function configIA(env: Record<string, string | undefined> = process.env): ConfigIA | null {
  const clave = env.IA_API_KEY;
  if (!clave) return null;
  const proveedor = env.IA_PROVEEDOR === "gemini" ? "gemini" : "groq";
  const p = PROVEEDORES[proveedor];
  return { url: p.url, modelo: env.IA_MODELO || p.modelo, clave, proveedor };
}

export type MensajeModelo =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: LlamadaHerramienta[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type LlamadaHerramienta = { id: string; type: "function"; function: { name: string; arguments: string } };

const respuestaSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z
            .array(z.object({ id: z.string(), type: z.literal("function").default("function"), function: z.object({ name: z.string(), arguments: z.string().default("{}") }) }))
            .nullish(),
        }),
      }),
    )
    .min(1),
});

export type RespuestaModelo = { texto: string | null; llamadas: LlamadaHerramienta[] };
export type LlamarModelo = (mensajes: MensajeModelo[]) => Promise<RespuestaModelo>;

function esquemaHerramientas() {
  return Object.entries(herramientas).map(([nombre, h]) => {
    // Gemini no acepta $schema ni additionalProperties en los parámetros
    const parametros = z.toJSONSchema(h.argumentos, { io: "input" }) as Record<string, unknown>;
    delete parametros.$schema;
    delete parametros.additionalProperties;
    return { type: "function", function: { name: nombre, description: h.descripcion, parameters: parametros } };
  });
}

export function llamadorHttp(c: ConfigIA, f: typeof fetch = fetch): LlamarModelo {
  return async (mensajes) => {
    const r = await f(c.url, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${c.clave}` },
      body: JSON.stringify({
        model: c.modelo,
        messages: mensajes,
        tools: esquemaHerramientas(),
        tool_choice: "auto",
        temperature: 0.3,
        max_tokens: 600,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) throw new Error(`El proveedor de IA respondió ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const m = respuestaSchema.parse(await r.json()).choices[0]!.message;
    return { texto: m.content ?? null, llamadas: m.tool_calls ?? [] };
  };
}
