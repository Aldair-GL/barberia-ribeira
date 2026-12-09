import { z } from "zod";
import { getDb } from "@/server/db";
import { reglas } from "@/server/disponibilidad";
import { cambiarCita, cancelarCita, huecosParaCambio } from "@/server/gestion";
import { exigirJsonMismoOrigen, ipDe, json, leerJson, respuestaDeError } from "@/server/http";
import { hashIp, limitar } from "@/server/seguridad/limites";

// El token va en el cuerpo y no en la URL de la API, para que no acabe en logs de acceso.
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/, "Enlace no válido");
const peticionSchema = z.discriminatedUnion("accion", [
  z.object({
    accion: z.literal("huecos"),
    token,
    desde: z.iso.date().optional(),
    dias: z.number().int().min(1).max(31).default(14),
  }),
  z.object({ accion: z.literal("cambiar"), token, inicio: z.iso.datetime({ offset: true, error: "Elige una hora" }) }),
  z.object({ accion: z.literal("cancelar"), token }),
]);

// POST /api/cita  { accion: "huecos" | "cambiar" | "cancelar", token, … }
export async function POST(req: Request) {
  try {
    exigirJsonMismoOrigen(req);
    const p = peticionSchema.parse(await leerJson(req));
    const db = await getDb();
    const ip = hashIp(ipDe(req));

    if (p.accion === "huecos") {
      await limitar(db, `cita-huecos:${ip}`, 60, 60);
      return json({ zona: reglas.zonaHoraria, dias: await huecosParaCambio(db, p.token, p.desde, p.dias) });
    }
    await limitar(db, `cita-cambio:${ip}`, 10, 600);
    const cita = p.accion === "cambiar" ? await cambiarCita(db, p.token, new Date(p.inicio)) : await cancelarCita(db, p.token);
    return json({ cita });
  } catch (e) {
    return respuestaDeError(e);
  }
}
