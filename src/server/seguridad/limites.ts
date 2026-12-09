import "server-only";
import { createHash } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { ErrorDeDominio } from "../errores";
import type { Db } from "../db/connect";
import { limitesPeticiones } from "../db/schema";

// Límite de peticiones por IP con ventana fija, guardado en Postgres (sin Redis: coste cero).
// La IP nunca se guarda en claro: hash con sal, y la sal va en una variable de entorno.

function sal(): string {
  const s = process.env.IP_HASH_SALT;
  if (s) return s;
  if (process.env.VERCEL) throw new Error("Falta IP_HASH_SALT en las variables de entorno.");
  return "sal-solo-para-desarrollo-local";
}

export function hashIp(ip: string): string {
  return createHash("sha256").update(`${sal()}:${ip}`).digest("base64url").slice(0, 32);
}

/** Cuenta una petición y lanza 429 si se pasa de `maximo` dentro de la ventana. */
export async function limitar(
  db: Db,
  clave: string,
  maximo: number,
  ventanaSeg: number,
  ahora = new Date(),
): Promise<void> {
  const ms = ventanaSeg * 1000;
  const ventana = new Date(Math.floor(ahora.getTime() / ms) * ms);
  const [fila] = await db
    .insert(limitesPeticiones)
    .values({ clave, ventana, contador: 1 })
    .onConflictDoUpdate({
      target: [limitesPeticiones.clave, limitesPeticiones.ventana],
      set: { contador: sql`${limitesPeticiones.contador} + 1` },
    })
    .returning({ contador: limitesPeticiones.contador });

  if (fila && fila.contador > maximo) {
    throw new ErrorDeDominio("demasiadas", "Demasiados intentos seguidos. Espera unos minutos y vuelve a probar.");
  }
}

/** Borra contadores viejos. Lo llama el cron diario. */
export async function limpiarLimites(db: Db, ahora = new Date()) {
  await db.delete(limitesPeticiones).where(lt(limitesPeticiones.ventana, new Date(ahora.getTime() - 86400000)));
}
