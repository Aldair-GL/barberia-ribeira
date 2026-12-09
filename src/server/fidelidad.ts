import { eq, sql } from "drizzle-orm";
import siteConfig from "@config";
import type { Db } from "./db/connect";
import { canjesFidelidad, clientes, sellosFidelidad } from "./db/schema";
import { ErrorDeDominio } from "./errores";
import { limitar } from "./seguridad/limites";

// Tarjeta de sellos: uno por cita atendida. Con `sellosParaPremio` se gana el premio
// del config; al canjearlo se apunta cuántos sellos se gastaron.

export type Tarjeta = {
  /** sellos sin gastar (pueden pasar de los de un premio si no se ha canjeado) */
  libres: number;
  porPremio: number;
  premiosListos: number;
  /** cuántas casillas marcadas enseñar en la tarjeta (0…porPremio) */
  enTarjeta: number;
  premio: string;
  totalSellos: number;
};

const { fidelidad } = siteConfig;

export function calcularTarjeta(totalSellos: number, usados: number, porPremio = fidelidad.sellosParaPremio): Tarjeta {
  const libres = Math.max(0, totalSellos - usados);
  const premiosListos = Math.floor(libres / porPremio);
  return {
    libres,
    porPremio,
    premiosListos,
    enTarjeta: premiosListos > 0 ? porPremio : libres,
    premio: fidelidad.premio,
    totalSellos,
  };
}

export async function tarjetaDe(db: Db, clienteId: number): Promise<Tarjeta> {
  const [s, c] = await Promise.all([
    db.$count(sellosFidelidad, eq(sellosFidelidad.clienteId, clienteId)),
    db
      .select({ usados: sql<number>`coalesce(sum(${canjesFidelidad.sellosUsados}), 0)::int` })
      .from(canjesFidelidad)
      .where(eq(canjesFidelidad.clienteId, clienteId)),
  ]);
  return calcularTarjeta(s, c[0]?.usados ?? 0);
}

export const pareceCodigoCliente = (c: string) => /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/.test(c);

/**
 * Consulta pública con el código de cliente. Solo devuelve el nombre de pila y los sellos:
 * nada de correo ni teléfono. El límite por IP hace inútil probar códigos al azar.
 */
export async function consultarTarjeta(db: Db, codigo: string, ipHash: string, ahora = new Date()) {
  if (!fidelidad.activa) throw new ErrorDeDominio("no_encontrado", "La tarjeta de sellos no está disponible.");
  await limitar(db, `sellos:${ipHash}`, 20, 600, ahora);
  const limpio = codigo.trim().toUpperCase().replace(/[\s-]/g, "");
  const noEsta = new ErrorDeDominio("no_encontrado", "No encontramos ese código. Revisa el correo de tu cita.");
  if (!pareceCodigoCliente(limpio)) throw noEsta;
  const [c] = await db.select({ id: clientes.id, nombre: clientes.nombre }).from(clientes).where(eq(clientes.codigo, limpio));
  if (!c) throw noEsta;
  return { nombre: c.nombre.split(/\s+/)[0]!, tarjeta: await tarjetaDe(db, c.id) };
}

/** Gasta un premio. La fila del cliente se bloquea: dos clics seguidos no canjean dos veces. */
export async function canjearPremio(db: Db, clienteCodigo: string, ahora = new Date()) {
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    const [c] = await t.select({ id: clientes.id }).from(clientes).where(eq(clientes.codigo, clienteCodigo)).for("update");
    if (!c) throw new ErrorDeDominio("no_encontrado", "Ese cliente no existe.");
    const antes = await tarjetaDe(t, c.id);
    if (antes.premiosListos < 1) throw new ErrorDeDominio("no_permitido", "Todavía no tiene un premio para canjear.");
    await t.insert(canjesFidelidad).values({ clienteId: c.id, sellosUsados: antes.porPremio, creadoEn: ahora });
    return tarjetaDe(t, c.id);
  });
}
