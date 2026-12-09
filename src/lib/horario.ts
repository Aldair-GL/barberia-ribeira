import type { HorarioSemanal } from "@/config/esquema";

const NOMBRES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
// la semana se enseña empezando en lunes
const ORDEN = [1, 2, 3, 4, 5, 6, 0];

export type FilaHorario = { dias: string; horas: string[]; cerrado: boolean };

const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const quitarCero = (h: string) => h.replace(/^0/, "");

/**
 * Agrupa los días seguidos con el mismo horario:
 * "Martes a viernes · 10:00–14:00, 16:00–20:30", "Domingo y lunes · Cerrado".
 * Los días cerrados se juntan todos en una fila al final.
 */
export function agruparHorario(horario: HorarioSemanal): FilaHorario[] {
  const clave = (d: number) =>
    (horario[String(d) as keyof HorarioSemanal] ?? []).map((f) => `${quitarCero(f.inicio)}–${quitarCero(f.fin)}`);

  const filas: FilaHorario[] = [];
  let grupo: number[] = [];
  const cerrar = () => {
    if (!grupo.length) return;
    const horas = clave(grupo[0]!);
    const nombre =
      grupo.length === 1
        ? NOMBRES[grupo[0]!]!
        : grupo.length === 2
          ? `${NOMBRES[grupo[0]!]} y ${NOMBRES[grupo[1]!]}`
          : `${NOMBRES[grupo[0]!]} a ${NOMBRES[grupo.at(-1)!]}`;
    filas.push({ dias: mayuscula(nombre), horas, cerrado: false });
    grupo = [];
  };

  for (const d of ORDEN) {
    const horas = clave(d);
    if (horas.length === 0) {
      cerrar();
      continue;
    }
    if (grupo.length && clave(grupo[0]!).join() !== horas.join()) cerrar();
    grupo.push(d);
  }
  cerrar();

  const cerrados = ORDEN.filter((d) => clave(d).length === 0).map((d) => NOMBRES[d]!);
  if (cerrados.length) {
    const texto = cerrados.length === 1 ? cerrados[0]! : `${cerrados.slice(0, -1).join(", ")} y ${cerrados.at(-1)}`;
    filas.push({ dias: mayuscula(texto), horas: [], cerrado: true });
  }
  return filas;
}
