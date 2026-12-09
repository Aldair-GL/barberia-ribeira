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
