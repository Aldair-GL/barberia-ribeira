import type { Metadata } from "next";
import Link from "next/link";
import siteConfig from "@config";
import { exigirAdmin } from "@/server/admin/auth";
import { buscarClientes } from "@/server/admin/informes";
import { getDb } from "@/server/db";
import styles from "../../admin.module.css";

export const metadata: Metadata = { title: "Clientes" };

const fmt = new Intl.DateTimeFormat("es-ES", { timeZone: siteConfig.reservas.zonaHoraria, dateStyle: "medium" });

export default async function Clientes({ searchParams }: PageProps<"/admin/clientes">) {
  await exigirAdmin();
  const { q } = await searchParams;
  const texto = typeof q === "string" ? q : "";
  const lista = await buscarClientes(await getDb(), texto);
  return (
    <>
      <div className={styles.cabecera}>
        <h1>Clientes</h1>
        <form role="search" className={styles.filtros} action="/admin/clientes">
          <label htmlFor="q" className="visualmente-oculto">
            Buscar por nombre, correo o código
          </label>
          <input id="q" name="q" type="search" defaultValue={texto} placeholder="Nombre, correo o código" className={styles.buscar} />
          <button type="submit" className={styles.mini}>
            Buscar
          </button>
        </form>
      </div>
      {lista.length === 0 ? (
        <p className={styles.suave}>No hay nadie con «{texto}».</p>
      ) : (
        <div className={styles.tablaMarco}>
          <table className={styles.tabla}>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Contacto</th>
                <th>Visitas</th>
                <th>No vino</th>
                <th>Última cita</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((c) => (
                <tr key={c.codigo}>
                  <td>
                    <Link href={`/admin/clientes/${c.codigo}`}>{c.nombre}</Link>
                  </td>
                  <td>
                    {c.email}
                    {c.telefono && (
                      <>
                        <br />
                        <span className="cifras">{c.telefono}</span>
                      </>
                    )}
                  </td>
                  <td className="cifras">{c.visitas}</td>
                  <td className="cifras">{c.ausencias || "—"}</td>
                  <td className="cifras">{c.ultima ? fmt.format(c.ultima) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {lista.length === 50 && <p className={styles.suave}>Salen los 50 más recientes. Busca para afinar.</p>}
    </>
  );
}
