import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "../db";
import { adminDeToken, HORAS_SESION, type AdminActual } from "./sesiones";

// En producción la cookie lleva el prefijo __Host- (solo HTTPS, sin Domain, Path=/),
// que el navegador obliga a respetar. En local se usa un nombre normal.
const produccion = process.env.NODE_ENV === "production";
export const COOKIE_ADMIN = produccion ? "__Host-ribeira_admin" : "ribeira_admin";

export async function guardarCookieSesion(token: string) {
  (await cookies()).set(COOKIE_ADMIN, token, {
    httpOnly: true,
    secure: produccion,
    sameSite: "strict",
    path: "/",
    maxAge: HORAS_SESION * 3600,
  });
}

export async function tokenDeCookie() {
  return (await cookies()).get(COOKIE_ADMIN)?.value;
}

export async function borrarCookieSesion() {
  (await cookies()).delete(COOKIE_ADMIN);
}

/**
 * Cada página y cada acción del panel empieza por aquí. Las server actions son endpoints
 * públicos: que un botón solo aparezca dentro del panel no protege nada.
 */
export async function exigirAdmin(): Promise<AdminActual> {
  const admin = await adminDeToken(await getDb(), await tokenDeCookie());
  if (!admin) redirect("/admin/entrar");
  return admin;
}
