// Conexión a Postgres. Dos modos:
//  - DATABASE_URL=postgres://...  → Neon (o cualquier Postgres) por WebSocket, con transacciones.
//  - sin DATABASE_URL o "pglite:" → PGlite, un Postgres embebido en ./.data para trabajar en local
//    sin instalar nada. En Vercel no se permite: allí siempre tiene que haber DATABASE_URL.
//
// Este archivo no lleva "server-only" porque lo usan también los scripts (migrar, seed).
import { Pool } from "@neondatabase/serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

type Connection = { db: Db; close: () => Promise<void>; kind: "neon" | "pglite" };

const LOCAL_DIR = "./.data/pglite";

export function resolveDatabaseUrl(url = process.env.DATABASE_URL): string {
  if (url && !url.startsWith("pglite:")) return url;
  // `next build` en local también corre con NODE_ENV=production, así que miro VERCEL y no NODE_ENV
  if (process.env.VERCEL) {
    throw new Error("Falta DATABASE_URL. En el despliegue no se usa la base de datos local.");
  }
  return url ?? `pglite:${LOCAL_DIR}`;
}

export async function connect(url = resolveDatabaseUrl()): Promise<Connection> {
  if (url.startsWith("pglite:")) {
    const [{ PGlite }, { btree_gist }, { drizzle }] = await Promise.all([
      import("@electric-sql/pglite"),
      import("@electric-sql/pglite/contrib/btree_gist"),
      import("drizzle-orm/pglite"),
    ]);
    const dir = url.slice("pglite:".length);
    const client = new PGlite(dir === "memory" ? "memory://" : dir, { extensions: { btree_gist } });
    return {
      db: drizzle(client, { schema, casing: "snake_case" }) as unknown as Db,
      close: () => client.close(),
      kind: "pglite",
    };
  }

  const pool = new Pool({ connectionString: url });
  // Si una conexión que estaba parada se cae (Neon duerme la base, se corta la red…), el Pool
  // emite "error". Sin nadie escuchando, Node lo trata como excepción no capturada y tumba
  // el proceso. Basta con apuntarlo: la siguiente consulta abre otra conexión.
  pool.on("error", (err: Error) => {
    console.error("[db] conexión caída:", err.message);
  });
  return {
    db: drizzleNeon(pool, { schema, casing: "snake_case" }) as unknown as Db,
    close: () => pool.end(),
    kind: "neon",
  };
}
