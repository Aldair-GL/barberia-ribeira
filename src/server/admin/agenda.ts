import { and, asc, eq, gte, lt, ne } from "drizzle-orm";
import type { Db } from "../db/connect";
import { barberos, clientes, recordatorios, reservas, sellosFidelidad, servicios, type EstadoReserva } from "../db/schema";
import { ErrorDeDominio } from "../errores";
import type { TipoCorreo } from "../correo/plantillas";

export type CitaAgenda = {
  codigo: string;
  estado: EstadoReserva;
  inicio: Date;
  fin: Date;
  origen: string;
  precioCent: number;
  servicio: string;
  barberoId: number;
  barbero: string;
  cliente: { nombre: string; codigo: string; email: string; telefono: string | null };
};

/** Citas que empiezan en [desde, hasta), canceladas incluidas (la agenda decide si mostrarlas). */
export async function citasEntre(db: Db, desde: Date, hasta: Date, barberoId?: number): Promise<CitaAgenda[]> {
  const filas = await db
    .select({
      codigo: reservas.codigo,
      estado: reservas.estado,
      inicio: reservas.inicio,
      fin: reservas.fin,
      origen: reservas.origen,
      precioCent: reservas.precioCent,
      servicio: servicios.nombre,
      barberoId: barberos.id,
      barbero: barberos.nombre,
      clienteNombre: clientes.nombre,
      clienteCodigo: clientes.codigo,
      clienteEmail: clientes.email,
      clienteTelefono: clientes.telefono,
    })
    .from(reservas)
    .innerJoin(servicios, eq(servicios.id, reservas.servicioId))
    .innerJoin(barberos, eq(barberos.id, reservas.barberoId))
    .innerJoin(clientes, eq(clientes.id, reservas.clienteId))
    .where(
      and(
        gte(reservas.inicio, desde),
        lt(reservas.inicio, hasta),
        barberoId ? eq(reservas.barberoId, barberoId) : undefined,
      ),
    )
    .orderBy(asc(reservas.inicio), asc(barberos.orden));
  return filas.map((f) => ({
    codigo: f.codigo,
    estado: f.estado,
    inicio: f.inicio,
    fin: f.fin,
    origen: f.origen,
    precioCent: f.precioCent,
    servicio: f.servicio,
    barberoId: f.barberoId,
    barbero: f.barbero,
    cliente: { nombre: f.clienteNombre, codigo: f.clienteCodigo, email: f.clienteEmail, telefono: f.clienteTelefono },
  }));
}

export const ACCIONES = ["confirmar", "cancelar", "atendida", "ausencia", "deshacer"] as const;
export type Accion = (typeof ACCIONES)[number];

const ACTIVAS: EstadoReserva[] = ["pendiente", "confirmada"];

/** Qué botones tiene una cita en este momento. La misma regla que aplica aplicarAccion. */
export function accionesPosibles(c: { estado: EstadoReserva; inicio: Date; fin: Date }, ahora: Date): Accion[] {
  const empezada = ahora >= c.inicio;
  const out: Accion[] = [];
  if (c.estado === "pendiente" && ahora < c.fin) out.push("confirmar");
  if (ACTIVAS.includes(c.estado) && empezada) out.push("atendida", "ausencia");
  if (c.estado === "completada") out.push("ausencia", "deshacer");
  if (c.estado === "ausencia") out.push("atendida", "deshacer");
  if (ACTIVAS.includes(c.estado) && !empezada) out.push("cancelar");
  return out;
}

const DESTINO: Record<Accion, EstadoReserva> = {
  confirmar: "confirmada",
  cancelar: "cancelada",
  atendida: "completada",
  ausencia: "ausencia",
  deshacer: "confirmada",
};

/**
 * Cambia el estado de una cita desde el panel. Devuelve el correo que hay que mandar al cliente
 * (si hay que mandar alguno). La fila se bloquea mientras tanto, igual que al gestionar por enlace.
 */
export async function aplicarAccion(
  db: Db,
  codigo: string,
  accion: Accion,
  ahora = new Date(),
): Promise<{ estado: EstadoReserva; aviso: TipoCorreo | null }> {
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const [c] = await t
      .select({
        id: reservas.id,
        clienteId: reservas.clienteId,
        estado: reservas.estado,
        inicio: reservas.inicio,
        fin: reservas.fin,
      })
      .from(reservas)
      .where(eq(reservas.codigo, codigo))
      .for("update");
    if (!c) throw new ErrorDeDominio("no_encontrado", "Esa cita no existe.");
    if (!accionesPosibles(c, ahora).includes(accion)) {
      throw new ErrorDeDominio("no_permitido", "Esa acción ya no se puede hacer con esta cita. Recarga la agenda.");
    }

    const estado = DESTINO[accion];
    await t
      .update(reservas)
      .set({ estado, actualizadaEn: ahora, ...(estado === "cancelada" ? { canceladaEn: ahora } : {}) })
      .where(eq(reservas.id, c.id));
    // si ya no va a haber cita por delante, el recordatorio sobra
    if (estado !== "confirmada") {
      await t
        .update(recordatorios)
        .set({ estado: "anulado" })
        .where(and(eq(recordatorios.reservaId, c.id), ne(recordatorios.estado, "enviado")));
    }
    // tarjeta de sellos: uno por cita atendida; si se corrige, el sello se va
    if (estado === "completada") {
      await t
        .insert(sellosFidelidad)
        .values({ clienteId: c.clienteId, reservaId: c.id, creadoEn: ahora })
        .onConflictDoNothing({ target: sellosFidelidad.reservaId });
    } else if (c.estado === "completada") {
      await t.delete(sellosFidelidad).where(eq(sellosFidelidad.reservaId, c.id));
    }
    const aviso: TipoCorreo | null = accion === "confirmar" ? "confirmacion" : accion === "cancelar" ? "cancelacion" : null;
    return { estado, aviso };
  });
}
