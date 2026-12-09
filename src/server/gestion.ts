import "server-only";
import { and, eq } from "drizzle-orm";
import siteConfig from "@config";
import { fechaLocal, sumarDias } from "@/lib/fechas";
import type { Db } from "./db/connect";
import { barberos, clientes, recordatorios, reservas, servicios, tokensReserva } from "./db/schema";
import { calcularDisponibilidad, reglas } from "./disponibilidad";
import { codigoPg, ErrorDeDominio } from "./errores";
import { momentoRecordatorio } from "./reservas";
import { hashToken, pareceToken } from "./seguridad/tokens";

// Gestionar una cita con el enlace privado: verla, cambiarla de día u hora o cancelarla.
// El enlace lleva el token; en la base de datos solo está su hash.

const ACTIVAS = ["pendiente", "confirmada"] as const;

export type CitaVista = {
  codigo: string;
  estado: string;
  inicio: string;
  fin: string;
  servicio: string;
  barbero: string;
  precioCent: number;
  cliente: string;
  /** hasta cuándo se puede cambiar o cancelar por la web */
  limite: string;
  gestionable: boolean;
};

type Fila = Awaited<ReturnType<typeof buscar>>;

const ocupado = () => new ErrorDeDominio("ocupado", "Esa hora acaba de ocuparse. Elige otra, por favor.");
const sinEnlace = () => new ErrorDeDominio("no_encontrado", "Este enlace no es válido o ya ha caducado.");

async function buscar(db: Db, token: string, ahora: Date, bloquear = false) {
  if (!pareceToken(token)) return null;
  const consulta = db
    .select({
      id: reservas.id,
      tokenId: tokensReserva.id,
      caducaEn: tokensReserva.caducaEn,
      codigo: reservas.codigo,
      estado: reservas.estado,
      inicio: reservas.inicio,
      fin: reservas.fin,
      precioCent: reservas.precioCent,
      servicioId: servicios.id,
      servicio: servicios.nombre,
      duracionMin: servicios.duracionMin,
      barberoId: barberos.id,
      barbero: barberos.nombre,
      cliente: clientes.nombre,
    })
    .from(tokensReserva)
    .innerJoin(reservas, eq(reservas.id, tokensReserva.reservaId))
    .innerJoin(servicios, eq(servicios.id, reservas.servicioId))
    .innerJoin(barberos, eq(barberos.id, reservas.barberoId))
    .innerJoin(clientes, eq(clientes.id, reservas.clienteId))
    .where(eq(tokensReserva.hash, hashToken(token)));
  // dentro de una transacción, la fila de la cita queda bloqueada hasta terminar:
  // dos clics seguidos (o dos pestañas) no pueden cancelar y cambiar a la vez
  const [fila] = bloquear ? await consulta.for("update", { of: reservas }) : await consulta;
  // caducado y desconocido dan la misma respuesta
  if (!fila || fila.caducaEn <= ahora) return null;
  return fila;
}

function limiteDe(inicio: Date) {
  return new Date(inicio.getTime() - siteConfig.reservas.cancelacionHastaMin * 60000);
}

function vista(f: NonNullable<Fila>, ahora: Date): CitaVista {
  const limite = limiteDe(f.inicio);
  return {
    codigo: f.codigo,
    estado: f.estado,
    inicio: f.inicio.toISOString(),
    fin: f.fin.toISOString(),
    servicio: f.servicio,
    barbero: f.barbero,
    precioCent: f.precioCent,
    cliente: f.cliente,
    limite: limite.toISOString(),
    gestionable: (ACTIVAS as readonly string[]).includes(f.estado) && ahora < limite,
  };
}

function exigirGestionable(f: NonNullable<Fila>, ahora: Date) {
  if (f.estado === "cancelada") throw new ErrorDeDominio("no_permitido", "Esta cita ya está cancelada.");
  if (!(ACTIVAS as readonly string[]).includes(f.estado)) {
    throw new ErrorDeDominio("no_permitido", "Esta cita ya no se puede cambiar.");
  }
  if (ahora >= limiteDe(f.inicio)) {
    const horas = Math.round(siteConfig.reservas.cancelacionHastaMin / 60);
    throw new ErrorDeDominio(
      "no_permitido",
      `Queda menos de ${horas} h para la cita: para cambiarla o cancelarla, llámanos.`,
    );
  }
}

/** La cita de ese enlace, o null si el enlace no existe o ha caducado. Solo lee: abrir el enlace no cambia nada. */
export async function citaPorToken(db: Db, token: string, ahora = new Date()): Promise<CitaVista | null> {
  const f = await buscar(db, token, ahora);
  return f ? vista(f, ahora) : null;
}

