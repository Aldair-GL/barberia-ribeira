import Link from "next/link";
import siteConfig from "@config";
import { direccionEnUnaLinea, enlaceMapa, enlaceTelefono } from "@/lib/contacto";
import styles from "./Pie.module.css";

export function Pie() {
  const { negocio, contacto, redes } = siteConfig;
  return (
    <footer className={styles.pie}>
      <div className={styles.interior}>
        <div>
          <p className={`${styles.nombre} neon`}>{negocio.nombreCorto}</p>
          <p className={styles.lema}>
            {negocio.nombre} · {negocio.lema}
          </p>
        </div>
        <address className={styles.columna}>
          <a href={enlaceMapa} rel="noopener noreferrer" target="_blank">
            {direccionEnUnaLinea}
          </a>
          <a href={enlaceTelefono}>{contacto.telefono}</a>
          <a href={`mailto:${contacto.email}`}>{contacto.email}</a>
        </address>
        <ul className={styles.columna} aria-label="Más información">
          {redes.map((r) => (
            <li key={r.url}>
              <a href={r.url} rel="noopener noreferrer" target="_blank">
                {r.nombre}
              </a>
            </li>
          ))}
          <li>
            <Link href="/asistente">Pregunta a la recepción</Link>
          </li>
          {siteConfig.fidelidad.activa && (
            <li>
              <Link href="/fidelidad">Tarjeta de sellos</Link>
            </li>
          )}
          <li>
            <Link href="/privacidad">Privacidad</Link>
          </li>
          <li>
            <Link href="/aviso-legal">Aviso legal</Link>
          </li>
        </ul>
      </div>
      {negocio.esDemo && (
        <p className={styles.demo}>
          Esta web es una demostración. {negocio.nombre} no existe: los datos, las reseñas y las citas son de ejemplo y
          no se envía ningún aviso real. Sin cookies de seguimiento ni analítica.
        </p>
      )}
    </footer>
  );
}
