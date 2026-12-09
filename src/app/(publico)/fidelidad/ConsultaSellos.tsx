"use client";

import { useActionState } from "react";
import { TarjetaSellos } from "@/components/TarjetaSellos";
import { consultar, type EstadoConsulta } from "./acciones";
import styles from "./fidelidad.module.css";

export function ConsultaSellos() {
  const [estado, accion, enviando] = useActionState<EstadoConsulta, FormData>(consultar, {});
  return (
    <>
      <form action={accion} className={styles.form}>
        <label htmlFor="codigo">Tu código de cliente</label>
        <div className={styles.linea}>
          <input
            id="codigo"
            name="codigo"
            required
            maxLength={8}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="Ej.: K7M2QX"
            defaultValue={estado.codigo}
            key={estado.codigo}
            aria-invalid={Boolean(estado.error)}
            aria-describedby={estado.error ? "codigo-error" : "codigo-ayuda"}
            className={`${styles.codigo} cifras`}
          />
          <button type="submit" className="boton" disabled={enviando}>
            {enviando ? "Buscando…" : "Ver mis sellos"}
          </button>
        </div>
        <p id="codigo-ayuda" className={styles.ayuda}>
          Viene en el resguardo de tu cita y en el correo de confirmación.
        </p>
        {estado.error && (
          <p id="codigo-error" role="alert" className={styles.error}>
            {estado.error}
          </p>
        )}
      </form>
      <div aria-live="polite">
        {estado.tarjeta && <TarjetaSellos tarjeta={estado.tarjeta} titulo={`Tarjeta de ${estado.nombre}`} />}
      </div>
    </>
  );
}
