"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BotonCalendario } from "@/components/BotonCalendario";
import { Resguardo } from "@/components/Resguardo";
import { diaSiguiente, fechaLarga, SelectorHora, type DiaHuecos } from "@/components/SelectorHora";
import type { CitaVista } from "@/server/gestion";
import styles from "./cita.module.css";

type Ajustes = {
  zona: string;
  negocio: string;
  direccion: string;
  url: string;
  telefono: string;
  enlaceTelefono: string;
  enlaceWhatsapp: string;
  diasVista: number;
};

type Modo = "ver" | "cambiar" | "cancelar";

export function GestionCita({ token, inicial, ajustes }: { token: string; inicial: CitaVista; ajustes: Ajustes }) {
  const [cita, setCita] = useState(inicial);
  const [modo, setModo] = useState<Modo>("ver");
  const [dias, setDias] = useState<DiaHuecos[]>([]);
  const [fecha, setFecha] = useState<string | null>(null);
  const [nuevo, setNuevo] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const foco = useRef<HTMLHeadingElement>(null);
  const montado = useRef(false);

  const hora = (iso: string) =>
    new Intl.DateTimeFormat("es-ES", { timeZone: ajustes.zona, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const diaYHora = (iso: string) =>
    new Intl.DateTimeFormat("es-ES", {
      timeZone: ajustes.zona,
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));

  // al cambiar de modo, el foco va al título nuevo y la vista vuelve arriba
  useEffect(() => {
    if (montado.current) {
      foco.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    montado.current = true;
  }, [modo]);

  async function pedir(cuerpo: Record<string, unknown>) {
    const r = await fetch("/api/cita", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, ...cuerpo }),
    });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error ?? "Algo ha fallado."), { codigo: j.codigo as string | undefined });
    return j;
  }

  async function cargar(desde?: string) {
    setCargando(true);
    setError(null);
    try {
      const j = await pedir({ accion: "huecos", desde, dias: 14 });
      const nuevos: DiaHuecos[] = j.dias;
      setDias((prev) => (desde ? [...prev, ...nuevos] : nuevos));
      if (!desde) setFecha(nuevos.find((d) => d.huecos.length)?.fecha ?? nuevos[0]?.fecha ?? null);
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setCargando(false);
    }
  }

  function empezarCambio() {
    setModo("cambiar");
    setNuevo(null);
    setAviso(null);
    void cargar();
  }

  async function confirmarCambio() {
    if (!nuevo) return;
    setEnviando(true);
    setError(null);
    try {
      const j = await pedir({ accion: "cambiar", inicio: nuevo });
      setCita(j.cita);
      setModo("ver");
      setAviso(`Hecho: tu cita ahora es el ${diaYHora(j.cita.inicio)}.`);
    } catch (e) {
      setError(mensaje(e));
      if ((e as { codigo?: string }).codigo === "ocupado") {
        setNuevo(null);
        void cargar();
      }
    } finally {
      setEnviando(false);
    }
  }

  async function confirmarCancelacion() {
    setEnviando(true);
    setError(null);
    try {
      const j = await pedir({ accion: "cancelar" });
      setCita(j.cita);
      setModo("ver");
      setAviso("Cita cancelada. Gracias por avisar: así otra persona puede usar ese hueco.");
    } catch (e) {
      setError(mensaje(e));
    } finally {
      setEnviando(false);
    }
  }

  function volver() {
    setModo("ver");
    setError(null);
  }

  const activa = cita.estado === "pendiente" || cita.estado === "confirmada";
  const enlace = `${ajustes.url}/cita/${token}`;
  const ultimo = dias.at(-1)?.fecha;

  if (modo === "cambiar") {
    return (
      <section className={styles.bloque} aria-labelledby="titulo-cambio">
        <h2 id="titulo-cambio" ref={foco} tabIndex={-1} className={styles.subtitulo}>
          Elige otro día u hora
        </h2>
        <p className={styles.ayuda}>
          {cita.servicio} con {cita.barbero}. Ahora la tienes el {diaYHora(cita.inicio)}.
        </p>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <SelectorHora
          dias={dias}
          fecha={fecha}
          onFecha={setFecha}
          elegida={nuevo}
          onHora={setNuevo}
          cargando={cargando}
          onMas={ultimo && dias.length < ajustes.diasVista ? () => void cargar(diaSiguiente(ultimo)) : undefined}
          vacio={`${cita.barbero} no tiene huecos en estos días. Prueba con más días o llámanos.`}
        />
        <div className={styles.pie}>
          {nuevo && fecha && (
            <button type="button" className="boton" disabled={enviando} onClick={confirmarCambio}>
              {enviando ? "Cambiando…" : `Cambiar al ${fechaLarga(fecha)}, ${hora(nuevo)}`}
            </button>
          )}
          <button type="button" className="boton-secundario" onClick={volver}>
            Dejarla como estaba
          </button>
        </div>
      </section>
    );
  }

  if (modo === "cancelar") {
    return (
      <section className={styles.bloque} aria-labelledby="titulo-cancelar">
        <h2 id="titulo-cancelar" ref={foco} tabIndex={-1} className={styles.subtitulo}>
          ¿Cancelar la cita?
        </h2>
        <p>
          {cita.servicio} con {cita.barbero}, el {diaYHora(cita.inicio)}. Si cancelas, el hueco queda libre para otra
          persona.
        </p>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <div className={styles.pie}>
          <button type="button" className={`boton ${styles.peligro}`} disabled={enviando} onClick={confirmarCancelacion}>
            {enviando ? "Cancelando…" : "Sí, cancelar la cita"}
          </button>
          <button type="button" className="boton-secundario" onClick={volver}>
            No, mantenerla
          </button>
        </div>
      </section>
    );
  }

  return (
    <div className={styles.bloque}>
      <h2 ref={foco} tabIndex={-1} className="visualmente-oculto">
        Detalles de la cita
      </h2>
      <p role="status" className={aviso ? styles.hecho : "visualmente-oculto"}>
        {aviso}
      </p>
      <Resguardo datos={cita} zona={ajustes.zona} titulo={`${ajustes.negocio} · ${cita.cliente}`}>
        {cita.gestionable && (
          <>
            <button type="button" className="boton" onClick={empezarCambio}>
              Cambiar día u hora
            </button>
            <button type="button" className="boton-secundario" onClick={() => setModo("cancelar")}>
              Cancelar la cita
            </button>
          </>
        )}
        {activa && (
          <BotonCalendario
            uid={`${cita.codigo}@${new URL(ajustes.url).host}`}
            inicio={cita.inicio}
            fin={cita.fin}
            titulo={`${cita.servicio} · ${ajustes.negocio}`}
            lugar={ajustes.direccion}
            descripcion={`Cita ${cita.codigo} con ${cita.barbero}. Para cambiarla o cancelarla: ${enlace}`}
            url={enlace}
            archivo={`cita-${cita.codigo}.ics`}
          />
        )}
        {!activa && (
          <Link href="/reservar" className="boton">
            Reservar otra cita
          </Link>
        )}
      </Resguardo>
      {activa && !cita.gestionable && (
        <p className={styles.ayuda}>
          Ya no se puede cambiar por la web (el plazo acabó el {diaYHora(cita.limite)}). Si te surge algo, llámanos al{" "}
          <a href={ajustes.enlaceTelefono} className="cifras">
            {ajustes.telefono}
          </a>{" "}
          o escríbenos por <a href={ajustes.enlaceWhatsapp}>WhatsApp</a>.
        </p>
      )}
      {cita.gestionable && (
        <p className={styles.ayuda}>
          Puedes cambiarla o cancelarla hasta el {diaYHora(cita.limite)}. Guarda este enlace: es la única forma de
          gestionarla sin llamar.
        </p>
      )}
    </div>
  );
}

function mensaje(e: unknown) {
  if (e instanceof TypeError) return "Parece que no hay conexión. Revisa tu red y vuelve a intentarlo.";
  return e instanceof Error ? e.message : "Algo ha fallado.";
}
