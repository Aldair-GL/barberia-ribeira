"use server";

import { refresh, updateTag } from "next/cache";
import { headers } from "next/headers";
import { redirect, unstable_rethrow } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { ACCIONES, aplicarAccion } from "@/server/admin/agenda";
import { borrarCookieSesion, exigirAdmin, guardarCookieSesion, tokenDeCookie } from "@/server/admin/auth";
import {
  borrarCierre,
  citasFueraDeHorario,
  crearCierre,
  guardarBarbero,
  guardarHorario,
  guardarServicio,
} from "@/server/admin/catalogo";
import { cerrarSesion, iniciarSesion } from "@/server/admin/sesiones";
import { TAG_CATALOGO } from "@/server/catalogo";
import { avisarConEnlaceNuevo, sinFallar } from "@/server/correo/avisos";
import { canjearPremio } from "@/server/fidelidad";
import { getDb } from "@/server/db";
import { ErrorDeDominio } from "@/server/errores";
import { hashIp } from "@/server/seguridad/limites";

// Todas las acciones del panel. Cada una empieza con exigirAdmin(): una server action es un
// endpoint público y cualquiera puede llamarla aunque no vea el botón. Next comprueba además
// que la petición venga de nuestro propio origen.

export type Estado = {
  ok?: boolean;
  mensaje?: string;
  error?: string;
  campos?: Record<string, string>;
  /** lo que se escribió, para no vaciar el formulario cuando algo falla */
  valores?: Record<string, string>;
};

function comoEstado(e: unknown): Estado {
  unstable_rethrow(e);
  if (e instanceof ErrorDeDominio) return { error: e.message, campos: e.campos };
  if (e instanceof z.ZodError) {
    const campos: Record<string, string> = {};
    for (const i of e.issues) campos[String(i.path[0] ?? "_")] ??= i.message;
    return { error: "Revisa los campos marcados.", campos };
  }
  console.error(e);
  return { error: "Algo ha fallado. Prueba otra vez." };
}

const texto = (f: FormData, k: string) => String(f.get(k) ?? "");

function conValores(e: unknown, f: FormData): Estado {
  const valores: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (typeof v === "string" && !k.startsWith("$")) valores[k] = v;
  return { ...comoEstado(e), valores };
}

// ---------- acceso ----------

export async function entrar(_: Estado, f: FormData): Promise<Estado> {
  try {
    const h = await headers();
    const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
    const db = await getDb();
    const { token } = await iniciarSesion(db, { email: texto(f, "email"), contrasena: texto(f, "contrasena") }, hashIp(ip));
    await guardarCookieSesion(token);
  } catch (e) {
    return { ...comoEstado(e), valores: { email: texto(f, "email") } };
  }
  redirect("/admin");
}

export async function salir() {
  await cerrarSesion(await getDb(), await tokenDeCookie());
  await borrarCookieSesion();
  redirect("/admin/entrar");
}

// ---------- agenda ----------

const accionSchema = z.object({ codigo: z.string().regex(/^RB-[A-Z2-9]{5}$/), accion: z.enum(ACCIONES) });

export async function accionCita(_: Estado, f: FormData): Promise<Estado> {
  await exigirAdmin();
  try {
    const { codigo, accion } = accionSchema.parse({ codigo: f.get("codigo"), accion: f.get("accion") });
    const db = await getDb();
    const { aviso } = await aplicarAccion(db, codigo, accion);
    if (aviso) after(() => sinFallar(() => avisarConEnlaceNuevo(db, codigo, aviso)));
    refresh();
    return { ok: true };
  } catch (e) {
    return comoEstado(e);
  }
}

// ---------- catálogo ----------

