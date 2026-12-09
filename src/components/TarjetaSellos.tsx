import type { Tarjeta } from "@/server/fidelidad";
import styles from "./TarjetaSellos.module.css";

// La tarjeta de cartón de toda la vida: una casilla por sello y la última, la del premio.
export function TarjetaSellos({ tarjeta, titulo }: { tarjeta: Tarjeta; titulo: string }) {
  const { porPremio, enTarjeta, premiosListos, premio } = tarjeta;
  const resumen =
    premiosListos > 0
      ? `Tarjeta completa: tienes ${premiosListos === 1 ? "un premio" : `${premiosListos} premios`} (${premio}).`
      : `Llevas ${enTarjeta} de ${porPremio} sellos. ${porPremio - enTarjeta === 1 ? "Te falta uno" : `Te faltan ${porPremio - enTarjeta}`} para ${premio}.`;

  return (
    <article className={styles.tarjeta} aria-label={titulo}>
      <p className={styles.titulo}>{titulo}</p>
      <ol className={styles.casillas} aria-hidden="true">
        {Array.from({ length: porPremio }, (_, i) => (
          <li key={i} data-sello={i < enTarjeta || undefined} data-premio={i === porPremio - 1 || undefined}>
            {i < enTarjeta ? <Tijeras /> : i === porPremio - 1 ? "★" : i + 1}
          </li>
        ))}
      </ol>
      <p className={styles.resumen}>{resumen}</p>
    </article>
  );
}

function Tijeras() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M8.1 8.1 20 20M8.1 15.9 20 4" />
    </svg>
  );
}
