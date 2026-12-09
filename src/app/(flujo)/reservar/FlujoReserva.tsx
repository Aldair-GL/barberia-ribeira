"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { BotonCalendario } from "@/components/BotonCalendario";
import { Resguardo } from "@/components/Resguardo";
import { duracion, precio } from "@/lib/formato";
import styles from "./reservar.module.css";

type Servicio = { slug: string; nombre: string; duracionMin: number; precioCent: number; descripcion: string };
type Barbero = { slug: string; nombre: string; rol: string; foto: string; servicios: string[] };
type Ajustes = {
  zona: string;
  diasVista: number;
  cancelacionHastaMin: number;
  profesional: string;
  cualquiera: string;
  negocio: string;
  direccion: string;
  url: string;
  fidelidad: string | null;
};
type Dia = { fecha: string; huecos: { hora: string; inicio: string }[] };
type Resultado = {
  codigo: string;
  token: string;
  estado: string;
  inicio: string;
  fin: string;
  servicio: string;
  barbero: string;
  precioCent: number;
  clienteCodigo: string;
};

const CUALQUIERA = "cualquiera";
const DIAS_POR_TANDA = 14;

export function FlujoReserva({ servicios, equipo, ajustes }: { servicios: Servicio[]; equipo: Barbero[]; ajustes: Ajustes }) {
  const params = useSearchParams();
  // ?servicio=…&barbero=… desde la portada: se ahorra uno o dos toques
  const [inicial] = useState(() => estadoInicial(params.get("servicio"), params.get("barbero"), servicios, equipo));
  const [servicio, setServicio] = useState<string | null>(inicial.servicio);
  const [barbero, setBarbero] = useState<string | null>(inicial.barbero);
  const [paso, setPaso] = useState(inicial.paso);
  const [dias, setDias] = useState<Dia[]>([]);
  const [cargando, setCargando] = useState(inicial.paso === 3);
  const [errorDisp, setErrorDisp] = useState<string | null>(null);
  const [fecha, setFecha] = useState<string | null>(null);
  const [inicio, setInicio] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [errorEnvio, setErrorEnvio] = useState<string | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const titulos = useRef<Record<number, HTMLHeadingElement | null>>({});
  const preparado = useRef(false);

  const elServicio = servicios.find((s) => s.slug === servicio) ?? null;
  const elBarbero = equipo.find((b) => b.slug === barbero) ?? null;
  const disponibles = equipo.filter((b) => servicio && b.servicios.includes(servicio));
  const fmtDia = new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "short", day: "numeric" });
  const fmtLargo = new Intl.DateTimeFormat("es-ES", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

  // al cambiar de paso, el foco va al título del paso nuevo (lectores de pantalla y teclado);
  // al cargar la página no, para no saltarse el título principal
  useEffect(() => {
    if (preparado.current) titulos.current[paso]?.focus();
    preparado.current = true;
  }, [paso]);

  function irA(n: number) {
    setPaso(n);
  }

  function elegirServicio(slug: string, barberoPedido: string | null = barbero) {
    setServicio(slug);
    setInicio(null);
    const quien = equipo.find((b) => b.slug === barberoPedido);
    if (barberoPedido === CUALQUIERA || (quien && quien.servicios.includes(slug))) {
      setBarbero(barberoPedido);
      iniciarCarga(slug, barberoPedido!);
      setPaso(3);
    } else {
      setBarbero(null);
      setPaso(2);
    }
  }

  function elegirBarbero(slug: string) {
    setBarbero(slug);
    setInicio(null);
    iniciarCarga(servicio!, slug);
    irA(3);
  }

  function iniciarCarga(s: string, b: string, desde?: string) {
    setCargando(true);
    setErrorDisp(null);
    return cargarDias(s, b, desde);
  }

  // el primer cambio de estado llega después del fetch (por eso se puede llamar desde un efecto)
  async function cargarDias(s: string, b: string, desde?: string) {
    try {
      const q = new URLSearchParams({ servicio: s, barbero: b, dias: String(DIAS_POR_TANDA) });
      if (desde) q.set("desde", desde);
      const r = await fetch(`/api/disponibilidad?${q}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "No se ha podido cargar la disponibilidad.");
      const nuevos: Dia[] = j.dias;
      setDias((prev) => (desde ? [...prev, ...nuevos] : nuevos));
      if (!desde) setFecha(nuevos.find((d) => d.huecos.length)?.fecha ?? nuevos[0]?.fecha ?? null);
    } catch (e) {
      setErrorDisp(e instanceof Error ? e.message : "No se ha podido cargar la disponibilidad.");
    } finally {
      setCargando(false);
    }
  }

  // si la URL ya traía servicio y barbero, se empieza directamente en las horas
  useEffect(() => {
    if (inicial.paso === 3) void cargarDias(inicial.servicio!, inicial.barbero!);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al montar
  }, []);

  function elegirHora(iso: string) {
    setInicio(iso);
    setErrorEnvio(null);
    irA(4);
  }

  async function enviar(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    setEnviando(true);
    setErrorEnvio(null);
    setErrores({});
    try {
      const r = await fetch("/api/reservas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          servicio,
          barbero: barbero === CUALQUIERA ? null : barbero,
          inicio,
          nombre: f.get("nombre"),
          email: f.get("email"),
          telefono: f.get("telefono"),
          consentimiento: f.get("consentimiento") === "on",
          empresa: f.get("empresa") || undefined,
        }),
      });
      const j = await r.json();
      if (r.ok) {
        setResultado(j);
        setPaso(5);
        window.scrollTo({ top: 0 });
        return;
      }
      if (j.codigo === "ocupado") {
        // alguien se ha llevado esa hora mientras rellenaba: de vuelta a elegir hora, con la lista al día
        setInicio(null);
        await iniciarCarga(servicio!, barbero!);
        setErrorDisp(j.error);
        irA(3);
        return;
      }
      setErrores(j.campos ?? {});
      setErrorEnvio(j.error ?? "No se ha podido completar la reserva.");
    } catch {
      setErrorEnvio("Parece que no hay conexión. Revisa tu red y vuelve a intentarlo.");
    } finally {
      setEnviando(false);
    }
  }

  // ---------- pantalla final ----------
  if (resultado) {
    const enlace = `/cita/${resultado.token}`;
    return (
      <div className={styles.final}>
        <h2 ref={(el) => void (titulos.current[5] = el)} tabIndex={-1} className={styles.pasoTitulo}>
          {resultado.estado === "pendiente" ? "Cita solicitada" : "Cita confirmada"}
        </h2>
        <p role="status" className={styles.ayuda}>
          {resultado.estado === "pendiente"
            ? "Te avisaremos cuando la confirmemos."
            : "Te hemos guardado el sillón. Guarda el código: es tu justificante."}
        </p>
        <Resguardo
          datos={resultado}
          zona={ajustes.zona}
          titulo={ajustes.negocio}
          nota={
            <>
              <p>
                Para cambiarla o cancelarla (hasta {Math.round(ajustes.cancelacionHastaMin / 60)} h antes) usa tu enlace
                privado. Solo lo tienes tú: no lo compartas.
              </p>
              {ajustes.fidelidad && (
                <p className={styles.fidelidad}>
                  Tarjeta de sellos: tu código de cliente es <strong className="cifras">{resultado.clienteCodigo}</strong> (
                  {ajustes.fidelidad}).
                </p>
              )}
            </>
          }
        >
          <Link href={enlace} className="boton">
            Cambiar o cancelar la cita
          </Link>
          <BotonCalendario
            uid={`${resultado.codigo}@${new URL(ajustes.url).host}`}
            inicio={resultado.inicio}
            fin={resultado.fin}
            titulo={`${resultado.servicio} · ${ajustes.negocio}`}
            lugar={ajustes.direccion}
            descripcion={`Cita ${resultado.codigo} con ${resultado.barbero}. Para cambiarla o cancelarla: ${ajustes.url}${enlace}`}
            url={`${ajustes.url}${enlace}`}
            archivo={`cita-${resultado.codigo}.ics`}
          />
        </Resguardo>
      </div>
    );
  }

  const diaElegido = dias.find((d) => d.fecha === fecha);
  const manana = diaElegido?.huecos.filter((h) => h.hora < "14:00") ?? [];
  const tarde = diaElegido?.huecos.filter((h) => h.hora >= "14:00") ?? [];
  const ultimo = dias.at(-1)?.fecha;
  const puedeMas = dias.length > 0 && dias.length < ajustes.diasVista;
  const horaElegida = inicio
    ? new Intl.DateTimeFormat("es-ES", { timeZone: ajustes.zona, hour: "2-digit", minute: "2-digit" }).format(new Date(inicio))
    : null;
  const fechaDe = (iso: string) => fmtLargo.format(new Date(`${iso}T12:00:00Z`));

  // ---------- pasos ----------
  return (
    <div className={styles.flujo}>
      <ol className={styles.migas} aria-label="Pasos de la reserva">
        <Miga n={1} actual={paso} onClick={() => irA(1)} texto={elServicio?.nombre ?? "Servicio"} />
        <Miga
          n={2}
          actual={paso}
          onClick={servicio ? () => irA(2) : undefined}
          texto={barbero === CUALQUIERA ? ajustes.cualquiera : (elBarbero?.nombre ?? mayuscula(ajustes.profesional))}
        />
        <Miga
          n={3}
          actual={paso}
          onClick={barbero ? () => irA(3) : undefined}
          texto={inicio && fecha ? `${fmtDia.format(new Date(`${fecha}T12:00:00Z`))}, ${horaElegida}` : "Hora"}
        />
        <Miga n={4} actual={paso} texto="Tus datos" />
      </ol>

      {paso === 1 && (
        <section aria-labelledby="paso-1">
          <h2 id="paso-1" ref={(el) => void (titulos.current[1] = el)} tabIndex={-1} className={styles.pasoTitulo}>
            ¿Qué te hacemos?
          </h2>
          <ul className={styles.opciones}>
            {servicios.map((s) => (
              <li key={s.slug}>
                <button
                  type="button"
                  className={styles.opcion}
                  aria-pressed={servicio === s.slug}
                  onClick={() => elegirServicio(s.slug)}
                >
                  <span className={styles.opcionNombre}>{s.nombre}</span>
                  <span className={`${styles.opcionPrecio} cifras`}>{precio(s.precioCent)}</span>
                  <span className={`${styles.opcionDetalle} cifras`}>{duracion(s.duracionMin)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {paso === 2 && elServicio && (
        <section aria-labelledby="paso-2">
          <h2 id="paso-2" ref={(el) => void (titulos.current[2] = el)} tabIndex={-1} className={styles.pasoTitulo}>
            ¿Con quién?
          </h2>
          <ul className={styles.opciones}>
            <li>
              <button
                type="button"
                className={styles.opcion}
                aria-pressed={barbero === CUALQUIERA}
                onClick={() => elegirBarbero(CUALQUIERA)}
              >
                <span className={styles.opcionNombre}>{ajustes.cualquiera}</span>
                <span className={styles.opcionDetalle}>Más horas para elegir</span>
              </button>
            </li>
            {disponibles.map((b) => (
              <li key={b.slug}>
                <button
                  type="button"
                  className={`${styles.opcion} ${styles.conFoto}`}
                  aria-pressed={barbero === b.slug}
                  onClick={() => elegirBarbero(b.slug)}
                >
                  <Image src={b.foto} alt="" width={48} height={48} className={styles.miniatura} />
                  <span className={styles.opcionNombre}>{b.nombre}</span>
                  <span className={styles.opcionDetalle}>{b.rol}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {paso === 3 && (
        <section aria-labelledby="paso-3">
          <h2 id="paso-3" ref={(el) => void (titulos.current[3] = el)} tabIndex={-1} className={styles.pasoTitulo}>
            ¿Cuándo te viene bien?
          </h2>
          {errorDisp && (
            <p role="alert" className={styles.error}>
              {errorDisp}
            </p>
          )}
          {cargando && dias.length === 0 ? (
            <p className={styles.ayuda} role="status">
              Buscando huecos libres…
            </p>
          ) : (
            <>
              <div className={styles.dias} role="group" aria-label="Día">
                {dias.map((d) => (
                  <button
                    key={d.fecha}
                    type="button"
                    className={styles.dia}
                    aria-pressed={fecha === d.fecha}
                    aria-label={`${fechaDe(d.fecha)}${d.huecos.length ? "" : ", sin huecos"}`}
                    disabled={d.huecos.length === 0}
                    onClick={() => setFecha(d.fecha)}
                  >
                    {fmtDia
                      .format(new Date(`${d.fecha}T12:00:00Z`))
                      .split(" ")
                      .map((p, i) => (
                        <span key={i}>{p.replace(".", "")}</span>
                      ))}
                  </button>
                ))}
                {puedeMas && (
                  <button
                    type="button"
                    className={`${styles.dia} ${styles.mas}`}
                    disabled={cargando}
                    onClick={() => iniciarCarga(servicio!, barbero!, sumarDia(ultimo!))}
                  >
                    {cargando ? "…" : "Más días"}
                  </button>
                )}
              </div>

              {diaElegido && (
                <div className={styles.horas}>
                  <p className={styles.fechaElegida}>{fechaDe(diaElegido.fecha)}</p>
                  {diaElegido.huecos.length === 0 && <p className={styles.ayuda}>Ese día no quedan huecos.</p>}
                  {[
                    ["Mañana", manana],
                    ["Tarde", tarde],
                  ].map(([nombre, lista]) =>
                    (lista as Dia["huecos"]).length ? (
                      <fieldset key={nombre as string} className={styles.franja}>
                        <legend>{nombre as string}</legend>
                        <div className={styles.rejilla}>
                          {(lista as Dia["huecos"]).map((h) => (
                            <button
                              key={h.inicio}
                              type="button"
                              className={`${styles.hora} cifras`}
                              aria-pressed={inicio === h.inicio}
                              onClick={() => elegirHora(h.inicio)}
                            >
                              {h.hora}
                            </button>
                          ))}
                        </div>
                      </fieldset>
                    ) : null,
                  )}
                </div>
              )}
              {dias.length > 0 && dias.every((d) => d.huecos.length === 0) && (
                <p className={styles.ayuda}>
                  No quedan huecos en estos días. Prueba con más días o con {ajustes.cualquiera.toLowerCase()}.
                </p>
              )}
            </>
          )}
        </section>
      )}

      {paso === 4 && elServicio && inicio && (
        <section aria-labelledby="paso-4">
          <h2 id="paso-4" ref={(el) => void (titulos.current[4] = el)} tabIndex={-1} className={styles.pasoTitulo}>
            Tus datos
          </h2>
          <p className={styles.resumen}>
            <strong>{elServicio.nombre}</strong> con{" "}
            {barbero === CUALQUIERA ? ajustes.cualquiera.toLowerCase() : elBarbero?.nombre}, el {fechaDe(fecha!)} a las{" "}
            <span className="cifras">{horaElegida}</span>.{" "}
            <span className="cifras">
              {duracion(elServicio.duracionMin)} · {precio(elServicio.precioCent)}
            </span>
          </p>
          <form className={styles.formulario} onSubmit={enviar} noValidate>
            <Campo
              nombre="nombre"
              etiqueta="Nombre"
              autoComplete="name"
              error={errores.nombre}
              requerido
            />
            <Campo
              nombre="email"
              etiqueta="Correo electrónico"
              tipo="email"
              autoComplete="email"
              ayuda="Te mandamos ahí la confirmación y un recordatorio la víspera."
              error={errores.email}
              requerido
            />
            <Campo
              nombre="telefono"
              etiqueta="Teléfono (opcional)"
              tipo="tel"
              autoComplete="tel"
              ayuda="Solo por si tenemos que avisarte de un imprevisto."
              error={errores.telefono}
            />
            {/* campo trampa: fuera de la vista y del orden del tabulador; los bots lo rellenan */}
            <div className={styles.trampa} aria-hidden="true">
              <label htmlFor="empresa">Empresa</label>
              <input id="empresa" name="empresa" type="text" tabIndex={-1} autoComplete="off" />
            </div>
            <div className={styles.consentimiento}>
              <input
                id="consentimiento"
                name="consentimiento"
                type="checkbox"
                required
                aria-invalid={Boolean(errores.consentimiento)}
                aria-describedby={errores.consentimiento ? "consentimiento-error" : undefined}
              />
              <label htmlFor="consentimiento">
                Acepto que {ajustes.negocio} guarde mi nombre y contacto para gestionar la cita. Más detalles en la{" "}
                <Link href="/privacidad" target="_blank">
                  política de privacidad
                </Link>
                .
              </label>
              {errores.consentimiento && (
                <p id="consentimiento-error" className={styles.errorCampo}>
                  {errores.consentimiento}
                </p>
              )}
            </div>
            {errorEnvio && (
              <p role="alert" className={styles.error}>
                {errorEnvio}
              </p>
            )}
            <button type="submit" className={`boton ${styles.confirmar}`} disabled={enviando}>
              {enviando ? "Reservando…" : "Confirmar cita"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}

function Miga({ n, actual, texto, onClick }: { n: number; actual: number; texto: string; onClick?: () => void }) {
  const hecho = n < actual;
  const contenido = (
    <>
      <span className={`${styles.migaNumero} cifras`} aria-hidden="true">
        {n}
      </span>
      <span className={styles.migaTexto}>{texto}</span>
    </>
  );
  return (
    <li className={styles.miga} aria-current={n === actual ? "step" : undefined} data-hecho={hecho || undefined}>
      {hecho && onClick ? (
        <button type="button" onClick={onClick} aria-label={`Cambiar paso ${n}: ${texto}`}>
          {contenido}
        </button>
      ) : (
        <span>{contenido}</span>
      )}
    </li>
  );
}

function Campo(p: {
  nombre: string;
  etiqueta: string;
  tipo?: string;
  autoComplete: string;
  ayuda?: string;
  error?: string;
  requerido?: boolean;
}) {
  const describe = [p.ayuda && `${p.nombre}-ayuda`, p.error && `${p.nombre}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={styles.campo}>
      <label htmlFor={p.nombre}>{p.etiqueta}</label>
      <input
        id={p.nombre}
        name={p.nombre}
        type={p.tipo ?? "text"}
        autoComplete={p.autoComplete}
        required={p.requerido}
        aria-invalid={Boolean(p.error)}
        aria-describedby={describe}
      />
      {p.ayuda && (
        <p id={`${p.nombre}-ayuda`} className={styles.ayudaCampo}>
          {p.ayuda}
        </p>
      )}
      {p.error && (
        <p id={`${p.nombre}-error`} className={styles.errorCampo}>
          {p.error}
        </p>
      )}
    </div>
  );
}

function estadoInicial(s: string | null, b: string | null, servicios: Servicio[], equipo: Barbero[]) {
  const servicio = s && servicios.some((x) => x.slug === s) ? s : null;
  const quien = equipo.find((x) => x.slug === b);
  const barbero = b === CUALQUIERA || quien ? b : null;
  if (!servicio) return { servicio: null, barbero, paso: 1 };
  if (barbero && (barbero === CUALQUIERA || quien!.servicios.includes(servicio))) return { servicio, barbero, paso: 3 };
  return { servicio, barbero: null, paso: 2 };
}

function mayuscula(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function sumarDia(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
