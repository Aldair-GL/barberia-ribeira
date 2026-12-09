import Link from "next/link";
import siteConfig from "@config";
import { Foto } from "@/components/Foto";
import { Palmera } from "@/components/Palmera";
import { IconoFlecha, IconoMapa, IconoTelefono, IconoWhatsapp } from "@/components/Iconos";
import { Seccion } from "@/components/Seccion";
import { direccionEnUnaLinea, enlaceMapa, enlaceTelefono, enlaceWhatsapp } from "@/lib/contacto";
import { jsonLdSeguro, negocioLd } from "@/lib/datos-estructurados";
import { duracion, precio } from "@/lib/formato";
import { agruparHorario } from "@/lib/horario";
import { obtenerEquipo, obtenerServicios } from "@/server/catalogo";
import styles from "./page.module.css";

export default async function Inicio() {
  const [servicios, equipo] = await Promise.all([obtenerServicios(), obtenerEquipo()]);
  const { negocio, textos, direccion, contacto, reservas, resenas } = siteConfig;
  const desde = Math.min(...servicios.map((s) => s.precioCent));
  const horasCancelar = Math.round(reservas.cancelacionHastaMin / 60);
  // «Fade, barba y navaja. Con flow.» → la última frase va con el degradado
  const corte = textos.heroTitulo.lastIndexOf(". ");
  const [titulo1, titulo2] =
    corte > 0 ? [textos.heroTitulo.slice(0, corte + 1), textos.heroTitulo.slice(corte + 2)] : [textos.heroTitulo, ""];
  const cinta = [...servicios.map((s) => s.nombre), negocio.lema];

  return (
    <main id="contenido">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdSeguro(negocioLd(siteConfig, servicios)) }} />
      <section className={styles.portada} aria-labelledby="titulo-portada">
        <div className={styles.cielo} aria-hidden="true">
          <span className={styles.sol} />
          <Palmera className={styles.palmeraIzq} />
          <Palmera className={styles.palmeraDer} />
        </div>
        <div className={styles.portadaTexto}>
          <p className={styles.antetitulo}>
            {negocio.lema} · {direccion.ciudad}
          </p>
          <h1 id="titulo-portada">
            {titulo1}
            {titulo2 && (
              <>
                {" "}
                <span className="atardecer">{titulo2}</span>
              </>
            )}
          </h1>
          <p className={styles.entradilla}>{textos.heroSubtitulo}</p>
          <div className={styles.acciones}>
            <Link href="/reservar" className="boton">
              Reservar cita <IconoFlecha />
            </Link>
            <a href="#servicios" className="boton-secundario">
              Ver precios
            </a>
          </div>
          <dl className={styles.datos}>
            <div>
              <dt>Sillones</dt>
              <dd className="cifras">{equipo.length}</dd>
            </div>
            <div>
              <dt>Desde</dt>
              <dd className="cifras">{precio(desde)}</dd>
            </div>
            <div>
              <dt>Cancelar</dt>
              <dd className="cifras">hasta {horasCancelar} h antes</dd>
            </div>
          </dl>
        </div>
        <figure className={styles.postal}>
          <Foto
            src={siteConfig.portada.src}
            alt={siteConfig.portada.alt}
            monograma={negocio.nombreCorto.charAt(0)}
            sizes="(min-width: 56rem) 40vw, 100vw"
            priority
            className={styles.portadaFoto}
          />
          <figcaption>
            <span className="neon">{negocio.nombreCorto}</span>
            <span className={styles.postalLugar}>{direccion.ciudad}</span>
          </figcaption>
        </figure>
      </section>

      <div className={styles.cinta} aria-hidden="true">
        <div className={styles.cintaPista}>
          {[0, 1].map((vuelta) => (
            <span key={vuelta}>
              {cinta.map((t) => (
                <span key={t}>
                  {t} <span className={styles.estrella}>✦</span>{" "}
                </span>
              ))}
            </span>
          ))}
        </div>
      </div>

      <Seccion
        id="servicios"
        numero="01"
        titulo="Servicios y precios"
        entradilla={`Precios cerrados, sin sorpresas. Reservar es gratis y puedes cancelar o cambiar la cita hasta ${horasCancelar} horas antes.`}
      >
        <ul className={styles.carta}>
          {servicios.map((s) => (
            <li key={s.slug}>
              <div className={styles.cartaLinea}>
                <h3 className={styles.cartaNombre}>
                  {/* el enlace cubre toda la tarjeta con ::after */}
                  <Link href={`/reservar?servicio=${s.slug}`}>{s.nombre}</Link>
                </h3>
                <span className={`${styles.cartaPrecio} cifras`}>{precio(s.precioCent)}</span>
              </div>
              <p className={styles.cartaDetalle}>{s.descripcion}</p>
              <p className={`${styles.cartaDuracion} cifras`}>
                {duracion(s.duracionMin)} <IconoFlecha />
              </p>
            </li>
          ))}
        </ul>
      </Seccion>

      <Seccion
        id="equipo"
        numero="02"
        titulo="El equipo"
        entradilla={`Elige ${textos.profesional} o deja que te toque ${textos.cualquiera.toLowerCase()}.`}
      >
        <ul className={styles.equipo}>
          {equipo.map((b) => (
            <li key={b.slug}>
              <Foto
                src={b.foto}
                alt={b.fotoAlt || `Foto de ${b.nombre}`}
                monograma={b.nombre.charAt(0)}
                sizes="(min-width: 56rem) 30vw, (min-width: 36rem) 45vw, 100vw"
              />
              <p className={styles.rol}>{b.rol}</p>
              <h3>{b.nombre}</h3>
              <p className={styles.bio}>{b.bio}</p>
              <Link href={`/reservar?barbero=${b.slug}`} className={styles.enlace}>
                Reservar con {b.nombre} <IconoFlecha />
              </Link>
            </li>
          ))}
        </ul>
      </Seccion>

      {siteConfig.galeria.length > 0 && (
        <Seccion id="local" numero="03" titulo="El local">
          <ul className={styles.galeria}>
            {siteConfig.galeria.map((f, i) => (
              <li key={f.src}>
                <Foto
                  src={f.src}
                  alt={f.alt}
                  proporcion={i === 0 ? "retrato" : "cuadrada"}
                  sizes="(min-width: 56rem) 33vw, 50vw"
                />
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      {resenas.length > 0 && (
        <Seccion id="resenas" numero="04" titulo="Lo que dicen">
          {negocio.esDemo && (
            <p className={styles.etiqueta}>Reseñas de ejemplo: el negocio y sus clientes son ficticios.</p>
          )}
          <ul className={styles.resenas}>
            {resenas.map((r) => (
              <li key={r.autor}>
                <figure>
                  <p className={styles.estrellas} aria-label={`${r.nota} de 5`}>
                    {"★".repeat(r.nota)}
                    <span aria-hidden="true" className={styles.estrellasVacias}>
                      {"★".repeat(5 - r.nota)}
                    </span>
                  </p>
                  <blockquote>
                    <p>{r.texto}</p>
                  </blockquote>
                  <figcaption>{r.autor}</figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </Seccion>
      )}

      <Seccion id="horario" numero="05" titulo="Horario y dónde estamos">
        <div className={styles.dondeCuando}>
          <dl className={styles.horario}>
            {agruparHorario(siteConfig.horario).map((f) => (
              <div key={f.dias} className={f.cerrado ? styles.cerrado : undefined}>
                <dt>{f.dias}</dt>
                <dd className="cifras">{f.cerrado ? "Cerrado" : f.horas.join(" · ")}</dd>
              </div>
            ))}
          </dl>
          <div className={styles.direccion}>
            <address>
              <strong>{negocio.nombre}</strong>
              <br />
              {direccionEnUnaLinea}
              <br />
              <span className="cifras">{contacto.telefono}</span>
            </address>
            <div className={styles.botones}>
              <a href={enlaceMapa} className="boton-secundario" rel="noopener noreferrer" target="_blank">
                <IconoMapa /> Cómo llegar
              </a>
              <a href={enlaceTelefono} className="boton-secundario">
                <IconoTelefono /> Llamar
              </a>
              <a href={enlaceWhatsapp()} className="boton-secundario" rel="noopener noreferrer" target="_blank">
                <IconoWhatsapp /> WhatsApp
              </a>
            </div>
            <p className={styles.nota}>«Cómo llegar» abre Google Maps en otra pestaña.</p>
          </div>
        </div>
      </Seccion>

      <section className={styles.cierre} aria-labelledby="titulo-cierre">
        <Palmera className={styles.cierrePalmera} />
        <h2 id="titulo-cierre">¿Te guardamos un sillón?</h2>
        <p>Elige servicio, {textos.profesional} y hora. Te llega la confirmación al momento.</p>
        <Link href="/reservar" className={styles.botonNoche}>
          Reservar cita <IconoFlecha />
        </Link>
      </section>
    </main>
  );
}
