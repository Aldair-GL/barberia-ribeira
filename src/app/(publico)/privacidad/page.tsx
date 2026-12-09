import type { Metadata } from "next";
import siteConfig from "@config";
import { direccionEnUnaLinea } from "@/lib/contacto";
import styles from "@/components/TextoLegal.module.css";

const { negocio, contacto, reservas, fidelidad } = siteConfig;

export const metadata: Metadata = {
  title: "Privacidad",
  description: `Qué datos guarda ${negocio.nombre} cuando reservas, para qué y cómo pedir que se borren.`,
  alternates: { canonical: "/privacidad" },
};

export default function Privacidad() {
  return (
    <main id="contenido" className={styles.pagina}>
      <h1>Privacidad</h1>
      {negocio.esDemo && (
        <p className={styles.aviso}>
          {negocio.nombre} es un negocio inventado. Este texto describe cómo trata los datos esta web de demostración, pero
          no hay detrás ninguna empresa real.
        </p>
      )}

      <h2>Quién guarda tus datos</h2>
      <p>
        {negocio.nombre}, {direccionEnUnaLinea}. Para cualquier cosa sobre tus datos, escribe a{" "}
        <a href={`mailto:${contacto.email}`}>{contacto.email}</a>.
      </p>

      <h2>Qué guardamos y para qué</h2>
      <ul>
        <li>
          <strong>Nombre, correo y, si lo das, teléfono.</strong> Solo para gestionar tu cita: confirmarla, recordártela
          y avisarte si hay algún cambio. El teléfono es por si tenemos que llamarte el mismo día.
        </li>
        <li>
          <strong>Tus citas</strong> (día, hora, servicio y quién te atendió), para llevar la agenda y la
          {fidelidad.activa ? " tarjeta de sellos" : " cuenta de visitas"}.
        </li>
        <li>
          <strong>Los correos que te enviamos</strong>, para saber si llegaron. La copia guardada no incluye tu enlace
          privado.
        </li>
        <li>
          <strong>Un resumen cifrado de tu IP</strong> (un hash con sal, no la IP en sí) durante uno o dos días, para
          frenar abusos como reservas en masa o probar códigos al azar.
        </li>
      </ul>
      <p>
        La base legal es tu consentimiento, que das al marcar la casilla al reservar, y lo necesario para prestarte el
        servicio que pides. No usamos tus datos para publicidad ni los vendemos.
      </p>

      <h2>El asistente de la recepción</h2>
      <p>
        Lo que escribes en «Pregunta a la recepción» no se guarda. Si el asistente funciona con IA, la pregunta se envía al
        proveedor de IA para que la conteste, pero antes se borran los correos, los teléfonos y los enlaces privados que
        haya en el texto. El asistente solo puede consultar servicios, precios, horario y horas libres: no ve quién tiene
        cita ni ningún dato de clientes.
      </p>

      <h2>Cookies</h2>
      <p>
        Esta web no usa cookies de seguimiento ni analítica de terceros, y no carga nada de Google, Meta ni similares.
        El mapa y WhatsApp son enlaces normales: no se conecta nada hasta que pulsas. La única cookie es la de sesión del
        panel interno, y solo la tiene quien trabaja en la barbería.
      </p>

      <h2>Cuánto tiempo</h2>
      <p>
        Mientras sigas viniendo, guardamos tu ficha y tus citas. El enlace para cambiar o cancelar caduca cuando pasa la
        cita, y se borra un mes después. Si pides que borremos tus datos, lo hacemos en un plazo de un mes, salvo lo
        que la ley nos obligue a guardar.
      </p>

      <h2>Con quién se comparten</h2>
      <p>
        Con nadie, salvo con los servicios técnicos que hacen funcionar la web: el alojamiento, la base de datos y el
        envío de correos. Solo tratan los datos para eso y por encargo nuestro.
      </p>

      <h2>Tus derechos</h2>
      <p>
        Puedes pedir ver, corregir o borrar tus datos, limitar su uso u oponerte a él, y llevártelos en un formato
        legible. Escríbenos a <a href={`mailto:${contacto.email}`}>{contacto.email}</a>. Si crees que no lo hemos hecho
        bien, puedes reclamar ante la Agencia Española de Protección de Datos (aepd.es).
      </p>
      <p>
        Puedes cancelar tu cita tú mismo desde el enlace del correo hasta {Math.round(reservas.cancelacionHastaMin / 60)}{" "}
        horas antes, sin dar explicaciones.
      </p>
    </main>
  );
}
