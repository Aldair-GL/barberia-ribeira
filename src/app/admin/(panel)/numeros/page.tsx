import type { Metadata } from "next";
import Link from "next/link";
import siteConfig from "@config";
import { fechaLocal, instanteLocal } from "@/lib/fechas";
import { precio } from "@/lib/formato";
import { exigirAdmin } from "@/server/admin/auth";
import { resumen } from "@/server/admin/informes";
import { getDb } from "@/server/db";
import styles from "../../admin.module.css";

export const metadata: Metadata = { title: "Números" };

const Z = siteConfig.reservas.zonaHoraria;

function mesDe(clave: string) {
  const [a, m] = clave.split("-").map(Number) as [number, number];
  const sig = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
  const ant = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
  return { desde: instanteLocal(`${clave}-01`, "00:00", Z), hasta: instanteLocal(`${sig}-01`, "00:00", Z), sig, ant };
}

const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : "—");

export default async function Numeros({ searchParams }: PageProps<"/admin/numeros">) {
  await exigirAdmin();
  const { mes } = await searchParams;
  const actual = fechaLocal(new Date(), Z).slice(0, 7);
  const clave = typeof mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) ? mes : actual;
  const { desde, hasta, sig, ant } = mesDe(clave);
  const r = await resumen(await getDb(), desde, hasta);
  const titulo = new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(`${clave}-15T12:00:00Z`),
  );
  const maxServicio = Math.max(1, ...r.porServicio.map((s) => s.n));
  const maxBarbero = Math.max(1, ...r.porBarbero.map((b) => b.n));

  return (
    <>
      <div className={styles.cabecera}>
        <h1>{titulo}</h1>
        <div className={styles.filtros}>
          <Link className={styles.chip} href={`/admin/numeros?mes=${ant}`}>
            ← Mes anterior
          </Link>
          <Link className={styles.chip} href="/admin/numeros" aria-current={clave === actual}>
            Este mes
          </Link>
          <Link className={styles.chip} href={`/admin/numeros?mes=${sig}`}>
            Mes siguiente →
          </Link>
        </div>
      </div>

      <dl className={styles.cifrasRejilla}>
        <div className={styles.cifra}>
          <dt>Citas</dt>
          <dd className="cifras">{r.citas}</dd>
        </div>
        <div className={styles.cifra}>
          <dt>Atendidas</dt>
          <dd className="cifras">{r.atendidas}</dd>
        </div>
        <div className={styles.cifra}>
          <dt>No vinieron</dt>
          <dd className="cifras">
            {r.ausencias} <small>({pct(r.ausencias, r.atendidas + r.ausencias)})</small>
          </dd>
        </div>
        <div className={styles.cifra}>
          <dt>Canceladas</dt>
          <dd className="cifras">
            {r.canceladas} <small>({pct(r.canceladas, r.citas + r.canceladas)})</small>
          </dd>
        </div>
        <div className={styles.cifra}>
          <dt>Caja (atendidas)</dt>
          <dd className="cifras">{precio(r.ingresosCent)}</dd>
        </div>
        <div className={styles.cifra}>
          <dt>Por cobrar</dt>
          <dd className="cifras">{precio(r.previstoCent)}</dd>
        </div>
        <div className={styles.cifra}>
          <dt>Clientes nuevos</dt>
          <dd className="cifras">{r.clientesNuevos}</dd>
        </div>
      </dl>

      <div className={styles.tarjetas}>
        <section className={styles.tarjeta} aria-labelledby="por-servicio">
          <h2 id="por-servicio">Lo más pedido</h2>
          <ul className={styles.barras}>
            {r.porServicio.map((s) => (
              <li key={s.nombre}>
                <span>{s.nombre}</span>
                <span aria-hidden="true" style={{ width: `${(s.n / maxServicio) * 100}%` }} />
                <span className="cifras">{s.n}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className={styles.tarjeta} aria-labelledby="por-barbero">
          <h2 id="por-barbero">Por persona</h2>
          <ul className={styles.barras}>
            {r.porBarbero.map((b) => (
              <li key={b.nombre}>
                <span>{b.nombre}</span>
                <span aria-hidden="true" style={{ width: `${(b.n / maxBarbero) * 100}%` }} />
                <span className="cifras">
                  {b.n} · {precio(b.ingresosCent)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
