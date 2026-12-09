import { describe, expect, it } from "vitest";
import {
  elegirBarbero,
  huecosDeDias,
  huecosDelDia,
  ventanaReservable,
  type BarberoHorario,
  type EntradaDia,
} from "@/lib/disponibilidad";
import { instanteLocal } from "@/lib/fechas";

const Z = "Europe/Madrid";
const en = (fecha: string, hora: string) => instanteLocal(fecha, hora, Z);

// lunes 1 de febrero de 2027, 09:00 en A Coruña
const AHORA = en("2027-02-01", "09:00");
const MARTES = "2027-02-02";

const reglas = { zonaHoraria: Z, intervaloMin: 15, antelacionMinMin: 60, diasVista: 30 };

// mañana y tarde con descanso de 14:00 a 16:00, de martes a sábado
const partido = { inicio: "10:00", fin: "14:00" };
const tarde = { inicio: "16:00", fin: "20:00" };
const mateo: BarberoHorario = { id: 1, horario: { 2: [partido, tarde], 3: [partido, tarde], 6: [{ inicio: "09:30", fin: "14:00" }] } };
const valentina: BarberoHorario = { id: 2, horario: { 2: [partido], 3: [partido, tarde] } };

function entrada(cambios: Partial<EntradaDia> = {}): EntradaDia {
  return {
    fecha: MARTES,
    duracionMin: 30,
    ahora: AHORA,
    reglas,
    barberos: [mateo],
    excepciones: [],
    ocupadas: [],
    ...cambios,
  };
}

const horas = (e: EntradaDia) => huecosDelDia(e).map((h) => h.hora);

describe("rejilla y horario", () => {
  it("ofrece huecos cada 15 minutos dentro de cada franja", () => {
    const h = horas(entrada());
    expect(h[0]).toBe("10:00");
    expect(h).toContain("10:15");
    expect(h).toContain("16:00");
    // 4 h de mañana con un servicio de 30 min: de 10:00 a 13:30 → 15 huecos; tarde igual
    expect(h).toHaveLength(30);
  });

  it("el servicio tiene que caber entero antes del descanso y del cierre", () => {
    const h = horas(entrada({ duracionMin: 45 }));
    expect(h).toContain("13:15");
    expect(h).not.toContain("13:30"); // acabaría a las 14:15, ya en el descanso
    expect(h).toContain("19:15");
    expect(h).not.toContain("19:30");
  });

  it("nada a la hora del descanso", () => {
    const h = horas(entrada());
    expect(h.some((x) => x >= "14:00" && x < "16:00")).toBe(false);
  });

  it("un servicio más largo que la franja no tiene huecos", () => {
    expect(horas(entrada({ duracionMin: 300 }))).toEqual([]);
  });

  it("la rejilla arranca en el inicio de la franja aunque no sea en punto", () => {
    const h = horas(entrada({ fecha: "2027-02-06", duracionMin: 30 })); // sábado, abre a las 09:30
    expect(h[0]).toBe("09:30");
    expect(h).toContain("09:45");
  });

  it("los días que el barbero no trabaja no hay huecos", () => {
    expect(horas(entrada({ fecha: "2027-02-07" }))).toEqual([]); // domingo
    expect(horas(entrada({ fecha: "2027-02-04" }))).toEqual([]); // jueves: no tiene horario
  });

  it("los instantes salen bien convertidos a la hora de Madrid", () => {
    const [primero] = huecosDelDia(entrada());
    expect(primero!.inicio.toISOString()).toBe("2027-02-02T09:00:00.000Z");
    expect(primero!.fin.toISOString()).toBe("2027-02-02T09:30:00.000Z");
  });

  it("en verano también (cambia el desfase con UTC)", () => {
    const julio = entrada({ fecha: "2027-07-06", ahora: en("2027-07-01", "09:00") });
    expect(huecosDelDia(julio)[0]!.inicio.toISOString()).toBe("2027-07-06T08:00:00.000Z");
  });
});

