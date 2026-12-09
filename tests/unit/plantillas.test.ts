import { describe, expect, it, vi } from "vitest";
import { transporteResend } from "@/server/correo/enviar";
import { componerCorreo, textoParaGuardar, type DatosCorreo } from "@/server/correo/plantillas";

const base: DatosCorreo = {
  tipo: "confirmacion",
  nombre: "Antía",
  codigo: "RB-7K3QM",
  estado: "confirmada",
  servicio: "Corte y barba",
  barbero: "Mateo",
  inicio: new Date("2027-02-02T16:00:00Z"), // 17:00 en Madrid
  precioCent: 2400,
  enlace: "https://barberia-ribeira.vercel.app/cita/abc123",
};

describe("plantillas de correo", () => {
  it("la confirmación lleva el día, la hora en la zona del negocio y el enlace", () => {
    const c = componerCorreo(base);
    expect(c.asunto).toBe("Cita confirmada · RB-7K3QM");
    expect(c.texto).toContain("Te esperamos el martes, 2 de febrero a las 17:00.");
    expect(c.texto).toMatch(/Precio: 24\s€ \(se paga en el local\)/); // Intl pone un espacio duro
    expect(c.texto).toContain(base.enlace);
    expect(c.html).toContain(`href="${base.enlace}"`);
  });

  it("cada tipo tiene su asunto", () => {
    expect(componerCorreo({ ...base, estado: "pendiente" }).asunto).toBe("Hemos recibido tu cita · RB-7K3QM");
    expect(componerCorreo({ ...base, tipo: "recordatorio" }).asunto).toBe("Mañana a las 17:00 · Barbería Ribeira");
    expect(componerCorreo({ ...base, tipo: "cambio" }).asunto).toBe("Cita cambiada · RB-7K3QM");
    const cancel = componerCorreo({ ...base, tipo: "cancelacion", enlace: null });
    expect(cancel.asunto).toBe("Cita cancelada · RB-7K3QM");
    expect(cancel.texto).not.toContain("/cita/");
  });

  it("escapa lo que escribe el cliente en el HTML", () => {
    const c = componerCorreo({ ...base, nombre: `<img src=x onerror="alert(1)">` });
    expect(c.html).not.toContain("<img");
    expect(c.html).toContain("&#60;img");
  });

  it("la copia guardada no lleva el enlace privado", () => {
    const c = componerCorreo(base);
    const guardado = textoParaGuardar(c, base.enlace);
    expect(guardado).not.toContain("abc123");
    expect(guardado).toContain("[enlace privado, no se guarda]");
  });

  it("la confirmación recuerda el código de la tarjeta de sellos; el resto de correos no", () => {
    expect(componerCorreo({ ...base, clienteCodigo: "K7M2QX" }).texto).toContain("tu código de cliente es K7M2QX");
    expect(componerCorreo({ ...base, tipo: "recordatorio", clienteCodigo: "K7M2QX" }).texto).not.toContain("K7M2QX");
  });

  it("avisa de que el negocio es ficticio mientras sea una demo", () => {
    expect(componerCorreo(base).texto).toContain("negocio ficticio");
  });
});

describe("transporte de Resend", () => {
  it("manda el correo a la API con la clave en la cabecera", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 200 }));
    await transporteResend("re_prueba", "Ribeira <citas@ejemplo.test>", f).enviar({
      para: "antia@example.com",
      asunto: "Hola",
      texto: "t",
      html: "<p>h</p>",
    });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_prueba");
    expect(JSON.parse(init.body as string)).toMatchObject({ to: ["antia@example.com"], subject: "Hola" });
  });

  it("si Resend responde con error, lanza con el código y sin la clave", async () => {
    const f = vi.fn(async () => new Response('{"message":"dominio sin verificar"}', { status: 403 }));
    const p = transporteResend("re_secreta", "x@y.test", f).enviar({ para: "a@b.test", asunto: "", texto: "", html: "" });
    await expect(p).rejects.toThrow(/403/);
    await expect(p).rejects.not.toThrow(/re_secreta/);
  });
});
