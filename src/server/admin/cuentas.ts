import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/connect";
import { admins, sesionesAdmin } from "../db/schema";
import { hashContrasena } from "./contrasenas";

// Alta de cuentas del panel. Va aparte de sesiones.ts para que el script admin:crear
// pueda usarlo sin cargar nada que dependa de Next.

export const nuevoAdminSchema = z.object({
  email: z.email().max(120).transform((e) => e.toLowerCase()),
  nombre: z.string().trim().min(1).max(60),
  contrasena: z.string().min(12, "La contraseña necesita al menos 12 caracteres").max(200),
});

/** Crea el admin o, si ya existe ese correo, le cambia la contraseña y cierra sus sesiones. */
export async function guardarAdmin(db: Db, datos: z.input<typeof nuevoAdminSchema>) {
  const a = nuevoAdminSchema.parse(datos);
  const hashContra = await hashContrasena(a.contrasena);
  const [existente] = await db
    .select({ id: admins.id })
    .from(admins)
    .where(sql`lower(${admins.email}) = ${a.email}`);
  if (existente) {
    await db.update(admins).set({ nombre: a.nombre, hashContrasena: hashContra }).where(eq(admins.id, existente.id));
    await db.delete(sesionesAdmin).where(eq(sesionesAdmin.adminId, existente.id));
    return "actualizado" as const;
  }
  await db.insert(admins).values({ email: a.email, nombre: a.nombre, hashContrasena: hashContra });
  return "creado" as const;
}
