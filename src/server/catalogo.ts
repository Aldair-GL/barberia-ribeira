import "server-only";
import { asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "./db";
import { barberoServicio, barberos, servicios } from "./db/schema";

// Servicios y equipo cambian poco (solo desde el panel), así que van en caché.
// El panel llama a updateTag(TAG_CATALOGO) después de cada cambio.
export const TAG_CATALOGO = "catalogo";

export type ServicioPublico = {
  id: number;
  slug: string;
  nombre: string;
  descripcion: string;
  duracionMin: number;
  precioCent: number;
};

export type BarberoPublico = {
  id: number;
  slug: string;
  nombre: string;
  rol: string;
  bio: string;
  foto: string;
  fotoAlt: string;
  servicios: string[]; // slugs
};

export async function obtenerServicios(): Promise<ServicioPublico[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAG_CATALOGO);

  const db = await getDb();
  return db
    .select({
      id: servicios.id,
      slug: servicios.slug,
      nombre: servicios.nombre,
      descripcion: servicios.descripcion,
      duracionMin: servicios.duracionMin,
      precioCent: servicios.precioCent,
    })
    .from(servicios)
    .where(eq(servicios.activo, true))
    .orderBy(asc(servicios.orden), asc(servicios.id));
}

export async function obtenerEquipo(): Promise<BarberoPublico[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(TAG_CATALOGO);

  const db = await getDb();
  const [equipo, relaciones] = await Promise.all([
    db
      .select({
        id: barberos.id,
        slug: barberos.slug,
        nombre: barberos.nombre,
        rol: barberos.rol,
        bio: barberos.bio,
        foto: barberos.foto,
        fotoAlt: barberos.fotoAlt,
      })
      .from(barberos)
      .where(eq(barberos.activo, true))
      .orderBy(asc(barberos.orden), asc(barberos.id)),
    db
      .select({ barberoId: barberoServicio.barberoId, slug: servicios.slug })
      .from(barberoServicio)
      .innerJoin(servicios, eq(servicios.id, barberoServicio.servicioId))
      .where(eq(servicios.activo, true)),
  ]);

  return equipo.map((b) => ({
    ...b,
    servicios: relaciones.filter((r) => r.barberoId === b.id).map((r) => r.slug),
  }));
}
