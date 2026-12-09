// Errores que la API puede contar al cliente tal cual. Cualquier otro error
// se queda en los logs y al cliente le llega un mensaje genérico.

const ESTADOS = {
  invalido: 400,
  no_permitido: 403,
  no_encontrado: 404,
  ocupado: 409,
  caducado: 410,
  demasiadas: 429,
} as const;

export type CodigoError = keyof typeof ESTADOS;

export class ErrorDeDominio extends Error {
  constructor(
    readonly codigo: CodigoError,
    mensaje: string,
    readonly campos?: Record<string, string>,
  ) {
    super(mensaje);
    this.name = "ErrorDeDominio";
  }

  get estado(): number {
    return ESTADOS[this.codigo];
  }
}

/** Código SQLSTATE de un error de Postgres (Drizzle lo envuelve y lo deja en `cause`). */
export function codigoPg(e: unknown): string | undefined {
  const err = e as { code?: unknown; cause?: { code?: unknown } };
  const codigo = err?.cause?.code ?? err?.code;
  return typeof codigo === "string" ? codigo : undefined;
}

export function restriccionPg(e: unknown): string | undefined {
  const err = e as { constraint?: unknown; cause?: { constraint?: unknown } };
  const nombre = err?.cause?.constraint ?? err?.constraint;
  return typeof nombre === "string" ? nombre : undefined;
}
