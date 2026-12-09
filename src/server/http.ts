import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { ErrorDeDominio } from "./errores";

// Utilidades para que los route handlers se queden cortos.

export function json(datos: unknown, estado = 200) {
  return Response.json(datos, { status: estado, headers: { "Cache-Control": "no-store" } });
}

export function respuestaDeError(e: unknown) {
  // los errores internos de Next (salir del prerender, redirect…) siguen su camino
  unstable_rethrow(e);
  if (e instanceof ErrorDeDominio) {
    return json({ error: e.message, codigo: e.codigo, campos: e.campos }, e.estado);
  }
  if (e instanceof z.ZodError) {
    const campos: Record<string, string> = {};
    for (const i of e.issues) campos[i.path.join(".") || "_"] ??= i.message;
    return json({ error: "Revisa los datos del formulario.", codigo: "invalido", campos }, 400);
  }
  console.error(e);
  return json({ error: "Algo ha fallado por nuestra parte. Prueba otra vez en un momento." }, 500);
}

// Defensa contra CSRF: solo JSON (un formulario de otra web no puede enviarlo sin
// preflight) y, si el navegador manda Origin, tiene que ser el nuestro.
export function exigirJsonMismoOrigen(req: Request) {
  const tipo = req.headers.get("content-type") ?? "";
  if (!tipo.startsWith("application/json")) {
    throw new ErrorDeDominio("invalido", "Esta ruta solo acepta JSON.");
  }
  const origen = req.headers.get("origin");
  if (origen && new URL(origen).host !== new URL(req.url).host) {
    throw new ErrorDeDominio("no_permitido", "Origen no permitido.");
  }
}

export async function leerJson(req: Request, maxBytes = 4_000): Promise<unknown> {
  const cuerpo = await req.text();
  if (cuerpo.length > maxBytes) throw new ErrorDeDominio("invalido", "Petición demasiado grande.");
  try {
    return JSON.parse(cuerpo);
  } catch {
    throw new ErrorDeDominio("invalido", "El cuerpo no es JSON válido.");
  }
}

/**
 * IP del cliente. En Vercel la primera de x-forwarded-for la pone su propio proxy.
 * Solo se usa para el límite de peticiones, y siempre como hash.
 */
export function ipDe(req: Request): string {
  const reenviada = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return reenviada || req.headers.get("x-real-ip") || "local";
}
