import "server-only";
import { and, eq, inArray, lt, lte, sql } from "drizzle-orm";
import siteConfig from "@config";
import type { Db } from "../db/connect";
import { barberos, clientes, correosEnviados, recordatorios, reservas, servicios, tokensReserva } from "../db/schema";
import { nuevoToken } from "../seguridad/tokens";
import { transporteDesdeEntorno, type Transporte } from "./enviar";
import { componerCorreo, textoParaGuardar, type TipoCorreo } from "./plantillas";

const MAX_INTENTOS = 3;

/**
 * Manda el correo de una cita y deja copia en correos_enviados (sin el enlace privado).
 * Devuelve true si salió (o se simuló). No lanza: un correo que falla no debe tumbar
 * la reserva, que ya está guardada; el fallo queda anotado para verlo en el panel.
 */
export async function avisar(
  db: Db,
  codigo: string,
  tipo: TipoCorreo,
  token: string | null,
  transporte: Transporte = transporteDesdeEntorno(),
): Promise<boolean> {
  const [r] = await db
    .select({
      id: reservas.id,
      codigo: reservas.codigo,
      estado: reservas.estado,
      inicio: reservas.inicio,
      precioCent: reservas.precioCent,
      servicio: servicios.nombre,
      barbero: barberos.nombre,
      nombre: clientes.nombre,
      email: clientes.email,
      clienteCodigo: clientes.codigo,
    })
    .from(reservas)
    .innerJoin(servicios, eq(servicios.id, reservas.servicioId))
    .innerJoin(barberos, eq(barberos.id, reservas.barberoId))
    .innerJoin(clientes, eq(clientes.id, reservas.clienteId))
    .where(eq(reservas.codigo, codigo));
  if (!r) return false;

  const enlace = token ? `${siteConfig.negocio.url}/cita/${token}` : null;
  const correo = componerCorreo({ ...r, tipo, enlace });
  let error: string | null = null;
  try {
    await transporte.enviar({ para: r.email, ...correo });
  } catch (e) {
    error = e instanceof Error ? e.message.slice(0, 300) : "Error desconocido";
    console.error(`No se ha podido enviar el correo ${tipo} de ${codigo}: ${error}`);
  }
  if (transporte.simulado && process.env.NODE_ENV === "development") {
    console.info(`[correo simulado] ${tipo} · ${correo.asunto}`);
  }
  await db.insert(correosEnviados).values({
    reservaId: r.id,
    destinatario: r.email,
    asunto: correo.asunto,
    tipo,
    cuerpo: textoParaGuardar(correo, enlace),
    simulado: transporte.simulado,
    error,
  });
  return error === null;
}

/** Crea un enlace privado nuevo para la cita (del original solo queda el hash). */
export async function nuevoEnlace(db: Db, reservaId: number, fin: Date, ahora = new Date()) {
  const { token, hash } = nuevoToken();
  await db.insert(tokensReserva).values({ reservaId, hash, caducaEn: new Date(fin.getTime() + 86400000), creadoEn: ahora });
  return token;
}

/** Para avisos que salen desde el panel: el correo lleva un enlace recién creado. */
export async function avisarConEnlaceNuevo(db: Db, codigo: string, tipo: TipoCorreo, transporte?: Transporte) {
  const [r] = await db.select({ id: reservas.id, fin: reservas.fin }).from(reservas).where(eq(reservas.codigo, codigo));
  if (!r) return false;
  const token = tipo === "cancelacion" ? null : await nuevoEnlace(db, r.id, r.fin);
  return avisar(db, codigo, tipo, token, transporte);
}

/** Igual que avisar, pero sin dejar escapar ningún error. Para usar dentro de after(). */
export async function avisarSinFallar(...args: Parameters<typeof avisar>) {
  await sinFallar(() => avisar(...args));
}

export async function sinFallar(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (e) {
    console.error("Fallo al preparar un correo:", e);
  }
}

export type ResumenRecordatorios = { enviados: number; fallidos: number; anulados: number };

/**
 * Recordatorios de la víspera. Lo llama el cron una vez al día. Cada recordatorio se «reserva»
 * con un UPDATE condicionado antes de mandarlo, así que si el cron corre dos veces a la vez
 * nadie recibe el correo repetido.
 */
export async function procesarRecordatorios(
  db: Db,
  ahora = new Date(),
  transporte: Transporte = transporteDesdeEntorno(),
): Promise<ResumenRecordatorios> {
  const resumen = { enviados: 0, fallidos: 0, anulados: 0 };
  const pendientes = await db
    .select({
      id: recordatorios.id,
      reservaId: recordatorios.reservaId,
      estadoCita: reservas.estado,
      codigo: reservas.codigo,
      inicio: reservas.inicio,
      fin: reservas.fin,
    })
    .from(recordatorios)
    .innerJoin(reservas, eq(reservas.id, recordatorios.reservaId))
    .where(
      and(
        inArray(recordatorios.estado, ["pendiente", "fallido"]),
        lt(recordatorios.intentos, MAX_INTENTOS),
        lte(recordatorios.programadoPara, ahora),
      ),
    );

  for (const p of pendientes) {
    // la cita se canceló o ya pasó: no tiene sentido recordarla
    if (!["pendiente", "confirmada"].includes(p.estadoCita) || p.inicio <= ahora) {
      await db.update(recordatorios).set({ estado: "anulado" }).where(eq(recordatorios.id, p.id));
      resumen.anulados++;
      continue;
    }
    const [mio] = await db
      .update(recordatorios)
      .set({ estado: "enviado", enviadoEn: ahora, intentos: sql`${recordatorios.intentos} + 1` })
      .where(and(eq(recordatorios.id, p.id), inArray(recordatorios.estado, ["pendiente", "fallido"])))
      .returning({ id: recordatorios.id });
    if (!mio) continue; // otro proceso se lo ha llevado

    // el token original no se puede recuperar (solo hay hash): cada recordatorio lleva uno nuevo
    const token = await nuevoEnlace(db, p.reservaId, p.fin, ahora);
    if (await avisar(db, p.codigo, "recordatorio", token, transporte)) {
      resumen.enviados++;
    } else {
      await db
        .update(recordatorios)
        .set({ estado: "fallido", enviadoEn: null })
        .where(eq(recordatorios.id, p.id));
      resumen.fallidos++;
    }
  }
  return resumen;
}

/** Limpieza del cron: enlaces caducados hace más de 30 días. */
export async function limpiarTokens(db: Db, ahora = new Date()) {
  await db.delete(tokensReserva).where(lt(tokensReserva.caducaEn, new Date(ahora.getTime() - 30 * 86400000)));
}
