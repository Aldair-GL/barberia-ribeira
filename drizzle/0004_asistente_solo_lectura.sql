-- Lo que puede ver el asistente con IA: vistas sin datos personales y un rol que solo
-- puede leerlas. Ni clientes, ni correos, ni teléfonos, ni el motivo de un día libre.
-- Las vistas se ejecutan con los permisos de su dueño, así que el rol no necesita
-- (ni tiene) acceso a ninguna tabla.

CREATE VIEW "asistente_servicios" AS
  SELECT id, slug, nombre, descripcion, duracion_min, precio_cent, orden
  FROM servicios WHERE activo;
--> statement-breakpoint
CREATE VIEW "asistente_barberos" AS
  SELECT id, slug, nombre, rol, bio, orden
  FROM barberos WHERE activo;
--> statement-breakpoint
CREATE VIEW "asistente_barbero_servicio" AS
  SELECT bs.barbero_id, bs.servicio_id
  FROM barbero_servicio bs
  JOIN barberos b ON b.id = bs.barbero_id AND b.activo
  JOIN servicios s ON s.id = bs.servicio_id AND s.activo;
--> statement-breakpoint
CREATE VIEW "asistente_horarios" AS
  SELECT barbero_id, dia_semana, inicio, fin FROM horarios;
--> statement-breakpoint
CREATE VIEW "asistente_cierres" AS
  SELECT barbero_id, tipo, inicio, fin FROM excepciones WHERE fin > now();
--> statement-breakpoint
-- solo los tramos ocupados de la agenda: quién está ocupado y cuándo, nunca con quién
CREATE VIEW "asistente_ocupacion" AS
  SELECT barbero_id, inicio, fin FROM reservas
  WHERE estado <> 'cancelada' AND fin > now();
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ribeira_asistente') THEN
    CREATE ROLE ribeira_asistente NOLOGIN;
  END IF;
  -- el usuario de la app tiene que poder hacer SET ROLE a este rol
  EXECUTE format('GRANT ribeira_asistente TO %I', current_user);
END
$$;
--> statement-breakpoint
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ribeira_asistente;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO ribeira_asistente;
--> statement-breakpoint
GRANT SELECT ON asistente_servicios, asistente_barberos, asistente_barbero_servicio,
  asistente_horarios, asistente_cierres, asistente_ocupacion TO ribeira_asistente;
