CREATE TABLE "admins" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"nombre" text NOT NULL,
	"hash_contrasena" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "barbero_servicio" (
	"barbero_id" integer NOT NULL,
	"servicio_id" integer NOT NULL,
	CONSTRAINT "barbero_servicio_barbero_id_servicio_id_pk" PRIMARY KEY("barbero_id","servicio_id")
);
--> statement-breakpoint
CREATE TABLE "barberos" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"nombre" text NOT NULL,
	"rol" text NOT NULL,
	"bio" text NOT NULL,
	"foto" text NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"orden" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "barberos_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "clientes" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"email" text NOT NULL,
	"telefono" text,
	"codigo" text NOT NULL,
	"consentimiento_en" timestamp with time zone NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clientes_codigo_unique" UNIQUE("codigo")
);
--> statement-breakpoint
CREATE TABLE "correos_enviados" (
	"id" serial PRIMARY KEY NOT NULL,
	"reserva_id" integer,
	"destinatario" text NOT NULL,
	"asunto" text NOT NULL,
	"tipo" text NOT NULL,
	"cuerpo" text NOT NULL,
	"simulado" boolean NOT NULL,
	"error" text,
	"enviado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "correos_tipo_ck" CHECK ("correos_enviados"."tipo" in ('confirmacion', 'recordatorio', 'cancelacion', 'cambio'))
);
--> statement-breakpoint
CREATE TABLE "estados_reserva" (
	"codigo" text PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"ocupa" boolean NOT NULL,
	"orden" smallint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "excepciones" (
	"id" serial PRIMARY KEY NOT NULL,
	"barbero_id" integer,
	"tipo" text NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"fin" timestamp with time zone NOT NULL,
	"motivo" text DEFAULT '' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "excepciones_tipo_ck" CHECK ("excepciones"."tipo" in ('festivo', 'bloqueo')),
	CONSTRAINT "excepciones_rango_ck" CHECK ("excepciones"."inicio" < "excepciones"."fin")
);
--> statement-breakpoint
CREATE TABLE "horarios" (
	"id" serial PRIMARY KEY NOT NULL,
	"barbero_id" integer NOT NULL,
	"dia_semana" smallint NOT NULL,
	"inicio" time NOT NULL,
	"fin" time NOT NULL,
	CONSTRAINT "horarios_dia_ck" CHECK ("horarios"."dia_semana" between 0 and 6),
	CONSTRAINT "horarios_franja_ck" CHECK ("horarios"."inicio" < "horarios"."fin")
);
--> statement-breakpoint
CREATE TABLE "limites_peticiones" (
	"clave" text NOT NULL,
	"ventana" timestamp with time zone NOT NULL,
	"contador" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "limites_peticiones_clave_ventana_pk" PRIMARY KEY("clave","ventana")
);
--> statement-breakpoint
CREATE TABLE "recordatorios" (
	"id" serial PRIMARY KEY NOT NULL,
	"reserva_id" integer NOT NULL,
	"programado_para" timestamp with time zone NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"intentos" smallint DEFAULT 0 NOT NULL,
	"enviado_en" timestamp with time zone,
	CONSTRAINT "recordatorios_reservaId_unique" UNIQUE("reserva_id"),
	CONSTRAINT "recordatorios_estado_ck" CHECK ("recordatorios"."estado" in ('pendiente', 'enviado', 'fallido', 'anulado'))
);
--> statement-breakpoint
CREATE TABLE "reservas" (
	"id" serial PRIMARY KEY NOT NULL,
	"codigo" text NOT NULL,
	"cliente_id" integer NOT NULL,
	"barbero_id" integer NOT NULL,
	"servicio_id" integer NOT NULL,
	"inicio" timestamp with time zone NOT NULL,
	"fin" timestamp with time zone NOT NULL,
	"estado" text DEFAULT 'pendiente' NOT NULL,
	"precio_cent" integer NOT NULL,
	"origen" text DEFAULT 'web' NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizada_en" timestamp with time zone DEFAULT now() NOT NULL,
	"cancelada_en" timestamp with time zone,
	CONSTRAINT "reservas_codigo_unique" UNIQUE("codigo"),
	CONSTRAINT "reservas_rango_ck" CHECK ("reservas"."inicio" < "reservas"."fin"),
	CONSTRAINT "reservas_origen_ck" CHECK ("reservas"."origen" in ('web', 'panel')),
	CONSTRAINT "reservas_cancelada_ck" CHECK (("reservas"."estado" = 'cancelada') = ("reservas"."cancelada_en" is not null))
);
--> statement-breakpoint
CREATE TABLE "sellos_fidelidad" (
	"id" serial PRIMARY KEY NOT NULL,
	"cliente_id" integer NOT NULL,
	"reserva_id" integer NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sellos_fidelidad_reservaId_unique" UNIQUE("reserva_id")
);
--> statement-breakpoint
CREATE TABLE "servicios" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"nombre" text NOT NULL,
	"descripcion" text NOT NULL,
	"duracion_min" smallint NOT NULL,
	"precio_cent" integer NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"orden" smallint DEFAULT 0 NOT NULL,
	CONSTRAINT "servicios_slug_unique" UNIQUE("slug"),
	CONSTRAINT "servicios_duracion_ck" CHECK ("servicios"."duracion_min" between 5 and 480 and "servicios"."duracion_min" % 5 = 0),
	CONSTRAINT "servicios_precio_ck" CHECK ("servicios"."precio_cent" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sesiones_admin" (
	"hash" text PRIMARY KEY NOT NULL,
	"admin_id" integer NOT NULL,
	"caduca_en" timestamp with time zone NOT NULL,
	"creada_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tokens_reserva" (
	"id" serial PRIMARY KEY NOT NULL,
	"reserva_id" integer NOT NULL,
	"hash" text NOT NULL,
	"caduca_en" timestamp with time zone NOT NULL,
	"usado_en" timestamp with time zone,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tokens_reserva_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
ALTER TABLE "barbero_servicio" ADD CONSTRAINT "barbero_servicio_barbero_id_barberos_id_fk" FOREIGN KEY ("barbero_id") REFERENCES "public"."barberos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "barbero_servicio" ADD CONSTRAINT "barbero_servicio_servicio_id_servicios_id_fk" FOREIGN KEY ("servicio_id") REFERENCES "public"."servicios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "correos_enviados" ADD CONSTRAINT "correos_enviados_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "excepciones" ADD CONSTRAINT "excepciones_barbero_id_barberos_id_fk" FOREIGN KEY ("barbero_id") REFERENCES "public"."barberos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "horarios" ADD CONSTRAINT "horarios_barbero_id_barberos_id_fk" FOREIGN KEY ("barbero_id") REFERENCES "public"."barberos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recordatorios" ADD CONSTRAINT "recordatorios_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_barbero_id_barberos_id_fk" FOREIGN KEY ("barbero_id") REFERENCES "public"."barberos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_servicio_id_servicios_id_fk" FOREIGN KEY ("servicio_id") REFERENCES "public"."servicios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_estado_estados_reserva_codigo_fk" FOREIGN KEY ("estado") REFERENCES "public"."estados_reserva"("codigo") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sellos_fidelidad" ADD CONSTRAINT "sellos_fidelidad_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sellos_fidelidad" ADD CONSTRAINT "sellos_fidelidad_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sesiones_admin" ADD CONSTRAINT "sesiones_admin_admin_id_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admins"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tokens_reserva" ADD CONSTRAINT "tokens_reserva_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "admins_email_uq" ON "admins" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "barbero_servicio_servicio_id_index" ON "barbero_servicio" USING btree ("servicio_id");--> statement-breakpoint
CREATE UNIQUE INDEX "clientes_email_uq" ON "clientes" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "correos_enviados_enviado_en_index" ON "correos_enviados" USING btree ("enviado_en");--> statement-breakpoint
CREATE INDEX "correos_enviados_reserva_id_index" ON "correos_enviados" USING btree ("reserva_id");--> statement-breakpoint
CREATE INDEX "excepciones_fin_inicio_index" ON "excepciones" USING btree ("fin","inicio");--> statement-breakpoint
CREATE INDEX "horarios_barbero_id_dia_semana_index" ON "horarios" USING btree ("barbero_id","dia_semana");--> statement-breakpoint
CREATE INDEX "limites_peticiones_ventana_index" ON "limites_peticiones" USING btree ("ventana");--> statement-breakpoint
CREATE INDEX "recordatorios_estado_programado_para_index" ON "recordatorios" USING btree ("estado","programado_para");--> statement-breakpoint
CREATE INDEX "reservas_barbero_id_inicio_index" ON "reservas" USING btree ("barbero_id","inicio");--> statement-breakpoint
CREATE INDEX "reservas_inicio_index" ON "reservas" USING btree ("inicio");--> statement-breakpoint
CREATE INDEX "reservas_cliente_id_index" ON "reservas" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "sellos_fidelidad_cliente_id_index" ON "sellos_fidelidad" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "sesiones_admin_admin_id_index" ON "sesiones_admin" USING btree ("admin_id");--> statement-breakpoint
CREATE INDEX "sesiones_admin_caduca_en_index" ON "sesiones_admin" USING btree ("caduca_en");--> statement-breakpoint
CREATE INDEX "tokens_reserva_reserva_id_index" ON "tokens_reserva" USING btree ("reserva_id");