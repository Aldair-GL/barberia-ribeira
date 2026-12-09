import siteConfig from "@config";
import { duracion, precio } from "@/lib/formato";
import styles from "./page.module.css";

// Portada provisional para ver la guía de estilo; la de verdad llega en la fase 3.
export default function Inicio() {
  const { negocio, textos, servicios } = siteConfig;

  return (
    <main id="contenido" className={styles.pagina}>
      <header className={styles.cabecera}>
        <p className={styles.antetitulo}>
          {negocio.nombre} · {siteConfig.direccion.ciudad}
        </p>
        <h1>{textos.heroTitulo}</h1>
        <p className={styles.entradilla}>{textos.heroSubtitulo}</p>
      </header>

      <section aria-labelledby="titulo-servicios">
        <h2 id="titulo-servicios" className={styles.seccion}>
          <span className={styles.numero}>01</span> Servicios
        </h2>
        <ul className={styles.carta}>
          {servicios.map((s) => (
            <li key={s.slug}>
              <span className={styles.nombre}>{s.nombre}</span>
              <span className={styles.guia} aria-hidden="true" />
              <span className="cifras">{precio(s.precioCent)}</span>
              <span className={`${styles.detalle} cifras`}>{duracion(s.duracionMin)}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
