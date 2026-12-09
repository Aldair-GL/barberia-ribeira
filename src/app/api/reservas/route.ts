import { getDb } from "@/server/db";
import { exigirJsonMismoOrigen, ipDe, json, leerJson, respuestaDeError } from "@/server/http";
import { crearReserva } from "@/server/reservas";
import { hashIp, limitar } from "@/server/seguridad/limites";

// POST /api/reservas — crea una cita y devuelve el código y el enlace privado para gestionarla
export async function POST(req: Request) {
  try {
    exigirJsonMismoOrigen(req);
    const datos = await leerJson(req);
    const db = await getDb();
    // 6 reservas cada 10 minutos por IP: de sobra para una persona, poco para un bot
    await limitar(db, `reservar:${hashIp(ipDe(req))}`, 6, 600);

    const r = await crearReserva(db, datos);
    return json(
      {
        codigo: r.codigo,
        token: r.token,
        estado: r.estado,
        inicio: r.inicio.toISOString(),
        fin: r.fin.toISOString(),
        servicio: r.servicio.nombre,
        barbero: r.barbero.nombre,
        precioCent: r.precioCent,
        clienteCodigo: r.clienteCodigo,
      },
      201,
    );
  } catch (e) {
    return respuestaDeError(e);
  }
}
