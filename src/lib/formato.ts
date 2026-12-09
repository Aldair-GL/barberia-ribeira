const euros = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", trailingZeroDisplay: "stripIfInteger" });

export function precio(cent: number): string {
  return euros.format(cent / 100);
}

export function duracion(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const resto = min % 60;
  return resto ? `${h} h ${resto} min` : `${h} h`;
}
