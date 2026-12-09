import type { Metadata } from "next";
import siteConfig from "@config";
import { configIA } from "@/server/asistente/modelo";
import { ChatAsistente } from "./ChatAsistente";
import styles from "./asistente.module.css";

const { negocio } = siteConfig;

export const metadata: Metadata = {
  title: "Pregunta a la recepción",
  description: `Precios, horario y huecos libres de ${negocio.nombre}, al momento.`,
  alternates: { canonical: "/asistente" },
};

export default function PaginaAsistente() {
  const ia = configIA();
  return (
    <main id="contenido" className={styles.pagina}>
      <h1>Pregunta a la recepción</h1>
      <p className={styles.entrada}>
        Precios, horario, quién hace qué y si queda hueco. Las respuestas salen de la agenda de verdad, así que lo que te
        diga está al día. Para reservar o cancelar sigue haciendo falta la web o tu enlace.
      </p>
      <ChatAsistente conIA={Boolean(ia)} />
      <p className={styles.nota}>
        {ia
          ? `Funciona con IA (${ia.proveedor === "gemini" ? "Gemini, de Google" : "Groq"}). No escribas tu correo ni tu teléfono: no hacen falta y, si los pones, se borran antes de enviar nada.`
          : "En esta demo funciona sin IA: entiende preguntas sencillas y responde con los datos de la agenda. Nada de lo que escribes sale de nuestro servidor."}
      </p>
    </main>
  );
}
