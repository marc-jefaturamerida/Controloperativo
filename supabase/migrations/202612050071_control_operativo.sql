BEGIN;
SET LOCAL lock_timeout='10s';
SELECT pg_advisory_xact_lock(12004,124);
ALTER TABLE public.perfiles ADD COLUMN IF NOT EXISTS fecha_ingreso_real_r71 date, ADD COLUMN IF NOT EXISTS fecha_baja_real_r71 date, ADD COLUMN IF NOT EXISTS supervisor_seguimiento_r71 uuid;
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard71_guard_dates() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $guard$
BEGIN IF current_user IN ('anon','authenticated') AND (NEW.fecha_ingreso_real_r71 IS DISTINCT FROM OLD.fecha_ingreso_real_r71 OR NEW.fecha_baja_real_r71 IS DISTINCT FROM OLD.fecha_baja_real_r71 OR NEW.supervisor_seguimiento_r71 IS DISTINCT FROM OLD.supervisor_seguimiento_r71) THEN RAISE EXCEPTION 'Usa la administración de seguimiento' USING ERRCODE='42501'; END IF; RETURN NEW; END $guard$;
DROP TRIGGER IF EXISTS marc_onboard71_guard_dates ON public.perfiles;
CREATE TRIGGER marc_onboard71_guard_dates BEFORE UPDATE OF fecha_ingreso_real_r71,fecha_baja_real_r71,supervisor_seguimiento_r71 ON public.perfiles FOR EACH ROW EXECUTE FUNCTION operativo_privado.marc_onboard71_guard_dates();
REVOKE ALL ON FUNCTION operativo_privado.marc_onboard71_guard_dates() FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE IF NOT EXISTS operativo_privado.marc_onboard71_settings(id boolean PRIMARY KEY DEFAULT true CHECK(id), enabled boolean NOT NULL DEFAULT false, push boolean NOT NULL DEFAULT false, enabled_at timestamptz, actor uuid);
INSERT INTO operativo_privado.marc_onboard71_settings(id) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS operativo_privado.marc_onboard71_managed(case_id uuid PRIMARY KEY REFERENCES operativo_privado.marc_onboard69_cases(id), enabled boolean NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS operativo_privado.marc_onboard71_events(event_key text PRIMARY KEY, case_id uuid NOT NULL REFERENCES operativo_privado.marc_onboard69_cases(id), source_id uuid NOT NULL, category text NOT NULL, recipient uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE operativo_privado.marc_onboard71_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE operativo_privado.marc_onboard71_managed ENABLE ROW LEVEL SECURITY;
ALTER TABLE operativo_privado.marc_onboard71_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON operativo_privado.marc_onboard71_settings,operativo_privado.marc_onboard71_managed,operativo_privado.marc_onboard71_events FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard71_employment(uid uuid) RETURNS TABLE(entry date,exit_on date,supervisor uuid) LANGUAGE sql STABLE SET search_path='' AS $emp$
 SELECT coalesce(p.fecha_ingreso_real_r71,m.fecha_alta),coalesce(p.fecha_baja_real_r71,m.fecha_baja),coalesce(p.supervisor_seguimiento_r71,m.supervisor_operativo_id) FROM public.perfiles p LEFT JOIN LATERAL (SELECT x.fecha_alta,x.fecha_baja,x.supervisor_operativo_id FROM public.promotores x WHERE x.perfil_id=p.id AND p.rol='promotor' ORDER BY x.activo DESC,x.fecha_alta DESC NULLS LAST,x.id LIMIT 1) m ON true WHERE p.id=uid
$emp$;
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard71_new() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $new$
BEGIN IF EXISTS(SELECT 1 FROM operativo_privado.marc_onboard71_settings s WHERE s.id AND s.enabled) THEN INSERT INTO operativo_privado.marc_onboard71_managed(case_id) VALUES(NEW.id) ON CONFLICT DO NOTHING; END IF; RETURN NEW; END $new$;
DROP TRIGGER IF EXISTS marc_onboard71_new ON operativo_privado.marc_onboard69_cases;
CREATE TRIGGER marc_onboard71_new AFTER INSERT ON operativo_privado.marc_onboard69_cases FOR EACH ROW EXECUTE FUNCTION operativo_privado.marc_onboard71_new();
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard71_superior(cid uuid) RETURNS TABLE(uid uuid) LANGUAGE sql STABLE SET search_path='' AS $sup$
 SELECT a.id FROM operativo_privado.marc_onboard69_cases c JOIN public.perfiles p ON p.id=c.subject CROSS JOIN LATERAL operativo_privado.marc_onboard71_employment(c.subject) e JOIN public.perfiles a ON a.activo AND (a.rol='administrador' OR (c.role='promotor' AND a.rol='supervisor' AND a.id=e.supervisor AND a.sucursal_id=p.sucursal_id)) WHERE c.id=cid
$sup$;
-- Each event is recomputed at delivery time. Confidential answers are never included in push text.
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard71_candidates(cid uuid DEFAULT NULL) RETURNS TABLE(case_id uuid,source_id uuid,category text,recipient uuid,title text,body text) LANGUAGE sql STABLE SET search_path='' AS $cand$
 WITH base AS (SELECT c.*,(now() AT TIME ZONE 'America/Merida')::date today FROM operativo_privado.marc_onboard69_cases c JOIN operativo_privado.marc_onboard71_managed m ON m.case_id=c.id AND m.enabled JOIN public.perfiles p ON p.id=c.subject AND p.activo AND p.rol::text=c.role JOIN public.sucursales b ON b.id=p.sucursal_id AND b.activa WHERE c.state='active' AND (cid IS NULL OR c.id=cid)),
 tasks AS (SELECT c.*,t.id tid,t.kind,t.answered_at,t.alert,operativo_privado.marc_onboard69_due(c.id,t.due) effective FROM base c JOIN operativo_privado.marc_onboard69_tasks t ON t.case_id=c.id),
 workshops AS (SELECT c.*,x.id wid,s.v FROM base c JOIN operativo_privado.marc_onboard70_assign x ON x.case_id=c.id CROSS JOIN LATERAL (SELECT operativo_privado.marc_onboard70_status(x.id) v) s WHERE x.mandatory),
 refs AS (SELECT c.*,r.id rid,r.owner,r.due FROM base c JOIN operativo_privado.marc_onboard69_ref r ON r.case_id=c.id WHERE r.done_at IS NULL)
 SELECT t.id,t.tid,'voice',t.subject,'MARC · Integración','Tienes un cuestionario de seguimiento pendiente. Consulta MARC.' FROM tasks t WHERE t.kind='voice' AND t.answered_at IS NULL AND t.today>=t.effective AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard69_rest r WHERE r.case_id=t.id AND r.day=t.today)
 UNION ALL SELECT t.id,t.tid,'eval',u.uid,'MARC · Integración','Tienes una evaluación de acompañamiento pendiente. Consulta MARC.' FROM tasks t CROSS JOIN LATERAL operativo_privado.marc_onboard71_superior(t.id) u WHERE t.kind='eval' AND t.answered_at IS NULL AND t.today>=t.effective AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard69_rest r WHERE r.case_id=t.id AND r.day=t.today) AND (t.today>t.effective OR NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard71_superior(t.id) z JOIN public.perfiles p ON p.id=z.uid AND p.rol='supervisor') OR EXISTS(SELECT 1 FROM public.perfiles p WHERE p.id=u.uid AND p.rol='supervisor'))
 UNION ALL SELECT t.id,t.tid,'late',p.id,'MARC · Integración','Hay un cuestionario de seguimiento vencido. Consulta MARC.' FROM tasks t CROSS JOIN public.perfiles p WHERE p.activo AND p.rol='administrador' AND t.answered_at IS NULL AND t.today>t.effective AND t.kind='voice' AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard69_rest r WHERE r.case_id=t.id AND r.day=t.today)
 UNION ALL SELECT t.id,t.tid,'flag',p.id,'MARC · Integración','Hay una evaluación que requiere revisión privada de coordinación.' FROM tasks t CROSS JOIN public.perfiles p WHERE p.activo AND p.rol='administrador' AND t.alert AND t.answered_at IS NOT NULL AND t.answered_at>=now()-interval '1 day'
 UNION ALL SELECT w.id,w.wid,'workshop',w.subject,'MARC · Capacitación','Tienes un taller de integración pendiente. Consulta MARC.' FROM workshops w WHERE w.v->>'state' IN ('pending','in_progress','not_approved','overdue','unavailable') AND w.today>=(w.v->>'effective_on')::date AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard69_rest r WHERE r.case_id=w.id AND r.day=w.today)
 UNION ALL SELECT w.id,w.wid,'workshop_late',u.uid,'MARC · Capacitación','Hay un taller de integración vencido. Consulta MARC.' FROM workshops w CROSS JOIN LATERAL operativo_privado.marc_onboard71_superior(w.id) u WHERE NOT coalesce((w.v->>'approved')::boolean,false) AND w.today>(w.v->>'due')::date AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard69_rest r WHERE r.case_id=w.id AND r.day=w.today)
 UNION ALL SELECT r.id,r.rid,'ref',r.owner,'MARC · Integración','Tienes un compromiso de refuerzo pendiente. Consulta MARC.' FROM refs r JOIN public.perfiles p ON p.id=r.owner AND p.activo WHERE r.today>=operativo_privado.marc_onboard69_due(r.id,r.due) AND (r.owner=r.subject OR EXISTS(SELECT 1 FROM operativo_privado.marc_onboard71_superior(r.id) u WHERE u.uid=r.owner))
