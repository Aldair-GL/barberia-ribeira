import type { SiteConfig } from "./esquema";

// Convierte los colores de site.config.ts en variables CSS para el <html>.
export function variablesDeColor(colores: SiteConfig["tema"]["colores"]): Record<string, string> {
  return {
    "--papel": colores.papel,
    "--papel-hondo": colores.papelHondo,
    "--superficie": colores.superficie,
    "--tinta": colores.tinta,
    "--tinta-suave": colores.tintaSuave,
    "--acento": colores.acento,
    "--acento-hondo": colores.acentoHondo,
    "--secundario": colores.secundario,
    "--sobre-acento": colores.sobreAcento,
  };
}

// Contraste WCAG 2.x entre dos colores #rrggbb
export function contraste(a: string, b: string): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
