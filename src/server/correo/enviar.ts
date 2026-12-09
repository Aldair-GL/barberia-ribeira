import "server-only";

// Cómo sale un correo. Con RESEND_API_KEY y MAIL_FROM se manda de verdad por la API de
// Resend (con fetch, sin su SDK); sin ellas se simula: no sale nada y queda guardado
// como «simulado» para verlo en el panel. Así la demo funciona sin ninguna cuenta.

export type Mensaje = { para: string; asunto: string; texto: string; html: string };

export type Transporte = {
  simulado: boolean;
  enviar(m: Mensaje): Promise<void>;
};

export const transporteSimulado: Transporte = {
  simulado: true,
  async enviar() {},
};

export function transporteResend(clave: string, remitente: string, f: typeof fetch = fetch): Transporte {
  return {
    simulado: false,
    async enviar(m) {
      const r = await f("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: remitente, to: [m.para], subject: m.asunto, text: m.texto, html: m.html }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) {
        // el cuerpo de error de Resend no lleva la clave; se recorta por si acaso viene largo
        const detalle = (await r.text().catch(() => "")).slice(0, 200);
        throw new Error(`Resend respondió ${r.status}: ${detalle}`);
      }
    },
  };
}

export function transporteDesdeEntorno(): Transporte {
  const clave = process.env.RESEND_API_KEY;
  const remitente = process.env.MAIL_FROM;
  return clave && remitente ? transporteResend(clave, remitente) : transporteSimulado;
}
