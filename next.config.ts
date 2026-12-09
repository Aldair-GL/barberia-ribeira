import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// CSP sin orígenes externos: las fuentes van empaquetadas con next/font, no hay mapas
// incrustados ni analítica. 'unsafe-inline' en scripts lo necesita Next para sus scripts
// en línea mientras no usemos nonces (con Cache Components obligarían a renderizar todo en cada visita).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(process.env.VERCEL ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), browsing-topics=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // PGlite carga su WASM y sus extensiones desde su propia carpeta; si Next lo empaqueta, no las encuentra
  serverExternalPackages: ["@electric-sql/pglite", "@node-rs/argon2"],
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      { source: "/admin/:ruta*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      // el enlace privado de una cita no debe salir en el Referer ni en buscadores
      {
        source: "/cita/:token*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
