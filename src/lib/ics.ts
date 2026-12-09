// Archivo .ics (iCalendar, RFC 5545) para «Añadir a mi calendario».
// Lo abren Google Calendar, el calendario del iPhone y Outlook sin dar permisos a nadie.

export type EventoIcs = {
  uid: string;
  inicio: Date;
  fin: Date;
  titulo: string;
  lugar: string;
  descripcion: string;
  url?: string;
  /** momento de generación (DTSTAMP); fijo en los tests */
  ahora?: Date;
  /** aviso del calendario, en minutos antes de la cita */
  avisoMin?: number;
};

const fechaIcs = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

// en TEXT hay que escapar barra invertida, punto y coma, coma y saltos de línea
function escapar(texto: string): string {
  return texto.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// las líneas no pueden pasar de 75 octetos; se parten y la continuación empieza con un espacio
function plegar(linea: string): string {
  const enc = new TextEncoder();
  const trozos: string[] = [];
  let actual = "";
  for (const ch of linea) {
    const limite = trozos.length === 0 ? 75 : 74;
    if (enc.encode(actual + ch).length > limite) {
      trozos.push(actual);
      actual = ch;
    } else {
      actual += ch;
    }
  }
  trozos.push(actual);
  return trozos.join("\r\n ");
}

export function generarIcs(e: EventoIcs): string {
  const lineas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Barberia Ribeira//Reservas//ES",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${e.uid}`,
    `DTSTAMP:${fechaIcs(e.ahora ?? new Date())}`,
    `DTSTART:${fechaIcs(e.inicio)}`,
    `DTEND:${fechaIcs(e.fin)}`,
    `SUMMARY:${escapar(e.titulo)}`,
    `LOCATION:${escapar(e.lugar)}`,
    `DESCRIPTION:${escapar(e.descripcion)}`,
    ...(e.url ? [`URL:${e.url}`] : []),
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapar(e.titulo)}`,
    `TRIGGER:-PT${e.avisoMin ?? 60}M`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lineas.map(plegar).join("\r\n") + "\r\n";
}
