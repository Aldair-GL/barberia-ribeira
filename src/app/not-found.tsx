import type { Metadata } from "next";
import Link from "next/link";
import { Cabecera } from "@/components/Cabecera";
import { Pie } from "@/components/Pie";
import styles from "@/components/TextoLegal.module.css";

export const metadata: Metadata = { title: "Página no encontrada", robots: { index: false } };

export default function NoEncontrada() {
  return (
    <>
      <Cabecera />
      <main id="contenido" className={styles.pagina}>
        <h1>Esta página no existe</h1>
        <p>Puede que el enlace esté mal copiado o que la página ya no esté. Lo que sí sigue en su sitio:</p>
        <p>
          <Link href="/reservar" className="boton">
            Reservar cita
          </Link>
        </p>
        <p>
          <Link href="/">Volver al inicio</Link>
        </p>
      </main>
      <Pie />
    </>
  );
}
