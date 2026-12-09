# Modelo de datos

El esquema está en [`src/server/db/schema.ts`](../src/server/db/schema.ts) y las migraciones en [`drizzle/`](../drizzle). Hay una migración escrita a mano, [`0001_sin_solapes.sql`](../drizzle/0001_sin_solapes.sql), con lo que Drizzle no sabe generar.

```mermaid
erDiagram
    servicios ||--o{ barbero_servicio : "lo ofrecen"
    barberos ||--o{ barbero_servicio : ofrece
    barberos ||--o{ horarios : trabaja
    barberos |o--o{ excepciones : "festivo o bloqueo"
    clientes ||--o{ reservas : hace
    barberos ||--o{ reservas : atiende
    servicios ||--o{ reservas : de
    estados_reserva ||--o{ reservas : estado
    reservas ||--o{ tokens_reserva : "enlace privado"
    reservas ||--o| recordatorios : tiene
    reservas |o--o{ correos_enviados : genera
    reservas ||--o| sellos_fidelidad : "da un sello"
    clientes ||--o{ sellos_fidelidad : acumula
    clientes ||--o{ canjes_fidelidad : gasta
    admins ||--o{ sesiones_admin : abre

    servicios {
        serial id PK
        text slug UK
        text nombre
        smallint duracion_min "5-480, múltiplo de 5"
        int precio_cent ">= 0"
        bool activo
    }
    barberos {
        serial id PK
        text slug UK
        text nombre
        bool activo
    }
    barbero_servicio {
        int barbero_id PK,FK
        int servicio_id PK,FK
    }
    horarios {
        serial id PK
        int barbero_id FK
        smallint dia_semana "0 domingo - 6 sábado"
        time inicio
        time fin "sin solapes por barbero y día"
    }
    excepciones {
        serial id PK
        int barbero_id FK "null = todo el local"
        text tipo "festivo | bloqueo"
        timestamptz inicio
        timestamptz fin
    }
    clientes {
        serial id PK
        text nombre
        text email UK "único sin distinguir mayúsculas"
        text telefono "opcional"
        text codigo UK "para la tarjeta de fidelidad"
        timestamptz consentimiento_en
    }
    estados_reserva {
        text codigo PK
        bool ocupa
    }
    reservas {
        serial id PK
        text codigo UK "RB-XXXXX"
        int cliente_id FK
        int barbero_id FK
        int servicio_id FK
        timestamptz inicio
        timestamptz fin "EXCLUDE sin solapes"
        text estado FK
        int precio_cent "precio al reservar"
        timestamptz cancelada_en
    }
    tokens_reserva {
        serial id PK
        int reserva_id FK
        text hash UK "SHA-256, nunca el token"
        timestamptz caduca_en
        timestamptz usado_en
    }
    recordatorios {
        serial id PK
        int reserva_id FK,UK
        timestamptz programado_para
        text estado
    }
    correos_enviados {
        serial id PK
        int reserva_id FK
        text tipo
        bool simulado
    }
    sellos_fidelidad {
        serial id PK
        int cliente_id FK
        int reserva_id FK,UK
    }
    canjes_fidelidad {
        serial id PK
        int cliente_id FK
        smallint sellos_usados
    }
    admins {
        serial id PK
        text email UK
        text hash_contrasena "Argon2id"
    }
    sesiones_admin {
        text hash PK
        int admin_id FK
        timestamptz caduca_en
    }
    limites_peticiones {
        text clave PK "hash(IP + sal) + ruta"
        timestamptz ventana PK
        int contador
    }
```

## Decisiones

**La doble reserva la impide la base de datos.** `reservas` lleva una restricción de exclusión:

```sql
EXCLUDE USING gist (barbero_id WITH =, tstzrange(inicio, fin, '[)') WITH &&)
WHERE (estado <> 'cancelada')
```

Aunque dos peticiones lleguen a la vez y las dos vean el hueco libre, Postgres solo acepta una. La otra recibe el error `23P01` y la app lo convierte en «ese hueco se acaba de ocupar». El rango es semiabierto (`[)`), así que una cita que acaba a las 10:30 no choca con otra que empieza a las 10:30. Hace falta la extensión `btree_gist`, que existe tanto en Neon como en PGlite.

**Inicio y fin, no inicio y duración.** La duración de un servicio puede cambiar, pero una cita ya reservada tiene que conservar la suya. Por eso se guarda el fin, y con él la restricción no tiene que consultar otra tabla. Con el precio pasa lo mismo: se copia en la reserva.

**Los horarios son horas de reloj y las citas son instantes.** `horarios.inicio` es `time` («las 10:00 de cada martes, hora de A Coruña»). Las citas y las excepciones son `timestamptz`. La conversión se hace en [`src/lib/fechas.ts`](../src/lib/fechas.ts) con la zona de `site.config.ts`, y tiene tests para los días de cambio de hora.

**Los estados van en una tabla.** Que estén en una tabla con clave foránea evita errores tipográficos y deja la lista a la vista. La regla de qué estados ocupan la agenda está escrita también en la restricción `WHERE`, porque una restricción de exclusión no puede mirar otra tabla.

**Los tokens solo se guardan como hash.** El enlace para cancelar o cambiar una cita lleva un token aleatorio que solo se ve una vez. En la base de datos queda su SHA-256: aunque alguien leyera la tabla, no podría usar los enlaces. Las sesiones del panel funcionan igual.

**Borrado.** Un barbero, un servicio o un cliente con citas no se pueden borrar (`ON DELETE RESTRICT`): se desactivan. Los tokens, los recordatorios y los sellos se borran con su reserva.

## Tarjeta de sellos

Cada cita marcada como atendida inserta un sello (`reserva_id` es único, así que no se puede sellar dos veces) y si la marca se corrige, el sello se borra. Los premios no borran sellos: cada canje apunta en `canjes_fidelidad` cuántos sellos gastó, y los libres son `sellos − suma(sellos_usados)`. Así el historial queda completo aunque cambie el número de sellos por premio en `site.config.ts`.

## Vistas del asistente

La migración `0004_asistente_solo_lectura` crea seis vistas para el asistente con IA:
- `asistente_servicios`, `asistente_barberos` y `asistente_barbero_servicio`, solo con lo que está activo;
- `asistente_horarios`;
- `asistente_cierres`, sin el motivo;
- `asistente_ocupacion`, que dice qué barbero está ocupado y cuándo, sin la cita ni el cliente.

El rol `ribeira_asistente` solo tiene `SELECT` sobre ellas. Las vistas se ejecutan con los permisos de su dueño, así que el rol no tiene acceso a ninguna tabla.
