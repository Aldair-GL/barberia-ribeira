import { and, asc, eq, gt, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import siteConfig from "@config";
import { huecosDeDias, type BarberoHorario, type Franja } from "@/lib/disponibilidad";
import { fechaLocal, instanteLocal, sumarDias } from "@/lib/fechas";
import { precio } from "@/lib/formato";
import { agruparHorario } from "@/lib/horario";
import type { Db } from "../db/connect";
import { vBarberoServicio, vBarberos, vCierres, vHorarios, vOcupacion, vServicios } from "../db/schema";
import { reglas } from "../disponibilidad";

// Las herramientas del asistente. El modelo no escribe SQL: solo elige una de estas
// herramientas y unos argumentos que pasan por Zod. Las consultas son fijas y van por
// soloLectura(): una transacción READ ONLY con el rol ribeira_asistente, que solo puede
// ver las vistas asistente_*. Si una consulta tuviera un fallo, Postgres no le dejaría
// escribir ni leer clientes. Lo que devuelven va al proveedor de IA: sin datos personales.

export async function soloLectura<T>(db: Db, fn: (tx: Db) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`set transaction read only`);
    await tx.execute(sql`set local role ribeira_asistente`);
    await tx.execute(sql`set local statement_timeout = '5s'`);
    return fn(tx as unknown as Db);
  });
}

const FORMATO_DIA = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** "miércoles, 9 de diciembre (hoy)": así lo entiende el cliente y también el modelo */
function diaHumano(fecha: string, hoy: string): string {
  const texto = FORMATO_DIA.format(new Date(`${fecha}T12:00:00Z`));
  const extra = fecha === hoy ? " (hoy)" : fecha === sumarDias(hoy, 1) ? " (mañana)" : "";
  return `${texto}${extra}`;
}

const slug = z.string().trim().toLowerCase().regex(/^[a-z0-9-]{1,60}$/);

export const herramientas = {
  ver_servicios: {
    descripcion: "Lista de servicios con precio, duración, descripción y quién los hace.",
    argumentos: z.object({}),
  },
  ver_equipo: {
    descripcion: "El equipo: nombre, papel, una breve presentación y qué servicios hace cada uno.",
    argumentos: z.object({}),
  },
  ver_horario: {
    descripcion: "Horario semanal del local y los días que va a cerrar en el próximo mes.",
    argumentos: z.object({}),
  },
  buscar_huecos: {
    descripcion:
      "Horas libres para un servicio. Sin fecha busca a partir de hoy. Sin barbero, con cualquiera del equipo.",
    argumentos: z.object({
      servicio: slug.describe("slug del servicio, tal como sale en ver_servicios"),
      barbero: slug.optional().describe("slug del barbero, si el cliente quiere a alguien en concreto"),
      fecha: z.iso.date().optional().describe("primer día a mirar, AAAA-MM-DD"),
      dias: z.number().int().min(1).max(7).default(3).describe("cuántos días mirar, de 1 a 7"),
    }),
  },
} as const;

export type NombreHerramienta = keyof typeof herramientas;

/** Valida los argumentos con Zod y ejecuta. Un error se devuelve como texto para el modelo. */
export async function ejecutarHerramienta(db: Db, nombre: string, args: unknown, ahora = new Date()): Promise<string> {
  if (!(nombre in herramientas)) return `Error: no existe la herramienta ${nombre}.`;
  const h = herramientas[nombre as NombreHerramienta];
  const r = h.argumentos.safeParse(args ?? {});
  if (!r.success) return `Error en los argumentos: ${r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`;
  return soloLectura(db, async (tx) => {
    switch (nombre as NombreHerramienta) {
      case "ver_servicios":
        return verServicios(tx);
      case "ver_equipo":
        return verEquipo(tx);
      case "ver_horario":
        return verHorario(tx, ahora);
      case "buscar_huecos":
        return buscarHuecos(tx, r.data as z.infer<typeof herramientas.buscar_huecos.argumentos>, ahora);
    }
  });
}

async function quienHaceQue(tx: Db) {
  const [srv, bar, rel] = await Promise.all([
    tx.select().from(vServicios).orderBy(asc(vServicios.orden), asc(vServicios.id)),
    tx.select().from(vBarberos).orderBy(asc(vBarberos.orden), asc(vBarberos.id)),
    tx.select().from(vBarberoServicio),
  ]);
  return { srv, bar, rel };
}

async function verServicios(tx: Db) {
  const { srv, bar, rel } = await quienHaceQue(tx);
  const nombres = (sid: number) =>
    bar.filter((b) => rel.some((r) => r.servicioId === sid && r.barberoId === b.id)).map((b) => b.nombre);
  return srv
    .map((s) => `- ${s.nombre} [${s.slug}]: ${precio(s.precioCent)}, ${s.duracionMin} min. ${s.descripcion} Lo hacen: ${nombres(s.id).join(", ") || "nadie ahora mismo"}.`)
    .join("\n");
}

