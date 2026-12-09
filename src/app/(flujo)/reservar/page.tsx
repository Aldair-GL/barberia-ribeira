import type { Metadata } from "next";
import { Suspense } from "react";
import siteConfig from "@config";
import { direccionEnUnaLinea } from "@/lib/contacto";
import { obtenerEquipo, obtenerServicios } from "@/server/catalogo";
import { FlujoReserva } from "./FlujoReserva";
import styles from "./reservar.module.css";

export const metadata: Metadata = {
  title: "Reservar cita",
  description: `Reserva tu cita en ${siteConfig.negocio.nombre} en menos de un minuto: elige servicio, ${siteConfig.textos.profesional} y hora.`,
};

export default async function PaginaReservar() {
  const [servicios, equipo] = await Promise.all([obtenerServicios(), obtenerEquipo()]);
  const { negocio, textos, reservas, fidelidad } = siteConfig;

  return (
    <main id="contenido" className={styles.pagina}>
      <h1 className={styles.titulo}>Reservar cita</h1>
      <Suspense fallback={<p className={styles.cargando}>Cargando…</p>}>
        <FlujoReserva
          servicios={servicios}
          equipo={equipo.map(({ slug, nombre, rol, foto, servicios }) => ({ slug, nombre, rol, foto, servicios }))}
          ajustes={{
            zona: reservas.zonaHoraria,
            diasVista: reservas.diasVista,
            cancelacionHastaMin: reservas.cancelacionHastaMin,
            profesional: textos.profesional,
            cualquiera: textos.cualquiera,
            negocio: negocio.nombre,
            direccion: direccionEnUnaLinea,
            url: negocio.url,
            fidelidad: fidelidad.activa ? `${fidelidad.sellosParaPremio} sellos = ${fidelidad.premio}` : null,
          }}
        />
      </Suspense>
    </main>
  );
}
