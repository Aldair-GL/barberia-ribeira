import { and, asc, count, desc, eq, gte, ilike, lt, or, sql, sum } from "drizzle-orm";
import type { Db } from "../db/connect";
import { barberos, clientes, correosEnviados, reservas, servicios } from "../db/schema";

// Lecturas del panel: clientes, correos enviados y números del mes.

export async function buscarClientes(db: Db, texto: string, limite = 50) {
  const q = texto.trim().slice(0, 60);
  const patron = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return db
    .select({
      codigo: clientes.codigo,
      nombre: clientes.nombre,
      email: clientes.email,
      telefono: clientes.telefono,
      visitas: sql<number>`count(*) filter (where ${reservas.estado} = 'completada')::int`,
      ausencias: sql<number>`count(*) filter (where ${reservas.estado} = 'ausencia')::int`,
      ultima: sql<Date | null>`max(${reservas.inicio}) filter (where ${reservas.estado} <> 'cancelada')`.mapWith(
        (v) => (v ? new Date(v) : null),
      ),
    })
    .from(clientes)
    .leftJoin(reservas, eq(reservas.clienteId, clientes.id))
    .where(
      q
        ? or(ilike(clientes.nombre, patron), ilike(clientes.email, patron), ilike(clientes.codigo, patron))
        : undefined,
    )
    .groupBy(clientes.id)
    .orderBy(sql`max(${reservas.inicio}) desc nulls last`)
    .limit(limite);
}

export async function fichaCliente(db: Db, codigo: string) {
  const [cliente] = await db.select().from(clientes).where(eq(clientes.codigo, codigo));
  if (!cliente) return null;
  const [historial, correos] = await Promise.all([
    db
      .select({
        id: reservas.id,
        codigo: reservas.codigo,
        estado: reservas.estado,
        inicio: reservas.inicio,
        precioCent: reservas.precioCent,
        servicio: servicios.nombre,
        barbero: barberos.nombre,
      })
      .from(reservas)
      .innerJoin(servicios, eq(servicios.id, reservas.servicioId))
      .innerJoin(barberos, eq(barberos.id, reservas.barberoId))
      .where(eq(reservas.clienteId, cliente.id))
      .orderBy(desc(reservas.inicio)),
    db
      .select({
        id: correosEnviados.id,
        tipo: correosEnviados.tipo,
        asunto: correosEnviados.asunto,
        simulado: correosEnviados.simulado,
        error: correosEnviados.error,
        enviadoEn: correosEnviados.enviadoEn,
      })
      .from(correosEnviados)
      .where(sql`lower(${correosEnviados.destinatario}) = lower(${cliente.email})`)
      .orderBy(desc(correosEnviados.enviadoEn))
      .limit(50),
  ]);
  return { cliente, historial, correos };
}

export async function ultimosCorreos(db: Db, limite = 100) {
  return db
    .select({
      id: correosEnviados.id,
      tipo: correosEnviados.tipo,
      destinatario: correosEnviados.destinatario,
      asunto: correosEnviados.asunto,
      cuerpo: correosEnviados.cuerpo,
      simulado: correosEnviados.simulado,
      error: correosEnviados.error,
      enviadoEn: correosEnviados.enviadoEn,
      cita: reservas.codigo,
    })
    .from(correosEnviados)
    .leftJoin(reservas, eq(reservas.id, correosEnviados.reservaId))
    .orderBy(desc(correosEnviados.enviadoEn), desc(correosEnviados.id))
    .limit(limite);
}

export type Resumen = {
  citas: number;
  atendidas: number;
  ausencias: number;
  canceladas: number;
  ingresosCent: number;
  previstoCent: number;
  clientesNuevos: number;
  porServicio: { nombre: string; n: number }[];
  porBarbero: { nombre: string; n: number; ingresosCent: number }[];
};

/** Números de un periodo [desde, hasta). «Citas» no cuenta las canceladas. */
export async function resumen(db: Db, desde: Date, hasta: Date): Promise<Resumen> {
  const enPeriodo = and(gte(reservas.inicio, desde), lt(reservas.inicio, hasta));
  const [estados, nuevos, porServicio, porBarbero] = await Promise.all([
    db
      .select({ estado: reservas.estado, n: count(), cent: sum(reservas.precioCent).mapWith(Number) })
      .from(reservas)
      .where(enPeriodo)
      .groupBy(reservas.estado),
    db.$count(clientes, and(gte(clientes.creadoEn, desde), lt(clientes.creadoEn, hasta))),
    db
      .select({ nombre: servicios.nombre, n: count() })
      .from(reservas)
      .innerJoin(servicios, eq(servicios.id, reservas.servicioId))
      .where(and(enPeriodo, sql`${reservas.estado} <> 'cancelada'`))
      .groupBy(servicios.nombre)
      .orderBy(desc(count()), asc(servicios.nombre)),
    db
      .select({
        nombre: barberos.nombre,
        n: count(),
        ingresosCent: sql<number>`coalesce(sum(${reservas.precioCent}) filter (where ${reservas.estado} = 'completada'), 0)::int`,
      })
      .from(reservas)
      .innerJoin(barberos, eq(barberos.id, reservas.barberoId))
      .where(and(enPeriodo, sql`${reservas.estado} <> 'cancelada'`))
      .groupBy(barberos.nombre, barberos.orden)
      .orderBy(asc(barberos.orden)),
  ]);
  const de = (e: string) => estados.find((x) => x.estado === e);
  return {
    citas: estados.filter((x) => x.estado !== "cancelada").reduce((a, x) => a + x.n, 0),
    atendidas: de("completada")?.n ?? 0,
    ausencias: de("ausencia")?.n ?? 0,
    canceladas: de("cancelada")?.n ?? 0,
    ingresosCent: de("completada")?.cent ?? 0,
    previstoCent: (de("confirmada")?.cent ?? 0) + (de("pendiente")?.cent ?? 0),
    clientesNuevos: nuevos,
    porServicio,
    porBarbero,
  };
}
