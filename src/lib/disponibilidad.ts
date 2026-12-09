// Motor de disponibilidad. Función pura: recibe horarios, excepciones y citas ya
// cargados y devuelve los huecos libres de un día. No toca la base de datos ni el
// reloj (la hora actual llega como parámetro), así que se puede probar caso a caso.
//
// Reglas:
//  - Las horas de inicio salen de una rejilla (cada `intervaloMin`) que arranca en el
//    inicio de cada franja del horario.
//  - El servicio entero tiene que caber dentro de una franja: no se parte con el descanso.
//  - No puede pisar un festivo, un bloqueo (del barbero o del local) ni otra cita.
//  - Hace falta una antelación mínima y no se reserva más allá de `diasVista`.
import { aHora, aMinutos, diaSemana, fechaLocal, instanteLocal, sumarDias } from "./fechas";

export type Franja = { inicio: string; fin: string }; // HH:MM de reloj local
export type Intervalo = { inicio: Date; fin: Date };

export type BarberoHorario = {
  id: number;
  /** 0 = domingo … 6 = sábado. Un día sin franjas es día libre. */
  horario: Partial<Record<number, Franja[]>>;
};

export type Excepcion = Intervalo & { barberoId: number | null }; // null = todo el local
export type Ocupada = Intervalo & { barberoId: number };

export type ReglasReserva = {
  zonaHoraria: string;
  intervaloMin: number;
  antelacionMinMin: number;
  diasVista: number;
};

export type Hueco = {
  hora: string; // HH:MM local, para enseñar
  inicio: Date;
  fin: Date;
  barberos: number[]; // quién está libre a esa hora, en el orden recibido
};

export type EntradaDia = {
  fecha: string;
  duracionMin: number;
  ahora: Date;
  reglas: ReglasReserva;
  barberos: BarberoHorario[];
  excepciones: Excepcion[];
  ocupadas: Ocupada[];
};

const solapa = (a: Intervalo, b: Intervalo) => a.inicio < b.fin && b.inicio < a.fin;

/** Primer y último día que se pueden reservar, en fecha local. */
export function ventanaReservable(ahora: Date, reglas: ReglasReserva): { desde: string; hasta: string } {
  const hoy = fechaLocal(ahora, reglas.zonaHoraria);
  return { desde: hoy, hasta: sumarDias(hoy, reglas.diasVista) };
}

export function huecosDelDia(e: EntradaDia): Hueco[] {
  const { fecha, duracionMin, ahora, reglas } = e;
  const { desde, hasta } = ventanaReservable(ahora, reglas);
  if (fecha < desde || fecha > hasta) return [];

  const minimo = new Date(ahora.getTime() + reglas.antelacionMinMin * 60000);
  const dia = diaSemana(fecha);
  const porHora = new Map<string, Hueco>();

  for (const barbero of e.barberos) {
    const franjas = barbero.horario[dia] ?? [];
    if (franjas.length === 0) continue;

    const bloqueos: Intervalo[] = [
      ...e.excepciones.filter((x) => x.barberoId === null || x.barberoId === barbero.id),
      ...e.ocupadas.filter((x) => x.barberoId === barbero.id),
    ];

    for (const franja of franjas) {
      const finFranja = aMinutos(franja.fin);
      for (let t = aMinutos(franja.inicio); t + duracionMin <= finFranja; t += reglas.intervaloMin) {
        const hora = aHora(t);
        const inicio = instanteLocal(fecha, hora, reglas.zonaHoraria);
        const fin = new Date(inicio.getTime() + duracionMin * 60000);
        if (inicio < minimo) continue;
        if (bloqueos.some((b) => solapa(b, { inicio, fin }))) continue;

        const hueco = porHora.get(hora);
        if (hueco) hueco.barberos.push(barbero.id);
        else porHora.set(hora, { hora, inicio, fin, barberos: [barbero.id] });
      }
    }
  }

  return [...porHora.values()].sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
}

/** Huecos de varios días seguidos (para pintar qué días tienen hueco). */
export function huecosDeDias(e: Omit<EntradaDia, "fecha"> & { desde: string; dias: number }): Map<string, Hueco[]> {
  const resultado = new Map<string, Hueco[]>();
  for (let i = 0; i < e.dias; i++) {
    const fecha = sumarDias(e.desde, i);
    resultado.set(fecha, huecosDelDia({ ...e, fecha }));
  }
  return resultado;
}

/**
 * Cuando el cliente elige «el primero libre», a quién se le asigna.
 * Al que menos citas tiene ese día, para repartir el trabajo; si empatan, el primero
 * de la lista (el orden del equipo). `excluir` sirve para reintentar si el elegido
 * acaba de perder el hueco por una reserva simultánea.
 */
export function elegirBarbero(
  libres: number[],
  citasDelDia: ReadonlyMap<number, number>,
  excluir: ReadonlySet<number> = new Set(),
): number | null {
  let elegido: number | null = null;
  let menos = Infinity;
  for (const id of libres) {
    if (excluir.has(id)) continue;
    const n = citasDelDia.get(id) ?? 0;
    if (n < menos) {
      menos = n;
      elegido = id;
    }
  }
  return elegido;
}
