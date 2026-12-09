import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { instanteLocal } from "@/lib/fechas";
import { connect, type Db } from "@/server/db/connect";
import { barberos, clientes, recordatorios, reservas, tokensReserva } from "@/server/db/schema";
import { ErrorDeDominio } from "@/server/errores";
import { crearReserva } from "@/server/reservas";
import { hashToken } from "@/server/seguridad/tokens";
import { hashIp, limitar } from "@/server/seguridad/limites";
import { migrateDb } from "../../scripts/lib/migrate-db";
import { seedDb } from "../../scripts/lib/seed-db";

const Z = "Europe/Madrid";
let db: Db;
let close: () => Promise<void>;
const ids: Record<string, number> = {};

// el seed llena la agenda en diciembre de 2026; aquí se reserva en febrero de 2027, con la agenda vacía
const AHORA = instanteLocal("2027-02-01", "09:00", Z); // lunes
const en = (fecha: string, hora: string) => instanteLocal(fecha, hora, Z).toISOString();

let n = 0;
function datos(cambios: Record<string, unknown> = {}) {
  n++;
  return {
    servicio: "corte",
    barbero: "mateo",
    inicio: en("2027-02-02", "10:00"),
    nombre: `Cliente ${n}`,
    email: `cliente${n}@example.com`,
    telefono: "",
    consentimiento: true,
    ...cambios,
  };
}

async function fallo(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof ErrorDeDominio) return e.codigo;
    if (e instanceof ZodError) return "zod";
    throw e;
  }
}

beforeAll(async () => {
  ({ db, close } = await connect("pglite:memory"));
  await migrateDb(db, "pglite");
  await seedDb(db, { ahora: new Date("2026-12-09T12:00:00Z") });
  for (const b of await db.select().from(barberos)) ids[b.slug] = b.id;
}, 60_000);

afterAll(async () => {
  await close();
});

describe("crear una reserva", () => {
  it("guarda la cita, el cliente, el hash del token y el recordatorio de la víspera", async () => {
    const r = await crearReserva(db, datos(), AHORA);
    expect(r.codigo).toMatch(/^RB-[A-Z2-9]{5}$/);
    expect(r.estado).toBe("confirmada");
    expect(r.barbero.nombre).toBe("Mateo");
    expect(r.fin.toISOString()).toBe(en("2027-02-02", "10:30"));

    const [cita] = await db.select().from(reservas).where(eq(reservas.codigo, r.codigo));
    expect(cita!.precioCent).toBe(1600);

    // en la base de datos está el hash, nunca el token
    const tokens = await db.select().from(tokensReserva).where(eq(tokensReserva.reservaId, cita!.id));
    expect(tokens).toHaveLength(1);
    expect(tokens[0]!.hash).toBe(hashToken(r.token));
    expect(tokens[0]!.hash).not.toContain(r.token);

    const [rec] = await db.select().from(recordatorios).where(eq(recordatorios.reservaId, cita!.id));
    expect(rec!.programadoPara.toISOString()).toBe(en("2027-02-01", "10:00"));
  });

  it("un cliente que vuelve (aunque escriba el correo en mayúsculas) no se duplica", async () => {
    const a = await crearReserva(db, datos({ email: "vuelve@example.com", inicio: en("2027-02-03", "10:00") }), AHORA);
    const b = await crearReserva(
      db,
      datos({ email: "VUELVE@Example.com", nombre: "Nombre nuevo", inicio: en("2027-02-03", "11:00") }),
      AHORA,
    );
    expect(b.clienteCodigo).toBe(a.clienteCodigo);
    const filas = await db.select().from(clientes).where(sql`lower(${clientes.email}) = 'vuelve@example.com'`);
    expect(filas).toHaveLength(1);
    expect(filas[0]!.nombre).toBe("Nombre nuevo");
  });

  it("no crea recordatorio si la víspera a las 10:00 ya ha pasado", async () => {
    const mediodia = instanteLocal("2027-02-01", "12:00", Z);
    const r = await crearReserva(db, datos({ inicio: en("2027-02-02", "17:00"), barbero: "joel" }), mediodia);
    const [cita] = await db.select().from(reservas).where(eq(reservas.codigo, r.codigo));
    const recs = await db.select().from(recordatorios).where(eq(recordatorios.reservaId, cita!.id));
    expect(recs).toEqual([]);
  });
});