$cand$;
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard71_valid(ek text,uid uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $valid$
 SELECT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard71_settings s JOIN operativo_privado.marc_onboard71_events e ON e.event_key=ek AND e.recipient=uid CROSS JOIN LATERAL operativo_privado.marc_onboard71_candidates(e.case_id) c WHERE s.id AND s.push AND c.case_id=e.case_id AND c.source_id=e.source_id AND c.category=e.category AND c.recipient=e.recipient AND (e.category='flag' OR (e.created_at AT TIME ZONE 'America/Merida')::date=(now() AT TIME ZONE 'America/Merida')::date AND right(e.event_key,5)=(SELECT max(h.v) FROM operativo_privado.marc_onboard69_config cfg CROSS JOIN LATERAL jsonb_array_elements_text(cfg.settings->'hours') h(v) WHERE cfg.id AND h.v<=to_char(now() AT TIME ZONE 'America/Merida','HH24:MI'))))
$valid$;
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard71_tick() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $tick$
DECLARE cfg operativo_privado.marc_onboard71_settings%ROWTYPE; x record; c_id uuid; cfg69 operativo_privado.marc_onboard69_config%ROWTYPE; k text; d integer; maxd integer; localtime timestamp:=now() AT TIME ZONE 'America/Merida'; today date:=localtime::date; slot text; ev record; key text;
BEGIN
 IF NOT pg_try_advisory_xact_lock(12004,124) THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM operativo_privado.marc_backup_window_124 WHERE singleton AND expires_at>now()) OR operativo_privado.marc_file_pending_1210() THEN RETURN; END IF;
 SELECT * INTO cfg FROM operativo_privado.marc_onboard71_settings WHERE id;
 IF NOT cfg.enabled AND NOT cfg.push THEN RETURN; END IF;
 PERFORM operativo_privado.marc_write_allowed_124();
 SELECT * INTO cfg69 FROM operativo_privado.marc_onboard69_config WHERE id;
 IF cfg.enabled THEN
  UPDATE operativo_privado.marc_onboard69_cases c SET state='left',closed_at=now(),close_reason='Baja confirmada · cierre automático' WHERE c.state='active' AND EXISTS(SELECT 1 FROM operativo_privado.marc_onboard71_managed m WHERE m.case_id=c.id AND m.enabled) AND EXISTS(SELECT 1 FROM operativo_privado.marc_onboard71_employment(c.subject) e WHERE e.exit_on BETWEEN c.start_on AND today);
  IF EXISTS(SELECT 1 FROM public.perfiles a WHERE a.id=cfg.actor AND a.activo AND a.rol='administrador') THEN
   FOR x IN SELECT p.id,p.nombre,p.rol::text role,p.sucursal_id,e.entry FROM public.perfiles p CROSS JOIN LATERAL operativo_privado.marc_onboard71_employment(p.id) e JOIN public.sucursales b ON b.id=p.sucursal_id AND b.activa WHERE p.activo AND p.rol::text IN ('promotor','supervisor') AND e.entry BETWEEN (cfg.enabled_at AT TIME ZONE 'America/Merida')::date AND today AND (p.creado_en>=cfg.enabled_at OR e.entry>(cfg.enabled_at AT TIME ZONE 'America/Merida')::date) AND (e.exit_on IS NULL OR e.exit_on>today) AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard69_cases c WHERE c.subject=p.id AND (c.state='active' OR c.start_on=e.entry)) LOOP
    BEGIN
     SELECT max(v::integer) INTO maxd FROM jsonb_array_elements_text((cfg69.settings->x.role->'eval')||(cfg69.settings->x.role->'voice')) v;
     INSERT INTO operativo_privado.marc_onboard69_cases(subject,subject_name,role,branch,start_on,end_on,created_by) VALUES(x.id,x.nombre,x.role,x.sucursal_id,x.entry,x.entry+greatest(29,maxd-1),cfg.actor) RETURNING id INTO c_id;
     FOREACH k IN ARRAY ARRAY['eval','voice'] LOOP FOR d IN SELECT value::integer FROM jsonb_array_elements_text(cfg69.settings->x.role->k) LOOP INSERT INTO operativo_privado.marc_onboard69_tasks(case_id,kind,day_no,due,form) VALUES(c_id,k,d,x.entry+d-1,cfg69.forms->(x.role||'_'||k)); END LOOP; END LOOP;
    EXCEPTION WHEN unique_violation THEN NULL; END;
   END LOOP;
  END IF;
 END IF;
 IF NOT cfg.push THEN RETURN; END IF;
 SELECT max(v) INTO slot FROM jsonb_array_elements_text(cfg69.settings->'hours') v WHERE v<=to_char(localtime,'HH24:MI');
 FOR ev IN SELECT * FROM operativo_privado.marc_onboard71_candidates(NULL) z WHERE z.category='flag' OR slot IS NOT NULL LOOP
  key:='onboard71:'||ev.source_id||':'||ev.category||':'||ev.recipient||CASE WHEN ev.category='flag' THEN '' ELSE ':'||today||':'||slot END;
  INSERT INTO operativo_privado.marc_onboard71_events(event_key,case_id,source_id,category,recipient) VALUES(key,ev.case_id,ev.source_id,ev.category,ev.recipient) ON CONFLICT DO NOTHING;
  INSERT INTO operativo_privado.marc_push_delivery_140(device_id,event_key,kind,title,body) SELECT d0.id,key,'integracion_r71',ev.title,ev.body FROM operativo_privado.marc_push_devices_140 d0 WHERE d0.user_id=ev.recipient AND operativo_privado.marc_push_live_140(d0) ON CONFLICT(device_id,event_key) DO NOTHING;
 END LOOP;
 UPDATE operativo_privado.marc_push_delivery_140 q SET state='cancelled',last_error='Seguimiento ya no vigente' FROM operativo_privado.marc_push_devices_140 dev WHERE q.device_id=dev.id AND q.kind='integracion_r71' AND q.state IN ('pending','leased') AND NOT operativo_privado.marc_onboard71_valid(q.event_key,dev.user_id);
