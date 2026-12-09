import type { ReactNode } from "react";
import styles from "./Resguardo.module.css";

export type DatosResguardo = {
  codigo: string;
  servicio: string;
  barbero: string;
  inicio: string; // ISO
  precioCent: number;
  estado: string;
};

type Props = {
  datos: DatosResguardo;
  zona: string;
  titulo: string;
  nota?: ReactNode;
  children?: ReactNode;
};

// «confirmada» no se escribe: es lo normal
const ESTADOS: Record<string, string> = {
  pendiente: "Pendiente de confirmar",
  cancelada: "Cancelada",
  completada: "Atendida",
  ausencia: "No se presentó",
};

const precio = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", trailingZeroDisplay: "stripIfInteger" });

// El comprobante de la cita, con el borde troquelado de un tique de papel.
export function Resguardo({ datos, zona, titulo, nota, children }: Props) {
  const inicio = new Date(datos.inicio);
  const dia = new Intl.DateTimeFormat("es-ES", { timeZone: zona, weekday: "long", day: "numeric", month: "long" }).format(
    inicio,
  );
  const hora = new Intl.DateTimeFormat("es-ES", { timeZone: zona, hour: "2-digit", minute: "2-digit" }).format(inicio);

  return (
    <article className={styles.resguardo} aria-labelledby="resguardo-titulo">
      <header className={styles.cabecera}>
        <p className={styles.etiqueta}>{titulo}</p>
        <p id="resguardo-titulo" className={styles.codigo}>
          <span className="visualmente-oculto">Código de reserva: </span>
          {datos.codigo}
        </p>
      </header>
      <dl className={styles.lineas}>
        <div>
          <dt>Servicio</dt>
          <dd>{datos.servicio}</dd>
        </div>
        <div>
          <dt>Con</dt>
          <dd>{datos.barbero}</dd>
        </div>
        <div>
          <dt>Día</dt>
          <dd className={styles.mayuscula}>{dia}</dd>
        </div>
        <div>
          <dt>Hora</dt>
          <dd className="cifras">{hora}</dd>
        </div>
        <div>
          <dt>Precio</dt>
          <dd className="cifras">{precio.format(datos.precioCent / 100)}, se paga en el local</dd>
        </div>
        {ESTADOS[datos.estado] && (
          <div>
            <dt>Estado</dt>
            <dd className={datos.estado === "cancelada" ? styles.cancelada : undefined}>{ESTADOS[datos.estado]}</dd>
          </div>
        )}
      </dl>
      {nota && <div className={styles.nota}>{nota}</div>}
      {children && <div className={styles.acciones}>{children}</div>}
    </article>
  );
}
