// Esquema de la base de datos. Los nombres van en snake_case en Postgres (casing de Drizzle).
//
// site.config.ts es el punto de partida: el seed copia de ahí servicios, equipo y horarios.
// A partir de entonces la base de datos manda, y el panel puede cambiarlos sin tocar código.
//
// Lo que Drizzle no sabe expresar (la restricción EXCLUDE contra citas solapadas)
// está escrito a mano en drizzle/0001_sin_solapes.sql.
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  pgView,
  primaryKey,
  serial,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const instante = () => timestamp({ withTimezone: true, mode: "date" });
const creadoEn = () => instante().notNull().defaultNow();

export const servicios = pgTable(
  "servicios",
  {
    id: serial().primaryKey(),
    slug: text().notNull().unique(),
    nombre: text().notNull(),
    descripcion: text().notNull(),
    duracionMin: smallint().notNull(),
    precioCent: integer().notNull(),
    activo: boolean().notNull().default(true),
    orden: smallint().notNull().default(0),
  },
  (t) => [
    // múltiplos de 5 para que encajen en la rejilla de huecos
    check("servicios_duracion_ck", sql`${t.duracionMin} between 5 and 480 and ${t.duracionMin} % 5 = 0`),
    check("servicios_precio_ck", sql`${t.precioCent} >= 0`),
  ],
);

export const barberos = pgTable("barberos", {
  id: serial().primaryKey(),
  slug: text().notNull().unique(),
  nombre: text().notNull(),
  rol: text().notNull(),
  bio: text().notNull(),
  foto: text().notNull(),
  fotoAlt: text().notNull().default(""),
  activo: boolean().notNull().default(true),
  orden: smallint().notNull().default(0),
});

export const barberoServicio = pgTable(
  "barbero_servicio",
  {
    barberoId: integer()
      .notNull()
      .references(() => barberos.id, { onDelete: "cascade" }),
    servicioId: integer()
      .notNull()
      .references(() => servicios.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.barberoId, t.servicioId] }), index().on(t.servicioId)],
);

// Horario semanal de cada barbero. Varias franjas el mismo día = descansos entre ellas.
// Las horas son de reloj local (zona del negocio), no instantes.
export const horarios = pgTable(
  "horarios",
  {
    id: serial().primaryKey(),
    barberoId: integer()
      .notNull()
      .references(() => barberos.id, { onDelete: "cascade" }),
    diaSemana: smallint().notNull(), // 0 = domingo … 6 = sábado
    inicio: time().notNull(),
    fin: time().notNull(),
  },
  (t) => [
    check("horarios_dia_ck", sql`${t.diaSemana} between 0 and 6`),
    check("horarios_franja_ck", sql`${t.inicio} < ${t.fin}`),
    index().on(t.barberoId, t.diaSemana),
  ],
);

// Festivos y bloqueos. Sin barbero = afecta a todo el local.
export const excepciones = pgTable(
  "excepciones",
  {
    id: serial().primaryKey(),
    barberoId: integer().references(() => barberos.id, { onDelete: "cascade" }),
    tipo: text({ enum: ["festivo", "bloqueo"] }).notNull(),
    inicio: instante().notNull(),
    fin: instante().notNull(),
    motivo: text().notNull().default(""),
    creadoEn: creadoEn(),
  },
  (t) => [
    check("excepciones_tipo_ck", sql`${t.tipo} in ('festivo', 'bloqueo')`),
    check("excepciones_rango_ck", sql`${t.inicio} < ${t.fin}`),
    index().on(t.fin, t.inicio),
  ],
);

export const clientes = pgTable(
  "clientes",
  {
    id: serial().primaryKey(),
    nombre: text().notNull(),
    email: text().notNull(),
    telefono: text(),
    // código corto que el cliente usa para ver sus sellos de fidelidad
    codigo: text().notNull().unique(),
    consentimientoEn: instante().notNull(),
    creadoEn: creadoEn(),
  },
  (t) => [uniqueIndex("clientes_email_uq").on(sql`lower(${t.email})`)],
);

