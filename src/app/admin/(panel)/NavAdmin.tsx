"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../admin.module.css";

const ENLACES = [
  ["/admin", "Agenda"],
  ["/admin/clientes", "Clientes"],
  ["/admin/numeros", "Números"],
  ["/admin/correos", "Correos"],
  ["/admin/servicios", "Servicios"],
  ["/admin/equipo", "Equipo"],
  ["/admin/horarios", "Horarios"],
  ["/admin/cierres", "Cierres"],
] as const;

export function NavAdmin() {
  return <NavEnlaces ruta={usePathname()} />;
}

// también hace de relleno mientras llega la ruta (rutas dinámicas)
export function NavEnlaces({ ruta }: { ruta: string }) {
  return (
    <nav aria-label="Panel" className={styles.nav}>
      {ENLACES.map(([href, texto]) => {
        const actual = href === "/admin" ? ruta === href : ruta.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={actual ? "page" : undefined}>
            {texto}
          </Link>
        );
      })}
    </nav>
  );
}
