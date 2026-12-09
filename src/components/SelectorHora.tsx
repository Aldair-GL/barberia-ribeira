"use client";

import styles from "./SelectorHora.module.css";

export type DiaHuecos = { fecha: string; huecos: { hora: string; inicio: string }[] };

type Props = {
  dias: DiaHuecos[];
  fecha: string | null;
  onFecha: (fecha: string) => void;
  elegida: string | null;
  onHora: (inicio: string) => void;
  cargando: boolean;
  onMas?: () => void;
  vacio: string;
};

// las fechas vienen como YYYY-MM-DD del negocio: se pintan a mediodía UTC para que no cambie el día
const fmtCorto = new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "short", day: "numeric" });
const fmtLargo = new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
export const fechaLarga = (fecha: string) => fmtLargo.format(new Date(`${fecha}T12:00:00Z`));
export const fechaCorta = (fecha: string) => fmtCorto.format(new Date(`${fecha}T12:00:00Z`)).replace(".", "");

/** Carril de días y rejilla de horas, partida en mañana y tarde. Se usa al reservar y al cambiar una cita. */
export function SelectorHora({ dias, fecha, onFecha, elegida, onHora, cargando, onMas, vacio }: Props) {
  const dia = dias.find((d) => d.fecha === fecha);
  const franjas = [
    ["Mañana", dia?.huecos.filter((h) => h.hora < "14:00") ?? []],
    ["Tarde", dia?.huecos.filter((h) => h.hora >= "14:00") ?? []],
  ] as const;

  if (cargando && dias.length === 0) {
    return (
      <p className={styles.ayuda} role="status">
        Buscando huecos libres…
      </p>
    );
  }

  return (
    <>
      <div className={styles.dias} role="group" aria-label="Día">
        {dias.map((d) => (
          <button
            key={d.fecha}
            type="button"
            className={styles.dia}
            aria-pressed={fecha === d.fecha}
            aria-label={`${fechaLarga(d.fecha)}${d.huecos.length ? "" : ", sin huecos"}`}
            disabled={d.huecos.length === 0}
            onClick={() => onFecha(d.fecha)}
          >
            {fechaCorta(d.fecha)
              .split(" ")
              .map((p, i) => (
                <span key={i}>{p}</span>
              ))}
          </button>
        ))}
        {onMas && (
          <button type="button" className={`${styles.dia} ${styles.mas}`} disabled={cargando} onClick={onMas}>
            {cargando ? "…" : "Más días"}
          </button>
        )}
      </div>

      {dia && (
        <div className={styles.horas}>
          <p className={styles.fechaElegida}>{fechaLarga(dia.fecha)}</p>
          {dia.huecos.length === 0 && <p className={styles.ayuda}>Ese día no quedan huecos.</p>}
          {franjas.map(([nombre, lista]) =>
            lista.length ? (
              <fieldset key={nombre} className={styles.franja}>
                <legend>{nombre}</legend>
                <div className={styles.rejilla}>
                  {lista.map((h) => (
                    <button
                      key={h.inicio}
                      type="button"
                      className={`${styles.hora} cifras`}
                      aria-pressed={elegida === h.inicio}
                      onClick={() => onHora(h.inicio)}
                    >
                      {h.hora}
                    </button>
                  ))}
                </div>
              </fieldset>
            ) : null,
          )}
        </div>
      )}
      {dias.length > 0 && dias.every((d) => d.huecos.length === 0) && <p className={styles.ayuda}>{vacio}</p>}
    </>
  );
}

export function diaSiguiente(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
