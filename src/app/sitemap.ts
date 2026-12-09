import type { MetadataRoute } from "next";
import siteConfig from "@config";

export default function sitemap(): MetadataRoute.Sitemap {
  const { negocio, fidelidad } = siteConfig;
  const rutas: [string, number][] = [
    ["", 1],
    ["/reservar", 0.9],
    ["/asistente", 0.5],
    ...(fidelidad.activa ? ([["/fidelidad", 0.5]] as [string, number][]) : []),
    ["/privacidad", 0.2],
    ["/aviso-legal", 0.2],
  ];
  return rutas.map(([ruta, priority]) => ({ url: `${negocio.url}${ruta}`, priority }));
}
