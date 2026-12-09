import Link from "next/link";
import { Suspense } from "react";
import siteConfig from "@config";
import { salir } from "../acciones";
import styles from "../admin.module.css";
import { NavAdmin, NavEnlaces } from "./NavAdmin";

// El armazón no enseña datos, así que puede ser estático. Lo que va dentro lo protege
// cada página con exigirAdmin(), y cada acción por su cuenta.
export default function LayoutPanel({ children }: LayoutProps<"/admin">) {
  return (
    <div className={styles.panel}>
      <header className={styles.barra}>
        <Link href="/admin" className={styles.marca}>
          {siteConfig.negocio.nombreCorto} · Panel
        </Link>
        <Suspense fallback={<NavEnlaces ruta="" />}>
          <NavAdmin />
        </Suspense>
        <form action={salir}>
          <button type="submit" className={styles.salir}>
            Salir
          </button>
        </form>
      </header>
      <main id="contenido" className={styles.contenido}>
        <Suspense fallback={<p className={styles.suave}>Cargando…</p>}>{children}</Suspense>
      </main>
    </div>
  );
}
