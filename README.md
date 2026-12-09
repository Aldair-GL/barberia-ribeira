# Barbería Ribeira

Web de reservas para una barbería latina de A Coruña: tema oscuro, neón y atardecer, más de calle que de catálogo. La hice como proyecto de portafolio y también como base para ofrecérsela a negocios que trabajan con cita: barberías, peluquerías, centros de estética o fisios.

**Demo:** [barberia-ribeira.vercel.app](https://barberia-ribeira.vercel.app). Puedes reservar, consultar la tarjeta de sellos con el código `2HGDTF` o preguntar a la recepción.

**El negocio es inventado.** La dirección, el teléfono, el equipo y las reseñas son de ejemplo, y la web lo avisa arriba del todo. Las citas que se reservan en la demo no van a ningún sitio.

<p>
  <img src="docs/capturas/00-inicio-escritorio.jpg" alt="Portada de la web en escritorio" width="100%">
</p>

<p>
  <img src="docs/capturas/01-inicio-movil.jpg" alt="Portada en el móvil" width="160">
  <img src="docs/capturas/02-reserva-servicio.jpg" alt="Primer paso de la reserva: elegir servicio" width="160">
  <img src="docs/capturas/03-reserva-hora.jpg" alt="Tercer paso: elegir día y hora" width="160">
  <img src="docs/capturas/04-reserva-datos.jpg" alt="Último paso: nombre y correo" width="160">
  <img src="docs/capturas/05-resguardo.jpg" alt="Resguardo de la cita confirmada" width="160">
</p>

## Qué hace

**Para el cliente**

- Reservar en cuatro toques desde el móvil: servicio, barbero (o el primero libre), hora y nombre con correo. Sin registrarse.
- Un resguardo con código de reserva y un botón para añadir la cita al calendario (`.ics`).
- Un enlace privado en el correo para cambiar la hora o cancelar, hasta dos horas antes.
- Correos de confirmación, cambio y cancelación, y un recordatorio la víspera.
- Tarjeta de sellos: cada visita suma uno y con ocho, el noveno corte es gratis. Se consulta con el código de cliente, sin apps ni cuentas.
- «Pregunta a la recepción»: un asistente que contesta sobre precios, horario, equipo y huecos libres con los datos reales de la agenda. Funciona con IA si hay clave y, si no, en modo guiado.

**Para la barbería** (`/admin`)

- Agenda del día y de la semana, filtrable por barbero. Desde ahí se confirma, se cancela (con aviso al cliente) o se marca la cita como atendida o como «no vino».
- Fichas de clientes con su historial, sus sellos y los correos que han recibido. El premio se canjea desde la ficha.
- Números del mes: citas, ausencias, caja, clientes nuevos y reparto por servicio y por barbero.
- Gestión de servicios, equipo, horarios semanales, festivos y días libres. Si un cambio deja citas fuera de horario, el panel lo dice.

## Adaptarla a otro negocio

Casi todo lo que cambia de un negocio a otro está en [`site.config.ts`](site.config.ts):
- nombre y textos;
- contacto y dirección;
- horario;
- servicios, con precio y duración;
- equipo y reseñas;
- colores;
- la tarjeta de sellos.

El archivo se valida con Zod al arrancar, así que una errata da un mensaje claro en vez de una web rota.

Lo demás son las fotos de `public/` y las fuentes, que están en `src/app/fuentes.ts`. El tema oscuro no es obligatorio: un test comprueba que cualquier combinación de colores que pongas cumpla el contraste AA, así que se puede pasar a uno claro sin miedo. Para una peluquería basta con cambiar «barbero» por «estilista» en los textos y poner `tipo: "HairSalon"`, que es lo que lee Google.

Una vez en marcha, los servicios, el equipo y los horarios se editan desde el panel. El config solo se usa para la primera carga.

## Cómo está hecha

- **Next.js 16** (App Router, Cache Components y server actions) con **TypeScript** estricto.
- **Postgres** con **Drizzle**: Neon en producción y PGlite en local, así que para desarrollar no hace falta instalar ninguna base de datos.
- **Zod** en todo lo que entra: formularios, API y config.
- **CSS propio** con variables y CSS Modules, sin librerías de componentes.
- **Vitest** para los tests, contra un Postgres real en memoria.
- Correo con **Resend** si hay clave; si no, los correos se simulan y se ven en el panel.

Quería que costase cero euros al mes, y los planes gratuitos de Vercel, Neon y Resend dan de sobra para una barbería.

### Decisiones que me parecen importantes

**No hay dobles reservas, ni con dos personas pulsando a la vez.** La comprobación no está solo en el código: una restricción `EXCLUDE` de Postgres impide que dos citas del mismo barbero se solapen. Si dos peticiones llegan a la vez, una entra y la otra recibe «esa hora acaba de ocuparse».

**El enlace privado no se guarda en claro.** En la base de datos solo está el hash SHA-256 del token. Si alguien se llevara una copia, no podría cancelar citas ajenas. Las copias de los correos que se guardan para el panel tampoco llevan el enlace.

**El panel:**
- Las contraseñas se guardan con Argon2id.
- La sesión va en una cookie `HttpOnly` y `SameSite=Strict`, y en la base solo está su hash.
- Hay límite de intentos por IP y por correo.
- El mensaje de error es el mismo exista o no la cuenta, y la respuesta tarda lo mismo en los dos casos.

**Privacidad:**
- Sin cookies de seguimiento ni analítica.
- La IP solo se guarda como hash con sal, para frenar abusos, y el cron diario la borra.
- El mapa y WhatsApp son enlaces normales: no se carga nada de terceros hasta que el visitante pulsa.
- Hay una CSP sin orígenes externos, con `frame-ancestors 'none'`, y HSTS.

**Ningún secreto en el repo.** Un hook de pre-commit (`scripts/check-secrets.mjs`) para el commit si encuentra archivos `.env`, claves, URLs de Postgres con contraseña o hashes de contraseñas.

**SEO local:**
- Datos estructurados `BarberShop` con dirección, horario y precios, generados desde el config.
- `sitemap.xml`.
- `robots.txt`, que deja fuera el panel y los enlaces privados.
- Etiquetas para que se vea bien al compartir el enlace.

El modelo de datos está explicado en [`docs/er.md`](docs/er.md).

### El asistente, de solo lectura

<img src="docs/capturas/07-asistente.jpg" alt="El asistente contestando qué huecos quedan para corte y barba" width="200" align="right">

Quería que el asistente pudiera decir «quedan las 17:00 del jueves» con datos reales, pero sin darle a un modelo de lenguaje acceso a la base de datos de clientes. Así que hay varias barreras, una detrás de otra:

1. **El modelo no escribe SQL.** Solo puede pedir una de cuatro herramientas (`ver_servicios`, `ver_equipo`, `ver_horario` y `buscar_huecos`). Sus argumentos pasan por Zod, y una herramienta inventada o con argumentos raros solo recibe un mensaje de error.
2. **Rol de Postgres de solo lectura.** La migración `0004` crea vistas sin datos personales (servicios, equipo, horarios, cierres sin el motivo y tramos ocupados sin el cliente) y el rol `ribeira_asistente`, que solo puede leer esas vistas. Cada consulta del asistente va en una transacción `READ ONLY` con ese rol. En producción, lo mejor es darle `LOGIN` y una contraseña y usar `DATABASE_URL_ASISTENTE`. Así la conexión entra directamente con ese rol, porque con `SET ROLE` desde la conexión normal se puede volver atrás.
3. **Nada personal sale hacia el proveedor.** Antes de enviar la conversación se borran los correos, los teléfonos y los enlaces privados que escriba el cliente, y lo que devuelven las herramientas tampoco los lleva. Hay un test que lo comprueba con un modelo falso.
4. **Límites.**
   - 500 caracteres por mensaje.
   - Las 10 últimas intervenciones como historial.
   - 4 vueltas de herramientas como mucho.
   - 15 mensajes cada 10 minutos y 60 al día por persona.
   - Un tope diario general para no gastar la cuota gratuita. Al llegar a él, el asistente pasa al modo guiado.

Sin `IA_API_KEY` funciona en **modo guiado**: entiende preguntas sencillas por palabras clave y contesta con las mismas herramientas. Es como está la demo, y en ese modo no sale nada del servidor. Con clave usa Groq o Gemini (`IA_PROVEEDOR`), que tienen API compatible con la de OpenAI y plan gratuito. Si el proveedor falla, la respuesta llega igual, en modo guiado.

Para darle a la cuenta del asistente su propio acceso en Neon, desde el editor SQL:

```sql
ALTER ROLE ribeira_asistente LOGIN PASSWORD 'una-contraseña-larga';
```

y en `DATABASE_URL_ASISTENTE` pon la misma cadena de conexión con ese usuario y esa contraseña.

### Lighthouse

Pasado en móvil sobre la demo publicada (diciembre de 2026):

| Página | Rendimiento | Accesibilidad | Buenas prácticas | SEO |
| --- | :-: | :-: | :-: | :-: |
| Portada | 94 | 100 | 100 | 100 |
| Reservar | 97 | 100 | 100 | 100 |
| Tarjeta de sellos | 96 | 100 | 100 | 100 |
| Pregunta a la recepción | 97 | 100 | 100 | 100 |

La portada es la que más pesa por la foto grande y las fuentes; aun así no hay saltos de diseño (CLS 0).

## En local

Hace falta Node 20.9 o superior (yo uso la 24).

```bash
npm install
cp .env.example .env.local
npm run db:reset
npm run dev
```

`db:reset` crea la base en `.data/` con datos de ejemplo: unas siete semanas de citas alrededor de hoy, clientes con sellos y correos enviados, para que el panel tenga algo que enseñar. La web queda en http://localhost:3000.

Para el panel, pon `ADMIN_EMAIL` y `ADMIN_PASSWORD` en `.env.local` antes del `db:reset`, o crea la cuenta después:

```bash
npm run admin:crear
```

El resto de comandos:

```bash
npm test
npm run typecheck
npm run lint
```

## Publicarla

1. Crea un proyecto en [Neon](https://neon.tech) y copia la cadena de conexión con pooling.
2. Con `DATABASE_URL` apuntando a Neon, aplica las migraciones y crea la cuenta del panel desde tu equipo:
   ```bash
   npm run db:migrate
   npm run admin:crear
   ```
   El seed es opcional: un negocio real no necesita citas de ejemplo.
3. Importa el repo en Vercel y añade las variables de `.env.example`:
   - `DATABASE_URL`, `IP_HASH_SALT` y `CRON_SECRET` son obligatorias.
   - `RESEND_API_KEY` y `MAIL_FROM` hacen falta si quieres que los correos salgan de verdad.
   - `IA_API_KEY` (y `DATABASE_URL_ASISTENTE`), si quieres el asistente con IA.
4. El cron de `vercel.json` llama una vez al día a `/api/cron/diario`. Esa ruta manda los recordatorios del día siguiente y limpia los tokens caducados y los contadores viejos.

## Lo que se queda fuera

- **El pago por adelantado.** En una barbería se paga en el local, y no quería añadir una pasarela de pago sin necesidad.
- **Varios locales.** Está pensada para un local con su equipo.
- **Recordatorios más frecuentes.** Salen una vez al día porque es lo que permite el cron gratuito de Vercel. Si hace falta más precisión, se puede llamar a la misma ruta desde otro cron.

## Créditos

Las fotos son de Unsplash. El detalle está en [`docs/creditos-fotos.md`](docs/creditos-fotos.md).
