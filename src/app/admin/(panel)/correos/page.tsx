import type { Metadata } from "next";
import siteConfig from "@config";
import { exigirAdmin } from "@/server/admin/auth";
import { ultimosCorreos } from "@/server/admin/informes";
import { getDb } from "@/server/db";
import styles from "../../admin.module.css";

export const metadata: Metadata = { title: "Correos" };

const fmt = new Intl.DateTimeFormat("es-ES", {
  timeZone: siteConfig.reservas.zonaHoraria,
  dateStyle: "short",
  timeStyle: "short",
});

export default async function Correos() {
  await exigirAdmin();
  const lista = await ultimosCorreos(await getDb());
  const simulados = !process.env.RESEND_API_KEY;
  return (
    <>
      <div className={styles.cabecera}>
        <h1>Correos</h1>
        <p className={styles.suave}>
          {simulados
            ? "No hay clave de Resend configurada: los correos se simulan y solo se ven aquí."
            : "Los últimos 100 correos enviados."}{" "}
          Los enlaces privados no se guardan.
        </p>
      </div>
      <div className={styles.tablaMarco}>
        <table className={styles.tabla}>
          <thead>
            <tr>
              <th>Cuándo</th>
              <th>Para</th>
              <th>Asunto</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {lista.map((c) => (
              <tr key={c.id}>
                <td className="cifras">{fmt.format(c.enviadoEn)}</td>
                <td>{c.destinatario}</td>
                <td>
                  <details>
                    <summary>{c.asunto}</summary>
                    <pre>{c.cuerpo}</pre>
                  </details>
                </td>
                <td>{c.error ? `Falló: ${c.error}` : c.simulado ? "Simulado" : "Enviado"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
