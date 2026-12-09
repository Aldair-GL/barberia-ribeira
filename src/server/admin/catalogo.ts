import { and, asc, eq, gt, inArray, lt } from "drizzle-orm";
import { z } from "zod";
import { aMinutos, diaSemana, fechaLocal, horaLocal, instanteLocal, sumarDias } from "@/lib/fechas";
import type { Db } from "../db/connect";
import { barberoServicio, barberos, excepciones, horarios, reservas, servicios } from "../db/schema";
import { reglas } from "../disponibilidad";
import { ErrorDeDominio } from "../errores";

// Lo que se edita desde el panel: servicios, equipo, horarios y cierres.
// Nada se borra si tiene citas: se desactiva, para no perder el historial.

const texto = (max: number) => z.string().trim().max(max);
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora no válida");

export function slugDe(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

// ---------- servicios ----------

export const servicioSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  nombre: texto(60).min(2, "Ponle nombre"),
  descripcion: texto(300),
  duracionMin: z.coerce
    .number()
    .int()
    .min(5, "Mínimo 5 minutos")
    .max(480)
    .refine((n) => n % 5 === 0, "Tiene que ser múltiplo de 5"),
  // en el formulario se escribe en euros, con coma o punto
  precio: z
    .string()
    .trim()
    .regex(/^\d{1,4}([.,]\d{1,2})?$/, "Precio no válido")
    .transform((p) => Math.round(Number(p.replace(",", ".")) * 100)),
  orden: z.coerce.number().int().min(0).max(999).default(0),
  activo: z.boolean(),
});

export async function guardarServicio(db: Db, datos: z.input<typeof servicioSchema>) {
  const s = servicioSchema.parse(datos);
  const valores = {
    nombre: s.nombre,
    descripcion: s.descripcion,
    duracionMin: s.duracionMin,
    precioCent: s.precio,
    orden: s.orden,
    activo: s.activo,
  };
  if (s.id) {
    const [f] = await db.update(servicios).set(valores).where(eq(servicios.id, s.id)).returning({ id: servicios.id });
    if (!f) throw new ErrorDeDominio("no_encontrado", "Ese servicio no existe.");
    return f.id;
  }
  const [f] = await db
    .insert(servicios)
    .values({ ...valores, slug: await slugLibre(db, "servicios", slugDe(s.nombre)) })
    .returning({ id: servicios.id });
  return f!.id;
}

// ---------- equipo ----------

export const barberoSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  nombre: texto(40).min(2, "Ponle nombre"),
  rol: texto(40),
  bio: texto(400),
  orden: z.coerce.number().int().min(0).max(999).default(0),
  activo: z.boolean(),
  servicios: z.array(z.coerce.number().int().positive()).max(100),
});

export async function guardarBarbero(db: Db, datos: z.input<typeof barberoSchema>) {
  const b = barberoSchema.parse(datos);
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const valores = { nombre: b.nombre, rol: b.rol, bio: b.bio, orden: b.orden, activo: b.activo };
    let id = b.id;
    if (id) {
      const [f] = await t.update(barberos).set(valores).where(eq(barberos.id, id)).returning({ id: barberos.id });
      if (!f) throw new ErrorDeDominio("no_encontrado", "Esa persona no existe.");
    } else {
      // sin foto: la web pone una lámina con su inicial hasta que se suba una a /public/equipo
      const [f] = await t
        .insert(barberos)
        .values({ ...valores, slug: await slugLibre(t, "barberos", slugDe(b.nombre)), foto: "", fotoAlt: "" })
        .returning({ id: barberos.id });
      id = f!.id;
    }
    await t.delete(barberoServicio).where(eq(barberoServicio.barberoId, id));
    if (b.servicios.length) {
      await t.insert(barberoServicio).values([...new Set(b.servicios)].map((servicioId) => ({ barberoId: id, servicioId })));
    }
    return id;
  });
}

async function slugLibre(db: Db, tabla: "servicios" | "barberos", base: string) {
  const t = tabla === "servicios" ? servicios : barberos;
  const raiz = base || tabla.slice(0, -1);
  for (let i = 1; ; i++) {
    const slug = i === 1 ? raiz : `${raiz}-${i}`;
    const [hay] = await db.select({ id: t.id }).from(t).where(eq(t.slug, slug));
    if (!hay) return slug;
  }
}

// ---------- horario semanal ----------

export type FranjaHoraria = { diaSemana: number; inicio: string; fin: string };

export const horarioSchema = z
  .array(z.object({ diaSemana: z.number().int().min(0).max(6), inicio: hora, fin: hora }))
  .max(28)
  .superRefine((franjas, ctx) => {
    for (const [i, f] of franjas.entries()) {
      if (f.inicio >= f.fin) ctx.addIssue({ code: "custom", path: [i], message: "La hora de fin va después de la de inicio" });
    }
    for (let d = 0; d < 7; d++) {
      const delDia = franjas.filter((f) => f.diaSemana === d).sort((a, b) => a.inicio.localeCompare(b.inicio));
      for (let i = 1; i < delDia.length; i++) {
        if (delDia[i]!.inicio < delDia[i - 1]!.fin) {
          ctx.addIssue({ code: "custom", path: [d], message: "Dos franjas del mismo día se pisan" });
        }
      }
    }
  });

