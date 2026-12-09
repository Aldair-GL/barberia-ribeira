import { hash, verify } from "@node-rs/argon2";

// Argon2id con los parámetros mínimos que recomienda OWASP (19 MiB, 2 pasadas, 1 hilo):
// caben de sobra en una función de Vercel del plan gratuito.
const OPCIONES = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export function hashContrasena(contrasena: string): Promise<string> {
  return hash(contrasena, OPCIONES);
}

// Si el correo no existe se compara igualmente contra un hash de relleno: así «no hay cuenta»
// y «contraseña incorrecta» tardan lo mismo y el tiempo de respuesta no delata a nadie.
let relleno: Promise<string> | undefined;

export async function verificarContrasena(guardado: string | null, contrasena: string): Promise<boolean> {
  relleno ??= hashContrasena("contraseña-de-relleno-para-igualar-tiempos");
  try {
    const ok = await verify(guardado ?? (await relleno), contrasena);
    return ok && guardado !== null;
  } catch {
    return false;
  }
}
