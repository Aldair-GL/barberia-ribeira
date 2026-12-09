"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import styles from "./asistente.module.css";

type Mensaje = { rol: "usuario" | "asistente"; texto: string };

const SUGERENCIAS = [
  "¿Cuánto cuesta un corte?",
  "¿Qué horario tenéis?",
  "¿Hay hueco para corte y barba?",
  "¿Quién es quién en el equipo?",
];

const MAX = 500;

// enlaces dentro de la respuesta: URLs completas y la página de reservar
function conEnlaces(texto: string): ReactNode[] {
  return texto.split(/(https?:\/\/[^\s)]+|\/reservar\b)/g).map((trozo, i) =>
    i % 2 ? (
      <a key={i} href={trozo} {...(trozo.startsWith("http") ? { rel: "noopener noreferrer", target: "_blank" } : {})}>
        {trozo.startsWith("http") ? trozo.replace(/^https?:\/\//, "").slice(0, 40) : "la página de reservar"}
      </a>
    ) : (
      trozo
    ),
  );
}

export function ChatAsistente({ conIA }: { conIA: boolean }) {
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [esperando, setEsperando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const final = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mensajes.length) final.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [mensajes, esperando]);

  async function preguntar(pregunta: string) {
    const limpia = pregunta.trim().slice(0, MAX);
    if (!limpia || esperando) return;
    const nuevos: Mensaje[] = [...mensajes, { rol: "usuario", texto: limpia }];
    setMensajes(nuevos);
    setTexto("");
    setError(null);
    setEsperando(true);
    try {
      const r = await fetch("/api/asistente", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mensajes: nuevos.slice(-12) }),
      });
      const datos = (await r.json()) as { texto?: string; error?: string };
      if (!r.ok || !datos.texto) throw new Error(datos.error ?? "No he podido contestar.");
      setMensajes([...nuevos, { rol: "asistente", texto: datos.texto }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No he podido contestar.");
      setMensajes(mensajes);
      setTexto(limpia);
    } finally {
      setEsperando(false);
    }
  }

  function enviar(e: FormEvent) {
    e.preventDefault();
    void preguntar(texto);
  }

  function teclas(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void preguntar(texto);
    }
  }

  return (
    <section className={styles.chat} aria-label="Conversación con la recepción">
      <ol className={styles.mensajes} aria-live="polite">
        <li className={styles.asistente}>
          Hola. ¿Qué quieres saber? {conIA ? "Pregúntame lo que quieras sobre la barbería." : "Prueba con una de estas:"}
        </li>
        {mensajes.map((m, i) => (
          <li key={i} className={m.rol === "usuario" ? styles.usuario : styles.asistente}>
            <span className="visualmente-oculto">{m.rol === "usuario" ? "Tú: " : "Recepción: "}</span>
            {m.rol === "asistente" ? conEnlaces(m.texto) : m.texto}
          </li>
        ))}
        {esperando && (
          <li className={`${styles.asistente} ${styles.pensando}`}>
            <span className="visualmente-oculto">Recepción está escribiendo</span>
            <span aria-hidden="true">· · ·</span>
          </li>
        )}
      </ol>
      <div ref={final} />

      {mensajes.length === 0 && (
        <ul className={styles.sugerencias} aria-label="Preguntas de ejemplo">
          {SUGERENCIAS.map((s) => (
            <li key={s}>
              <button type="button" className={styles.sugerencia} onClick={() => void preguntar(s)} disabled={esperando}>
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={enviar} className={styles.form}>
        <label htmlFor="pregunta" className="visualmente-oculto">
          Tu pregunta
        </label>
        <textarea
          id="pregunta"
          rows={2}
          maxLength={MAX}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={teclas}
          placeholder="Escribe tu pregunta"
          aria-describedby={error ? "error-asistente" : undefined}
          className={styles.campo}
        />
        <button type="submit" className="boton" disabled={esperando || !texto.trim()}>
          Enviar
        </button>
      </form>
      {error && (
        <p id="error-asistente" role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </section>
  );
}
