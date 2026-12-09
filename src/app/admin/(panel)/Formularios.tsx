"use client";

import { useActionState, type ReactNode } from "react";
import {
  crearCierreAccion,
  guardarBarberoAccion,
  guardarHorarioAccion,
  guardarServicioAccion,
  type Estado,
} from "../acciones";
import styles from "../admin.module.css";

// Formularios del panel. Si algo falla, se vuelven a pintar con lo que se había escrito
// (estado.valores) y el error debajo de cada campo.

type Accion = (e: Estado, f: FormData) => Promise<Estado>;

function Formulario({
  accion,
  boton,
  children,
}: {
  accion: Accion;
  boton: string;
  children: (v: (k: string, def?: string) => string | undefined, estado: Estado) => ReactNode;
}) {
  const [estado, enviar, enviando] = useActionState<Estado, FormData>(accion, {});
  const v = (k: string, def?: string) => estado.valores?.[k] ?? def;
  return (
    <form action={enviar} className={styles.formulario} key={JSON.stringify(estado.valores ?? null)}>
      {children(v, estado)}
      {estado.error && (
        <p role="alert" className={styles.error}>
          {estado.error}
        </p>
      )}
      {estado.ok && estado.mensaje && (
        <p role="status" className={styles.ok}>
          {estado.mensaje}
        </p>
      )}
      <div>
        <button type="submit" className="boton" disabled={enviando}>
          {enviando ? "Guardando…" : boton}
        </button>
      </div>
    </form>
  );
}

function Campo(p: {
  id: string;
  nombre: string;
  etiqueta: string;
  valor?: string;
  error?: string;
  tipo?: string;
  largo?: boolean;
  ayuda?: string;
  extra?: Record<string, string | number | boolean>;
}) {
  const desc = [p.ayuda && `${p.id}-ayuda`, p.error && `${p.id}-error`].filter(Boolean).join(" ") || undefined;
  const comunes = {
    id: p.id,
    name: p.nombre,
    defaultValue: p.valor,
    "aria-invalid": Boolean(p.error),
    "aria-describedby": desc,
    ...p.extra,
  };
  return (
    <div className={styles.campo}>
      <label htmlFor={p.id}>{p.etiqueta}</label>
      {p.largo ? <textarea rows={3} {...comunes} /> : <input type={p.tipo ?? "text"} {...comunes} />}
      {p.ayuda && (
        <p id={`${p.id}-ayuda`} className={styles.suave}>
          {p.ayuda}
        </p>
      )}
      {p.error && (
        <p id={`${p.id}-error`} className={styles.errorCampo}>
          {p.error}
        </p>
      )}
    </div>
  );
}

function Casilla({ id, nombre, etiqueta, marcada }: { id: string; nombre: string; etiqueta: string; marcada: boolean }) {
  return (
    <label className={styles.casilla} htmlFor={id}>
      <input id={id} name={nombre} type="checkbox" defaultChecked={marcada} />
      {etiqueta}
    </label>
  );
}

// ---------- servicios ----------

export type ServicioForm = {
  id?: number;
  nombre: string;
  descripcion: string;
  duracionMin: number;
  precioCent: number;
  orden: number;
  activo: boolean;
};

export function FormServicio({ s }: { s?: ServicioForm }) {
  const p = s ? `s${s.id}` : "nuevo";
  return (
    <Formulario accion={guardarServicioAccion} boton={s ? "Guardar" : "Añadir servicio"}>
      {(v, e) => (
        <>
          {s && <input type="hidden" name="id" value={s.id} />}
          <Campo id={`${p}-nombre`} nombre="nombre" etiqueta="Nombre" valor={v("nombre", s?.nombre)} error={e.campos?.nombre} />
          <Campo
            id={`${p}-descripcion`}
            nombre="descripcion"
            etiqueta="Descripción"
            largo
            valor={v("descripcion", s?.descripcion)}
            error={e.campos?.descripcion}
          />
          <div className={styles.fila}>
            <Campo
              id={`${p}-duracion`}
              nombre="duracionMin"
              etiqueta="Minutos"
              tipo="number"
              valor={v("duracionMin", s ? String(s.duracionMin) : "30")}
              error={e.campos?.duracionMin}
              extra={{ min: 5, max: 480, step: 5 }}
            />
            <Campo
              id={`${p}-precio`}
              nombre="precio"
              etiqueta="Precio (€)"
              valor={v("precio", s ? String(s.precioCent / 100).replace(".", ",") : "")}
              error={e.campos?.precio}
              extra={{ inputMode: "decimal" }}
            />
            <Campo
              id={`${p}-orden`}
              nombre="orden"
              etiqueta="Orden"
              tipo="number"
              valor={v("orden", String(s?.orden ?? 0))}
              error={e.campos?.orden}
            />
          </div>
          <Casilla
            id={`${p}-activo`}
            nombre="activo"
            etiqueta="Se puede reservar"
            marcada={e.valores ? e.valores.activo === "on" : (s?.activo ?? true)}
          />
        </>
      )}
    </Formulario>
  );
}

// ---------- equipo ----------

export type BarberoForm = {
  id?: number;
  nombre: string;
  rol: string;
  bio: string;
  orden: number;
  activo: boolean;
  servicios: number[];
};