/** Sustituye el horario semanal entero de un barbero. Las citas ya cogidas no se tocan. */
export async function guardarHorario(db: Db, barberoId: number, franjas: FranjaHoraria[]) {
  const lista = horarioSchema.parse(franjas);
  await db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    await t.delete(horarios).where(eq(horarios.barberoId, barberoId));
    if (lista.length) await t.insert(horarios).values(lista.map((f) => ({ ...f, barberoId })));
  });
}

export async function horarioDe(db: Db, barberoId: number): Promise<FranjaHoraria[]> {
  const filas = await db
    .select({ diaSemana: horarios.diaSemana, inicio: horarios.inicio, fin: horarios.fin })
    .from(horarios)
    .where(eq(horarios.barberoId, barberoId))
    .orderBy(asc(horarios.diaSemana), asc(horarios.inicio));
  return filas.map((f) => ({ diaSemana: f.diaSemana, inicio: f.inicio.slice(0, 5), fin: f.fin.slice(0, 5) }));
}

// ---------- cierres: festivos (todo el local) y bloqueos (una persona) ----------

export const cierreSchema = z
  .object({
    barberoId: z.coerce.number().int().positive().nullable(), // null = todo el local
    desde: z.iso.date("Fecha no válida"),
    hasta: z.iso.date("Fecha no válida"),
    horaDesde: hora.or(z.literal("")),
    horaHasta: hora.or(z.literal("")),
    motivo: texto(120),
  })
  .refine((c) => c.desde <= c.hasta, { path: ["hasta"], message: "La fecha final va después de la inicial" });

/**
 * Crea un cierre. Sin horas, cubre los días enteros. Devuelve cuántas citas activas caen dentro:
 * no se cancelan solas, el panel avisa para que alguien llame a esa gente.
 */
export async function crearCierre(db: Db, datos: z.input<typeof cierreSchema>) {
  const c = cierreSchema.parse(datos);
  const z_ = reglas.zonaHoraria;
  const inicio = instanteLocal(c.desde, c.horaDesde || "00:00", z_);
  const fin = c.horaHasta
    ? instanteLocal(c.hasta, c.horaHasta, z_)
    : instanteLocal(sumarDias(c.hasta, 1), "00:00", z_);
  if (inicio >= fin) throw new ErrorDeDominio("invalido", "El cierre termina antes de empezar.", { hasta: "Revisa las horas" });

  await db.insert(excepciones).values({
    barberoId: c.barberoId,
    tipo: c.barberoId ? "bloqueo" : "festivo",
    inicio,
    fin,
    motivo: c.motivo,
  });
  const afectadas = await db.$count(
    reservas,
    and(
      inArray(reservas.estado, ["pendiente", "confirmada"]),
      lt(reservas.inicio, fin),
      gt(reservas.fin, inicio),
      c.barberoId ? eq(reservas.barberoId, c.barberoId) : undefined,
    ),
  );
  return { afectadas };
}

export async function borrarCierre(db: Db, id: number) {
  await db.delete(excepciones).where(eq(excepciones.id, id));
}

export async function cierresDesde(db: Db, desde: Date) {
  return db
    .select({
      id: excepciones.id,
      tipo: excepciones.tipo,
      inicio: excepciones.inicio,
      fin: excepciones.fin,
      motivo: excepciones.motivo,
      barbero: barberos.nombre,
    })
    .from(excepciones)
    .leftJoin(barberos, eq(barberos.id, excepciones.barberoId))
    .where(gt(excepciones.fin, desde))
    .orderBy(asc(excepciones.inicio));
}

// ---------- lecturas para los formularios ----------

export async function serviciosTodos(db: Db) {
  return db.select().from(servicios).orderBy(asc(servicios.orden), asc(servicios.id));
}

export async function equipoTodo(db: Db) {
  const [lista, enlaces] = await Promise.all([
    db.select().from(barberos).orderBy(asc(barberos.orden), asc(barberos.id)),
    db.select().from(barberoServicio),
  ]);
  return lista.map((b) => ({ ...b, servicios: enlaces.filter((e) => e.barberoId === b.id).map((e) => e.servicioId) }));
}

/** Para avisar al guardar un horario: citas futuras que quedarían fuera de él. */
export async function citasFueraDeHorario(db: Db, barberoId: number, ahora = new Date()) {
  const franjas = await horarioDe(db, barberoId);
  const futuras = await db
    .select({ inicio: reservas.inicio, fin: reservas.fin })
    .from(reservas)
    .where(
      and(
        eq(reservas.barberoId, barberoId),
        gt(reservas.inicio, ahora),
        inArray(reservas.estado, ["pendiente", "confirmada"]),
      ),
    );
  const z_ = reglas.zonaHoraria;
  return futuras.filter((c) => {
    const dia = diaSemana(fechaLocal(c.inicio, z_));
    const ini = aMinutos(horaLocal(c.inicio, z_));
    const fin = ini + Math.round((c.fin.getTime() - c.inicio.getTime()) / 60000);
    return !franjas.some((f) => f.diaSemana === dia && aMinutos(f.inicio) <= ini && fin <= aMinutos(f.fin));
  }).length;
}
