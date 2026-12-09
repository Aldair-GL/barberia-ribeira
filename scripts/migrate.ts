import { mkdirSync } from "node:fs";
import { connect, resolveDatabaseUrl } from "../src/server/db/connect";
import { migrateDb } from "./lib/migrate-db";

async function main() {
  const url = resolveDatabaseUrl();
  if (url.startsWith("pglite:") && url !== "pglite:memory") {
    mkdirSync(url.slice("pglite:".length), { recursive: true });
  }

  const { db, close, kind } = await connect(url);
  await migrateDb(db, kind);
  console.log(`Migraciones aplicadas (${kind}).`);
  await close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
