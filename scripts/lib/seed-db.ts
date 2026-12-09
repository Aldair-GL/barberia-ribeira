// Datos de ejemplo. Servicios, equipo y horarios salen de site.config.ts;
// clientes y citas son inventados, con un generador de números fijo para que
// cada `db:reset` produzca la misma agenda (cómodo para las capturas).
import siteConfig from "../../site.config";
import type { Db } from "../../src/server/db/connect";
import {
  barberoServicio,
  barberos,
  clientes,
  correosEnviados,
  excepciones,
  horarios,
  recordatorios,
  reservas,
  sellosFidelidad,
  canjesFidelidad,
  servicios,
  type EstadoReserva,
} from "../../src/server/db/schema";
import { codigoCliente, codigoReserva } from "../../src/lib/codigos";
import { aHora, aMinutos, diaSemana, fechaLocal, instanteLocal, sumarDias } from "../../src/lib/fechas";

// Festivos nacionales y de Galicia de ejemplo. Un negocio real tiene que revisar los de su
// ayuntamiento cada año (aquí no se calculan solos).
const FESTIVOS: [string, string][] = [
  ["2026-12-08", "Inmaculada Concepción"],
  ["2026-12-25", "Navidad"],
  ["2027-01-01", "Año Nuevo"],
  ["2027-01-06", "Reyes"],
  ["2027-03-19", "San José"],
  ["2027-03-25", "Jueves Santo"],
  ["2027-03-26", "Viernes Santo"],
  ["2027-05-01", "Fiesta del Trabajo"],
  ["2027-05-17", "Día das Letras Galegas"],
  ["2027-07-25", "Día de Galicia"],
  ["2027-08-15", "Asunción"],
  ["2027-10-12", "Fiesta Nacional"],
  ["2027-11-01", "Todos los Santos"],
  ["2027-12-06", "Día de la Constitución"],
  ["2027-12-08", "Inmaculada Concepción"],
  ["2027-12-25", "Navidad"],
];

const NOMBRES = [
  "Antón Varela", "Uxía Castro", "Diego Souto", "Noa Rial", "Martín Lago", "Sabela Pena",
  "Hugo Bouzas", "Carmen Fraga", "Iago Seoane", "Lucía Barreiro", "Pablo Mosquera", "Alba Otero",
  "Xurxo Teijeiro", "Marta Couceiro", "Adrián Pazos", "Rosa Vilar", "Manuel Iglesias", "Laura Sanmartín",
  "Roi Cancela", "Elena Rey", "Óscar Doval", "Paula Ferreiro", "Daniel Vázquez", "Andrea Lema",
  "Javier Mouriño", "Irene Gestal", "Breogán Liste", "Sara Patiño", "Fernando Carril", "Olalla Freire",
];

// mulberry32: pequeño, rápido y suficiente para datos de ejemplo
function generador(semilla: number) {
  let a = semilla >>> 0;
  const siguiente = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    real: siguiente,
    entero: (max: number) => Math.floor(siguiente() * max),
    elegir: <T>(xs: readonly T[]): T => xs[Math.floor(siguiente() * xs.length)]!,
  };
}

