-- MARC V6 r56. Expediente semanal independiente de registros y remuneraciones.
BEGIN;
CREATE TABLE IF NOT EXISTS operativo_privado.marc_expediente_r56 (
 sujeto uuid NOT NULL, semana date NOT NULL CHECK (extract(isodow from semana)=1),
 sucursal uuid NOT NULL, tipo text NOT NULL CHECK (tipo IN ('individual','modulo')),
 original jsonb NOT NULL, ajustado jsonb NOT NULL, actualizado_por uuid NOT NULL,
 actualizado_en timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(sujeto,semana)
);
ALTER TABLE operativo_privado.marc_expediente_r56 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON operativo_privado.marc_expediente_r56 FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.marc_expediente_r56(p_action text,p_sujeto uuid DEFAULT NULL,p_semana date DEFAULT NULL,p_original jsonb DEFAULT NULL,p_ajustado jsonb DEFAULT NULL,p_expected timestamptz DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.perfiles%ROWTYPE; t public.perfiles%ROWTYPE; r operativo_privado.marc_expediente_r56%ROWTYPE; k text; result jsonb;
BEGIN
 SELECT * INTO a FROM public.perfiles WHERE id=auth.uid();
 IF a.id IS NULL OR a.activo IS DISTINCT FROM true OR a.rol::text NOT IN ('administrador','supervisor') OR operativo_privado.marc_session_valid_126() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF p_action='directory' THEN
  SELECT jsonb_build_object('people',coalesce(jsonb_agg(jsonb_build_object('id',p.id,'nombre',p.nombre,'rol',p.rol,'sucursal_id',p.sucursal_id,'activo',p.activo,'branch',b.nombre) ORDER BY p.nombre),'[]'::jsonb)) INTO result FROM public.perfiles p LEFT JOIN public.sucursales b ON b.id=p.sucursal_id WHERE (a.rol::text='administrador' AND p.rol::text IN ('promotor','supervisor') OR a.rol::text='supervisor' AND p.rol::text='promotor' AND p.sucursal_id=a.sucursal_id);
  RETURN result;
 END IF;
 SELECT * INTO t FROM public.perfiles WHERE id=p_sujeto;
 IF t.id IS NULL OR t.sucursal_id IS NULL OR t.rol::text NOT IN ('promotor','supervisor') OR (a.rol::text='supervisor' AND (t.rol::text<>'promotor' OR t.sucursal_id IS DISTINCT FROM a.sucursal_id)) THEN RAISE EXCEPTION 'Colaborador fuera de alcance' USING ERRCODE='42501'; END IF;
 IF p_semana IS NULL OR extract(isodow from p_semana)<>1 OR p_semana> (clock_timestamp() AT TIME ZONE 'America/Merida')::date THEN RAISE EXCEPTION 'Semana inválida'; END IF;
 k:=CASE WHEN t.rol::text='supervisor' THEN 'modulo' ELSE 'individual' END;
 IF p_action='get' THEN
  SELECT * INTO r FROM operativo_privado.marc_expediente_r56 e WHERE e.sujeto=t.id AND e.semana=p_semana;
  IF r.sujeto IS NULL THEN RETURN NULL; END IF;
  IF r.tipo<>k OR (a.rol::text='supervisor' AND r.sucursal IS DISTINCT FROM a.sucursal_id) THEN RAISE EXCEPTION 'Expediente fuera de alcance' USING ERRCODE='42501'; END IF;
  RETURN to_jsonb(r);
 ELSIF p_action='save' THEN
  PERFORM operativo_privado.marc_write_allowed_124();
  IF jsonb_typeof(p_original) IS DISTINCT FROM 'object' OR jsonb_typeof(p_ajustado) IS DISTINCT FROM 'object' OR octet_length(p_original::text)>200000 OR octet_length(p_ajustado::text)>200000 OR p_original->>'kind' IS DISTINCT FROM k OR p_ajustado->>'kind' IS DISTINCT FROM k OR p_original->>'week' IS DISTINCT FROM p_semana::text OR p_ajustado->>'week' IS DISTINCT FROM p_semana::text OR p_original->>'subject' IS DISTINCT FROM t.id::text OR p_ajustado->>'subject' IS DISTINCT FROM t.id::text THEN RAISE EXCEPTION 'Datos de expediente inválidos'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(t.id::text||p_semana::text,56));
  SELECT * INTO r FROM operativo_privado.marc_expediente_r56 e WHERE e.sujeto=t.id AND e.semana=p_semana FOR UPDATE;
  IF r.sujeto IS NOT NULL AND (r.tipo<>k OR (a.rol::text='supervisor' AND r.sucursal IS DISTINCT FROM a.sucursal_id)) THEN RAISE EXCEPTION 'Expediente fuera de alcance' USING ERRCODE='42501'; END IF;
  IF r.actualizado_en IS DISTINCT FROM p_expected THEN RAISE EXCEPTION 'El expediente cambió. Vuelve a consultar antes de guardar.'; END IF;
  INSERT INTO operativo_privado.marc_expediente_r56 AS e(sujeto,semana,sucursal,tipo,original,ajustado,actualizado_por) VALUES(t.id,p_semana,t.sucursal_id,k,p_original,p_ajustado,a.id)
  ON CONFLICT(sujeto,semana) DO UPDATE SET ajustado=excluded.ajustado,actualizado_por=excluded.actualizado_por,actualizado_en=clock_timestamp() RETURNING * INTO r;
  RETURN to_jsonb(r);
 END IF;
 RAISE EXCEPTION 'Acción no reconocida';
END $$;
REVOKE ALL ON FUNCTION public.marc_expediente_r56(text,uuid,date,jsonb,jsonb,timestamptz) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.marc_expediente_r56(text,uuid,date,jsonb,jsonb,timestamptz) TO authenticated;
COMMIT;
