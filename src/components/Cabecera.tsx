import Link from "next/link";
import siteConfig from "@config";
import styles from "./Cabecera.module.css";

export function Cabecera() {
  const { negocio, direccion } = siteConfig;
  return (
    <header className={styles.cabecera}>
      <div className={styles.interior}>
        <Link href="/" className={styles.marca} aria-label={`${negocio.nombre}, inicio`}>
          <span className={`${styles.nombre} neon`}>{negocio.nombreCorto}</span>
          <span className={styles.apellido}>
            Barbería · {direccion.ciudad}
          </span>
        </Link>
        <nav aria-label="Secciones" className={styles.nav}>
          <Link href="/#servicios">Servicios</Link>
          <Link href="/#equipo">Equipo</Link>
          <Link href="/#local">El local</Link>
          <Link href="/#horario">Horario</Link>
        </nav>
        <Link href="/reservar" className={`boton ${styles.reservar}`}>
          Reservar
        </Link>
      </div>
    </header>
  );
}
