import type { Metadata } from "next";
import Link from "next/link";
import { exigirAdmin } from "@/server/admin/auth";
import { equipoTodo, serviciosTodos } from "@/server/admin/catalogo";
import { getDb } from "@/server/db";
import styles from "../../admin.module.css";
import { FormBarbero } from "../Formularios";

export const metadata: Metadata = { title: "Equipo" };

export default async function Equipo() {
  await exigirAdmin();
  const db = await getDb();
  const [equipo, servicios] = await Promise.all([equipoTodo(db), serviciosTodos(db)]);
  const opciones = servicios.filter((s) => s.activo).map((s) => ({ id: s.id, nombre: s.nombre }));
  return (
    <>
      <div className={styles.cabecera}>
        <h1>Equipo</h1>
        <p className={styles.suave}>
          El horario de cada persona se cambia en <Link href="/admin/horarios">Horarios</Link>. Las fotos van en
          /public/equipo; sin foto, la web pone su inicial.
        </p>
      </div>
      <div className={styles.tarjetas}>
        {equipo.map((b) => (
          <section key={b.id} className={styles.tarjeta} data-inactivo={!b.activo || undefined} aria-labelledby={`b-${b.id}`}>
            <h2 id={`b-${b.id}`}>{b.nombre}</h2>
            <FormBarbero b={b} servicios={opciones} />
          </section>
        ))}
        <section className={styles.tarjeta} aria-labelledby="b-nuevo">
          <h2 id="b-nuevo">Añadir a alguien</h2>
          <FormBarbero servicios={opciones} />
        </section>
      </div>
    </>
  );
}
