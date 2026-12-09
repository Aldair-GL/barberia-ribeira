import type { Metadata } from "next";
import siteConfig from "@config";
import { exigirAdmin } from "@/server/admin/auth";
import { cierresDesde, equipoTodo } from "@/server/admin/catalogo";
import { getDb } from "@/server/db";
import { borrarCierreAccion } from "../../acciones";
import styles from "../../admin.module.css";
import { FormCierre } from "../Formularios";

export const metadata: Metadata = { title: "Cierres" };

const fmt = new Intl.DateTimeFormat("es-ES", {
  timeZone: siteConfig.reservas.zonaHoraria,
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export default async function Cierres() {
  await exigirAdmin();
  const db = await getDb();
  const [cierres, equipo] = await Promise.all([cierresDesde(db, new Date()), equipoTodo(db)]);
  return (
    <>
      <div className={styles.cabecera}>
        <h1>Cierres</h1>
        <p className={styles.suave}>Festivos del local y días libres de cada persona. En esas horas no se puede reservar.</p>
      </div>
      <div className={styles.tarjetas}>
        <section className={styles.tarjeta} aria-labelledby="c-nuevo">
          <h2 id="c-nuevo">Nuevo cierre</h2>
          <FormCierre equipo={equipo.filter((b) => b.activo).map((b) => ({ id: b.id, nombre: b.nombre }))} />
        </section>
        <section className={styles.tarjeta} aria-labelledby="c-lista">
          <h2 id="c-lista">Próximos</h2>
          {cierres.length === 0 ? (
            <p className={styles.suave}>No hay ninguno.</p>
          ) : (
            <div className={styles.tablaMarco}>
              <table className={styles.tabla}>
                <thead>
                  <tr>
                    <th>Quién</th>
                    <th>Desde</th>
                    <th>Hasta</th>
                    <th>Motivo</th>
                    <th>
                      <span className="visualmente-oculto">Quitar</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {cierres.map((c) => (
                    <tr key={c.id}>
                      <td>{c.barbero ?? "Todo el local"}</td>
                      <td className="cifras">{fmt.format(c.inicio)}</td>
                      <td className="cifras">{fmt.format(c.fin)}</td>
                      <td>{c.motivo || "—"}</td>
                      <td>
                        <form action={borrarCierreAccion}>
                          <input type="hidden" name="id" value={c.id} />
                          <button type="submit" className={styles.mini}>
                            Quitar
                          </button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
