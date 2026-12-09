CREATE TABLE "canjes_fidelidad" (
	"id" serial PRIMARY KEY NOT NULL,
	"cliente_id" integer NOT NULL,
	"sellos_usados" smallint NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canjes_sellos_ck" CHECK ("canjes_fidelidad"."sellos_usados" > 0)
);
--> statement-breakpoint
ALTER TABLE "canjes_fidelidad" ADD CONSTRAINT "canjes_fidelidad_cliente_id_clientes_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clientes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "canjes_fidelidad_cliente_id_index" ON "canjes_fidelidad" USING btree ("cliente_id");