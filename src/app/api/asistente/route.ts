import { responderConIA, conversacionSchema } from "@/server/asistente/conversacion";
import { responderGuiado } from "@/server/asistente/guiado";
import { configIA, llamadorHttp } from "@/server/asistente/modelo";
import { getDbAsistente, getDb } from "@/server/db";
import { ErrorDeDominio } from "@/server/errores";
import { exigirJsonMismoOrigen, ipDe, json, leerJson, respuestaDeError } from "@/server/http";
import { hashIp, limitar } from "@/server/seguridad/limites";

export const maxDuration = 30;

// POST /api/asistente  { mensajes: [{ rol: "usuario" | "asistente", texto }] }
export async function POST(req: Request) {
  try {
    exigirJsonMismoOrigen(req);
    const conv = conversacionSchema.parse(await leerJson(req, 16_000));
    const db = await getDb();
    const ip = hashIp(ipDe(req));
    const ia = configIA();
    const pregunta = conv.mensajes.at(-1)!.texto;

    if (!ia) {
      await limitar(db, `asis-guiado:${ip}`, 60, 600);
      return json({ modo: "guiado", texto: await responderGuiado(await getDbAsistente(), pregunta) });
    }

    // límites por persona y uno general, para no gastar en un día la cuota gratuita del proveedor
    await limitar(db, `asis:${ip}`, 15, 600);
    await limitar(db, `asis-dia:${ip}`, 60, 86_400);
    try {
      await limitar(db, "asis-total", 800, 86_400);
    } catch (e) {
      if (!(e instanceof ErrorDeDominio)) throw e;
      const texto = await responderGuiado(await getDbAsistente(), pregunta);
      return json({ modo: "guiado", texto: `Hoy ya se ha usado mucho el asistente con IA; te respondo con lo básico.\n\n${texto}` });
    }

    try {
      return json({ modo: "ia", texto: await responderConIA(await getDbAsistente(), conv, llamadorHttp(ia)) });
    } catch (e) {
      console.error("[asistente]", e instanceof Error ? e.message : e);
      const texto = await responderGuiado(await getDbAsistente(), pregunta);
      return json({ modo: "guiado", texto: `El asistente con IA no responde ahora mismo; te contesto con lo básico.\n\n${texto}` });
    }
  } catch (e) {
    return respuestaDeError(e);
  }
}
