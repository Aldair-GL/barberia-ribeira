import type { Metadata } from "next";
import Link from "next/link";
import siteConfig from "@config";
import { direccionEnUnaLinea } from "@/lib/contacto";
import styles from "@/components/TextoLegal.module.css";

const { negocio, contacto } = siteConfig;

export const metadata: Metadata = {
  title: "Aviso legal",
  alternates: { canonical: "/aviso-legal" },
};

export default function AvisoLegal() {
  return (
    <main id="contenido" className={styles.pagina}>
      <h1>Aviso legal</h1>
      {negocio.esDemo && (
        <p className={styles.aviso}>
          Esta web es una demostración. {negocio.nombre} no existe: la dirección, el teléfono, el correo, el equipo y las
          reseñas son inventados, y las citas que se reservan aquí no son reales. Si quieres una web así para tu negocio,
          el código está publicado en GitHub.
        </p>
      )}

      <h2>Titular</h2>
      <p>
        {negocio.nombre}
        <br />
        {direccionEnUnaLinea}
        <br />
        Teléfono: {contacto.telefono}
        <br />
        Correo: <a href={`mailto:${contacto.email}`}>{contacto.email}</a>
      </p>
      {negocio.esDemo && <p>En una web real aquí irían también la razón social y el NIF.</p>}

      <h2>Uso de la web</h2>
      <p>
        La web sirve para informar de los servicios y precios y para reservar cita. Los precios incluyen IVA. Si reservas
        y no puedes venir, cancela desde tu enlace para que otra persona pueda aprovechar la hora.
      </p>

      <h2>Fotos y contenido</h2>
      <p>
        Los textos son propios. Las fotos son de bancos de imágenes de uso libre; los créditos están en el repositorio
        del proyecto.
      </p>

      <h2>Datos personales</h2>
      <p>
        Cómo tratamos tus datos está explicado en la página de <Link href="/privacidad">privacidad</Link>.
      </p>
    </main>
  );
}
