import type { HorarioSemanal, SiteConfig } from "@/config/esquema";

// JSON-LD de schema.org para que Google entienda la ficha del negocio (dirección, horario,
// servicios con precio). Se genera del config, así que vale para cualquier negocio.

const DIAS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type ServicioLd = { nombre: string; descripcion: string; precioCent: number };

export function horarioLd(horario: HorarioSemanal) {
  // una entrada por franja, agrupando los días que comparten exactamente esa franja
  const porFranja = new Map<string, string[]>();
  for (let d = 0; d < 7; d++) {
    for (const f of horario[String(d) as keyof HorarioSemanal] ?? []) {
      const k = `${f.inicio}-${f.fin}`;
      porFranja.set(k, [...(porFranja.get(k) ?? []), DIAS[d]!]);
    }
  }
  return [...porFranja].map(([k, dias]) => {
    const [opens, closes] = k.split("-");
    return { "@type": "OpeningHoursSpecification", dayOfWeek: dias, opens, closes };
  });
}

export function negocioLd(config: SiteConfig, servicios: ServicioLd[]) {
  const { negocio, direccion, contacto, horario, portada, redes } = config;
  const precios = servicios.map((s) => s.precioCent);
  return {
    "@context": "https://schema.org",
    "@type": negocio.tipo,
    "@id": `${negocio.url}/#negocio`,
    name: negocio.nombre,
    description: negocio.descripcion,
    url: negocio.url,
    image: new URL(portada.src, negocio.url).toString(),
    telephone: contacto.telefono.replace(/\s/g, ""),
    email: contacto.email,
    priceRange: precios.length ? `${Math.min(...precios) / 100}–${Math.max(...precios) / 100} €` : undefined,
    currenciesAccepted: "EUR",
    address: {
      "@type": "PostalAddress",
      streetAddress: direccion.calle,
      postalCode: direccion.codigoPostal,
      addressLocality: direccion.ciudad,
      addressRegion: direccion.provincia,
      addressCountry: direccion.pais,
    },
    geo: { "@type": "GeoCoordinates", latitude: direccion.lat, longitude: direccion.lng },
    openingHoursSpecification: horarioLd(horario),
    sameAs: redes.map((r) => r.url),
    potentialAction: {
      "@type": "ReserveAction",
      target: { "@type": "EntryPoint", urlTemplate: `${negocio.url}/reservar` },
    },
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: "Servicios",
      itemListElement: servicios.map((s) => ({
        "@type": "Offer",
        price: (s.precioCent / 100).toFixed(2),
        priceCurrency: "EUR",
        itemOffered: { "@type": "Service", name: s.nombre, description: s.descripcion },
      })),
    },
  };
}

/** Para meterlo en un <script>: escapa "<" para que ningún texto pueda cerrar la etiqueta. */
export const jsonLdSeguro = (dato: unknown) => JSON.stringify(dato).replace(/</g, "\\u003c");
