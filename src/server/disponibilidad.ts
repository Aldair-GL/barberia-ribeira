import "server-only";
import { and, asc, eq, gt, inArray, isNull, lt, ne, or } from "drizzle-orm";
import siteConfig from "@config";
import { huecosDeDias, type BarberoHorario, type Franja, type Hueco } from "@/lib/disponibilidad";
import { instanteLocal, sumarDias } from "@/lib/fechas";
import type { Db } from "./db/connect";
import { barberoServicio, barberos, excepciones, horarios, reservas, servicios } from "./db/schema";

export const reglas = {
  zonaHoraria: siteConfig.reservas.zonaHoraria,
  intervaloMin: siteConfig.reservas.intervaloMin,
  antelacionMinMin: siteConfig.reservas.antelacionMinMin,
  diasVista: siteConfig.reservas.diasVista,
};

export type Consulta = {
  servicioId: number;
  barberoId: number | null; // null = el primero libre
  desde: string; // YYYY-MM-DD
  dias: number;
  ahora?: Date;
  /** al cambiar una cita, la propia cita no debe contar como ocupada */
  excluirReservaId?: number;
};

export type Disponibilidad = {
  servicio: { id: number; nombre: string; duracionMin: number; precioCent: number };
  barberos: { id: number; slug: string; nombre: string }[];
  dias: Map<string, Hueco[]>;
};

/**
 * Carga de la base de datos todo lo que el motor necesita para esos días y calcula los huecos.
 * Devuelve null si el servicio no existe o no está activo, o si el barbero pedido no lo hace.
 */
export async function calcularDisponibilidad(db: Db, c: Consulta): Promise<Disponibilidad | null> {
  const ahora = c.ahora ?? new Date();

  const [servicio] = await db
    .select({
      id: servicios.id,
      nombre: servicios.nombre,
      duracionMin: servicios.duracionMin,
      precioCent: servicios.precioCent,
    })
    .from(servicios)
    .where(and(eq(servicios.id, c.servicioId), eq(servicios.activo, true)));
  if (!servicio) return null;

  const equipo = await db
    .select({ id: barberos.id, slug: barberos.slug, nombre: barberos.nombre })
    .from(barberos)
    .innerJoin(barberoServicio, eq(barberoServicio.barberoId, barberos.id))
    .where(
      and(
        eq(barberoServicio.servicioId, servicio.id),
        eq(barberos.activo, true),
        c.barberoId === null ? undefined : eq(barberos.id, c.barberoId),
      ),
    )
    .orderBy(asc(barberos.orden), asc(barberos.id));
  if (equipo.length === 0) return null;

  const ids = equipo.map((b) => b.id);
  const desde = instanteLocal(c.desde, "00:00", reglas.zonaHoraria);
  const hasta = instanteLocal(sumarDias(c.desde, c.dias), "00:00", reglas.zonaHoraria);

  const [filasHorario, filasExcepcion, filasOcupadas] = await Promise.all([
    db.select().from(horarios).where(inArray(horarios.barberoId, ids)),
    db
      .select({ barberoId: excepciones.barberoId, inicio: excepciones.inicio, fin: excepciones.fin })
      .from(excepciones)
      .where(
        and(
          lt(excepciones.inicio, hasta),
          gt(excepciones.fin, desde),
          or(isNull(excepciones.barberoId), inArray(excepciones.barberoId, ids)),
        ),
      ),
    db
      .select({ barberoId: reservas.barberoId, inicio: reservas.inicio, fin: reservas.fin })
      .from(reservas)
      .where(
        and(
          inArray(reservas.barberoId, ids),
          ne(reservas.estado, "cancelada"),
          lt(reservas.inicio, hasta),
          gt(reservas.fin, desde),
          c.excluirReservaId ? ne(reservas.id, c.excluirReservaId) : undefined,
        ),
      ),
  ]);

  const barberosConHorario: BarberoHorario[] = equipo.map((b) => {
    const horario: Partial<Record<number, Franja[]>> = {};
    for (const h of filasHorario) {
      if (h.barberoId !== b.id) continue;
      // Postgres devuelve "10:00:00"; el motor trabaja con HH:MM
      (horario[h.diaSemana] ??= []).push({ inicio: h.inicio.slice(0, 5), fin: h.fin.slice(0, 5) });
    }
    for (const franjas of Object.values(horario)) franjas!.sort((a, b) => a.inicio.localeCompare(b.inicio));
    return { id: b.id, horario };
  });

  const dias = huecosDeDias({
    desde: c.desde,
    dias: c.dias,
    duracionMin: servicio.duracionMin,
    ahora,
    reglas,
    barberos: barberosConHorario,
    excepciones: filasExcepcion,
    ocupadas: filasOcupadas,
  });

  return { servicio, barberos: equipo, dias };
}
