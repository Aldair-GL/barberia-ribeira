import { Gloock, Instrument_Sans } from "next/font/google";

// next/font necesita llamadas con valores literales, así que las fuentes no pueden
// leerse de site.config.ts. Si cambias tema.fuentes allí, cámbialas también aquí
// (un test comprueba que coinciden). Se descargan al compilar y se sirven desde el propio dominio.

export const titulares = Gloock({
  weight: "400",
  subsets: ["latin", "latin-ext"],
  variable: "--fuente-titulares",
  display: "swap",
});

export const cuerpo = Instrument_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--fuente-cuerpo",
  display: "swap",
});