export function FormBarbero({ b, servicios }: { b?: BarberoForm; servicios: { id: number; nombre: string }[] }) {
  const p = b ? `b${b.id}` : "nuevo";
  return (
    <Formulario accion={guardarBarberoAccion} boton={b ? "Guardar" : "Añadir al equipo"}>
      {(v, e) => (
        <>
          {b && <input type="hidden" name="id" value={b.id} />}
          <div className={styles.fila}>
            <Campo id={`${p}-nombre`} nombre="nombre" etiqueta="Nombre" valor={v("nombre", b?.nombre)} error={e.campos?.nombre} />
            <Campo id={`${p}-rol`} nombre="rol" etiqueta="Puesto" valor={v("rol", b?.rol)} error={e.campos?.rol} />
          </div>
          <Campo id={`${p}-bio`} nombre="bio" etiqueta="Presentación" largo valor={v("bio", b?.bio)} error={e.campos?.bio} />
          <fieldset className={styles.campo}>
            <legend>Servicios que hace</legend>
            <div className={styles.casillas}>
              {servicios.map((s) => (
                <label key={s.id} className={styles.casilla}>
                  <input
                    type="checkbox"
                    name="servicios"
                    value={s.id}
                    defaultChecked={e.valores ? false : (b?.servicios.includes(s.id) ?? true)}
                  />
                  {s.nombre}
                </label>
              ))}
            </div>
          </fieldset>
          <div className={styles.fila}>
            <Campo
              id={`${p}-orden`}
              nombre="orden"
              etiqueta="Orden"
              tipo="number"
              valor={v("orden", String(b?.orden ?? 0))}
              error={e.campos?.orden}
            />
          </div>
          <Casilla
            id={`${p}-activo`}
            nombre="activo"
            etiqueta="Aparece en la web y acepta citas"
            marcada={e.valores ? e.valores.activo === "on" : (b?.activo ?? true)}
          />
        </>
      )}
    </Formulario>
  );
}

// ---------- horario semanal ----------

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const NUM = [1, 2, 3, 4, 5, 6, 0]; // la semana empieza en lunes; en la base, 0 es domingo

export function FormHorario({
  barberoId,
  franjas,
}: {
  barberoId: number;
  franjas: { diaSemana: number; inicio: string; fin: string }[];
}) {
  return (
    <Formulario accion={guardarHorarioAccion} boton="Guardar horario">
      {(v, e) => (
        <>
          <input type="hidden" name="barberoId" value={barberoId} />
          <p className={styles.suave}>Dos franjas por día como mucho (mañana y tarde). Deja vacío lo que no trabaja.</p>
          <div className={styles.horario}>
            {NUM.map((d, i) => {
              const delDia = franjas.filter((f) => f.diaSemana === d);
              return (
                <div key={d} className={styles.horarioDia}>
                  <span>{DIAS[i]}</span>
                  {[0, 1].map((k) => (
                    <span key={k} className={styles.franja}>
                      <input
                        type="time"
                        step={900}
                        name={`d${d}-${k}-inicio`}
                        aria-label={`${DIAS[i]}, franja ${k + 1}, desde`}
                        defaultValue={v(`d${d}-${k}-inicio`, delDia[k]?.inicio ?? "")}
                      />
                      –
                      <input
                        type="time"
                        step={900}
                        name={`d${d}-${k}-fin`}
                        aria-label={`${DIAS[i]}, franja ${k + 1}, hasta`}
                        defaultValue={v(`d${d}-${k}-fin`, delDia[k]?.fin ?? "")}
                      />
                    </span>
                  ))}
                </div>
              );
            })}
          </div>
          {e.campos && Object.keys(e.campos).length > 0 && (
            <p className={styles.errorCampo}>{Object.values(e.campos)[0]}</p>
          )}
        </>
      )}
    </Formulario>
  );
}

// ---------- cierres ----------

export function FormCierre({ equipo }: { equipo: { id: number; nombre: string }[] }) {
  return (
    <Formulario accion={crearCierreAccion} boton="Añadir cierre">
      {(v, e) => (
        <>
          <div className={styles.campo}>
            <label htmlFor="cierre-quien">Quién</label>
            <select id="cierre-quien" name="barberoId" defaultValue={v("barberoId", "")}>
              <option value="">Todo el local (festivo, vacaciones…)</option>
              {equipo.map((b) => (
                <option key={b.id} value={b.id}>
                  Solo {b.nombre}
                </option>
              ))}
            </select>
          </div>
          <div className={styles.fila}>
            <Campo id="cierre-desde" nombre="desde" etiqueta="Desde el día" tipo="date" valor={v("desde")} error={e.campos?.desde} />
            <Campo
              id="cierre-hasta"
              nombre="hasta"
              etiqueta="Hasta el día"
              tipo="date"
              valor={v("hasta")}
              error={e.campos?.hasta}
              ayuda="Vacío: un solo día."
            />
          </div>
          <div className={styles.fila}>
            <Campo
              id="cierre-hora-desde"
              nombre="horaDesde"
              etiqueta="Desde la hora"
              tipo="time"
              valor={v("horaDesde")}
              error={e.campos?.horaDesde}
              ayuda="Vacío: el día entero."
            />
            <Campo id="cierre-hora-hasta" nombre="horaHasta" etiqueta="Hasta la hora" tipo="time" valor={v("horaHasta")} error={e.campos?.horaHasta} />
          </div>
          <Campo id="cierre-motivo" nombre="motivo" etiqueta="Motivo (solo lo ves tú)" valor={v("motivo")} error={e.campos?.motivo} />
        </>
      )}
    </Formulario>
  );
}
