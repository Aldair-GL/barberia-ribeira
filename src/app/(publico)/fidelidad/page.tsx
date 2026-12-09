import type { Metadata } from "next";
import { notFound } from "next/navigation";
import siteConfig from "@config";
import { ConsultaSellos } from "./ConsultaSellos";
import styles from "./fidelidad.module.css";

const { fidelidad, negocio } = siteConfig;

export const metadata: Metadata = {
  title: "Tarjeta de sellos",
  description: `Cada visita a ${negocio.nombre} suma un sello. Con ${fidelidad.sellosParaPremio}, ${fidelidad.premio}.`,
};

export default function PaginaFidelidad() {
  if (!fidelidad.activa) notFound();
  return (
    <main id="contenido" className={styles.pagina}>
      <h1>Tarjeta de sellos</h1>
      <p className={styles.entrada}>
        Cada visita suma un sello. Con {fidelidad.sellosParaPremio}, {fidelidad.premio}. Sin apps ni cartones que se
        pierden: solo tu código.
      </p>
      <ConsultaSellos />
    </main>
  );
}