async function verEquipo(tx: Db) {
  const { srv, bar, rel } = await quienHaceQue(tx);
  return bar
    .map((b) => {
      const hace = srv.filter((s) => rel.some((r) => r.barberoId === b.id && r.servicioId === s.id)).map((s) => s.nombre);
      return `- ${b.nombre} [${b.slug}], ${b.rol}. ${b.bio} Hace: ${hace.join(", ")}.`;
    })
    .join("\n");
}

async function verHorario(tx: Db, ahora: Date) {
  const filas = agruparHorario(siteConfig.horario).map((f) => `- ${f.dias}: ${f.cerrado ? "cerrado" : f.horas.join(" y ")}`);
  const hasta = new Date(ahora.getTime() + 31 * 86400000);
  const cierres = await tx
    .select()
    .from(vCierres)
    .where(and(isNull(vCierres.barberoId), lt(vCierres.inicio, hasta)))
    .orderBy(asc(vCierres.inicio));
  const z = reglas.zonaHoraria;
  const hoy = fechaLocal(ahora, z);
  const proximos = cierres.map((c) => {
    const a = fechaLocal(c.inicio, z);
    const b = fechaLocal(new Date(c.fin.getTime() - 1), z);
    return `- Cerrado ${a === b ? `el ${diaHumano(a, hoy)}` : `del ${diaHumano(a, hoy)} al ${diaHumano(b, hoy)}`}`;
  });
  return [
    "Horario habitual:",
    ...filas,
    proximos.length ? "Cierres en el próximo mes:" : "No hay cierres previstos en el próximo mes.",
    ...proximos,
  ].join("\n");
}

async function buscarHuecos(tx: Db, a: z.infer<typeof herramientas.buscar_huecos.argumentos>, ahora: Date) {
  const hoy = fechaLocal(ahora, reglas.zonaHoraria);
  const ultimo = sumarDias(hoy, reglas.diasVista);
  const desde = a.fecha && a.fecha > hoy ? a.fecha : hoy;
  if (desde > ultimo) return `Solo se puede reservar hasta el ${diaHumano(ultimo, hoy)}.`;

  const [servicio] = await tx.select().from(vServicios).where(eq(vServicios.slug, a.servicio));
  if (!servicio) return `No hay ningún servicio "${a.servicio}". Usa ver_servicios para ver los nombres.`;

  const equipo = await tx
    .select({ id: vBarberos.id, nombre: vBarberos.nombre })
    .from(vBarberos)
    .innerJoin(vBarberoServicio, eq(vBarberoServicio.barberoId, vBarberos.id))
    .where(and(eq(vBarberoServicio.servicioId, servicio.id), a.barbero ? eq(vBarberos.slug, a.barbero) : undefined))
    .orderBy(asc(vBarberos.orden));
  if (!equipo.length) return a.barbero ? `${a.barbero} no hace ${servicio.nombre}.` : `Ahora mismo nadie hace ${servicio.nombre}.`;

  const ids = equipo.map((b) => b.id);
  const ini = instanteLocal(desde, "00:00", reglas.zonaHoraria);
  const fin = instanteLocal(sumarDias(desde, a.dias), "00:00", reglas.zonaHoraria);
  const [hs, cierres, ocupadas] = await Promise.all([
    tx.select().from(vHorarios).where(inArray(vHorarios.barberoId, ids)),
    tx
      .select({ barberoId: vCierres.barberoId, inicio: vCierres.inicio, fin: vCierres.fin })
      .from(vCierres)
      .where(and(lt(vCierres.inicio, fin), gt(vCierres.fin, ini), or(isNull(vCierres.barberoId), inArray(vCierres.barberoId, ids)))),
    tx
      .select()
      .from(vOcupacion)
      .where(and(inArray(vOcupacion.barberoId, ids), lt(vOcupacion.inicio, fin), gt(vOcupacion.fin, ini))),
  ]);

  const barberos: BarberoHorario[] = equipo.map((b) => {
    const horario: Partial<Record<number, Franja[]>> = {};
    for (const h of hs) if (h.barberoId === b.id) (horario[h.diaSemana] ??= []).push({ inicio: h.inicio.slice(0, 5), fin: h.fin.slice(0, 5) });
    for (const f of Object.values(horario)) f!.sort((x, y) => x.inicio.localeCompare(y.inicio));
    return { id: b.id, horario };
  });
  const dias = huecosDeDias({ desde, dias: a.dias, duracionMin: servicio.duracionMin, ahora, reglas, barberos, excepciones: cierres, ocupadas });

  const lineas = [...dias].map(([fecha, huecos]) => {
    if (!huecos.length) return `- ${diaHumano(fecha, hoy)}: sin huecos`;
    const horas = huecos.map((h) => h.hora);
    const muestra = horas.length > 12 ? [...horas.slice(0, 12), `y ${horas.length - 12} más`] : horas;
    return `- ${diaHumano(fecha, hoy)}: ${muestra.join(", ")}`;
  });
  const con = a.barbero ? ` con ${equipo[0]!.nombre}` : "";
  return [`Huecos para ${servicio.nombre}${con} (${servicio.duracionMin} min, ${precio(servicio.precioCent)}):`, ...lineas, "Se reserva en /reservar."].join("\n");
}
