import { createHash, randomBytes } from "node:crypto";

// Enlaces privados (gestionar una cita, sesión del panel): el token viaja al usuario
// y en la base de datos solo se guarda su SHA-256. Con 256 bits de azar no hace falta
// sal ni un hash lento: no hay nada que adivinar por fuerza bruta.

export function nuevoToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function pareceToken(valor: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(valor);
}