function sinAcentos(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

type Opciones = { ahora?: Date; diasAtras?: number; diasAdelante?: number };

/** Devuelve false si la base ya tenía datos (no toca nada). */
export async function seedDb(db: Db, opciones: Opciones = {}): Promise<boolean> {
  const { ahora = new Date(), diasAtras = 35, diasAdelante = 14 } = opciones;
  const zona = siteConfig.reservas.zonaHoraria;
  const paso = siteConfig.reservas.intervaloMin;
  const azar = generador(20261209);

  if ((await db.$count(servicios)) > 0) return false;

  await db.transaction(async (tx) => {
    // --- catálogo, equipo y horarios (desde site.config.ts)
    const filasServicio = await tx
      .insert(servicios)
      .values(siteConfig.servicios.map((s, orden) => ({ ...s, orden })))
      .returning();
    const servicioPorSlug = new Map(filasServicio.map((s) => [s.slug, s]));

    const filasBarbero = await tx
      .insert(barberos)
      .values(siteConfig.equipo.map(({ slug, nombre, rol, bio, foto, fotoAlt }, orden) => ({ slug, nombre, rol, bio, foto, fotoAlt, orden })))
      .returning();

    const equipo = siteConfig.equipo.map((p, i) => ({
      fila: filasBarbero[i]!,
      servicios: p.servicios.map((slug) => servicioPorSlug.get(slug)!),
      horario: p.horario ?? siteConfig.horario,
    }));

    await tx
      .insert(barberoServicio)
      .values(equipo.flatMap((b) => b.servicios.map((s) => ({ barberoId: b.fila.id, servicioId: s.id }))));

    await tx.insert(horarios).values(
      equipo.flatMap((b) =>
        Object.entries(b.horario).flatMap(([dia, franjas]) =>
          franjas.map((f) => ({ barberoId: b.fila.id, diaSemana: Number(dia), inicio: f.inicio, fin: f.fin })),
        ),
      ),
    );

    // --- festivos y un bloqueo de ejemplo
    const hoy = fechaLocal(ahora, zona);
    await tx.insert(excepciones).values(
      FESTIVOS.map(([fecha, motivo]) => ({
        tipo: "festivo" as const,
        inicio: instanteLocal(fecha, "00:00", zona),
        fin: instanteLocal(sumarDias(fecha, 1), "00:00", zona),
        motivo,
      })),
    );
    const festivos = new Set(FESTIVOS.map(([f]) => f));

    // Valentina tiene formación una tarde de la semana que viene
    let diaFormacion = sumarDias(hoy, 7);
    while (diaSemana(diaFormacion) !== 3 || festivos.has(diaFormacion)) diaFormacion = sumarDias(diaFormacion, 1);
    const valentina = equipo.find((b) => b.fila.slug === "valentina") ?? equipo[0]!;
    const bloqueo = {
      barberoId: valentina.fila.id,
      tipo: "bloqueo" as const,
      inicio: instanteLocal(diaFormacion, "16:00", zona),
      fin: instanteLocal(diaFormacion, "20:30", zona),
      motivo: "Curso de colorimetría",
    };
    await tx.insert(excepciones).values(bloqueo);

    // --- clientes
    const filasCliente = await tx
      .insert(clientes)
      .values(
        NOMBRES.map((nombre, i) => {
          const [pila, apellido] = sinAcentos(nombre).toLowerCase().split(" ") as [string, string];
          return {
            nombre,
            email: `${pila}.${apellido}@example.com`,
            telefono: i % 3 === 0 ? null : `+34 6${String(10000000 + i * 1234567).slice(0, 8)}`,
            codigo: codigoCliente(azar.entero),
            consentimientoEn: new Date(ahora.getTime() - (diasAtras + 30) * 86400000),
          };
        }),
      )
      .returning();
    // unos cuantos clientes vienen mucho más que el resto
    const habituales = filasCliente.slice(0, 8);

    // --- citas: se recorren los huecos de cada barbero y se llenan con cierta probabilidad
    type NuevaReserva = typeof reservas.$inferInsert;
    const citas: NuevaReserva[] = [];
    const codigos = new Set<string>();

    for (let d = -diasAtras; d <= diasAdelante; d++) {
      const fecha = sumarDias(hoy, d);
      if (festivos.has(fecha)) continue;
      const dia = String(diaSemana(fecha)) as keyof typeof siteConfig.horario;

      for (const b of equipo) {
        for (const franja of b.horario[dia] ?? []) {
          let t = aMinutos(franja.inicio);
          const fin = aMinutos(franja.fin);
          while (t < fin) {
            const servicio = azar.elegir(b.servicios);
            const inicio = instanteLocal(fecha, aHora(t), zona);
            const termina = new Date(inicio.getTime() + servicio.duracionMin * 60000);
            // ocupación: alta en el pasado, baja hacia el futuro lejano, más los sábados
            const base = d < 0 ? 0.72 : Math.max(0.12, 0.62 - d * 0.04);
            const prob = dia === "6" ? Math.min(0.95, base + 0.15) : base;
            const cabe = t + servicio.duracionMin <= fin;
            const bloqueada = b.fila.id === bloqueo.barberoId && inicio < bloqueo.fin && termina > bloqueo.inicio;

            if (cabe && !bloqueada && azar.real() < prob) {
              const pasada = termina <= ahora;
              const futuraYa = inicio > ahora;
              let estado: EstadoReserva;
              const r = azar.real();
              if (pasada) estado = r < 0.06 ? "ausencia" : r < 0.1 ? "cancelada" : "completada";
              else if (futuraYa) estado = r < 0.07 ? "cancelada" : r < 0.25 ? "pendiente" : "confirmada";
              else estado = "confirmada"; // en curso ahora mismo

              let codigo = codigoReserva(azar.entero);
              while (codigos.has(codigo)) codigo = codigoReserva(azar.entero);
              codigos.add(codigo);

              const creada = new Date(inicio.getTime() - (1 + azar.entero(10)) * 86400000 - azar.entero(600) * 60000);
              const cliente = azar.real() < 0.45 ? azar.elegir(habituales) : azar.elegir(filasCliente);
              citas.push({
                codigo,
                clienteId: cliente.id,
                barberoId: b.fila.id,
                servicioId: servicio.id,
                inicio,
                fin: termina,
                estado,
                precioCent: servicio.precioCent,
                origen: azar.real() < 0.85 ? "web" : "panel",
                creadaEn: creada,
                actualizadaEn: creada,
                canceladaEn: estado === "cancelada" ? new Date(creada.getTime() + 3600000) : null,
              });
              t += servicio.duracionMin;
              // a veces quedan unos minutos de margen entre cita y cita
              t = Math.ceil(t / paso) * paso;
            } else {
              t += paso;
            }
          }
        }
      }
    }

    const insertadas: (typeof reservas.$inferSelect)[] = [];
    for (let i = 0; i < citas.length; i += 200) {
      insertadas.push(...(await tx.insert(reservas).values(citas.slice(i, i + 200)).returning()));
    }

    // --- sellos (una por cita completada), recordatorios y correos
    const completadas = insertadas.filter((r) => r.estado === "completada");
    for (let i = 0; i < completadas.length; i += 500) {
      await tx
        .insert(sellosFidelidad)
        .values(completadas.slice(i, i + 500).map((r) => ({ clienteId: r.clienteId, reservaId: r.id, creadoEn: r.fin })));
    }

    // canjes: cada cliente ya ha gastado sus premios, menos uno de cada cinco, que tiene
    // uno pendiente para que el botón de canjear del panel se vea con datos de ejemplo
    const porPremio = siteConfig.fidelidad.sellosParaPremio;
    const sellosPorCliente = new Map<number, Date[]>();
    for (const r of completadas.sort((a, b) => a.fin.getTime() - b.fin.getTime())) {
      sellosPorCliente.set(r.clienteId, [...(sellosPorCliente.get(r.clienteId) ?? []), r.fin]);
    }
    const filasCanje = [...sellosPorCliente].flatMap(([clienteId, fechas], i) => {
      const premios = Math.floor(fechas.length / porPremio) - (i % 5 === 0 ? 1 : 0);
      return Array.from({ length: Math.max(0, premios) }, (_, k) => ({
        clienteId,
        sellosUsados: porPremio,
        creadoEn: fechas[(k + 1) * porPremio - 1]!,
      }));
    });
    if (filasCanje.length) await tx.insert(canjesFidelidad).values(filasCanje);

    const recordables = insertadas.filter((r) => r.estado !== "cancelada" && r.creadaEn < r.inicio);
    const filasRecordatorio = recordables.map((r) => {
      // la víspera a las 10:00 (el cron de Vercel gratis va una vez al día)
      const programado = instanteLocal(sumarDias(fechaLocal(r.inicio, zona), -1), "10:00", zona);
      const enviado = programado <= ahora;
      return {
        reservaId: r.id,
        programadoPara: programado,
        estado: enviado ? ("enviado" as const) : ("pendiente" as const),
        intentos: enviado ? 1 : 0,
        enviadoEn: enviado ? programado : null,
      };
    });
    for (let i = 0; i < filasRecordatorio.length; i += 500) {
      await tx.insert(recordatorios).values(filasRecordatorio.slice(i, i + 500));
    }

    // correos simulados de la última semana, para que el panel no salga vacío
    const clientePorId = new Map(filasCliente.map((c) => [c.id, c]));
    const semana = new Date(ahora.getTime() - 7 * 86400000);
    const recientes = insertadas.filter((r) => r.origen === "web" && r.creadaEn >= semana && r.creadaEn <= ahora);
    if (recientes.length) {
      await tx.insert(correosEnviados).values(
        recientes.map((r) => ({
          reservaId: r.id,
          destinatario: clientePorId.get(r.clienteId)!.email,
          asunto: `Cita confirmada · ${r.codigo}`,
          tipo: "confirmacion" as const,
          cuerpo: `Correo de ejemplo generado por el seed para la cita ${r.codigo}.`,
          simulado: true,
          enviadoEn: r.creadaEn,
        })),
      );
    }
  });

  return true;
}