END $tick$;
CREATE OR REPLACE FUNCTION public.marc_onboard71(p_action text,p_data jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $rpc$
DECLARE a public.perfiles%ROWTYPE; c operativo_privado.marc_onboard69_cases%ROWTYPE; p public.perfiles%ROWTYPE; cfg operativo_privado.marc_onboard71_settings%ROWTYPE; admin boolean; outj jsonb; d1 date; d2 date; today date:=(now() AT TIME ZONE 'America/Merida')::date;
BEGIN
 SELECT * INTO a FROM public.perfiles WHERE id=auth.uid(); IF a.id IS NULL OR a.activo IS DISTINCT FROM true OR a.rol::text NOT IN ('administrador','supervisor','promotor') OR operativo_privado.marc_session_valid_126() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 admin:=a.rol='administrador'; SELECT * INTO cfg FROM operativo_privado.marc_onboard71_settings WHERE id;
 IF p_action='overview' THEN
  SELECT coalesce(jsonb_object_agg(z.id,z.data),'{}') INTO outj FROM (SELECT c0.id,jsonb_build_object('total',t.total,'done',t.done,'pending',t.pending,'overdue',t.overdue,'alerts',t.alerts,'workshops',w.total,'approved',w.approved,'training',w.pending) data FROM operativo_privado.marc_onboard69_cases c0 CROSS JOIN LATERAL (SELECT count(*) total,count(*) FILTER(WHERE k.answered_at IS NOT NULL) done,count(*) FILTER(WHERE k.answered_at IS NULL AND today>=operativo_privado.marc_onboard69_due(c0.id,k.due)) pending,count(*) FILTER(WHERE k.answered_at IS NULL AND today>operativo_privado.marc_onboard69_due(c0.id,k.due)) overdue,count(*) FILTER(WHERE admin AND k.alert) alerts FROM operativo_privado.marc_onboard69_tasks k WHERE k.case_id=c0.id AND ((k.kind='eval' AND operativo_privado.marc_onboard70_can_eval(c0.id,a.id)) OR (k.kind='voice' AND (admin OR a.id=c0.subject)))) t CROSS JOIN LATERAL (SELECT count(*) total,count(*) FILTER(WHERE (s.v->>'approved')::boolean) approved,count(*) FILTER(WHERE s.v->>'state' IN ('pending','in_progress','not_approved','overdue','unavailable')) pending FROM operativo_privado.marc_onboard70_assign y CROSS JOIN LATERAL (SELECT operativo_privado.marc_onboard70_status(y.id) v) s WHERE y.case_id=c0.id) w WHERE operativo_privado.marc_onboard70_can_eval(c0.id,a.id) OR c0.subject=a.id) z;
  RETURN jsonb_build_object('rows',outj);
 END IF;
 IF p_action='metrics' THEN
  SELECT * INTO c FROM operativo_privado.marc_onboard69_cases WHERE id=(p_data->>'case')::uuid; IF c.id IS NULL OR NOT (operativo_privado.marc_onboard70_can_eval(c.id,a.id) OR c.subject=a.id) THEN RAISE EXCEPTION 'Acceso no autorizado'; END IF;
  SELECT * INTO p FROM public.perfiles WHERE id=c.subject;
  IF c.role='supervisor' AND NOT admin AND a.rol::text<>'supervisor' THEN RETURN jsonb_build_object('commercial',NULL,'managed',false); END IF;
  SELECT jsonb_build_object('Trámites',count(*),'Ventas válidas',count(*) FILTER(WHERE r.es_venta AND r.incidencia_bloquea_2121 IS NOT TRUE),'Ventas excluidas',count(*) FILTER(WHERE r.es_venta AND r.incidencia_bloquea_2121 IS TRUE),'Plan Cero en ventas',count(*) FILTER(WHERE r.es_venta AND r.incidencia_bloquea_2121 IS NOT TRUE AND r.plan_cero)) INTO outj FROM public.registros r WHERE r.eliminado_en IS NULL AND r.importacion_revertida IS NOT TRUE AND r.fecha BETWEEN c.start_on AND least(c.end_on,today,coalesce((c.closed_at AT TIME ZONE 'America/Merida')::date,today)) AND ((c.role='promotor' AND EXISTS(SELECT 1 FROM public.promotores m WHERE m.id=r.promotor_id AND m.perfil_id=c.subject)) OR (c.role='supervisor' AND r.sucursal_id=p.sucursal_id));
  RETURN jsonb_build_object('commercial',outj,'managed',EXISTS(SELECT 1 FROM operativo_privado.marc_onboard71_managed m WHERE m.case_id=c.id AND m.enabled));
 END IF;
 IF NOT admin THEN RAISE EXCEPTION 'Solo coordinación'; END IF;
 IF p_action='settings' THEN RETURN to_jsonb(cfg)||jsonb_build_object('directory',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',p0.id,'name',p0.nombre,'role',p0.rol,'branch',p0.sucursal_id,'active',p0.activo,'responsible',p0.supervisor_seguimiento_r71,'entry',e.entry,'exit',e.exit_on) ORDER BY p0.nombre),'[]') FROM public.perfiles p0 CROSS JOIN LATERAL operativo_privado.marc_onboard71_employment(p0.id) e WHERE p0.rol IN ('promotor','supervisor'))); END IF;
 PERFORM pg_advisory_xact_lock(12004,124); PERFORM operativo_privado.marc_write_allowed_124();
 IF p_action='configure' THEN
  IF jsonb_typeof(p_data->'enabled') IS DISTINCT FROM 'boolean' OR jsonb_typeof(p_data->'push') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Configuración inválida'; END IF;
  UPDATE operativo_privado.marc_onboard71_settings SET enabled=(p_data->>'enabled')::boolean,push=(p_data->>'push')::boolean,enabled_at=CASE WHEN (p_data->>'enabled')::boolean AND NOT enabled THEN now() ELSE enabled_at END,actor=a.id WHERE id;
 ELSIF p_action='dates' THEN
  d1:=(p_data->>'entry')::date; d2:=(p_data->>'exit')::date; IF d1 IS NULL OR (d2 IS NOT NULL AND d2<d1) THEN RAISE EXCEPTION 'Fechas inválidas'; END IF;
  SELECT * INTO p FROM public.perfiles WHERE id=(p_data->>'subject')::uuid AND rol IN ('promotor','supervisor'); IF p.id IS NULL THEN RAISE EXCEPTION 'Perfil inválido'; END IF; IF p_data->>'responsible' IS NOT NULL AND (p.rol<>'promotor' OR NOT EXISTS(SELECT 1 FROM public.perfiles sup WHERE sup.id=(p_data->>'responsible')::uuid AND sup.activo AND sup.rol='supervisor' AND sup.sucursal_id=p.sucursal_id)) THEN RAISE EXCEPTION 'Supervisor no válido para el módulo'; END IF; UPDATE public.perfiles SET fecha_ingreso_real_r71=d1,fecha_baja_real_r71=d2,supervisor_seguimiento_r71=(p_data->>'responsible')::uuid WHERE id=p.id; IF NOT FOUND THEN RAISE EXCEPTION 'Perfil inválido'; END IF;
 ELSIF p_action='manage_case' THEN
  IF jsonb_typeof(p_data->'managed') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Configuración inválida'; END IF;
  INSERT INTO operativo_privado.marc_onboard71_managed(case_id,enabled) SELECT id,(p_data->>'managed')::boolean FROM operativo_privado.marc_onboard69_cases WHERE id=(p_data->>'case')::uuid AND state='active' ON CONFLICT(case_id) DO UPDATE SET enabled=excluded.enabled; IF NOT FOUND THEN RAISE EXCEPTION 'Expediente no activo'; END IF;
 ELSE RAISE EXCEPTION 'Acción inválida'; END IF;
 RETURN jsonb_build_object('ok',true);
END $rpc$;
REVOKE ALL ON FUNCTION operativo_privado.marc_onboard71_employment(uuid),operativo_privado.marc_onboard71_new(),operativo_privado.marc_onboard71_superior(uuid),operativo_privado.marc_onboard71_candidates(uuid),operativo_privado.marc_onboard71_valid(text,uuid),operativo_privado.marc_onboard71_tick() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.marc_onboard71(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.marc_onboard71(text,jsonb) TO authenticated;
-- Patch only the existing dispatcher predicate, not its unrelated rules. Abort if the installed version differs.
DO $patch$
DECLARE src text; anchor text:='q.kind=''test'' OR ('; replacement text:='q.kind=''test'' OR (in_window AND q.kind=''integracion_r71'' AND operativo_privado.marc_onboard71_valid(q.event_key,d.user_id)) OR (';
BEGIN
 SELECT pg_get_functiondef('public.marc_push_claim_140(integer)'::regprocedure) INTO src;
 IF position('marc_onboard71_valid(q.event_key,d.user_id)' IN src)=0 THEN
  IF (length(src)-length(replace(src,anchor,'')))/length(anchor)<>1 THEN RAISE EXCEPTION 'Despachador push diferente; revisar antes de instalar'; END IF;
  EXECUTE replace(src,anchor,replacement);
 END IF;
END $patch$;
SELECT cron.schedule('marc-onboard71','*/5 * * * *','SELECT operativo_privado.marc_onboard71_tick()');
COMMIT;