export async function guardarServicioAccion(_: Estado, f: FormData): Promise<Estado> {
  await exigirAdmin();
  try {
    await guardarServicio(await getDb(), {
      id: texto(f, "id") || undefined,
      nombre: texto(f, "nombre"),
      descripcion: texto(f, "descripcion"),
      duracionMin: texto(f, "duracionMin"),
      precio: texto(f, "precio"),
      orden: texto(f, "orden") || 0,
      activo: f.get("activo") === "on",
    });
    updateTag(TAG_CATALOGO);
    return { ok: true, mensaje: "Guardado." };
  } catch (e) {
    return conValores(e, f);
  }
}

export async function guardarBarberoAccion(_: Estado, f: FormData): Promise<Estado> {
  await exigirAdmin();
  try {
    await guardarBarbero(await getDb(), {
      id: texto(f, "id") || undefined,
      nombre: texto(f, "nombre"),
      rol: texto(f, "rol"),
      bio: texto(f, "bio"),
      orden: texto(f, "orden") || 0,
      activo: f.get("activo") === "on",
      servicios: f.getAll("servicios").map(String),
    });
    updateTag(TAG_CATALOGO);
    return { ok: true, mensaje: "Guardado." };
  } catch (e) {
    return conValores(e, f);
  }
}

export async function guardarHorarioAccion(_: Estado, f: FormData): Promise<Estado> {
  await exigirAdmin();
  try {
    const barberoId = z.coerce.number().int().positive().parse(f.get("barberoId"));
    // el formulario manda d{día}-{franja}-inicio / -fin; las filas vacías se ignoran
    const franjas = [];
    for (let d = 0; d < 7; d++) {
      for (let i = 0; i < 2; i++) {
        const inicio = texto(f, `d${d}-${i}-inicio`);
        const fin = texto(f, `d${d}-${i}-fin`);
        if (inicio || fin) franjas.push({ diaSemana: d, inicio, fin });
      }
    }
    const db = await getDb();
    await guardarHorario(db, barberoId, franjas);
    const fuera = await citasFueraDeHorario(db, barberoId);
    refresh();
    return {
      ok: true,
      mensaje: fuera
        ? `Guardado. Ojo: ${fuera} ${fuera === 1 ? "cita ya reservada queda" : "citas ya reservadas quedan"} fuera del horario nuevo; revísalas en la agenda.`
        : "Guardado.",
    };
  } catch (e) {
    return conValores(e, f);
  }
}

export async function crearCierreAccion(_: Estado, f: FormData): Promise<Estado> {
  await exigirAdmin();
  try {
    const { afectadas } = await crearCierre(await getDb(), {
      barberoId: texto(f, "barberoId") ? Number(texto(f, "barberoId")) : null,
      desde: texto(f, "desde"),
      hasta: texto(f, "hasta") || texto(f, "desde"),
      horaDesde: texto(f, "horaDesde"),
      horaHasta: texto(f, "horaHasta"),
      motivo: texto(f, "motivo"),
    });
    refresh();
    return {
      ok: true,
      mensaje: afectadas
        ? `Cierre guardado. Hay ${afectadas} ${afectadas === 1 ? "cita" : "citas"} en ese tramo: no se cancelan solas, avisa a esa gente desde la agenda.`
        : "Cierre guardado.",
    };
  } catch (e) {
    return conValores(e, f);
  }
}

export async function borrarCierreAccion(f: FormData) {
  await exigirAdmin();
  const id = z.coerce.number().int().positive().parse(f.get("id"));
  await borrarCierre(await getDb(), id);
  refresh();
}

// ---------- tarjeta de sellos ----------

export async function canjearAccion(_: Estado, f: FormData): Promise<Estado> {
  await exigirAdmin();
  try {
    const codigo = z.string().regex(/^[A-Z2-9]{6}$/).parse(f.get("cliente"));
    const t = await canjearPremio(await getDb(), codigo);
    refresh();
    return { ok: true, mensaje: `Premio canjeado. Le quedan ${t.libres} ${t.libres === 1 ? "sello" : "sellos"}.` };
  } catch (e) {
    return comoEstado(e);
  }
}
