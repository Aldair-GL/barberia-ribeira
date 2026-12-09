import { z } from "zod";
import siteConfig from "@config";
import { direccionEnUnaLinea } from "@/lib/contacto";
import { fechaLocal } from "@/lib/fechas";
import type { Db } from "../db/connect";
import { reglas } from "../disponibilidad";
import { ejecutarHerramienta } from "./herramientas";
import type { LlamarModelo, MensajeModelo } from "./modelo";
import { quitarDatosPersonales } from "./privacidad";

export const MAX_MENSAJE = 500;
const MAX_HISTORIAL = 10;
const MAX_VUELTAS = 4;

export const conversacionSchema = z.object({
  mensajes: z
    .array(z.object({ rol: z.enum(["usuario", "asistente"]), texto: z.string().trim().min(1).max(1_200) }))
    .min(1)
    .max(30)
    .refine((m) => m.at(-1)!.rol === "usuario", "El último mensaje tiene que ser del cliente.")
    .refine((m) => m.at(-1)!.texto.length <= MAX_MENSAJE, `Escribe como mucho ${MAX_MENSAJE} caracteres.`),
});

export type Conversacion = z.infer<typeof conversacionSchema>;

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

export function instrucciones(ahora: Date): string {
  const { negocio, contacto, reservas, textos } = siteConfig;
  const hoy = fechaLocal(ahora, reglas.zonaHoraria);
  const dia = DIAS[new Date(`${hoy}T12:00:00Z`).getUTCDay()];
  return [
    `Eres la recepción de ${negocio.nombre} (${negocio.lema}), en ${direccionEnUnaLinea}. Hoy es ${dia}, ${hoy}.`,
    "Contestas en español, en pocas frases, con un tono cercano y sin formato markdown.",
    "Solo hablas de servicios, precios, el equipo, el horario, los huecos libres y cómo llegar o reservar. Si te preguntan otra cosa, dilo con amabilidad y vuelve al tema.",
    "Para cualquier dato (precio, horario, huecos, quién hace qué) usa las herramientas. Nunca te inventes horas ni precios.",
    `No puedes reservar, cambiar ni cancelar citas. Para reservar: ${negocio.url}/reservar. Para cambiar o cancelar, el enlace privado del correo de confirmación (hasta ${Math.round(reservas.cancelacionHastaMin / 60)} h antes).`,
    `Si hace falta hablar con una persona: teléfono ${contacto.telefono}.`,
    "No pidas nunca datos personales. Si el cliente los escribe, no los repitas.",
    `En la web los profesionales se llaman «${textos.profesionalPlural}».`,
    negocio.esDemo ? "Este negocio es una demostración: si alguien quiere reservar de verdad, avísale de que no es real." : "",
  ]
    .filter(Boolean)
    .join("\n");
}

const sinMarkdown = (t: string) => t.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "").replace(/^\s*\*\s+/gm, "- ").trim();

/** Una vuelta de conversación con el modelo y sus herramientas. Nada personal sale del servidor. */
export async function responderConIA(
  db: Db,
  conv: Conversacion,
  llamar: LlamarModelo,
  ahora = new Date(),
): Promise<string> {
  const historial: MensajeModelo[] = conv.mensajes.slice(-MAX_HISTORIAL).map((m) => ({
    role: m.rol === "usuario" ? "user" : "assistant",
    content: quitarDatosPersonales(m.texto),
  }));
  const mensajes: MensajeModelo[] = [{ role: "system", content: instrucciones(ahora) }, ...historial];

  for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
    const r = await llamar(mensajes);
    if (!r.llamadas.length) return sinMarkdown(r.texto ?? "") || "Perdona, no te he entendido. ¿Me lo dices de otra forma?";
    mensajes.push({ role: "assistant", content: r.texto, tool_calls: r.llamadas });
    for (const ll of r.llamadas) {
      let args: unknown = {};
      try {
        args = JSON.parse(ll.function.arguments || "{}");
      } catch {
        args = null;
      }
      const resultado = args === null ? "Error: los argumentos no son JSON." : await ejecutarHerramienta(db, ll.function.name, args, ahora);
      mensajes.push({ role: "tool", tool_call_id: ll.id, content: resultado });
    }
  }
  return "Me he liado buscando la respuesta. Prueba a preguntármelo más concreto, o mira los huecos en la página de reservar.";
}
