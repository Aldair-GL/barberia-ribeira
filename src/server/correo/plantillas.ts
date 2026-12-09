import siteConfig from "@config";
import { direccionEnUnaLinea } from "@/lib/contacto";
import { precio } from "@/lib/formato";

// Los correos se escriben a mano: texto plano (lo que se guarda y lo que leen muchos móviles)
// y una versión HTML sencilla con estilos en línea, que es lo único que respetan los clientes de correo.

export type TipoCorreo = "confirmacion" | "recordatorio" | "cancelacion" | "cambio";

export type DatosCorreo = {
  tipo: TipoCorreo;
  nombre: string;
  codigo: string;
  estado: string;
  servicio: string;
  barbero: string;
  inicio: Date;
  precioCent: number;
  /** código de la tarjeta de sellos; solo se menciona en la confirmación */
  clienteCodigo?: string;
  /** enlace privado para gestionar la cita; null si no hace falta (cancelada) */
  enlace: string | null;
};

export type Correo = { asunto: string; texto: string; html: string };

const { negocio, contacto, reservas, tema, fidelidad } = siteConfig;
const c = tema.colores;

const fmtDia = new Intl.DateTimeFormat("es-ES", {
  timeZone: reservas.zonaHoraria,
  weekday: "long",
  day: "numeric",
  month: "long",
});
const fmtHora = new Intl.DateTimeFormat("es-ES", { timeZone: reservas.zonaHoraria, hour: "2-digit", minute: "2-digit" });

export function componerCorreo(d: DatosCorreo): Correo {
  const dia = fmtDia.format(d.inicio);
  const hora = fmtHora.format(d.inicio);
  const pendiente = d.estado === "pendiente";

  const t = {
    confirmacion: {
      asunto: pendiente ? `Hemos recibido tu cita · ${d.codigo}` : `Cita confirmada · ${d.codigo}`,
      entrada: pendiente
        ? `Hemos recibido tu cita para el ${dia} a las ${hora}. Te escribimos en cuanto la confirmemos.`
        : `Te esperamos el ${dia} a las ${hora}.`,
    },
    recordatorio: {
      asunto: `Mañana a las ${hora} · ${negocio.nombre}`,
      entrada: `Te recordamos que mañana, ${dia}, tienes cita a las ${hora}. Si no puedes venir, avísanos: otra persona puede aprovechar el hueco.`,
    },
    cambio: {
      asunto: `Cita cambiada · ${d.codigo}`,
      entrada: `Hemos cambiado tu cita. Ahora es el ${dia} a las ${hora}.`,
    },
    cancelacion: {
      asunto: `Cita cancelada · ${d.codigo}`,
      entrada: `Tu cita del ${dia} a las ${hora} ha quedado cancelada. Si no lo has pedido tú, llámanos. Cuando quieras volver, reserva en ${negocio.url}/reservar`,
    },
  }[d.tipo];

  const lineas: [string, string][] = [
    ["Código", d.codigo],
    ["Servicio", d.servicio],
    ["Con", d.barbero],
    ["Día", mayuscula(dia)],
    ["Hora", hora],
    ["Precio", `${precio(d.precioCent)} (se paga en el local)`],
  ];
  const plazo = Math.round(reservas.cancelacionHastaMin / 60);
  const gestion = d.enlace
    ? `Para cambiarla o cancelarla (hasta ${plazo} h antes): ${d.enlace}\nEse enlace es solo tuyo; no lo reenvíes.`
    : null;
  const sellos =
    d.tipo === "confirmacion" && fidelidad.activa && d.clienteCodigo
      ? `Tarjeta de sellos: tu código de cliente es ${d.clienteCodigo}. Con ${fidelidad.sellosParaPremio} visitas, ${fidelidad.premio}. Consúltala en ${negocio.url}/fidelidad`
      : null;
  const demo = negocio.esDemo
    ? `${negocio.nombre} es un negocio ficticio: este correo es parte de una demostración.`
    : null;

  const texto = [
    `Hola, ${d.nombre}:`,
    "",
    t.entrada,
    "",
    ...lineas.map(([k, v]) => `${k}: ${v}`),
    "",
    ...(gestion ? [gestion, ""] : []),
    ...(sellos ? [sellos, ""] : []),
    `${negocio.nombre}`,
    direccionEnUnaLinea,
    `Teléfono: ${contacto.telefono}`,
    ...(demo ? ["", demo] : []),
  ].join("\n");

  const filas = lineas
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 16px 4px 0;color:${c.tintaSuave};font-size:14px">${esc(k)}</td><td style="padding:4px 0;font-weight:600">${esc(v)}</td></tr>`,
    )
    .join("");
  const boton = d.enlace
    ? `<p style="margin:24px 0 8px"><a href="${esc(d.enlace)}" style="display:inline-block;padding:12px 20px;background:${c.acento};color:${c.sobreAcento};text-decoration:none;font-weight:600;border-radius:999px">Cambiar o cancelar la cita</a></p>
<p style="margin:0;color:${c.tintaSuave};font-size:13px">Hasta ${plazo} h antes. Ese enlace es solo tuyo; no lo reenvíes.</p>`
    : "";

  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(t.asunto)}</title></head>
<body style="margin:0;padding:24px 12px;background:${c.papel};color:${c.tinta};font-family:Arial,Helvetica,sans-serif">
<div style="max-width:520px;margin:0 auto;background:${c.superficie};color:${c.tinta};padding:28px 24px;border-top:4px solid ${c.acento};border-radius:12px">
<p style="margin:0 0 4px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${c.secundario};font-family:Arial,sans-serif">${esc(negocio.nombre)}</p>
<h1 style="margin:0 0 20px;font-size:26px;font-weight:normal">${esc(t.asunto.split(" · ")[0]!)}</h1>
<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">
<p style="margin:0 0 12px">Hola, ${esc(d.nombre)}:</p>
<p style="margin:0 0 20px">${esc(t.entrada)}</p>
<table role="presentation" style="border-collapse:collapse;border-top:1px dashed ${c.tintaSuave};border-bottom:1px dashed ${c.tintaSuave};width:100%"><tbody>${filas}</tbody></table>
${boton}
${sellos ? `<p style="margin:20px 0 0;font-size:14px">${esc(sellos)}</p>` : ""}
<p style="margin:28px 0 0;color:${c.tintaSuave};font-size:13px">${esc(negocio.nombre)} · ${esc(direccionEnUnaLinea)} · ${esc(contacto.telefono)}</p>
${demo ? `<p style="margin:8px 0 0;color:${c.tintaSuave};font-size:12px">${esc(demo)}</p>` : ""}
</div></div></body></html>`;

  return { asunto: t.asunto, texto, html };
}

/** La copia que se guarda en la base de datos no lleva el enlace privado: allí solo vive su hash. */
export function textoParaGuardar(correo: Correo, enlace: string | null): string {
  return enlace ? correo.texto.replaceAll(enlace, "[enlace privado, no se guarda]") : correo.texto;
}

function esc(s: string) {
  return s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
}

function mayuscula(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
