import siteConfig from "@config";

const { contacto, direccion, negocio } = siteConfig;

export const enlaceTelefono = `tel:${contacto.telefono.replace(/[^\d+]/g, "")}`;

export function enlaceWhatsapp(texto = `Hola, quería preguntar por una cita en ${negocio.nombre}.`) {
  return `https://wa.me/${contacto.whatsapp}?text=${encodeURIComponent(texto)}`;
}

// Enlace normal a Google Maps con las coordenadas: no se incrusta ningún mapa
// ni se carga nada de Google en la web hasta que el visitante pulsa.
export const enlaceMapa = `https://www.google.com/maps/search/?api=1&query=${direccion.lat}%2C${direccion.lng}`;

export const direccionEnUnaLinea = `${direccion.calle}, ${direccion.codigoPostal} ${direccion.ciudad}`;
