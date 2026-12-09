import { existsSync } from "node:fs";
import path from "node:path";
import Image from "next/image";
import styles from "./Foto.module.css";

type Props = {
  src: string;
  alt: string;
  /** texto grande de la lámina de sustitución (una inicial, por ejemplo) */
  monograma?: string;
  sizes: string;
  priority?: boolean;
  className?: string;
  proporcion?: "retrato" | "apaisada" | "cuadrada";
};

// Si la foto todavía no está en /public, en lugar de una imagen rota sale una lámina
// con trama y una inicial. Así la web se puede adaptar a otro negocio antes de tener fotos.
export function Foto({ src, alt, monograma, sizes, priority, className, proporcion = "retrato" }: Props) {
  const existe = Boolean(src) && existsSync(path.join(process.cwd(), "public", src));
  const clases = [styles.marco, styles[proporcion], className].filter(Boolean).join(" ");

  if (!existe) {
    return (
      <div className={`${clases} ${styles.lamina}`} role="img" aria-label={alt}>
        {monograma && <span aria-hidden="true">{monograma}</span>}
      </div>
    );
  }

  return (
    <div className={clases}>
      <Image src={src} alt={alt} fill sizes={sizes} priority={priority} />
    </div>
  );
}
