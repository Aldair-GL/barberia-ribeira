import "server-only";
import { and, eq, gte, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import siteConfig from "@config";
import { codigoCliente, codigoReserva } from "@/lib/codigos";
import { elegirBarbero } from "@/lib/disponibilidad";
import { fechaLocal, instanteLocal, sumarDias } from "@/lib/fechas";
import type { Db } from "./db/connect";
import { barberoServicio, barberos, clientes, recordatorios, reservas, servicios, tokensReserva } from "./db/schema";
import { calcularDisponibilidad, reglas } from "./disponibilidad";
import { codigoPg, ErrorDeDominio, restriccionPg } from "./errores";
import { nuevoToken } from "./seguridad/tokens";

const slug = z.string().regex(/^[a-z0-9-]{1,60}$/);

export const entradaReservaSchema = z.object({
  servicio: slug.or(z.literal("")).refine(Boolean, "Elige un servicio"),
  barbero: slug.nullable(), // null = el primero libre
  inicio: z.iso.datetime({ offset: true, error: "Elige una hora" }),
  nombre: z.string().trim().min(2, "Escribe tu nombre").max(80),
  email: z
    .email("Ese correo no parece válido")
    .max(120)
    .transform((e) => e.toLowerCase()),
  telefono: z
    .string()
    .trim()
    .max(20)
    .regex(/^(\+?[\d\s().-]{9,20})?$/, "Ese teléfono no parece válido")
    .optional()
    .transform((t) => t || null),
  consentimiento: z.literal(true, { error: "Necesitamos tu permiso para guardar estos datos" }),
  // campo trampa: invisible para personas; si llega con algo, es un bot
  empresa: z.string().max(0).optional(),
});

export type EntradaReserva = z.input<typeof entradaReservaSchema>;

export type ReservaCreada = {
  codigo: string;
  token: string;
  estado: "pendiente" | "confirmada";
  inicio: Date;
  fin: Date;
  servicio: { nombre: string; duracionMin: number };
  barbero: { nombre: string };
  precioCent: number;
  clienteCodigo: string;
};

const ocupado = () => new ErrorDeDominio("ocupado", "Esa hora acaba de ocuparse. Elige otra, por favor.");

/**
 * Crea una cita. La disponibilidad se vuelve a calcular aquí (nunca se fía de lo que
 * mandó el navegador) y la restricción EXCLUDE de la base de datos es la última palabra:
 * si dos personas reservan el mismo hueco a la vez, la segunda recibe 23P01 y, si era
 * «el primero libre», se prueba con el siguiente barbero libre.
 */
export async function crearReserva(db: Db, datos: unknown, ahora = new Date()): Promise<ReservaCreada> {
  // el campo trampa se mira antes de validar: a un bot no se le explica qué ha fallado
  if (typeof datos === "object" && datos && "empresa" in datos && (datos as { empresa: unknown }).empresa) {
    throw new ErrorDeDominio("invalido", "No se ha podido completar la reserva.");
  }
  const e = entradaReservaSchema.parse(datos);
  const inicio = new Date(e.inicio);

  const [servicio] = await db
    .select()
    .from(servicios)
    .where(and(eq(servicios.slug, e.servicio), eq(servicios.activo, true)));
  if (!servicio) throw new ErrorDeDominio("invalido", "Ese servicio no existe.");

  let barberoPedido: number | null = null;
  if (e.barbero) {
    const [b] = await db
      .select({ id: barberos.id })
      .from(barberos)
      .innerJoin(barberoServicio, eq(barberoServicio.barberoId, barberos.id))
      .where(and(eq(barberos.slug, e.barbero), eq(barberos.activo, true), eq(barberoServicio.servicioId, servicio.id)));
    if (!b) throw new ErrorDeDominio("invalido", "Ese barbero no hace este servicio.");
    barberoPedido = b.id;
  }

  const fecha = fechaLocal(inicio, reglas.zonaHoraria);
  const disponibilidad = await calcularDisponibilidad(db, {
    servicioId: servicio.id,
    barberoId: barberoPedido,
    desde: fecha,
    dias: 1,
    ahora,
  });
  const hueco = disponibilidad?.dias.get(fecha)?.find((h) => h.inicio.getTime() === inicio.getTime());
  if (!hueco) throw ocupado();

  const candidatos = barberoPedido ? [barberoPedido] : await ordenarCandidatos(db, hueco.barberos, fecha);
  const fin = new Date(inicio.getTime() + servicio.duracionMin * 60000);
  const estado = siteConfig.reservas.confirmacionManual ? "pendiente" : "confirmada";

  for (const barberoId of candidatos) {
    // pocos reintentos por si choca el código aleatorio (31^5 combinaciones) o el correo
    // de un cliente nuevo que reserva dos veces a la vez
    for (let intento = 0; intento < 3; intento++) {
      try {
        return await db.transaction(async (tx) => {
          const cliente = await guardarCliente(tx as unknown as Db, e, ahora);
          const codigo = codigoReserva();
          const [reserva] = await tx
            .insert(reservas)
            .values({
              codigo,
              clienteId: cliente.id,
              barberoId,
              servicioId: servicio.id,
              inicio,
              fin,
              estado,
              precioCent: servicio.precioCent,
              origen: "web",
              creadaEn: ahora,
              actualizadaEn: ahora,
            })
            .returning({ id: reservas.id });

          const { token, hash } = nuevoToken();
          await tx.insert(tokensReserva).values({
            reservaId: reserva!.id,
            hash,
            caducaEn: new Date(fin.getTime() + 86400000),
            creadoEn: ahora,
          });

          const recordatorio = momentoRecordatorio(inicio);
          if (recordatorio > ahora) {
            await tx.insert(recordatorios).values({ reservaId: reserva!.id, programadoPara: recordatorio });
          }

          const [barbero] = await tx.select({ nombre: barberos.nombre }).from(barberos).where(eq(barberos.id, barberoId));
          return {
            codigo,
            token,
            estado,
            inicio,
            fin,
            servicio: { nombre: servicio.nombre, duracionMin: servicio.duracionMin },
            barbero: { nombre: barbero!.nombre },
            precioCent: servicio.precioCent,
            clienteCodigo: cliente.codigo,
          };
        });
      } catch (err) {
        const pg = codigoPg(err);
        if (pg === "23P01") break; // ese barbero ya no está libre: siguiente candidato
        if (pg === "23505" && reintentable(restriccionPg(err))) continue;
        throw err;
      }
    }
  }
  throw ocupado();
}

function reintentable(restriccion: string | undefined) {
  return (
    restriccion === undefined ||
    restriccion.startsWith("reservas_codigo") ||
    restriccion.startsWith("clientes_codigo") ||
    restriccion === "clientes_email_uq"
  );
}

// El que menos citas tiene ese día va primero; los demás quedan de reserva por si se le adelantan.
async function ordenarCandidatos(db: Db, libres: number[], fecha: string): Promise<number[]> {
  const desde = instanteLocal(fecha, "00:00", reglas.zonaHoraria);
  const hasta = instanteLocal(sumarDias(fecha, 1), "00:00", reglas.zonaHoraria);
  const filas = await db
    .select({ barberoId: reservas.barberoId, n: sql<number>`count(*)::int` })
    .from(reservas)
    .where(and(ne(reservas.estado, "cancelada"), gte(reservas.inicio, desde), lt(reservas.inicio, hasta)))
    .groupBy(reservas.barberoId);
  const carga = new Map(filas.map((f) => [f.barberoId, f.n]));

  const orden: number[] = [];
  const usados = new Set<number>();
  for (let id = elegirBarbero(libres, carga); id !== null; id = elegirBarbero(libres, carga, usados)) {
    orden.push(id);
    usados.add(id);
  }
  return orden;
}

// Un cliente por correo. Si vuelve, se actualizan su nombre y teléfono, y la fecha del consentimiento.
async function guardarCliente(db: Db, e: z.output<typeof entradaReservaSchema>, ahora: Date) {
  const [existente] = await db
    .select()
    .from(clientes)
    .where(sql`lower(${clientes.email}) = ${e.email}`);
  if (existente) {
    const [actualizado] = await db
      .update(clientes)
      .set({ nombre: e.nombre, telefono: e.telefono ?? existente.telefono, consentimientoEn: ahora })
      .where(eq(clientes.id, existente.id))
      .returning();
    return actualizado!;
  }
  const [nuevo] = await db
    .insert(clientes)
    .values({
      nombre: e.nombre,
      email: e.email,
      telefono: e.telefono,
      codigo: codigoCliente(),
      consentimientoEn: ahora,
      creadoEn: ahora,
    })
    .returning();
  return nuevo!;
}

/** Recordatorio la víspera a las 10:00, hora del negocio (el cron gratuito de Vercel va una vez al día). */
export function momentoRecordatorio(inicio: Date): Date {
  const z = reglas.zonaHoraria;
  return instanteLocal(sumarDias(fechaLocal(inicio, z), -1), "10:00", z);
}
