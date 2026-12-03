-- MARC V6 r54. Solo lectura, un intento a la vez, exclusivo de administración.
BEGIN;
DO $$ BEGIN
 IF to_regclass('public.marc_taller_attempt_140') IS NULL AND to_regclass('operativo_privado.marc_taller_attempt_140') IS NULL THEN
  RAISE EXCEPTION 'No se encontró la tabla de intentos MARC 140. No se aplicó la migración.';
 END IF;
 IF to_regprocedure('operativo_privado.marc_admin_120()') IS NULL OR to_regprocedure('operativo_privado.marc_session_valid_126()') IS NULL THEN
  RAISE EXCEPTION 'No se encontraron los controles de autorización existentes. No se aplicó la migración.';
 END IF;
END $$;
CREATE OR REPLACE FUNCTION public.marc_taller_respuesta_admin_r54(p_attempt uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE target regclass; result jsonb;
BEGIN
 PERFORM operativo_privado.marc_admin_120();
 IF auth.uid() IS NULL OR operativo_privado.marc_session_valid_126() IS DISTINCT FROM true OR NOT EXISTS (
  SELECT 1 FROM public.perfiles p WHERE p.id=auth.uid() AND p.rol::text='administrador' AND p.activo IS TRUE
 ) THEN RAISE EXCEPTION 'Acceso exclusivo de administración' USING ERRCODE='42501'; END IF;
 IF p_attempt IS NULL THEN RAISE EXCEPTION 'Identificador de intento requerido'; END IF;
 target:=coalesce(to_regclass('public.marc_taller_attempt_140'),to_regclass('operativo_privado.marc_taller_attempt_140'));
 IF target IS NULL THEN RAISE EXCEPTION 'Tabla de intentos no disponible'; END IF;
 -- Se conserva la instantánea histórica completa, no se sustituye por el banco vigente.
 EXECUTE format('SELECT to_jsonb(a) FROM %s a WHERE a.id = $1 AND to_jsonb(a)->>''state'' <> ''en_curso''', target) INTO result USING p_attempt;
 IF result IS NULL THEN RAISE EXCEPTION 'Intento cerrado no encontrado'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.marc_taller_respuesta_admin_r54(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.marc_taller_respuesta_admin_r54(uuid) TO authenticated;
COMMIT;
