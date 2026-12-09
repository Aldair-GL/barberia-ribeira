import type { Metadata } from "next";
import { exigirAdmin } from "@/server/admin/auth";
import { serviciosTodos } from "@/server/admin/catalogo";
import { getDb } from "@/server/db";
import styles from "../../admin.module.css";
import { FormServicio } from "../Formularios";

export const metadata: Metadata = { title: "Servicios" };

export default async function Servicios() {
  await exigirAdmin();
  const lista = await serviciosTodos(await getDb());
  return (
    <>
      <div className={styles.cabecera}>
        <h1>Servicios</h1>
        <p className={styles.suave}>Los cambios salen en la web al momento. Un servicio con citas no se borra: se desactiva.</p>
      </div>
      <div className={styles.tarjetas}>
        {lista.map((s) => (
          <section key={s.id} className={styles.tarjeta} data-inactivo={!s.activo || undefined} aria-labelledby={`s-${s.id}`}>
            <h2 id={`s-${s.id}`}>{s.nombre}</h2>
            <FormServicio s={s} />
          </section>
        ))}
        <section className={styles.tarjeta} aria-labelledby="s-nuevo">
          <h2 id="s-nuevo">Nuevo servicio</h2>
          <FormServicio />
        </section>
      </div>
    </>
  );
}
