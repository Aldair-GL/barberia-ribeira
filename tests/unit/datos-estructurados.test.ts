import { describe, expect, it } from "vitest";
import siteConfig from "../../site.config";
import { horarioLd, jsonLdSeguro, negocioLd } from "@/lib/datos-estructurados";

describe("datos estructurados", () => {
  it("agrupa los días que comparten franja", () => {
    const h = horarioLd(siteConfig.horario);
    expect(h).toContainEqual({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Tuesday", "Wednesday", "Thursday", "Friday"],
      opens: "10:00",
      closes: "14:00",
    });
    expect(h.find((x) => x.opens === "09:30")?.dayOfWeek).toEqual(["Saturday"]);
  });

  it("saca dirección, rango de precios y servicios del config", () => {
    const ld = negocioLd(siteConfig, [
      { nombre: "Corte", descripcion: "", precioCent: 1600 },
      { nombre: "Rapado", descripcion: "", precioCent: 900 },
    ]);
    expect(ld["@type"]).toBe("BarberShop");
    expect(ld.priceRange).toBe("9–16 €");
    expect(ld.address.addressLocality).toBe("A Coruña");
    expect(ld.hasOfferCatalog.itemListElement[0]!.price).toBe("16.00");
  });

  it("no deja que un texto cierre la etiqueta script", () => {
    expect(jsonLdSeguro({ a: "</script><script>alert(1)</script>" })).not.toContain("<");
  });
});