export const estadosReserva = pgTable("estados_reserva", {
  codigo: text().primaryKey(),
  nombre: text().notNull(),
  // si ocupa la agenda (todas menos cancelada)
  ocupa: boolean().notNull(),
  orden: smallint().notNull(),
});

export const ESTADOS = ["pendiente", "confirmada", "completada", "ausencia", "cancelada"] as const;
export type EstadoReserva = (typeof ESTADOS)[number];

export const reservas = pgTable(
  "reservas",
  {
    id: serial().primaryKey(),
    codigo: text().notNull().unique(),
    clienteId: integer()
      .notNull()
      .references(() => clientes.id, { onDelete: "restrict" }),
    barberoId: integer()
      .notNull()
      .references(() => barberos.id, { onDelete: "restrict" }),
    servicioId: integer()
      .notNull()
      .references(() => servicios.id, { onDelete: "restrict" }),
    inicio: instante().notNull(),
    fin: instante().notNull(),
    estado: text()
      .$type<EstadoReserva>()
      .notNull()
      .default("pendiente")
      .references(() => estadosReserva.codigo),
    // precio en el momento de reservar: si luego sube, la cita guarda el suyo
    precioCent: integer().notNull(),
    origen: text({ enum: ["web", "panel"] }).notNull().default("web"),
    creadaEn: creadoEn(),
    actualizadaEn: creadoEn(),
    canceladaEn: instante(),
  },
  (t) => [
    check("reservas_rango_ck", sql`${t.inicio} < ${t.fin}`),
    check("reservas_origen_ck", sql`${t.origen} in ('web', 'panel')`),
    check("reservas_cancelada_ck", sql`(${t.estado} = 'cancelada') = (${t.canceladaEn} is not null)`),
    index().on(t.barberoId, t.inicio),
    index().on(t.inicio),
    index().on(t.clienteId),
  ],
);

// Enlace privado para cancelar o cambiar la cita. Solo se guarda el hash (SHA-256) del token;
// el token en claro viaja una vez, en la confirmación, y no se puede recuperar.
export const tokensReserva = pgTable(
  "tokens_reserva",
  {
    id: serial().primaryKey(),
    reservaId: integer()
      .notNull()
      .references(() => reservas.id, { onDelete: "cascade" }),
    hash: text().notNull().unique(),
    caducaEn: instante().notNull(),
    usadoEn: instante(),
    creadoEn: creadoEn(),
  },
  (t) => [index().on(t.reservaId)],
);

export const recordatorios = pgTable(
  "recordatorios",
  {
    id: serial().primaryKey(),
    reservaId: integer()
      .notNull()
      .unique()
      .references(() => reservas.id, { onDelete: "cascade" }),
    programadoPara: instante().notNull(),
    estado: text({ enum: ["pendiente", "enviado", "fallido", "anulado"] })
      .notNull()
      .default("pendiente"),
    intentos: smallint().notNull().default(0),
    enviadoEn: instante(),
  },
  (t) => [
    check("recordatorios_estado_ck", sql`${t.estado} in ('pendiente', 'enviado', 'fallido', 'anulado')`),
    index().on(t.estado, t.programadoPara),
  ],
);

// Registro de todos los correos, enviados de verdad o simulados (sin clave de Resend).
export const correosEnviados = pgTable(
  "correos_enviados",
  {
    id: serial().primaryKey(),
    reservaId: integer().references(() => reservas.id, { onDelete: "set null" }),
    destinatario: text().notNull(),
    asunto: text().notNull(),
    tipo: text({ enum: ["confirmacion", "recordatorio", "cancelacion", "cambio"] }).notNull(),
    cuerpo: text().notNull(),
    simulado: boolean().notNull(),
    error: text(),
    enviadoEn: creadoEn(),
  },
  (t) => [
    check("correos_tipo_ck", sql`${t.tipo} in ('confirmacion', 'recordatorio', 'cancelacion', 'cambio')`),
    index().on(t.enviadoEn),
    index().on(t.reservaId),
  ],
);

