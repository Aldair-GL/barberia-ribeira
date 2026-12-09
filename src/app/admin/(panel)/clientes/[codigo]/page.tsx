import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import siteConfig from "@config";
import { precio } from "@/lib/formato";
import { exigirAdmin } from "@/server/admin/auth";
import { fichaCliente } from "@/server/admin/informes";
import { getDb } from "@/server/db";
import styles from "../../../admin.module.css";

export const metadata: Metadata = { title: "Ficha de cliente" };

const Z = siteConfig.reservas.zonaHoraria;
const fmt = new Intl.DateTimeFormat("es-ES", { timeZone: Z, dateStyle: "medium", timeStyle: "short" });
const ESTADO: Record<string, string> = {
  pendiente: "Pendiente",
  confirmada: "Confirmada",
  completada: "Atendida",
  ausencia: "No vino",
  cancelada: "Cancelada",
};
const TIPO: Record<string, string> = {
  confirmacion: "Confirmación",
  recordatorio: "Recordatorio",
  cambio: "Cambio",
  cancelacion: "Cancelación",
};

export default async function Ficha({ params }: PageProps<"/admin/clientes/[codigo]">) {
  await exigirAdmin();
  const { codigo } = await params;
  const ficha = await fichaCliente(await getDb(), codigo.toUpperCase());
  if (!ficha) notFound();
  const { cliente, historial, correos } = ficha;
  const visitas = historial.filter((r) => r.estado === "completada");
  const gasto = visitas.reduce((a, r) => a + r.precioCent, 0);
  const tel = cliente.telefono?.replace(/[^\d+]/g, "");

  return (
    <>
      <p>
        <Link href="/admin/clientes">← Clientes</Link>
      </p>
      <div className={styles.cabecera}>
        <h1>{cliente.nombre}</h1>
        <p className={styles.suave}>
          <a href={`mailto:${cliente.email}`}>{cliente.email}</a>
          {tel && (
            <>
              {" · "}
              <a href={`tel:${tel}`} className="cifras">
                {cliente.telefono}
              </a>
            </>
          )}
          {" · código "}
          <span className="cifras">{cliente.codigo}</span>
        </p>
      </div>

      <dl className={styles.cifrasRejilla}>
        <div className={styles.cifra}>
          <dt>Visitas</dt>
          <dd className="cifras">{visitas.length}</dd>
        </div>
        <div className={styles.cifra}>
          <dt>No vino</dt>
          <dd className="cifras">{historial.filter((r) => r.estado === "ausencia").length}</dd>
        </div>
        <div className={styles.cifra}>
          <dt>Gastado</dt>
          <dd className="cifras">{precio(gasto)}</dd>
        </div>
        <div className={styles.cifra}>
          <dt>Cliente desde</dt>
          <dd className="cifras">{new Intl.DateTimeFormat("es-ES", { timeZone: Z, month: "short", year: "numeric" }).format(cliente.creadoEn)}</dd>
        </div>
      </dl>

      <section className={styles.seccion} aria-labelledby="historial">
        <h2 id="historial">Citas</h2>
        <div className={styles.tablaMarco}>
          <table className={styles.tabla}>
            <thead>
              <tr>
                <th>Cuándo</th>
                <th>Servicio</th>
                <th>Con</th>
                <th>Estado</th>
                <th>Código</th>
              </tr>
            </thead>
            <tbody>
              {historial.map((r) => (
                <tr key={r.id}>
                  <td className="cifras">{fmt.format(r.inicio)}</td>
                  <td>{r.servicio}</td>
                  <td>{r.barbero}</td>
                  <td>
                    <span className={styles.estado} data-estado={r.estado}>
                      {ESTADO[r.estado]}
                    </span>
                  </td>
                  <td className="cifras">{r.codigo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className={styles.seccion} aria-labelledby="correos">
        <h2 id="correos">Correos</h2>
        {correos.length === 0 ? (
          <p className={styles.suave}>Ninguno todavía.</p>
        ) : (
          <ul className={styles.diaLista}>
            {correos.map((c) => (
              <li key={c.id}>
                <b className="cifras">{fmt.format(c.enviadoEn)}</b>
                <span>
                  {TIPO[c.tipo]}: {c.asunto}
                  {c.simulado && " (simulado)"}
                  {c.error && ` · falló: ${c.error}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
