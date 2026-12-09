import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import siteConfig from "@config";
import { direccionEnUnaLinea, enlaceTelefono, enlaceWhatsapp } from "@/lib/contacto";
import { getDb } from "@/server/db";
import { citaPorToken } from "@/server/gestion";
import { GestionCita } from "./GestionCita";
import styles from "./cita.module.css";

export const metadata: Metadata = {
  title: "Tu cita",
  robots: { index: false, follow: false },
};

export default function PaginaCita({ params }: PageProps<"/cita/[token]">) {
  return (
    <main id="contenido" className={styles.pagina}>
      <h1 className={styles.titulo}>Tu cita</h1>
      <Suspense fallback={<p className={styles.ayuda}>Buscando tu cita…</p>}>
        {params.then(({ token }) => (
          <Cita token={token} />
        ))}
      </Suspense>
    </main>
  );
}

// Abrir el enlace solo lee. Cambiar o cancelar pide un clic más, para que los programas
// que abren enlaces por su cuenta (antivirus del correo, vistas previas) no toquen nada.
async function Cita({ token }: { token: string }) {
  await connection();
  const cita = await citaPorToken(await getDb(), token);
  const { negocio, contacto, reservas } = siteConfig;

  if (!cita) {
    return (
      <div className={styles.aviso}>
        <p>Este enlace no es válido o ya ha caducado.</p>
        <p>
          Si tienes una cita y no la encuentras, llámanos al{" "}
          <a href={enlaceTelefono} className="cifras">
            {contacto.telefono}
          </a>
          .
        </p>
        <Link href="/reservar" className="boton">
          Reservar una cita
        </Link>
      </div>
    );
  }

  return (
    <GestionCita
      token={token}
      inicial={cita}
      ajustes={{
        zona: reservas.zonaHoraria,
        negocio: negocio.nombre,
        direccion: direccionEnUnaLinea,
        url: negocio.url,
        telefono: contacto.telefono,
        enlaceTelefono,
        enlaceWhatsapp: enlaceWhatsapp(`Hola, tengo la cita ${cita.codigo} y necesito cambiarla.`),
        diasVista: reservas.diasVista,
      }}
    />
  );
}
