import { randomInt } from "node:crypto";

// Sin 0/O, 1/I/L: códigos que se leen bien por teléfono o en una pantalla pequeña.
export const ALFABETO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

type Azar = (max: number) => number; // entero en [0, max)

export function codigoAleatorio(longitud: number, azar: Azar = randomInt): string {
  let s = "";
  for (let i = 0; i < longitud; i++) s += ALFABETO[azar(ALFABETO.length)];
  return s;
}

/** Código de reserva, p. ej. "RB-7K3QM". */
export const codigoReserva = (azar?: Azar) => `RB-${codigoAleatorio(5, azar)}`;

/** Código de cliente para la tarjeta de fidelidad, p. ej. "K4T9QX". */
export const codigoCliente = (azar?: Azar) => codigoAleatorio(6, azar);
