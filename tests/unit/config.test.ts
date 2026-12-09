import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import siteConfig from "@config";
import { siteConfigSchema } from "@/config/esquema";
import { contraste } from "@/config/tema";
import { duracion, precio } from "@/lib/formato";

describe("site.config.ts", () => {
  it("cumple el esquema", () => {
    const r = siteConfigSchema.safeParse(siteConfig);
    expect(r.success, r.success ? "" : JSON.stringify(r.error.issues, null, 2)).toBe(true);
  });

  it("no repite slugs de servicios ni de profesionales", () => {
    const servicios = siteConfig.servicios.map((s) => s.slug);
    const equipo = siteConfig.equipo.map((p) => p.slug);
    expect(new Set(servicios).size).toBe(servicios.length);
    expect(new Set(equipo).size).toBe(equipo.length);
  });

  it("cada profesional ofrece servicios que existen", () => {
    const existentes = new Set(siteConfig.servicios.map((s) => s.slug));
    for (const p of siteConfig.equipo) {
      for (const s of p.servicios) expect(existentes, `${p.slug} → ${s}`).toContain(s);
    }
  });

  it("todos los servicios los hace al menos una persona", () => {
    const cubiertos = new Set(siteConfig.equipo.flatMap((p) => p.servicios));
    for (const s of siteConfig.servicios) expect(cubiertos, s.slug).toContain(s.slug);
  });

  it("las franjas de un mismo día no se pisan", () => {
    const horarios = [siteConfig.horario, ...siteConfig.equipo.map((p) => p.horario ?? {})];
    for (const h of horarios) {
      for (const franjas of Object.values(h)) {
        const ordenadas = [...franjas].sort((a, b) => a.inicio.localeCompare(b.inicio));
        for (let i = 1; i < ordenadas.length; i++) {
          expect(ordenadas[i]!.inicio >= ordenadas[i - 1]!.fin).toBe(true);
        }
      }
    }
  });

  it("la zona horaria es válida", () => {
    expect(() => new Intl.DateTimeFormat("es", { timeZone: siteConfig.reservas.zonaHoraria })).not.toThrow();
  });

  // si alguien cambia los colores al adaptar la web, que no rompa la accesibilidad
  it("los colores de texto tienen contraste AA sobre el papel", () => {
    const c = siteConfig.tema.colores;
    for (const fondo of [c.papel, c.papelHondo, c.superficie]) {
      expect(contraste(c.tinta, fondo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(c.tintaSuave, fondo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(c.acento, fondo)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(c.secundario, fondo)).toBeGreaterThanOrEqual(4.5);
    }
    expect(contraste(c.sobreAcento, c.acento)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(c.sobreAcento, c.acentoHondo)).toBeGreaterThanOrEqual(4.5);
  });

  it("las fuentes de src/app/fuentes.ts son las del config", () => {
    const codigo = readFileSync(new URL("../../src/app/fuentes.ts", import.meta.url), "utf8");
    for (const nombre of Object.values(siteConfig.tema.fuentes)) {
      expect(codigo, nombre).toContain(nombre.replaceAll(" ", "_"));
    }
  });
});

describe("formato", () => {
  it("precio en euros sin decimales cuando son redondos", () => {
    expect(precio(1600).replace(/\s/g, " ")).toBe("16 €");
    expect(precio(1250).replace(/\s/g, " ")).toBe("12,50 €");
  });

  it("duración legible", () => {
    expect(duracion(30)).toBe("30 min");
    expect(duracion(60)).toBe("1 h");
    expect(duracion(90)).toBe("1 h 30 min");
  });
});
