import { after } from "next/server";
import { z } from "zod";
import { avisarSinFallar } from "@/server/correo/avisos";
import { getDb } from "@/server/db";
import { reglas } from "@/server/disponibilidad";
import { cambiarCita, cancelarCita, citaPorToken, huecosParaCambio } from "@/server/gestion";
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
    if (p.accion === "cambiar") {
      const antes = await citaPorToken(db, p.token);
      const cita = await cambiarCita(db, p.token, new Date(p.inicio));
      if (antes && antes.inicio !== cita.inicio) after(() => avisarSinFallar(db, cita.codigo, "cambio", p.token));
      return json({ cita });
    }
    const antes = await citaPorToken(db, p.token);
    const cita = await cancelarCita(db, p.token);
    // cancelar dos veces no manda dos correos
    if (antes?.estado !== "cancelada") after(() => avisarSinFallar(db, cita.codigo, "cancelacion", null));
    return json({ cita });
  } catch (e) {
    return respuestaDeError(e);
  }
}
