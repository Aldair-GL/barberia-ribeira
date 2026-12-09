"use client";

import { useActionState } from "react";
import { canjearAccion, type Estado } from "../../../acciones";
import styles from "../../../admin.module.css";

export function BotonCanjear({ cliente }: { cliente: string }) {
  const [estado, accion, enviando] = useActionState<Estado, FormData>(canjearAccion, {});
  return (
    <form action={accion} className={styles.formulario}>
      <input type="hidden" name="cliente" value={cliente} />
      <div>
        <button type="submit" className="boton" disabled={enviando}>
          {enviando ? "Canjeando…" : "Canjear premio"}
        </button>
      </div>
      {estado.error && (
        <p role="alert" className={styles.error}>
          {estado.error}
        </p>
      )}
      {estado.ok && (
        <p role="status" className={styles.ok}>
          {estado.mensaje}
        </p>
      )}
    </form>
  );
}
