"use client";

import { generarIcs, type EventoIcs } from "@/lib/ics";

type Props = Omit<EventoIcs, "inicio" | "fin" | "ahora"> & { inicio: string; fin: string; archivo: string };

// Genera el .ics en el propio navegador: no hace falta pedirlo al servidor.
export function BotonCalendario({ inicio, fin, archivo, ...evento }: Props) {
  function descargar() {
    const ics = generarIcs({ ...evento, inicio: new Date(inicio), fin: new Date(fin) });
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = archivo;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <button type="button" className="boton-secundario" onClick={descargar}>
      Añadir a mi calendario
    </button>
  );
}