/** Huecos para mover la cita: mismo servicio y mismo barbero, contando como libre el hueco que ya ocupa. */
export async function huecosParaCambio(db: Db, token: string, desde: string | undefined, dias: number, ahora = new Date()) {
  const f = await buscar(db, token, ahora);
  if (!f) throw sinEnlace();
  exigirGestionable(f, ahora);
  const hoy = fechaLocal(ahora, reglas.zonaHoraria);
  const ultimo = sumarDias(hoy, reglas.diasVista - 1);
  const inicio = desde && desde > hoy ? desde : hoy;
  if (inicio > ultimo) return [];
  const n = Math.min(dias, Math.round((Date.parse(ultimo) - Date.parse(inicio)) / 86400000) + 1);
  const d = await calcularDisponibilidad(db, {
    servicioId: f.servicioId,
    barberoId: f.barberoId,
    desde: inicio,
    dias: n,
    ahora,
    excluirReservaId: f.id,
  });
  return [...(d?.dias ?? [])].map(([fecha, huecos]) => ({
    fecha,
    // la hora que ya tiene no se ofrece como cambio
    huecos: huecos
      .filter((h) => h.inicio.getTime() !== f.inicio.getTime())
      .map((h) => ({ hora: h.hora, inicio: h.inicio.toISOString() })),
  }));
}

export async function cancelarCita(db: Db, token: string, ahora = new Date()): Promise<CitaVista> {
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const f = await buscar(t, token, ahora, true);
    if (!f) throw sinEnlace();
    // cancelar dos veces (doble clic, recargar) no es un error: ya está hecho
    if (f.estado === "cancelada") return vista(f, ahora);
    exigirGestionable(f, ahora);

    await t
      .update(reservas)
      .set({ estado: "cancelada", canceladaEn: ahora, actualizadaEn: ahora })
      .where(eq(reservas.id, f.id));
    await t
      .update(recordatorios)
      .set({ estado: "anulado" })
      .where(and(eq(recordatorios.reservaId, f.id), eq(recordatorios.estado, "pendiente")));
    await t.update(tokensReserva).set({ usadoEn: ahora }).where(eq(tokensReserva.id, f.tokenId));
    return vista({ ...f, estado: "cancelada" }, ahora);
  });
}

export async function cambiarCita(db: Db, token: string, nuevoInicio: Date, ahora = new Date()): Promise<CitaVista> {
  try {
    return await db.transaction(async (tx) => {
      const t = tx as unknown as Db;
      const f = await buscar(t, token, ahora, true);
      if (!f) throw sinEnlace();
      exigirGestionable(f, ahora);
      if (nuevoInicio.getTime() === f.inicio.getTime()) return vista(f, ahora);

      // la hora nueva se comprueba con las mismas reglas que una reserva nueva
      const fecha = fechaLocal(nuevoInicio, reglas.zonaHoraria);
      const d = await calcularDisponibilidad(t, {
        servicioId: f.servicioId,
        barberoId: f.barberoId,
        desde: fecha,
        dias: 1,
        ahora,
        excluirReservaId: f.id,
      });
      if (!d?.dias.get(fecha)?.some((h) => h.inicio.getTime() === nuevoInicio.getTime())) throw ocupado();

      const fin = new Date(nuevoInicio.getTime() + f.duracionMin * 60000);
      await t.update(reservas).set({ inicio: nuevoInicio, fin, actualizadaEn: ahora }).where(eq(reservas.id, f.id));

      const recordatorio = momentoRecordatorio(nuevoInicio);
      if (recordatorio > ahora) {
        await t
          .insert(recordatorios)
          .values({ reservaId: f.id, programadoPara: recordatorio })
          .onConflictDoUpdate({
            target: recordatorios.reservaId,
            set: { programadoPara: recordatorio, estado: "pendiente", intentos: 0, enviadoEn: null },
          });
      } else {
        await t
          .update(recordatorios)
          .set({ estado: "anulado" })
          .where(and(eq(recordatorios.reservaId, f.id), eq(recordatorios.estado, "pendiente")));
      }
      // el enlace sirve hasta un día después de la cita, también si la cita se mueve
      await t
        .update(tokensReserva)
        .set({ caducaEn: new Date(fin.getTime() + 86400000), usadoEn: ahora })
        .where(eq(tokensReserva.id, f.tokenId));

      return vista({ ...f, inicio: nuevoInicio, fin }, ahora);
    });
  } catch (e) {
    // otra persona ha cogido esa hora entre la comprobación y el cambio
    if (codigoPg(e) === "23P01") throw ocupado();
    throw e;
  }
}
