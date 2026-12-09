// Antes de mandar nada al proveedor de IA se quitan correos, teléfonos y enlaces privados,
// por si el cliente los escribe en el chat ("soy ana@…, ¿me cambiáis la cita?").

const CORREO = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const ENLACE_PRIVADO = /\S*\/cita\/[\w-]+\S*/g;
// cifras con espacios, puntos o guiones; se tapa si hay 9 o más (una fecha AAAA-MM-DD tiene 8)
const CANDIDATO_TELEFONO = /\+?\d[\d\s.()-]{6,18}\d/g;

export function quitarDatosPersonales(texto: string): string {
  return texto
    .replace(ENLACE_PRIVADO, "[enlace privado]")
    .replace(CORREO, "[correo]")
    .replace(CANDIDATO_TELEFONO, (m) => (m.replace(/\D/g, "").length >= 9 ? "[teléfono]" : m));
}
