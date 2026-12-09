import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { fechaLocal } from "@/lib/fechas";
import { getDb } from "@/server/db";
import { barberos, servicios } from "@/server/db/schema";
import { calcularDisponibilidad, reglas } from "@/server/disponibilidad";
import { ErrorDeDominio } from "@/server/errores";
import { ipDe, json, respuestaDeError } from "@/server/http";
import { hashIp, limitar } from "@/server/seguridad/limites";

const consultaSchema = z.object({
  servicio: z.string().regex(/^[a-z0-9-]{1,60}$/),
  barbero: z.string().regex(/^[a-z0-9-]{1,60}$/).default("cualquiera"),
  desde: z.iso.date().optional(),
  dias: z.coerce.number().int().min(1).max(31).default(14),
});

// GET /api/disponibilidad?servicio=corte&barbero=valentina&desde=2027-02-01&dias=14
export async function GET(req: Request) {
  try {
    const params = Object.fromEntries(new URL(req.url).searchParams);
    const q = consultaSchema.parse(params);
    const db = await getDb();
    await limitar(db, `disp:${hashIp(ipDe(req))}`, 120, 60);

    const [servicio] = await db
      .select({ id: servicios.id })
      .from(servicios)
      .where(and(eq(servicios.slug, q.servicio), eq(servicios.activo, true)));
    if (!servicio) throw new ErrorDeDominio("no_encontrado", "Ese servicio no existe.");

    let barberoId: number | null = null;
    if (q.barbero !== "cualquiera") {
      const [b] = await db.select({ id: barberos.id }).from(barberos).where(eq(barberos.slug, q.barbero));
      if (!b) throw new ErrorDeDominio("no_encontrado", "Ese barbero no existe.");
      barberoId = b.id;
    }

    const ahora = new Date();
    const hoy = fechaLocal(ahora, reglas.zonaHoraria);
    const desde = q.desde && q.desde > hoy ? q.desde : hoy;
    const d = await calcularDisponibilidad(db, { servicioId: servicio.id, barberoId, desde, dias: q.dias, ahora });
    if (!d) throw new ErrorDeDominio("no_encontrado", "Ese barbero no hace este servicio.");

    // al navegador solo le hace falta la hora; quién queda libre se decide al reservar
    return json({
      zona: reglas.zonaHoraria,
      dias: [...d.dias].map(([fecha, huecos]) => ({
        fecha,
        huecos: huecos.map((h) => ({ hora: h.hora, inicio: h.inicio.toISOString() })),
      })),
    });
  } catch (e) {
    return respuestaDeError(e);
  }
}
