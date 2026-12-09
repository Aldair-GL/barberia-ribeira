import { describe, expect, it } from "vitest";
import { codigoReserva, ALFABETO } from "@/lib/codigos";
import { aHora, aMinutos, diaSemana, fechaLocal, horaLocal, instanteLocal, sumarDias } from "@/lib/fechas";

const MADRID = "Europe/Madrid";

describe("fechas en la zona del negocio", () => {
  it("convierte hora local a instante en invierno (UTC+1) y en verano (UTC+2)", () => {
    expect(instanteLocal("2027-01-15", "10:00", MADRID).toISOString()).toBe("2027-01-15T09:00:00.000Z");
    expect(instanteLocal("2027-07-15", "10:00", MADRID).toISOString()).toBe("2027-07-15T08:00:00.000Z");
  });

  it("aguanta los días de cambio de hora", () => {
    // 28 de marzo de 2027: a las 02:00 pasan a ser las 03:00
    expect(instanteLocal("2027-03-28", "10:00", MADRID).toISOString()).toBe("2027-03-28T08:00:00.000Z");
    expect(instanteLocal("2027-03-28", "00:00", MADRID).toISOString()).toBe("2027-03-27T23:00:00.000Z");
    // 31 de octubre de 2027: a las 03:00 vuelven a ser las 02:00
    expect(instanteLocal("2027-10-31", "10:00", MADRID).toISOString()).toBe("2027-10-31T09:00:00.000Z");
  });

  it("ida y vuelta: instante → fecha y hora locales", () => {
    const i = instanteLocal("2027-06-01", "19:45", MADRID);
    expect(fechaLocal(i, MADRID)).toBe("2027-06-01");
    expect(horaLocal(i, MADRID)).toBe("19:45");
    // las 23:30 UTC del 31 de diciembre ya son 1 de enero en Madrid
    expect(fechaLocal(new Date("2026-12-31T23:30:00Z"), MADRID)).toBe("2027-01-01");
  });

  it("días de la semana y aritmética de fechas", () => {
    expect(diaSemana("2026-12-09")).toBe(3);
    expect(sumarDias("2026-12-30", 3)).toBe("2027-01-02");
    expect(sumarDias("2027-03-01", -1)).toBe("2027-02-28");
    expect(aMinutos("20:30")).toBe(1230);
    expect(aHora(570)).toBe("09:30");
  });
});

describe("códigos", () => {
  it("usa solo caracteres que no se confunden", () => {
    for (let i = 0; i < 200; i++) {
      const c = codigoReserva();
      expect(c).toMatch(new RegExp(`^RB-[${ALFABETO}]{5}$`));
    }
  });
});
