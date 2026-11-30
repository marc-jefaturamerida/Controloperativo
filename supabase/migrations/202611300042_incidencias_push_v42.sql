-- MARC V4.2 — Instalación transaccional. Ejecutar primero en entorno de ensayo.
-- No crea otro motor de envío, no dispara avisos históricos, no modifica registros.
BEGIN;
SET LOCAL lock_timeout = '10s';
SELECT pg_catalog.pg_advisory_xact_lock(12004,124);
DO $check$
BEGIN
 IF to_regprocedure('public.marc_incidencias_2120(text,jsonb)') IS NULL
 OR to_regprocedure('public.marc_push_claim_140(integer)') IS NULL
 OR to_regprocedure('operativo_privado.marc_push_despertar_r14()') IS NULL
 OR to_regprocedure('operativo_privado.marc_push_live_140(operativo_privado.marc_push_devices_140)') IS NULL
 OR to_regclass('operativo_privado.marc_push_delivery_140') IS NULL
 THEN RAISE EXCEPTION 'V4.2: infraestructura previa incompleta. No se instaló nada.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc WHERE oid='public.marc_incidencias_2120(text,jsonb)'::regprocedure AND prosecdef)
 OR NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc WHERE oid='public.marc_push_claim_140(integer)'::regprocedure AND prosecdef)
 OR has_function_privilege('authenticated','public.marc_push_claim_140(integer)','EXECUTE')
 OR has_function_privilege('anon','public.marc_push_claim_140(integer)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.marc_push_claim_140(integer)','EXECUTE')
 THEN RAISE EXCEPTION 'V4.2: permisos inesperados en funciones existentes.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_attribute WHERE attrelid='operativo_privado.marc_push_delivery_140'::regclass AND attname='kind' AND atttypid IN ('text'::regtype,'varchar'::regtype) AND NOT attisdropped)
 THEN RAISE EXCEPTION 'V4.2: tipo kind no compatible; revisar esquema.'; END IF;
 IF NOT EXISTS(SELECT 1 FROM cron.job WHERE jobname='marc-push-140' AND active) THEN RAISE EXCEPTION 'V4.2: cron de respaldo ausente o inactivo.'; END IF;
 IF (SELECT count(*) FROM vault.decrypted_secrets WHERE name='marc_push_url')<>1 OR (SELECT count(*) FROM vault.decrypted_secrets WHERE name='marc_push_job_secret')<>1 THEN RAISE EXCEPTION 'V4.2: referencias Vault incompletas.'; END IF;
END $check$;

