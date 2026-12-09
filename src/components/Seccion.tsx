import type { ReactNode } from "react";
import styles from "./Seccion.module.css";

type Props = {
  id: string;
  numero: string;
  titulo: string;
  entradilla?: ReactNode;
  children: ReactNode;
  className?: string;
};

// Cabecera de sección numerada, como las de una revista: «02 — El equipo».
export function Seccion({ id, numero, titulo, entradilla, children, className }: Props) {
  return (
    <section id={id} aria-labelledby={`${id}-titulo`} className={`${styles.seccion} ${className ?? ""}`}>
      <header className={styles.cabecera}>
        <p className={styles.numero} aria-hidden="true">
          {numero}
        </p>
        <h2 id={`${id}-titulo`}>{titulo}</h2>
        {entradilla && <p className={styles.entradilla}>{entradilla}</p>}
      </header>
      {children}
    </section>
  );
}
