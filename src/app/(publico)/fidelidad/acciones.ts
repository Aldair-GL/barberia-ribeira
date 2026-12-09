"use server";

import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { getDb } from "@/server/db";
import { ErrorDeDominio } from "@/server/errores";
import { consultarTarjeta, type Tarjeta } from "@/server/fidelidad";
import { hashIp } from "@/server/seguridad/limites";

export type EstadoConsulta = { error?: string; nombre?: string; tarjeta?: Tarjeta; codigo?: string };

// El código va en el cuerpo de una acción y no en la URL, para que no quede en historiales ni logs.
export async function consultar(_: EstadoConsulta, f: FormData): Promise<EstadoConsulta> {
  const codigo = String(f.get("codigo") ?? "").slice(0, 20);
  try {
    const h = await headers();
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
    return { codigo, ...(await consultarTarjeta(await getDb(), codigo, hashIp(ip))) };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof ErrorDeDominio) return { codigo, error: e.message };
    console.error(e);
    return { codigo, error: "Algo ha fallado. Prueba otra vez en un momento." };
  }
}
