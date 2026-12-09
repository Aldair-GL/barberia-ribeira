"use client";

import { useActionState } from "react";
import type { Accion } from "@/server/admin/agenda";
import { accionCita, type Estado } from "../acciones";
import styles from "../admin.module.css";

const TEXTO: Record<Accion, string> = {
  confirmar: "Confirmar",
  atendida: "Atendida",
  ausencia: "No vino",
  deshacer: "Deshacer",
  cancelar: "Cancelar…",
};

export function BotonesCita({ codigo, acciones }: { codigo: string; acciones: Accion[] }) {
  const [estado, accion, enviando] = useActionState<Estado, FormData>(accionCita, {});
  if (acciones.length === 0) return null;
  return (
    <>
      {acciones
        .filter((a) => a !== "cancelar")
        .map((a) => (
          <form key={a} action={accion}>
            <input type="hidden" name="codigo" value={codigo} />
            <button
              type="submit"
              name="accion"
              value={a}
              className={styles.mini}
              data-principal={a === "confirmar" || a === "atendida" || undefined}
              disabled={enviando}
            >
              {TEXTO[a]}
            </button>
          </form>
        ))}
      {acciones.includes("cancelar") && (
        // cancelar avisa al cliente por correo: pide un segundo clic
        <details className={styles.confirmarCancelar}>
          <summary>{TEXTO.cancelar}</summary>
          <form action={accion}>
            <input type="hidden" name="codigo" value={codigo} />
            <button type="submit" name="accion" value="cancelar" className={styles.mini} disabled={enviando}>
              Sí, cancelar y avisar
            </button>
          </form>
        </details>
      )}
      {estado.error && (
        <p role="alert" className={styles.errorCampo}>
          {estado.error}
        </p>
      )}
    </>
  );
}
