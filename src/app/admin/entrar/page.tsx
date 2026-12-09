import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import siteConfig from "@config";
import { tokenDeCookie } from "@/server/admin/auth";
import { adminDeToken } from "@/server/admin/sesiones";
import { getDb } from "@/server/db";
import styles from "../admin.module.css";
import { FormEntrar } from "./FormEntrar";

export const metadata: Metadata = { title: "Entrar" };

export default function PaginaEntrar() {
  return (
    <main id="contenido" className={styles.entrar}>
      <p className={styles.marca}>{siteConfig.negocio.nombre}</p>
      <h1>Panel</h1>
      <Suspense fallback={null}>
        <SiYaDentro />
      </Suspense>
      <FormEntrar />
    </main>
  );
}

// con una sesión abierta, directo a la agenda
async function SiYaDentro() {
  if (await adminDeToken(await getDb(), await tokenDeCookie())) redirect("/admin");
  return null;
}
