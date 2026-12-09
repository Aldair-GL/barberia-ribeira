import { z } from "zod";

// Forma de site.config.ts. Se valida en los tests para que un error al adaptar
// la web a otro negocio salte antes de desplegar, no delante de un cliente.

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "formato HH:MM");
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "solo minúsculas, números y guiones");
const colorHex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "color en formato #rrggbb");

export const franjaSchema = z
  .object({ inicio: hora, fin: hora })
  .refine((f) => f.inicio < f.fin, { message: "la franja termina antes de empezar" });

// 0 = domingo … 6 = sábado, como Date#getDay. Un día que no aparece es día de cierre
export const horarioSemanalSchema = z.partialRecord(
  z.enum(["0", "1", "2", "3", "4", "5", "6"]),
  z.array(franjaSchema),
);

export const servicioSchema = z.object({
  slug,
  nombre: z.string().min(2),
  descripcion: z.string().min(10),
  duracionMin: z.number().int().min(5).max(480),
  precioCent: z.number().int().min(0),
});

export const profesionalSchema = z.object({
  slug,
  nombre: z.string().min(2),
  rol: z.string().min(2),
  bio: z.string().min(10),
  foto: z.string().startsWith("/"),
  fotoAlt: z.string().min(5),
  servicios: z.array(slug).min(1),
  // si no se indica, trabaja el horario del local
  horario: horarioSemanalSchema.optional(),
});

export const siteConfigSchema = z.object({
  negocio: z.object({
    nombre: z.string().min(2),
    nombreCorto: z.string().min(2).max(20),
    tipo: z.enum(["BarberShop", "HairSalon", "BeautySalon", "DaySpa", "HealthAndBeautyBusiness", "MedicalClinic"]),
    lema: z.string(),
    descripcion: z.string().min(50).max(300),
    url: z.url(),
    idioma: z.string(),
    esDemo: z.boolean(),
  }),
  textos: z.object({
    heroTitulo: z.string(),
    heroSubtitulo: z.string(),
    profesional: z.string(),
    profesionalPlural: z.string(),
    cualquiera: z.string(),
    avisoDemo: z.string(),
  }),
  contacto: z.object({
    telefono: z.string(),
    whatsapp: z.string().regex(/^\d{9,15}$/, "solo dígitos, con prefijo de país"),
    email: z.email(),
  }),
  direccion: z.object({
    calle: z.string(),
    codigoPostal: z.string(),
    ciudad: z.string(),
    provincia: z.string(),
    pais: z.string().length(2),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  redes: z.array(z.object({ nombre: z.string(), url: z.url() })),
  reservas: z.object({
    zonaHoraria: z.string(),
    intervaloMin: z.number().int().min(5).max(60),
    antelacionMinMin: z.number().int().min(0),
    diasVista: z.number().int().min(1).max(120),
    cancelacionHastaMin: z.number().int().min(0),
    // si es true, las citas de la web entran como «pendiente» y el negocio las confirma desde el panel
    confirmacionManual: z.boolean(),
  }),
  horario: horarioSemanalSchema,
  servicios: z.array(servicioSchema).min(1),
  equipo: z.array(profesionalSchema).min(1),
  portada: z.object({ src: z.string().startsWith("/"), alt: z.string().min(5) }),
  galeria: z.array(z.object({ src: z.string().startsWith("/"), alt: z.string().min(5) })),
  resenas: z.array(z.object({ autor: z.string(), texto: z.string(), nota: z.number().int().min(1).max(5) })),
  fidelidad: z.object({
    activa: z.boolean(),
    sellosParaPremio: z.number().int().min(2).max(20),
    premio: z.string(),
  }),
  tema: z.object({
    colores: z.object({
      papel: colorHex,
      papelHondo: colorHex,
      /** fondo de tarjetas y campos */
      superficie: colorHex,
      tinta: colorHex,
      tintaSuave: colorHex,
      acento: colorHex,
      acentoHondo: colorHex,
      secundario: colorHex,
      sobreAcento: colorHex,
    }),
    /** rotulo: la letra del letrero (logo y detalles); puede ser la misma que titulares */
    fuentes: z.object({ titulares: z.string(), cuerpo: z.string(), rotulo: z.string() }),
  }),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type HorarioSemanal = z.infer<typeof horarioSemanalSchema>;
export type Servicio = z.infer<typeof servicioSchema>;
export type Profesional = z.infer<typeof profesionalSchema>;
