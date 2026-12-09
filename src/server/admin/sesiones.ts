import { and, eq, gt, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/connect";
import { admins, sesionesAdmin } from "../db/schema";
import { ErrorDeDominio } from "../errores";
import { limitar } from "../seguridad/limites";
import { hashToken, nuevoToken, pareceToken } from "../seguridad/tokens";
import { verificarContrasena } from "./contrasenas";

// Acceso al panel. Todo recibe la base de datos y la hora como parámetros para poder probarlo;
// lo que toca cookies está en auth.ts.

export const HORAS_SESION = 8;

export const entradaSchema = z.object({
  email: z
    .string()
    .trim()
    .max(120)
    .transform((e) => e.toLowerCase()),
  contrasena: z.string().max(200),
});

const credencialesMal = () => new ErrorDeDominio("no_permitido", "Correo o contraseña incorrectos.");

/**
 * Comprueba las credenciales y abre una sesión. Misma respuesta y mismo tiempo exista o no
 * la cuenta, y límite de intentos por IP y por correo (el segundo frena a quien reparte el
 * ataque entre muchas IP). Los intentos cuentan aunque acierten.
 */
export async function iniciarSesion(db: Db, datos: unknown, ipHash: string, ahora = new Date()) {
  const { email, contrasena } = entradaSchema.parse(datos);
  await limitar(db, `entrar-ip:${ipHash}`, 10, 900, ahora);
  await limitar(db, `entrar-email:${hashToken(email).slice(0, 32)}`, 5, 900, ahora);

  const [admin] = await db
    .select()
    .from(admins)
    .where(sql`lower(${admins.email}) = ${email}`);
  const ok = await verificarContrasena(admin?.hashContrasena ?? null, contrasena);
  if (!admin || !ok) throw credencialesMal();

  const { token, hash } = nuevoToken();
  const caducaEn = new Date(ahora.getTime() + HORAS_SESION * 3_600_000);
  await db.insert(sesionesAdmin).values({ hash, adminId: admin.id, caducaEn, creadaEn: ahora });
  // de paso, fuera las sesiones caducadas
  await db.delete(sesionesAdmin).where(lt(sesionesAdmin.caducaEn, ahora));
  return { token, caducaEn };
}

export type AdminActual = { id: number; nombre: string; email: string };

export async function adminDeToken(db: Db, token: string | undefined, ahora = new Date()): Promise<AdminActual | null> {
  if (!token || !pareceToken(token)) return null;
  const [fila] = await db
    .select({ id: admins.id, nombre: admins.nombre, email: admins.email })
    .from(sesionesAdmin)
    .innerJoin(admins, eq(admins.id, sesionesAdmin.adminId))
    .where(and(eq(sesionesAdmin.hash, hashToken(token)), gt(sesionesAdmin.caducaEn, ahora)));
  return fila ?? null;
}

export async function cerrarSesion(db: Db, token: string | undefined) {
  if (token && pareceToken(token)) await db.delete(sesionesAdmin).where(eq(sesionesAdmin.hash, hashToken(token)));
}