// Un sello por cita completada (unique en reserva_id: no se puede sellar dos veces).
export const sellosFidelidad = pgTable(
  "sellos_fidelidad",
  {
    id: serial().primaryKey(),
    clienteId: integer()
      .notNull()
      .references(() => clientes.id, { onDelete: "cascade" }),
    reservaId: integer()
      .notNull()
      .unique()
      .references(() => reservas.id, { onDelete: "cascade" }),
    creadoEn: creadoEn(),
  },
  (t) => [index().on(t.clienteId)],
);

// Cada vez que alguien gasta un premio (p. ej. el noveno corte gratis). Sellos libres =
// sellos − canjes × sellos por premio; así no hace falta borrar ni marcar sellos.
export const canjesFidelidad = pgTable(
  "canjes_fidelidad",
  {
    id: serial().primaryKey(),
    clienteId: integer()
      .notNull()
      .references(() => clientes.id, { onDelete: "cascade" }),
    sellosUsados: smallint().notNull(),
    creadoEn: creadoEn(),
  },
  (t) => [check("canjes_sellos_ck", sql`${t.sellosUsados} > 0`), index().on(t.clienteId)],
);

export const admins = pgTable(
  "admins",
  {
    id: serial().primaryKey(),
    email: text().notNull(),
    nombre: text().notNull(),
    hashContrasena: text().notNull(), // Argon2id
    creadoEn: creadoEn(),
  },
  (t) => [uniqueIndex("admins_email_uq").on(sql`lower(${t.email})`)],
);

export const sesionesAdmin = pgTable(
  "sesiones_admin",
  {
    // hash del token de la cookie, nunca el token
    hash: text().primaryKey(),
    adminId: integer()
      .notNull()
      .references(() => admins.id, { onDelete: "cascade" }),
    caducaEn: instante().notNull(),
    creadaEn: creadoEn(),
  },
  (t) => [index().on(t.adminId), index().on(t.caducaEn)],
);

// Contador por ventana de tiempo. La clave lleva la IP como hash con sal, nunca en claro.
export const limitesPeticiones = pgTable(
  "limites_peticiones",
  {
    clave: text().notNull(),
    ventana: instante().notNull(),
    contador: integer().notNull().default(1),
  },
  (t) => [primaryKey({ columns: [t.clave, t.ventana] }), index().on(t.ventana)],
);

// ---------- vistas del asistente (creadas a mano en drizzle/0004) ----------
// Solo columnas sin datos personales; el rol ribeira_asistente no puede leer nada más.

export const vServicios = pgView("asistente_servicios", {
  id: integer().notNull(),
  slug: text().notNull(),
  nombre: text().notNull(),
  descripcion: text().notNull(),
  duracionMin: smallint().notNull(),
  precioCent: integer().notNull(),
  orden: smallint().notNull(),
}).existing();

export const vBarberos = pgView("asistente_barberos", {
  id: integer().notNull(),
  slug: text().notNull(),
  nombre: text().notNull(),
  rol: text().notNull(),
  bio: text().notNull(),
  orden: smallint().notNull(),
}).existing();

export const vBarberoServicio = pgView("asistente_barbero_servicio", {
  barberoId: integer().notNull(),
  servicioId: integer().notNull(),
}).existing();

export const vHorarios = pgView("asistente_horarios", {
  barberoId: integer().notNull(),
  diaSemana: smallint().notNull(),
  inicio: time().notNull(),
  fin: time().notNull(),
}).existing();

export const vCierres = pgView("asistente_cierres", {
  barberoId: integer(),
  tipo: text().notNull(),
  inicio: instante().notNull(),
  fin: instante().notNull(),
}).existing();

export const vOcupacion = pgView("asistente_ocupacion", {
  barberoId: integer().notNull(),
  inicio: instante().notNull(),
  fin: instante().notNull(),
}).existing();
