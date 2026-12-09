// Fechas en la zona del negocio sin librerías: solo Intl.
// "Fecha" = texto YYYY-MM-DD de calendario local; "hora" = HH:MM de reloj local;
// "instante" = Date (UTC por dentro), que es lo que se guarda en la base de datos.

const formateadores = new Map<string, Intl.DateTimeFormat>();

function formateador(zona: string): Intl.DateTimeFormat {
  let f = formateadores.get(zona);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: zona,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formateadores.set(zona, f);
  }
  return f;
}

function partes(instante: Date, zona: string) {
  const p: Record<string, number> = {};
  for (const { type, value } of formateador(zona).formatToParts(instante)) {
    if (type !== "literal") p[type] = Number(value);
  }
  return p as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

// minutos que la zona va por delante de UTC en ese instante (Madrid: 60 en invierno, 120 en verano)
function desfaseMin(ms: number, zona: string): number {
  const p = partes(new Date(ms), zona);
  const comoUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((comoUtc - Math.floor(ms / 1000) * 1000) / 60000);
}

/** Instante en que el reloj de `zona` marca `fecha` a las `hora`. */
export function instanteLocal(fecha: string, hora: string, zona: string): Date {
  const [y, m, d] = fecha.split("-").map(Number) as [number, number, number];
  const [h, min] = hora.split(":").map(Number) as [number, number];
  const comoUtc = Date.UTC(y, m - 1, d, h, min);
  // dos pasadas por si el desfase cambia justo entre la suposición y el resultado (cambio de hora)
  let ms = comoUtc - desfaseMin(comoUtc, zona) * 60000;
  const segundo = desfaseMin(ms, zona);
  ms = comoUtc - segundo * 60000;
  return new Date(ms);
}

/** Fecha de calendario (YYYY-MM-DD) de un instante en la zona dada. */
export function fechaLocal(instante: Date, zona: string): string {
  const p = partes(instante, zona);
  return `${p.year}-${dos(p.month)}-${dos(p.day)}`;
}

/** Hora de reloj (HH:MM) de un instante en la zona dada. */
export function horaLocal(instante: Date, zona: string): string {
  const p = partes(instante, zona);
  return `${dos(p.hour)}:${dos(p.minute)}`;
}

/** 0 = domingo … 6 = sábado, de una fecha YYYY-MM-DD. */
export function diaSemana(fecha: string): number {
  const [y, m, d] = fecha.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function sumarDias(fecha: string, dias: number): string {
  const [y, m, d] = fecha.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** "10:30" → 630 */
export function aMinutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number) as [number, number];
  return h * 60 + m;
}

/** 630 → "10:30" */
export function aHora(minutos: number): string {
  return `${dos(Math.floor(minutos / 60))}:${dos(minutos % 60)}`;
}

function dos(n: number): string {
  return String(n).padStart(2, "0");
}
