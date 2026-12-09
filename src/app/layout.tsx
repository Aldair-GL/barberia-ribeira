import type { Metadata, Viewport } from "next";
import type { CSSProperties } from "react";
import siteConfig from "@config";
import { variablesDeColor } from "@/config/tema";
import { cuerpo, rotulo, titulares } from "./fuentes";
import "./globals.css";

const { negocio, textos, tema, portada } = siteConfig;

export const metadata: Metadata = {
  metadataBase: new URL(negocio.url),
  title: { default: `${negocio.nombre} · ${negocio.lema}`, template: `%s · ${negocio.nombre}` },
  description: negocio.descripcion,
  alternates: { canonical: "./" },
  openGraph: {
    type: "website",
    locale: negocio.idioma.replace("-", "_"),
    siteName: negocio.nombre,
    images: [{ url: portada.src, alt: portada.alt }],
  },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: tema.colores.papel,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang={negocio.idioma.slice(0, 2)}
      className={`${titulares.variable} ${cuerpo.variable} ${rotulo.variable}`}
      style={variablesDeColor(tema.colores) as CSSProperties}
    >
      <body>
        <a className="saltar" href="#contenido">
          Saltar al contenido
        </a>
        {negocio.esDemo && (
          <p className="aviso-demo" role="note">
            {textos.avisoDemo}
          </p>
        )}
        {children}
      </body>
    </html>
  );
}