describe("festivos, bloqueos y citas", () => {
  it("un festivo del local cierra el día entero", () => {
    const festivo = { barberoId: null, inicio: en(MARTES, "00:00"), fin: en("2027-02-03", "00:00") };
    expect(horas(entrada({ barberos: [mateo, valentina], excepciones: [festivo] }))).toEqual([]);
  });

  it("un bloqueo de un barbero solo le afecta a él", () => {
    const bloqueo = { barberoId: 1, inicio: en(MARTES, "10:00"), fin: en(MARTES, "12:00") };
    const huecos = huecosDelDia(entrada({ barberos: [mateo, valentina], excepciones: [bloqueo] }));
    const diez = huecos.find((h) => h.hora === "10:00")!;
    expect(diez.barberos).toEqual([2]);
    const doce = huecos.find((h) => h.hora === "12:00")!;
    expect(doce.barberos).toEqual([1, 2]);
  });

  it("un bloqueo parcial quita los huecos que lo pisarían, no solo los que empiezan dentro", () => {
    const bloqueo = { barberoId: 1, inicio: en(MARTES, "11:00"), fin: en(MARTES, "11:30") };
    const h = horas(entrada({ excepciones: [bloqueo] }));
    expect(h).toContain("10:30"); // acaba justo a las 11:00
    expect(h).not.toContain("10:45"); // acabaría a las 11:15
    expect(h).not.toContain("11:15");
    expect(h).toContain("11:30");
  });

  it("una cita ocupa su hueco y los que la pisarían", () => {
    const cita = { barberoId: 1, inicio: en(MARTES, "12:00"), fin: en(MARTES, "12:45") };
    const h = horas(entrada({ ocupadas: [cita] }));
    expect(h).toContain("11:30");
    expect(h).not.toContain("11:45");
    expect(h).not.toContain("12:00");
    expect(h).not.toContain("12:30");
    expect(h).toContain("12:45");
  });

  it("las citas de otro barbero no le quitan huecos", () => {
    const cita = { barberoId: 2, inicio: en(MARTES, "10:00"), fin: en(MARTES, "10:30") };
    expect(horas(entrada({ ocupadas: [cita] }))).toContain("10:00");
  });

  it("si está todo cogido, no hay huecos", () => {
    const dia = { barberoId: 1, inicio: en(MARTES, "10:00"), fin: en(MARTES, "20:00") };
    expect(horas(entrada({ ocupadas: [dia] }))).toEqual([]);
  });
});

describe("antelación y ventana de reserva", () => {
  it("hoy solo a partir de la antelación mínima", () => {
    // martes a las 11:50: con 60 min de antelación el primer hueco es a las 13:00
    const h = horas(entrada({ ahora: en(MARTES, "11:50") }));
    expect(h[0]).toBe("13:00");
    expect(h).not.toContain("12:45");
  });

  it("antelación cero permite reservar el hueco que empieza ahora mismo", () => {
    const h = horas(entrada({ ahora: en(MARTES, "12:00"), reglas: { ...reglas, antelacionMinMin: 0 } }));
    expect(h[0]).toBe("12:00");
  });

  it("los días pasados no tienen huecos", () => {
    expect(horas(entrada({ ahora: en("2027-02-03", "09:00") }))).toEqual([]);
  });

  it("no se reserva más allá de diasVista", () => {
    const r = { ...reglas, diasVista: 5 };
    expect(ventanaReservable(AHORA, r)).toEqual({ desde: "2027-02-01", hasta: "2027-02-06" });
    expect(horas(entrada({ reglas: r, fecha: "2027-02-06" }))).not.toEqual([]);
    expect(horas(entrada({ reglas: r, fecha: "2027-02-09" }))).toEqual([]);
  });

  it("de madrugada «hoy» es el día de Madrid, no el de UTC", () => {
    // 23:30 UTC del lunes = 00:30 del martes en Madrid
    const ahora = new Date("2027-02-01T23:30:00Z");
    expect(ventanaReservable(ahora, reglas).desde).toBe(MARTES);
  });
});

describe("el primero libre", () => {
  it("junta a todos los barberos libres en cada hora", () => {
    const huecos = huecosDelDia(entrada({ barberos: [mateo, valentina] }));
    expect(huecos.find((h) => h.hora === "10:00")!.barberos).toEqual([1, 2]);
    expect(huecos.find((h) => h.hora === "16:00")!.barberos).toEqual([1]); // Valentina no trabaja el martes por la tarde
    // sin horas repetidas y en orden
    const hs = huecos.map((h) => h.hora);
    expect(hs).toEqual([...new Set(hs)].sort());
  });

  it("asigna al que menos citas tiene ese día", () => {
    expect(elegirBarbero([1, 2, 3], new Map([[1, 5], [2, 2], [3, 4]]))).toBe(2);
  });

  it("si empatan, al primero del equipo", () => {
    expect(elegirBarbero([3, 1, 2], new Map())).toBe(3);
  });

  it("puede descartar a quien acaba de perder el hueco", () => {
    expect(elegirBarbero([1, 2], new Map([[1, 0], [2, 9]]), new Set([1]))).toBe(2);
    expect(elegirBarbero([1], new Map(), new Set([1]))).toBeNull();
  });
});

describe("varios días", () => {
  it("devuelve un mapa por fecha, con los cerrados vacíos", () => {
    const dias = huecosDeDias({ ...entrada(), desde: "2027-02-01", dias: 7 });
    expect([...dias.keys()]).toEqual([
      "2027-02-01", "2027-02-02", "2027-02-03", "2027-02-04", "2027-02-05", "2027-02-06", "2027-02-07",
    ]);
    expect(dias.get("2027-02-01")).toEqual([]); // lunes, cerrado
    expect(dias.get("2027-02-02")!.length).toBeGreaterThan(0);
    expect(dias.get("2027-02-07")).toEqual([]); // domingo
  });
});
