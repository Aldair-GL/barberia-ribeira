import { describe, expect, it } from "vitest";
import { generarIcs } from "@/lib/ics";

const evento = {
  uid: "RB-7K3QM@barberia-ribeira.vercel.app",
  inicio: new Date("2027-02-02T16:00:00Z"),
  fin: new Date("2027-02-02T16:45:00Z"),
  titulo: "Corte y barba · Barbería Ribeira",
  lugar: "Rúa do Exemplo, 12, 15001 A Coruña",
  descripcion: "Cita RB-7K3QM con Mateo.\nPara cambiarla; usa tu enlace",
  ahora: new Date("2027-01-20T10:00:00Z"),
};

describe("generarIcs", () => {
  const ics = generarIcs(evento);
  const lineas = ics.split("\r\n");

  it("usa saltos CRLF y cierra el calendario", () => {
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(ics.replace(/\r\n/g, "")).not.toContain("\n");
  });

  it("pone las horas en UTC", () => {
    expect(lineas).toContain("DTSTART:20270202T160000Z");
    expect(lineas).toContain("DTEND:20270202T164500Z");
    expect(lineas).toContain("DTSTAMP:20270120T100000Z");
  });

  it("escapa comas, puntos y comas y saltos de línea", () => {
    const desplegado = ics.replace(/\r\n /g, "");
    expect(desplegado).toContain("LOCATION:Rúa do Exemplo\\, 12\\, 15001 A Coruña");
    expect(desplegado).toContain("DESCRIPTION:Cita RB-7K3QM con Mateo.\\nPara cambiarla\\; usa tu enlace");
  });

  it("ninguna línea pasa de 75 octetos (con tildes incluidas)", () => {
    const largo = generarIcs({ ...evento, descripcion: "Peluquería y barbería en A Coruña. ".repeat(10) });
    for (const l of largo.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
    // y al desplegar vuelve a quedar el texto entero
    expect(largo.replace(/\r\n /g, "")).toContain("Peluquería y barbería en A Coruña. ".repeat(10).trim());
  });

  it("incluye un aviso antes de la cita", () => {
    expect(lineas).toContain("TRIGGER:-PT60M");
    expect(generarIcs({ ...evento, avisoMin: 120 })).toContain("TRIGGER:-PT120M");
  });
});
