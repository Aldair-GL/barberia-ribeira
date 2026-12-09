import type { Metadata } from "next";
import { exigirAdmin } from "@/server/admin/auth";
import { equipoTodo, horarioDe } from "@/server/admin/catalogo";
import { getDb } from "@/server/db";
import styles from "../../admin.module.css";
import { FormHorario } from "../Formularios";

export const metadata: Metadata = { title: "Horarios" };

export default async function Horarios() {
  await exigirAdmin();
  const db = await getDb();
  const equipo = (await equipoTodo(db)).filter((b) => b.activo);
  const horarios = await Promise.all(equipo.map((b) => horarioDe(db, b.id)));
  return (
    <>
      <div className={styles.cabecera}>
        <h1>Horarios</h1>
        <p className={styles.suave}>
          Horario semanal de cada persona. Para un día suelto (médico, vacaciones) usa Cierres. Cambiar el horario no
          mueve las citas que ya hay.
        </p>
      </div>
      <div className={styles.tarjetas}>
        {equipo.map((b, i) => (
          <section key={b.id} className={styles.tarjeta} aria-labelledby={`h-${b.id}`}>
            <h2 id={`h-${b.id}`}>{b.nombre}</h2>
            <FormHorario barberoId={b.id} franjas={horarios[i]!} />
          </section>
        ))}
      </div>
    </>
  );
}
