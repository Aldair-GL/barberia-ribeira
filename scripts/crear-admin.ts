import { connect } from "../src/server/db/connect";
import { guardarAdmin } from "../src/server/admin/cuentas";

// Crea (o actualiza) la cuenta del panel con ADMIN_EMAIL, ADMIN_NOMBRE y ADMIN_PASSWORD.
// Las variables van en .env.local o en la terminal; la contraseña no se escribe en ningún archivo del repo.
async function main() {
  const email = process.env.ADMIN_EMAIL;
  const contrasena = process.env.ADMIN_PASSWORD;
  if (!email || !contrasena) {
    console.error("Faltan ADMIN_EMAIL y ADMIN_PASSWORD (en .env.local o en la terminal).");
    process.exit(1);
  }
  const { db, close } = await connect();
  const r = await guardarAdmin(db, { email, nombre: process.env.ADMIN_NOMBRE ?? "Admin", contrasena });
  console.log(r === "creado" ? `Admin ${email} creado.` : `Contraseña de ${email} cambiada; sus sesiones se han cerrado.`);
  await close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
