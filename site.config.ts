import type { SiteConfig } from "@/config/esquema";

// Todo lo que cambia de un negocio a otro está aquí. Para adaptar la web a otra
// barbería, peluquería o centro de estética basta con editar este archivo
// (y las fotos de /public). Las fuentes son la única excepción: mira src/app/fuentes.ts.
//
// Barbería Ribeira es un negocio inventado: la dirección, el teléfono y las reseñas son de ejemplo.

const horarioLocal = {
  "2": [{ inicio: "10:00", fin: "14:00" }, { inicio: "16:00", fin: "20:30" }],
  "3": [{ inicio: "10:00", fin: "14:00" }, { inicio: "16:00", fin: "20:30" }],
  "4": [{ inicio: "10:00", fin: "14:00" }, { inicio: "16:00", fin: "20:30" }],
  "5": [{ inicio: "10:00", fin: "14:00" }, { inicio: "16:00", fin: "20:30" }],
  "6": [{ inicio: "09:30", fin: "14:30" }],
};

const siteConfig: SiteConfig = {
  negocio: {
    nombre: "Barbería Ribeira",
    nombreCorto: "Ribeira",
    tipo: "BarberShop",
    lema: "Oficio de barbero en la Ciudad Vieja",
    descripcion:
      "Barbería en A Coruña: corte clásico, arreglo de barba y afeitado a navaja con toalla caliente. Reserva tu cita en línea en menos de un minuto.",
    url: "https://barberia-ribeira.vercel.app",
    idioma: "es-ES",
    esDemo: true,
  },
  textos: {
    heroTitulo: "Corte, barba y navaja. Sin prisas.",
    heroSubtitulo: "Tres sillones, buena conversación y la hora que te viene bien. Reserva en cuatro toques.",
    profesional: "barbero",
    profesionalPlural: "barberos",
    cualquiera: "El primero libre",
    avisoDemo: "Negocio ficticio: es una demostración y no se envían avisos reales.",
  },
  contacto: {
    telefono: "+34 981 000 000",
    whatsapp: "34600000000",
    email: "hola@barberia-ribeira.example",
  },
  direccion: {
    calle: "Rúa do Exemplo, 12",
    codigoPostal: "15001",
    ciudad: "A Coruña",
    provincia: "A Coruña",
    pais: "ES",
    lat: 43.3699,
    lng: -8.3966,
  },
  redes: [{ nombre: "Instagram", url: "https://instagram.com/" }],
  reservas: {
    zonaHoraria: "Europe/Madrid",
    intervaloMin: 15,
    antelacionMinMin: 60,
    diasVista: 30,
    cancelacionHastaMin: 120,
    confirmacionManual: false,
  },
  horario: horarioLocal,
  servicios: [
    {
      slug: "corte",
      nombre: "Corte clásico",
      descripcion: "Tijera y máquina, lavado y peinado. Lo dejamos como lo pides, o como te dijimos que te quedaría bien.",
      duracionMin: 30,
      precioCent: 1600,
    },
    {
      slug: "corte-y-barba",
      nombre: "Corte y barba",
      descripcion: "El corte completo y un arreglo de barba con perfilado a navaja.",
      duracionMin: 45,
      precioCent: 2400,
    },
    {
      slug: "barba",
      nombre: "Arreglo de barba",
      descripcion: "Recorte, perfilado a navaja y aceite. Para mantenerla a raya entre cortes.",
      duracionMin: 20,
      precioCent: 1200,
    },
    {
      slug: "afeitado-navaja",
      nombre: "Afeitado a navaja",
      descripcion: "Toalla caliente, espuma a brocha y dos pasadas de navaja. El clásico de siempre.",
      duracionMin: 30,
      precioCent: 1800,
    },
    {
      slug: "rapado",
      nombre: "Rapado a máquina",
      descripcion: "Una sola medida en toda la cabeza y repaso de contornos.",
      duracionMin: 15,
      precioCent: 900,
    },
    {
      slug: "corte-infantil",
      nombre: "Corte infantil",
      descripcion: "Para menores de 12 años. Con paciencia y sin sustos.",
      duracionMin: 20,
      precioCent: 1200,
    },
  ],
  equipo: [
    {
      slug: "xoan",
      nombre: "Xoán",
      rol: "Fundador",
      bio: "Abrió Ribeira después de quince años detrás del sillón. Si pides afeitado a navaja, lo más seguro es que te toque él.",
      foto: "/equipo/xoan.webp",
      fotoAlt: "Manos de barbero entresacando el pelo con tijera y peine",
      servicios: ["corte", "corte-y-barba", "barba", "afeitado-navaja", "rapado"],
    },
    {
      slug: "iria",
      nombre: "Iria",
      rol: "Barbera",
      bio: "Especialista en degradados y cortes con textura. Tiene buena mano con los peques.",
      foto: "/equipo/iria.webp",
      fotoAlt: "Manos repasando un degradado con la máquina",
      servicios: ["corte", "corte-y-barba", "barba", "rapado", "corte-infantil"],
    },
    {
      slug: "brais",
      nombre: "Brais",
      rol: "Barbero",
      bio: "El más nuevo del equipo. Barbas largas, perfilados y mucha conversación de fútbol.",
      foto: "/equipo/brais.webp",
      fotoAlt: "Barbero perfilando con tijera la barba de un cliente",
      servicios: ["corte", "corte-y-barba", "barba", "afeitado-navaja", "rapado", "corte-infantil"],
      // solo trabaja por las tardes y los sábados
      horario: {
        "2": [{ inicio: "16:00", fin: "20:30" }],
        "3": [{ inicio: "16:00", fin: "20:30" }],
        "4": [{ inicio: "16:00", fin: "20:30" }],
        "5": [{ inicio: "16:00", fin: "20:30" }],
        "6": [{ inicio: "09:30", fin: "14:30" }],
      },
    },
  ],
  portada: { src: "/fotos/portada.webp", alt: "Barbero repasando con navaja el contorno del pelo de un cliente" },
  galeria: [
    { src: "/fotos/local-1.webp", alt: "Sillón de barbero antiguo junto a una ventana con luz de tarde" },
    { src: "/fotos/local-2.webp", alt: "Navaja, brocha y cuenco de afeitar" },
    { src: "/fotos/local-3.webp", alt: "Sillones de barbero de cuero rojo frente al espejo" },
    { src: "/fotos/local-4.webp", alt: "Tijeras y navaja sobre una mesa de madera" },
  ],
  resenas: [
    { autor: "Martín R.", nota: 5, texto: "Reservé desde el móvil en el bus y me atendieron a la hora exacta. El afeitado, de diez." },
    { autor: "Lucía P.", nota: 5, texto: "Llevo a mi hijo con Iria desde hace un año. Sale contento, y eso ya es mucho decir." },
    { autor: "Andrés G.", nota: 4, texto: "Buen corte y buen trato. Los sábados conviene reservar con unos días de margen." },
  ],
  fidelidad: {
    activa: true,
    sellosParaPremio: 8,
    premio: "el noveno corte gratis",
  },
  tema: {
    colores: {
      papel: "#F4EDE1",
      papelHondo: "#EAE0CF",
      tinta: "#2A2119",
      tintaSuave: "#5C4F43",
      acento: "#A2472A",
      acentoHondo: "#843A22",
      secundario: "#1F4D3A",
      sobreAcento: "#FBF7F0",
    },
    fuentes: { titulares: "Gloock", cuerpo: "Instrument Sans" },
  },
};

export default siteConfig;