describe("lo que no se puede reservar", () => {
  it("una hora ya cogida", async () => {
    expect(await fallo(crearReserva(db, datos(), AHORA))).toBe("ocupado"); // 10:00 del martes ya es de Mateo
  });

  it("una hora fuera del horario, en el descanso o que no cae en la rejilla", async () => {
    expect(await fallo(crearReserva(db, datos({ inicio: en("2027-02-02", "14:30") }), AHORA))).toBe("ocupado");
    expect(await fallo(crearReserva(db, datos({ inicio: en("2027-02-02", "08:00") }), AHORA))).toBe("ocupado");
    expect(await fallo(crearReserva(db, datos({ inicio: en("2027-02-02", "10:07") }), AHORA))).toBe("ocupado");
    expect(await fallo(crearReserva(db, datos({ inicio: en("2027-02-01", "11:00") }), AHORA))).toBe("ocupado"); // lunes
  });

  it("una hora pasada o con menos antelación de la mínima", async () => {
    const tarde = instanteLocal("2027-02-02", "11:30", Z);
    expect(await fallo(crearReserva(db, datos({ inicio: en("2027-02-02", "12:00") }), tarde))).toBe("ocupado");
    expect(await fallo(crearReserva(db, datos({ inicio: en("2027-02-02", "11:00") }), tarde))).toBe("ocupado");
  });

  it("con un barbero que no hace ese servicio", async () => {
    expect(await fallo(crearReserva(db, datos({ servicio: "corte-infantil", barbero: "mateo" }), AHORA))).toBe("invalido");
  });

  it("datos incompletos o sin consentimiento", async () => {
    expect(await fallo(crearReserva(db, datos({ consentimiento: false }), AHORA))).toBe("zod");
    expect(await fallo(crearReserva(db, datos({ email: "no-es-un-correo" }), AHORA))).toBe("zod");
    expect(await fallo(crearReserva(db, datos({ nombre: " " }), AHORA))).toBe("zod");
    expect(await fallo(crearReserva(db, datos({ telefono: "abc" }), AHORA))).toBe("zod");
  });

  it("si el campo trampa viene relleno, se rechaza sin decir por qué", async () => {
    try {
      await crearReserva(db, datos({ empresa: "Bots SL", inicio: en("2027-02-04", "10:00") }), AHORA);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ErrorDeDominio);
      expect((e as Error).message).not.toMatch(/empresa|trampa/i);
    }
  });
});

describe("concurrencia", () => {
  it("cinco personas a la vez a la misma hora con el mismo barbero: solo entra una", async () => {
    const intentos = Array.from({ length: 5 }, () =>
      crearReserva(db, datos({ barbero: "valentina", inicio: en("2027-02-09", "12:00") }), AHORA),
    );
    const resultados = await Promise.allSettled(intentos);
    const bien = resultados.filter((r) => r.status === "fulfilled");
    expect(bien).toHaveLength(1);
    for (const r of resultados) {
      if (r.status === "rejected") expect((r.reason as ErrorDeDominio).codigo).toBe("ocupado");
    }
    const total = await db.$count(
      reservas,
      sql`${reservas.inicio} = ${en("2027-02-09", "12:00")} and ${reservas.estado} <> 'cancelada'`,
    );
    expect(total).toBe(1);
  });

  it("con «el primero libre», cada uno se lleva un barbero distinto hasta que no quedan", async () => {
    // martes por la mañana trabajan Mateo e Valentina (Joel solo por la tarde)
    const intentos = Array.from({ length: 4 }, () =>
      crearReserva(db, datos({ barbero: null, inicio: en("2027-02-16", "11:00") }), AHORA),
    );
    const resultados = await Promise.allSettled(intentos);
    const bien = resultados.flatMap((r) => (r.status === "fulfilled" ? [r.value.barbero.nombre] : []));
    expect(bien.sort()).toEqual(["Mateo", "Valentina"]);
    expect(resultados.filter((r) => r.status === "rejected")).toHaveLength(2);
  });

  it("«el primero libre» reparte: va al que menos citas tiene ese día", async () => {
    // Mateo con dos citas el miércoles 17 y Valentina con ninguna
    await crearReserva(db, datos({ barbero: "mateo", inicio: en("2027-02-17", "10:00") }), AHORA);
    await crearReserva(db, datos({ barbero: "mateo", inicio: en("2027-02-17", "10:30") }), AHORA);
    const r = await crearReserva(db, datos({ barbero: null, inicio: en("2027-02-17", "12:00") }), AHORA);
    expect(r.barbero.nombre).toBe("Valentina");
  });
});

describe("límite de peticiones", () => {
  it("corta al pasar del máximo dentro de la ventana y se reinicia en la siguiente", async () => {
    const t = new Date("2027-02-01T10:00:05Z");
    await limitar(db, "prueba:1", 2, 60, t);
    await limitar(db, "prueba:1", 2, 60, t);
    expect(await fallo(limitar(db, "prueba:1", 2, 60, t))).toBe("demasiadas");
    expect(await fallo(limitar(db, "prueba:1", 2, 60, new Date("2027-02-01T10:01:05Z")))).toBe("ok");
  });

  it("la IP se guarda como hash, no en claro", () => {
    const h = hashIp("203.0.113.7");
    expect(h).not.toContain("203.0.113.7");
    expect(h).toHaveLength(32);
    expect(hashIp("203.0.113.7")).toBe(h);
    expect(hashIp("203.0.113.8")).not.toBe(h);
  });
});
