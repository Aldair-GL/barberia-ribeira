import { describe, expect, it } from "vitest";
import siteConfig from "@config";
import { agruparHorario } from "@/lib/horario";

const m = { inicio: "10:00", fin: "14:00" };
const t = { inicio: "16:00", fin: "20:30" };

describe("agruparHorario", () => {
  it("junta los días seguidos con el mismo horario y deja los cerrados al final", () => {
    expect(agruparHorario(siteConfig.horario)).toEqual([
      { dias: "Martes a viernes", horas: ["10:00–14:00", "16:00–20:30"], cerrado: false },
      { dias: "Sábado", horas: ["9:30–14:30"], cerrado: false },
      { dias: "Lunes y domingo", horas: [], cerrado: true },
    ]);
  });

  it("dos días seguidos se unen con «y»", () => {
    expect(agruparHorario({ "1": [m], "2": [m] })[0]!.dias).toBe("Lunes y martes");
  });

  it("no junta días iguales separados por uno distinto", () => {
    const filas = agruparHorario({ "1": [m], "2": [m, t], "3": [m] });
    expect(filas.map((f) => f.dias)).toEqual(["Lunes", "Martes", "Miércoles", "Jueves, viernes, sábado y domingo"]);
  });

  it("abierto toda la semana: sin fila de cerrado", () => {
    const todos = Object.fromEntries(["0", "1", "2", "3", "4", "5", "6"].map((d) => [d, [m]]));
    expect(agruparHorario(todos)).toEqual([{ dias: "Lunes a domingo", horas: ["10:00–14:00"], cerrado: false }]);
  });
});
