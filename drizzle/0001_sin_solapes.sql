-- Lo que Drizzle no sabe generar: restricciones de exclusión y los estados de reserva.
-- btree_gist permite mezclar "=" sobre un entero con "&&" sobre un rango en el mismo índice GiST.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint

-- La garantía de verdad contra la doble reserva: dos citas del mismo barbero que no estén
-- canceladas no pueden solaparse. Aunque dos peticiones lleguen a la vez y las dos crean
-- que el hueco está libre, la segunda falla aquí (código 23P01).
-- '[)' = el fin no cuenta, así una cita que acaba a las 10:30 no choca con otra que empieza a las 10:30.
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_sin_solape_ex"
  EXCLUDE USING gist ("barbero_id" WITH =, tstzrange("inicio", "fin", '[)') WITH &&)
  WHERE ("estado" <> 'cancelada');
--> statement-breakpoint

-- Las franjas de un barbero en el mismo día tampoco pueden pisarse.
-- (Se suma una fecha fija para convertir las horas en un rango; date + time es inmutable.)
ALTER TABLE "horarios" ADD CONSTRAINT "horarios_sin_solape_ex"
  EXCLUDE USING gist (
    "barbero_id" WITH =,
    "dia_semana" WITH =,
    tsrange(date '2000-01-01' + "inicio", date '2000-01-01' + "fin", '[)') WITH &&
  );
--> statement-breakpoint

INSERT INTO "estados_reserva" ("codigo", "nombre", "ocupa", "orden") VALUES
  ('pendiente', 'Pendiente', true, 1),
  ('confirmada', 'Confirmada', true, 2),
  ('completada', 'Completada', true, 3),
  ('ausencia', 'No se presentó', true, 4),
  ('cancelada', 'Cancelada', false, 5);
