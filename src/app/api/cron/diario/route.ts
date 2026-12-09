import { timingSafeEqual } from "node:crypto";
import { limpiarTokens, procesarRecordatorios } from "@/server/correo/avisos";
import { getDb } from "@/server/db";
import { json, respuestaDeError } from "@/server/http";
import { limpiarLimites } from "@/server/seguridad/limites";

// Lo llama el cron de Vercel una vez al día (vercel.json). Vercel manda
// «Authorization: Bearer <CRON_SECRET>»; sin esa cabecera no se hace nada.
export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    if (!autorizado(req.headers.get("authorization"))) return json({ error: "No autorizado." }, 401);
    const db = await getDb();
    const ahora = new Date();
    const recordatorios = await procesarRecordatorios(db, ahora);
    await limpiarLimites(db, ahora);
    await limpiarTokens(db, ahora);
    return json({ ok: true, recordatorios });
  } catch (e) {
    return respuestaDeError(e);
  }
}

function autorizado(cabecera: string | null): boolean {
  const secreto = process.env.CRON_SECRET;
  // en local, sin secreto configurado, se puede lanzar a mano; en Vercel nunca
  if (!secreto) return !process.env.VERCEL;
  const esperado = Buffer.from(`Bearer ${secreto}`);
  const recibido = Buffer.from(cabecera ?? "");
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}
