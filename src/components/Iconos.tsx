// Iconos de trazo, dibujados a mano para no cargar una librería entera por cuatro dibujos.
type P = { className?: string };

const base = {
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  focusable: false,
};

export function IconoTelefono({ className }: P) {
  return (
    <svg {...base} className={className}>
      <path d="M5 4h3l1.5 4-2 1.3a11 11 0 0 0 7.2 7.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 3 6.2 2 2 0 0 1 5 4Z" />
    </svg>
  );
}

export function IconoWhatsapp({ className }: P) {
  return (
    <svg {...base} className={className}>
      <path d="M4 20l1.2-3.6A8 8 0 1 1 8 19.1L4 20Z" />
      <path d="M9.2 8.6c.2-.4.6-.4.9-.4.3 0 .5.6.7 1.1.1.3-.3.7-.5.9.4.9 1.2 1.7 2.1 2.1.2-.2.6-.6.9-.5.5.2 1.1.4 1.1.7 0 .3 0 .7-.4.9-.6.4-1.5.4-2.6-.1A6.2 6.2 0 0 1 9 11.2c-.4-1-.2-2 .2-2.6Z" />
    </svg>
  );
}

export function IconoMapa({ className }: P) {
  return (
    <svg {...base} className={className}>
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
      <circle cx="12" cy="10" r="2.3" />
    </svg>
  );
}

export function IconoFlecha({ className }: P) {
  return (
    <svg {...base} className={className}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}
