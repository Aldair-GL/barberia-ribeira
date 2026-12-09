"use client";

import { useActionState } from "react";
import { entrar, type Estado } from "../acciones";
import styles from "../admin.module.css";

export function FormEntrar() {
  const [estado, accion, enviando] = useActionState<Estado, FormData>(entrar, {});
  return (
    <form action={accion} className={styles.formulario}>
      <div className={styles.campo}>
        <label htmlFor="email">Correo</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue={estado.valores?.email}
          key={estado.valores?.email}
        />
      </div>
      <div className={styles.campo}>
        <label htmlFor="contrasena">Contraseña</label>
        <input id="contrasena" name="contrasena" type="password" autoComplete="current-password" required />
      </div>
      {estado.error && (
        <p role="alert" className={styles.error}>
          {estado.error}
        </p>
      )}
      <button type="submit" className="boton" disabled={enviando}>
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