-- Una misma comprobación de destinatario sirve al encolado y al reclamo.
-- No basta que el dispositivo exista: debe pertenecer al usuario activo y a la sucursal actual.
CREATE OR REPLACE FUNCTION operativo_privado.marc_incidencia_destino_v42(p_i uuid,p_u uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $fn$
 SELECT EXISTS(
  SELECT 1 FROM public.incidencias i
  JOIN public.registros r ON r.id=i.registro_id AND r.sucursal_id=i.sucursal_id AND r.promotor_id=i.promotor_id
  JOIN public.sucursales b ON b.id=r.sucursal_id AND b.activa
  JOIN public.promotores m ON m.id=r.promotor_id AND m.sucursal_id=r.sucursal_id
  JOIN public.perfiles p ON p.id=p_u AND p.activo AND p.sucursal_id=r.sucursal_id
  WHERE i.id=p_i AND NOT i.informativa_r14 AND i.retirado_en IS NULL AND i.tipo_id_2120 IS NOT NULL
   AND i.estado IN ('Abierta','En seguimiento') AND r.eliminado_en IS NULL
   AND ((p.rol='promotor' AND m.activo AND m.perfil_id=p.id)
     OR (p.rol='supervisor' AND (m.supervisor_operativo_id IS NULL OR m.supervisor_operativo_id=p.id)))
 )
$fn$;
REVOKE ALL ON FUNCTION operativo_privado.marc_incidencia_destino_v42(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Amplía exclusivamente restricciones CHECK sobre kind (si existen). No suprime las reglas anteriores.
-- Si el esquema contiene una restricción compuesta desconocida, detenerse en vez de debilitarla.
DO $constraints$
DECLARE c record; k smallint; expr text;
BEGIN
 SELECT attnum INTO STRICT k FROM pg_catalog.pg_attribute WHERE attrelid='operativo_privado.marc_push_delivery_140'::regclass AND attname='kind' AND NOT attisdropped;
 FOR c IN SELECT oid,conname,conkey,convalidated,conbin,conrelid FROM pg_catalog.pg_constraint WHERE conrelid='operativo_privado.marc_push_delivery_140'::regclass AND contype='c' AND k=ANY(conkey) LOOP
  IF c.conkey<>ARRAY[k]::smallint[] OR NOT c.convalidated THEN RAISE EXCEPTION 'V4.2: CHECK de kind compuesto o sin validar: %',c.conname; END IF;
  expr:=pg_catalog.pg_get_expr(c.conbin,c.conrelid);
  IF expr NOT LIKE '%incidencia_v42%' THEN
   EXECUTE format('ALTER TABLE operativo_privado.marc_push_delivery_140 DROP CONSTRAINT %I',c.conname);
   EXECUTE format('ALTER TABLE operativo_privado.marc_push_delivery_140 ADD CONSTRAINT %I CHECK ((%s) OR kind=''incidencia_v42'')',c.conname,expr);
  END IF;
 END LOOP;
END $constraints$;

CREATE OR REPLACE FUNCTION operativo_privado.marc_push_incidencia_v42(p_i uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE i public.incidencias; r public.registros; m public.promotores; n integer; fol text; tipo text;
BEGIN
 SELECT * INTO i FROM public.incidencias WHERE id=p_i;
 IF NOT FOUND OR i.informativa_r14 OR i.retirado_en IS NOT NULL OR i.estado<>'Abierta' OR i.tipo_id_2120 IS NULL THEN RETURN; END IF;
 SELECT * INTO STRICT r FROM public.registros WHERE id=i.registro_id;
 SELECT * INTO STRICT m FROM public.promotores WHERE id=r.promotor_id;
 fol:=coalesce(nullif(r.folio,''),nullif(r.folio_temporal,''),'sin folio');
 tipo:=left(coalesce(nullif(i.tipo_nombre_2120,''),'Incidencia operativa'),160);
 INSERT INTO operativo_privado.marc_push_delivery_140(device_id,event_key,kind,title,body)
 SELECT d.id,'incidencia-v42:'||i.id,'incidencia_v42',
 CASE WHEN p.rol='supervisor' THEN 'MARC · Incidencia en tu equipo' ELSE 'MARC · Nueva incidencia registrada' END,
 left(CASE WHEN p.rol='supervisor' THEN 'Folio '||fol||' · '||tipo||' · Promotor: '||left(m.nombre,90)||'. Consulta MARC.' ELSE 'Folio '||fol||' · '||tipo||'. Consulta MARC.' END,300)
 FROM operativo_privado.marc_push_devices_140 d JOIN public.perfiles p ON p.id=d.user_id
 WHERE operativo_privado.marc_push_live_140(d) AND operativo_privado.marc_incidencia_destino_v42(i.id,p.id)
 ON CONFLICT(device_id,event_key) DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n>0 THEN PERFORM operativo_privado.marc_push_despertar_r14(); END IF;
END $fn$;
REVOKE ALL ON FUNCTION operativo_privado.marc_push_incidencia_v42(uuid) FROM PUBLIC,anon,authenticated,service_role;

-- Se conserva el cuerpo VIGENTE de la RPC, incluido el control de permisos e idempotencia.
-- Se inserta la llamada únicamente inmediatamente después del INSERT nativo de nueva incidencia.
-- No se agrega trigger de tabla: restauraciones, clasificación y seguimiento no generan avisos.
DO $patch$
DECLARE src text; matched text; n integer; pattern text:=$re$INSERT INTO public\.incidencias\(id,registro_id,sucursal_id,promotor_id,fecha,estado,descripcion,datos_originales,creado_por,tipo_id_2120,tipo_nombre_2120,tipo_detalle_2120,tipo_solucion_2120,comentario_2120,bitacora_2120\)[[:space:]]+VALUES\(v_id,r\.id,r\.sucursal_id,r\.promotor_id,r\.fecha,'Abierta',t\.nombre,to_jsonb\(r\),a\.id,t\.id,t\.nombre,t\.detalle,t\.como_resolver,c,jsonb_build_array\(jsonb_build_object\('accion','Creación','autor_id',a\.id,'autor_nombre',a\.nombre,'fecha',clock_timestamp\(\),'comentario',c\)\)\) RETURNING \* INTO i;$re$;
BEGIN
 src:=pg_get_functiondef('public.marc_incidencias_2120(text,jsonb)'::regprocedure);
 IF position('PERFORM operativo_privado.marc_push_incidencia_v42(i.id);' IN src)>0 THEN RETURN; END IF;
 SELECT count(*),min(x[1]) INTO n,matched FROM regexp_matches(src,'('||pattern||')','g') x;
 IF n<>1 THEN RAISE EXCEPTION 'V4.2: INSERT nativo de incidencia difiere de la migración conocida. No se instaló nada.'; END IF;
 src:=replace(src,matched,matched||E'\n  PERFORM operativo_privado.marc_push_incidencia_v42(i.id);');
 EXECUTE src;
END $patch$;

-- Extiende el reclamo del motor R14/R16 sin reemplazar su lógica de talleres, validaciones ni pruebas.
-- El nuevo tipo se despacha fuera del horario de capacitación y sin consultar preferencias.
DO $patch$
DECLARE src text; marker text; n integer;
BEGIN
 src:=pg_get_functiondef('public.marc_push_claim_140(integer)'::regprocedure);
 IF position('operativo_privado.marc_incidencia_destino_v42' IN src)>0 THEN RETURN; END IF;
 SELECT count(*),min(x[1]) INTO n,marker FROM regexp_matches(src,$re$(q\.kind[[:space:]]*=[[:space:]]*'test'[[:space:]]+OR[[:space:]]*)$re$,'g') x;
 IF n<>1 OR position('validacion_r14' IN src)=0 OR position('actualizacion_r14' IN src)=0 OR position('cfg.enabled' IN src)=0 OR position('p.rol' IN src)=0 OR position('d.user_id' IN src)=0
 THEN RAISE EXCEPTION 'V4.2: selector de cola no coincide con R14/R16. No se instaló nada.'; END IF;
 src:=replace(src,marker,marker||$new$(cfg.enabled AND q.kind='incidencia_v42' AND EXISTS(SELECT 1 FROM public.incidencias iv WHERE q.event_key='incidencia-v42:'||iv.id AND operativo_privado.marc_incidencia_destino_v42(iv.id,d.user_id))) OR $new$);
 EXECUTE src;
END $patch$;

DO $verify$
BEGIN
 IF position('PERFORM operativo_privado.marc_push_incidencia_v42(i.id);' IN pg_get_functiondef('public.marc_incidencias_2120(text,jsonb)'::regprocedure))=0
 OR position('operativo_privado.marc_incidencia_destino_v42' IN pg_get_functiondef('public.marc_push_claim_140(integer)'::regprocedure))=0
 OR has_function_privilege('authenticated','operativo_privado.marc_push_incidencia_v42(uuid)','EXECUTE')
 OR has_function_privilege('anon','operativo_privado.marc_push_incidencia_v42(uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'V4.2: verificación de instalación fallida.'; END IF;
END $verify$;
COMMIT;
