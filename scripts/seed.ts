import { connect } from "../src/server/db/connect";
import { adminDesdeEntorno } from "./lib/admin-entorno";
import { seedDb } from "./lib/seed-db";

async function main() {
  const { db, close } = await connect();
  const hecho = await seedDb(db);
  await adminDesdeEntorno(db);
  console.log(hecho ? "Datos de ejemplo cargados." : "La base ya tenía datos; no se ha tocado nada.");
  await close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
