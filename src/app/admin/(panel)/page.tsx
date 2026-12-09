import type { Metadata } from "next";
import Link from "next/link";
import siteConfig from "@config";
import { diaSemana, fechaLocal, horaLocal, instanteLocal, sumarDias } from "@/lib/fechas";
import { precio } from "@/lib/formato";
import { accionesPosibles, citasEntre, type CitaAgenda } from "@/server/admin/agenda";
import { exigirAdmin } from "@/server/admin/auth";
import { equipoTodo } from "@/server/admin/catalogo";
import { getDb } from "@/server/db";
import styles from "../admin.module.css";
import { BotonesCita } from "./BotonesCita";

export const metadata: Metadata = { title: "Agenda" };

const Z = siteConfig.reservas.zonaHoraria;
const ESTADO: Record<string, string> = {
  pendiente: "Pendiente",
  confirmada: "Confirmada",
  completada: "Atendida",
  ausencia: "No vino",
  cancelada: "Cancelada",
};
const fmtLargo = new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const fmtCorto = new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "short", day: "numeric" });
const deFecha = (f: string) => new Date(`${f}T12:00:00Z`);

export default async function Agenda({ searchParams }: PageProps<"/admin">) {
  await exigirAdmin();
  const q = await searchParams;
  const ahora = new Date();
  const hoy = fechaLocal(ahora, Z);
  const dia = typeof q.dia === "string" && /^\d{4}-\d{2}-\d{2}$/.test(q.dia) ? q.dia : hoy;
  const semana = q.vista === "semana";
  const canceladas = q.canceladas === "1";

  const db = await getDb();
  const equipo = (await equipoTodo(db)).filter((b) => b.activo);
  const barbero = equipo.find((b) => b.slug === q.barbero);

  const lunes = sumarDias(dia, -((diaSemana(dia) + 6) % 7));
  const desde = semana ? lunes : dia;
  const dias = semana ? 7 : 1;
  const todas = await citasEntre(db, instanteLocal(desde, "00:00", Z), instanteLocal(sumarDias(desde, dias), "00:00", Z), barbero?.id);
  const citas = canceladas ? todas : todas.filter((c) => c.estado !== "cancelada");
  const activas = todas.filter((c) => c.estado !== "cancelada");

  const enlace = (cambios: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const v = { dia, vista: semana ? "semana" : undefined, barbero: barbero?.slug, canceladas: canceladas ? "1" : undefined, ...cambios };
    for (const [k, val] of Object.entries(v)) if (val) p.set(k, val);
    const s = p.toString();
    return s ? `/admin?${s}` : "/admin";
  };
  const paso = semana ? 7 : 1;

  return (
    <>
      <div className={styles.cabecera}>
        <h1>
          {semana
            ? `Semana del ${fmtLargo.format(deFecha(lunes)).replace(/^\w+, /, "")}`
            : dia === hoy
              ? `Hoy, ${fmtLargo.format(deFecha(dia))}`
              : fmtLargo.format(deFecha(dia))}
        </h1>
        <div className={styles.filtros}>
          <Link className={styles.chip} href={enlace({ dia: sumarDias(dia, -paso) })}>
            ← Anterior
          </Link>
          <Link className={styles.chip} href={enlace({ dia: undefined })} aria-current={dia === hoy}>
            Hoy
          </Link>
          <Link className={styles.chip} href={enlace({ dia: sumarDias(dia, paso) })}>
            Siguiente →
          </Link>
        </div>
      </div>

      <div className={styles.filtros} role="group" aria-label="Vista y barbero">
        <Link className={styles.chip} href={enlace({ vista: undefined })} aria-current={!semana}>
          Día
        </Link>
        <Link className={styles.chip} href={enlace({ vista: "semana" })} aria-current={semana}>
          Semana
        </Link>
        <span aria-hidden="true"> </span>
        <Link className={styles.chip} href={enlace({ barbero: undefined })} aria-current={!barbero}>
          Todo el equipo
        </Link>
        {equipo.map((b) => (
          <Link key={b.slug} className={styles.chip} href={enlace({ barbero: b.slug })} aria-current={barbero?.id === b.id}>
            {b.nombre}
          </Link>
        ))}
        <Link className={styles.chip} href={enlace({ canceladas: canceladas ? undefined : "1" })} aria-current={canceladas}>
          {canceladas ? "Ocultar canceladas" : "Ver canceladas"}
        </Link>
      </div>

      <dl className={styles.cifrasRejilla}>
        <div className={styles.cifra}>
          <dt>Citas</dt>
          <dd className="cifras">{activas.length}</dd>
        </div>
        <div className={styles.cifra}>
          <dt>Por confirmar</dt>
          <dd className="cifras">{activas.filter((c) => c.estado === "pendiente").length}</dd>
        </div>
        <div className={styles.cifra}>
          <dt>Caja prevista</dt>
          <dd className="cifras">
            {precio(activas.filter((c) => c.estado !== "ausencia").reduce((a, c) => a + c.precioCent, 0))}
          </dd>
        </div>
      </dl>

      {semana ? (
        <div className={styles.semana}>
          {Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i)).map((f) => {
            const delDia = citas.filter((c) => fechaLocal(c.inicio, Z) === f);
            return (
              <section key={f} className={styles.dia} data-hoy={f === hoy || undefined} aria-labelledby={`dia-${f}`}>
                <h2 id={`dia-${f}`}>
                  <Link href={enlace({ dia: f, vista: undefined })}>{fmtCorto.format(deFecha(f)).replace(".", "")}</Link>
                </h2>
                {delDia.length === 0 ? (
                  <p className={styles.suave}>—</p>
                ) : (
                  <ul className={styles.diaLista}>
                    {delDia.map((c) => (
                      <li key={c.codigo} data-estado={c.estado}>
                        <b className="cifras">{horaLocal(c.inicio, Z)}</b>
                        <span>
                          {c.cliente.nombre} · {c.barbero}
                          {c.estado === "pendiente" && " · por confirmar"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      ) : citas.length === 0 ? (
        <p className={styles.suave}>No hay citas este día.</p>
      ) : (
        <ol className={styles.citas}>
          {citas.map((c) => (
            <FilaCita key={c.codigo} c={c} ahora={ahora} />
          ))}
        </ol>
      )}
    </>
  );
}

function FilaCita({ c, ahora }: { c: CitaAgenda; ahora: Date }) {
  const tel = c.cliente.telefono?.replace(/[^\d+]/g, "");
  return (
    <li className={styles.cita} data-estado={c.estado}>
      <p className={`${styles.citaHora} cifras`}>
        {horaLocal(c.inicio, Z)}
        <small>hasta {horaLocal(c.fin, Z)}</small>
      </p>
      <div>
        <p className={styles.citaQuien}>
          <Link href={`/admin/clientes/${c.cliente.codigo}`}>{c.cliente.nombre}</Link>{" "}
          <span className={styles.estado} data-estado={c.estado}>
            {ESTADO[c.estado]}
          </span>
        </p>
        <p className={styles.citaDetalle}>
          {c.servicio} con {c.barbero} · <span className="cifras">{precio(c.precioCent)}</span> · {c.codigo}
          {tel && (
            <>
              {" · "}
              <a href={`tel:${tel}`} className="cifras">
                {c.cliente.telefono}
              </a>
            </>
          )}
        </p>
      </div>
      <div className={styles.citaAcciones}>
        <BotonesCita codigo={c.codigo} acciones={accionesPosibles(c, ahora)} />
      </div>
    </li>
  );
}
