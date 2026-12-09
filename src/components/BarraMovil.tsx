import Link from "next/link";
import { enlaceTelefono, enlaceWhatsapp } from "@/lib/contacto";
import { IconoTelefono, IconoWhatsapp } from "./Iconos";
import styles from "./BarraMovil.module.css";

// Barra fija abajo en el móvil: lo que más se usa queda siempre a mano del pulgar.
export function BarraMovil() {
  return (
    <nav className={styles.barra} aria-label="Acciones rápidas">
      <a href={enlaceTelefono} className={styles.accion}>
        <IconoTelefono />
        <span>Llamar</span>
      </a>
      <a href={enlaceWhatsapp()} className={styles.accion} rel="noopener noreferrer" target="_blank">
        <IconoWhatsapp />
        <span>WhatsApp</span>
      </a>
      <Link href="/reservar" className={`boton ${styles.reservar}`}>
        Reservar cita
      </Link>
    </nav>
  );
}
