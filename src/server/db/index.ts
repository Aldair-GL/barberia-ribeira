import "server-only";
import { io } from "next/cache";
import { connect, type Db } from "./connect";

// Una sola conexión por proceso. En desarrollo el recargado en caliente
// reevalúa el módulo, así que la guardo en globalThis.
const globalForDb = globalThis as unknown as { __db?: Promise<Db> };

export async function getDb(): Promise<Db> {
  // Avisa a Next de que viene E/S: fuera de "use cache" esto saca la consulta
  // del prerender (los drivers leen la hora por dentro y Next lo detecta).
  await io();
  globalForDb.__db ??= connect().then((c) => c.db);
  return globalForDb.__db;
}

export type { Db };

const globalAsistente = globalThis as unknown as { __dbAsistente?: Promise<Db> };

/**
 * Conexión del asistente con IA. Con DATABASE_URL_ASISTENTE entra a Postgres como el rol
 * ribeira_asistente (con LOGIN y contraseña propia): desde esa sesión no hay forma de
 * salir del rol. Sin ella usa la conexión normal y cambia de rol dentro de cada
 * transacción, que vale como segunda barrera porque el modelo nunca escribe SQL.
 */
export async function getDbAsistente(): Promise<Db> {
  const url = process.env.DATABASE_URL_ASISTENTE;
  if (!url) return getDb();
  await io();
  globalAsistente.__dbAsistente ??= connect(url).then((c) => c.db);
  return globalAsistente.__dbAsistente;
}
