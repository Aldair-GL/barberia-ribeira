// Borra la base local de PGlite y la vuelve a crear con los datos de ejemplo.
// Solo toca .data/: si DATABASE_URL apunta a otra base, no hace nada.
import { mkdirSync, rmSync } from "node:fs";
import { connect, resolveDatabaseUrl } from "../src/server/db/connect";
import { migrateDb } from "./lib/migrate-db";
import { adminDesdeEntorno } from "./lib/admin-entorno";
import { seedDb } from "./lib/seed-db";

async function main() {
  const url = resolveDatabaseUrl();
  if (!url.startsWith("pglite:")) {
    console.error("db:reset solo funciona con la base local (DATABASE_URL vacía).");
    process.exit(1);
  }
  const dir = url.slice("pglite:".length);
  if (dir !== "memory") {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
  }

  const { db, close, kind } = await connect(url);
  await migrateDb(db, kind);
  await seedDb(db);
  await adminDesdeEntorno(db);
  await close();
  console.log("Base local recreada.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
