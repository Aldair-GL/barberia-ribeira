import type { Db } from "../../src/server/db/connect";
import { guardarAdmin } from "../../src/server/admin/cuentas";

/** Si ADMIN_EMAIL y ADMIN_PASSWORD están puestas, crea la cuenta del panel al sembrar. */
export async function adminDesdeEntorno(db: Db) {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: contrasena, ADMIN_NOMBRE: nombre } = process.env;
  if (!email || !contrasena) return;
  await guardarAdmin(db, { email, contrasena, nombre: nombre || "Admin" });
  console.log(`Cuenta del panel lista: ${email}`);
}
