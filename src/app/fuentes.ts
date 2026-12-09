import { Anton, Manrope, Yellowtail } from "next/font/google";

// next/font necesita llamadas con valores literales, así que las fuentes no pueden
// leerse de site.config.ts. Si cambias tema.fuentes allí, cámbialas también aquí
// (un test comprueba que coinciden). Se descargan al compilar y se sirven desde el propio dominio.

// titulares: condensada y pesada, de cartel callejero
export const titulares = Anton({
  weight: "400",
  subsets: ["latin", "latin-ext"],
  variable: "--fuente-titulares",
  display: "swap",
});

export const cuerpo = Manrope({
  subsets: ["latin", "latin-ext"],
  variable: "--fuente-cuerpo",
  display: "swap",
});

// el rótulo de neón: solo para el logo y algún detalle, nunca para texto largo
export const rotulo = Yellowtail({
  weight: "400",
  subsets: ["latin"],
  variable: "--fuente-rotulo",
  display: "swap",
});
