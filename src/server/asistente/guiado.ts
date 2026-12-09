import { asc } from "drizzle-orm";
import siteConfig from "@config";
import { enlaceMapa, direccionEnUnaLinea } from "@/lib/contacto";
import type { Db } from "../db/connect";
import { vServicios } from "../db/schema";
import { ejecutarHerramienta, soloLectura } from "./herramientas";

// Modo guiado: sin clave de IA, el asistente responde con las mismas herramientas a unas
// preguntas fijas (los botones) y a lo que se escribe, buscando palabras clave. Sin IA no
// hay nada que mandar fuera: todo se queda en el servidor.

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export async function responderGuiado(db: Db, texto: string, ahora = new Date()): Promise<string> {
  const t = sinTildes(texto);
  const servicios = await soloLectura(db, (tx) =>
    tx.select({ slug: vServicios.slug, nombre: vServicios.nombre }).from(vServicios).orderBy(asc(vServicios.orden)),
  );
  // el servicio que más palabras comparte con la pregunta ("afeitado" → afeitado a navaja)
  const palabras = new Set(t.split(/[^a-z0-9]+/).filter((p) => p.length > 3));
  const puntos = servicios
    .map((s) => {
      const nombre = sinTildes(s.nombre);
      // el nombre entero cuenta más que las palabras sueltas: "corte y barba" no es "corte con fade"
      return { s, n: nombre.split(/\s+/).filter((p) => palabras.has(p)).length + (t.includes(nombre) ? 3 : 0) };
    })
    .sort((a, b) => b.n - a.n);
  const servicio = puntos[0]?.n ? puntos[0].s : null;

  const quiereHuecos = /hueco|libre|disponib|hora|cita|cuando|hoy|manana|reserv/.test(t);
  if (servicio && quiereHuecos) {
    return ejecutarHerramienta(db, "buscar_huecos", { servicio: servicio.slug, dias: 3 }, ahora);
  }
  if (/precio|cuesta|cuanto|vale|servicio|tarifa|carta/.test(t) || servicio) return ejecutarHerramienta(db, "ver_servicios", {}, ahora);
  if (/horario|abr|cierr|festiv|domingo|sabado|lunes/.test(t)) return ejecutarHerramienta(db, "ver_horario", {}, ahora);
  if (/equipo|barber|quien|peluquer/.test(t)) return ejecutarHerramienta(db, "ver_equipo", {}, ahora);
  if (/donde|direccion|llegar|calle|mapa|aparcar/.test(t)) {
    return `Estamos en ${direccionEnUnaLinea}. Mapa: ${enlaceMapa}`;
  }
  if (quiereHuecos) {
    return `Dime para qué servicio y te busco huecos: ${servicios.map((s) => s.nombre).join(", ")}.`;
  }
  return [
    "En esta demo el asistente funciona sin IA, así que entiendo preguntas sencillas sobre:",
    "- precios y servicios",
    "- el horario y los días que cerramos",
    "- el equipo",
    "- huecos libres (por ejemplo: «¿hay hueco para afeitado?»)",
    `Para lo demás, llama al ${siteConfig.contacto.telefono}.`,
  ].join("\n");
}
