BEGIN;
SET LOCAL lock_timeout='10s';
SELECT pg_advisory_xact_lock(12004,124);
ALTER TABLE operativo_privado.marc_onboard69_cases ADD COLUMN IF NOT EXISTS test_r72 boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS trashed_r72 timestamptz, ADD COLUMN IF NOT EXISTS trashed_by_r72 uuid;
CREATE TABLE IF NOT EXISTS operativo_privado.marc_onboard72_settings(id boolean PRIMARY KEY DEFAULT true CHECK(id), days integer[] NOT NULL DEFAULT ARRAY[5,10,15,30], enabled boolean NOT NULL DEFAULT false, enabled_at timestamptz);
INSERT INTO operativo_privado.marc_onboard72_settings(id) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS operativo_privado.marc_onboard72_docs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),case_id uuid NOT NULL REFERENCES operativo_privado.marc_onboard69_cases(id),kind text NOT NULL CHECK(kind IN ('entry','progress','evaluation','final','private')), auto_key text, generated_at timestamptz NOT NULL DEFAULT now(), actor uuid, snapshot jsonb NOT NULL, UNIQUE(case_id,auto_key));
CREATE TABLE IF NOT EXISTS operativo_privado.marc_onboard72_suppressed(subject uuid NOT NULL,start_on date NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(subject,start_on));
CREATE TABLE IF NOT EXISTS operativo_privado.marc_onboard72_delete_log(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),case_id uuid NOT NULL,actor uuid NOT NULL,action text NOT NULL,reason text NOT NULL,at timestamptz NOT NULL DEFAULT now());
ALTER TABLE operativo_privado.marc_onboard72_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE operativo_privado.marc_onboard72_docs ENABLE ROW LEVEL SECURITY;
ALTER TABLE operativo_privado.marc_onboard72_suppressed ENABLE ROW LEVEL SECURITY;
ALTER TABLE operativo_privado.marc_onboard72_delete_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON operativo_privado.marc_onboard72_settings,operativo_privado.marc_onboard72_docs,operativo_privado.marc_onboard72_suppressed,operativo_privado.marc_onboard72_delete_log FROM PUBLIC,anon,authenticated,service_role;
-- Aplicar parches a las funciones instaladas, abortar si no coincide exactamente el ancla.
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard72_patch(sig text,old_text text,new_text text) RETURNS void LANGUAGE plpgsql SET search_path='' AS $patch72$
DECLARE src text;
BEGIN SELECT pg_get_functiondef(sig::regprocedure) INTO STRICT src;
 IF position(new_text IN src)>0 THEN RETURN; END IF;
 IF (length(src)-length(replace(src,old_text,'')))/length(old_text)<>1 THEN RAISE EXCEPTION 'Ancla incompatible: %',sig; END IF;
 EXECUTE replace(src,old_text,new_text);
END $patch72$;
SELECT operativo_privado.marc_onboard72_patch('public.marc_onboard69(text,jsonb)',$old72$WHERE admin OR c0.subject=a.id OR (a.rol::text='supervisor' AND c0.role='promotor' AND a.sucursal_id IS NOT NULL AND p.sucursal_id=a.sucursal_id AND p.activo IS TRUE AND p.rol::text='promotor')) x;$old72$,$new72$WHERE c0.trashed_r72 IS NULL AND (admin OR c0.subject=a.id OR (a.rol::text='supervisor' AND c0.role='promotor' AND a.sucursal_id IS NOT NULL AND p.sucursal_id=a.sucursal_id AND p.activo IS TRUE AND p.rol::text='promotor'))) x;$new72$);
SELECT operativo_privado.marc_onboard72_patch('public.marc_onboard69(text,jsonb)',$old72$c0.id,c0.subject,c0.subject_name,c0.role,c0.start_on$old72$,$new72$c0.id,c0.subject,c0.subject_name,c0.role,c0.test_r72,c0.start_on$new72$);
SELECT operativo_privado.marc_onboard72_patch('public.marc_onboard69(text,jsonb)',$old72$IF c.id IS NULL THEN RAISE EXCEPTION 'Expediente no disponible'; END IF;$old72$,$new72$IF c.id IS NULL OR c.trashed_r72 IS NOT NULL THEN RAISE EXCEPTION 'Expediente no disponible'; END IF;$new72$);
SELECT operativo_privado.marc_onboard72_patch('public.marc_onboard69(text,jsonb)',$old72$SELECT * INTO c FROM operativo_privado.marc_onboard69_cases WHERE id=c.id FOR UPDATE;$old72$,$new72$SELECT * INTO c FROM operativo_privado.marc_onboard69_cases WHERE id=c.id FOR UPDATE; IF c.id IS NULL OR c.trashed_r72 IS NOT NULL THEN RAISE EXCEPTION 'Expediente no disponible'; END IF;$new72$);
SELECT operativo_privado.marc_onboard72_patch('public.marc_onboard70(text,jsonb)',$old72$IF c.id IS NULL THEN RAISE EXCEPTION 'Expediente no disponible'; END IF;$old72$,$new72$IF c.id IS NULL OR c.trashed_r72 IS NOT NULL THEN RAISE EXCEPTION 'Expediente no disponible'; END IF;$new72$);
SELECT operativo_privado.marc_onboard72_patch('public.marc_onboard70(text,jsonb)',$old72$IF NOT operativo_privado.marc_onboard70_can_eval(c.id,a.id) OR c.state<>'active'$old72$,$new72$IF c.trashed_r72 IS NOT NULL OR NOT operativo_privado.marc_onboard70_can_eval(c.id,a.id) OR c.state<>'active'$new72$);
SELECT operativo_privado.marc_onboard72_patch('operativo_privado.marc_onboard70_invite(uuid,uuid)',$old72$IF c.state<>'active' OR NOT EXISTS$old72$,$new72$IF c.test_r72 OR c.trashed_r72 IS NOT NULL OR c.state<>'active' OR NOT EXISTS$new72$);
SELECT operativo_privado.marc_onboard72_patch('operativo_privado.marc_onboard71_new()',$old72$BEGIN IF EXISTS$old72$,$new72$BEGIN IF NOT NEW.test_r72 AND NEW.trashed_r72 IS NULL AND EXISTS$new72$);
SELECT operativo_privado.marc_onboard72_patch('operativo_privado.marc_onboard71_candidates(uuid)',$old72$WHERE c.state='active' AND (cid IS NULL$old72$,$new72$WHERE NOT c.test_r72 AND c.trashed_r72 IS NULL AND c.state='active' AND (cid IS NULL$new72$);
SELECT operativo_privado.marc_onboard72_patch('operativo_privado.marc_onboard71_tick()',$old72$WHERE c.state='active' AND EXISTS$old72$,$new72$WHERE NOT c.test_r72 AND c.trashed_r72 IS NULL AND c.state='active' AND EXISTS$new72$);
SELECT operativo_privado.marc_onboard72_patch('operativo_privado.marc_onboard71_tick()',$old72$AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard69_cases c WHERE c.subject=p.id$old72$,$new72$AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard72_suppressed s WHERE s.subject=p.id AND s.start_on=e.entry) AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard69_cases c WHERE c.subject=p.id$new72$);
SELECT operativo_privado.marc_onboard72_patch('public.marc_onboard71(text,jsonb)',$old72$WHERE operativo_privado.marc_onboard70_can_eval(c0.id,a.id) OR c0.subject=a.id) z;$old72$,$new72$WHERE c0.trashed_r72 IS NULL AND (operativo_privado.marc_onboard70_can_eval(c0.id,a.id) OR c0.subject=a.id)) z;$new72$);
SELECT operativo_privado.marc_onboard72_patch('public.marc_onboard71(text,jsonb)',$old72$IF c.id IS NULL OR NOT (operativo_privado.marc_onboard70_can_eval$old72$,$new72$IF c.id IS NULL OR c.trashed_r72 IS NOT NULL OR NOT (operativo_privado.marc_onboard70_can_eval$new72$);
SELECT operativo_privado.marc_onboard72_patch('public.marc_onboard71(text,jsonb)',$old72$AND state='active' ON CONFLICT(case_id)$old72$,$new72$AND state='active' AND NOT test_r72 AND trashed_r72 IS NULL ON CONFLICT(case_id)$new72$);
DROP FUNCTION operativo_privado.marc_onboard72_patch(text,text,text);
-- Snapshot del servidor. No se envían respuestas de voz a documentos compartidos.
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard72_snapshot(cid uuid,typ text,tid uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $snap72$
DECLARE c operativo_privado.marc_onboard69_cases%ROWTYPE; p public.perfiles%ROWTYPE; today date:=(now() AT TIME ZONE 'America/Merida')::date; cutoff date; stats jsonb; tasks jsonb; skills jsonb; workshops jsonb; refs jsonb; observations jsonb; commerce jsonb; branch_name text; responsible text;
BEGIN
 SELECT * INTO STRICT c FROM operativo_privado.marc_onboard69_cases WHERE id=cid AND trashed_r72 IS NULL;
 SELECT * INTO p FROM public.perfiles WHERE id=c.subject;
 cutoff:=greatest(c.start_on,least(today,c.end_on,coalesce((c.closed_at AT TIME ZONE 'America/Merida')::date,today)));
 SELECT nombre INTO branch_name FROM public.sucursales WHERE id=coalesce(p.sucursal_id,c.branch);
 SELECT a.nombre INTO responsible FROM operativo_privado.marc_onboard71_employment(c.subject) e JOIN public.perfiles a ON a.id=e.supervisor AND a.activo AND a.rol='supervisor' AND a.sucursal_id=p.sucursal_id;
 SELECT jsonb_build_object('eval_due',count(*) FILTER(WHERE kind='eval' AND operativo_privado.marc_onboard69_due(cid,due)<=cutoff),'eval_done',count(*) FILTER(WHERE kind='eval' AND operativo_privado.marc_onboard69_due(cid,due)<=cutoff AND answered_at IS NOT NULL),'eval_total',count(*) FILTER(WHERE kind='eval')) INTO stats FROM operativo_privado.marc_onboard69_tasks WHERE case_id=cid;
 SELECT coalesce(jsonb_agg(jsonb_build_object('label',q->>'label','answer',k.answers->(q->>'id'),'day',k.day_no,'date',k.answered_at) ORDER BY k.alert DESC,k.answered_at DESC,q->>'label'),'[]') INTO tasks FROM operativo_privado.marc_onboard69_tasks k CROSS JOIN LATERAL jsonb_array_elements(k.form) q WHERE k.case_id=cid AND k.answered_at IS NOT NULL AND k.answers ? (q->>'id') AND ((typ='private' AND k.kind='voice') OR (typ='evaluation' AND k.kind='eval' AND k.id=tid));
 SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY z.label),'[]') INTO skills FROM (SELECT DISTINCT ON(q->>'id') q->>'label' label,k.answers->>(q->>'id') answer,k.day_no day FROM operativo_privado.marc_onboard69_tasks k CROSS JOIN LATERAL jsonb_array_elements(k.form) q WHERE k.case_id=cid AND k.kind='eval' AND k.answered_at IS NOT NULL AND k.answers ? (q->>'id') AND q->>'type'='choice' ORDER BY q->>'id',k.answered_at DESC,k.id DESC) z;
 SELECT coalesce(jsonb_agg(to_jsonb(z) ORDER BY z.label),'[]') INTO observations FROM (SELECT DISTINCT ON(q->>'id') q->>'label' label,k.answers->>(q->>'id') answer,k.day_no day FROM operativo_privado.marc_onboard69_tasks k CROSS JOIN LATERAL jsonb_array_elements(k.form) q WHERE k.case_id=cid AND k.kind='eval' AND k.answered_at IS NOT NULL AND k.answers ? (q->>'id') AND q->>'type'='text' ORDER BY q->>'id',k.answered_at DESC,k.id DESC) z;
 SELECT coalesce(jsonb_agg(jsonb_build_object('title',x.title,'day',x.day_no,'mandatory',x.mandatory,'state',s.v->>'state','approved',s.v->'approved','due',s.v->>'due') ORDER BY x.scheduled,x.title),'[]') INTO workshops FROM operativo_privado.marc_onboard70_assign x CROSS JOIN LATERAL (SELECT operativo_privado.marc_onboard70_status(x.id) v) s WHERE x.case_id=cid;
 SELECT coalesce(jsonb_agg(jsonb_build_object('title',r.title,'due',r.due,'done',r.done_at IS NOT NULL) ORDER BY r.due),'[]') INTO refs FROM operativo_privado.marc_onboard69_ref r WHERE r.case_id=cid;
 SELECT jsonb_build_object('Trámites',count(*),'Ventas válidas',count(*) FILTER(WHERE r.es_venta AND r.incidencia_bloquea_2121 IS NOT TRUE),'Ventas excluidas',count(*) FILTER(WHERE r.es_venta AND r.incidencia_bloquea_2121 IS TRUE),'Plan Cero en ventas',count(*) FILTER(WHERE r.es_venta AND r.incidencia_bloquea_2121 IS NOT TRUE AND r.plan_cero)) INTO commerce FROM public.registros r WHERE r.eliminado_en IS NULL AND r.importacion_revertida IS NOT TRUE AND r.fecha BETWEEN c.start_on AND cutoff AND ((c.role='promotor' AND EXISTS(SELECT 1 FROM public.promotores m WHERE m.id=r.promotor_id AND m.perfil_id=c.subject)) OR (c.role='supervisor' AND r.sucursal_id=p.sucursal_id));
 RETURN jsonb_build_object('name',c.subject_name,'role',c.role,'branch',branch_name,'responsible',coalesce(responsible,'Coordinación'),'start',c.start_on,'end',c.end_on,'cutoff',cutoff,'day',greatest(1,cutoff-c.start_on+1),'state',c.state,'test',c.test_r72,'stats',stats,'answers',tasks,'skills',skills,'observations',observations,'workshops',workshops,'refs',refs,'commerce',commerce,'close_reason',c.close_reason);
END $snap72$;
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard72_emit(cid uuid,typ text,akey text,actor_id uuid,tid uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $emit72$
DECLARE docid uuid;
BEGIN INSERT INTO operativo_privado.marc_onboard72_docs(case_id,kind,auto_key,actor,snapshot) VALUES(cid,typ,akey,actor_id,operativo_privado.marc_onboard72_snapshot(cid,typ,tid)) ON CONFLICT(case_id,auto_key) DO NOTHING RETURNING id INTO docid; RETURN docid; END $emit72$;
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard72_tick() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $tick72$
DECLARE cfg operativo_privado.marc_onboard72_settings%ROWTYPE; c record; d integer; today date:=(now() AT TIME ZONE 'America/Merida')::date;
BEGIN
 IF NOT pg_try_advisory_xact_lock(12004,124) THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM operativo_privado.marc_backup_window_124 WHERE singleton AND expires_at>now()) OR operativo_privado.marc_file_pending_1210() THEN RETURN; END IF;
 SELECT * INTO cfg FROM operativo_privado.marc_onboard72_settings WHERE id;
 IF NOT cfg.enabled THEN RETURN; END IF;
 PERFORM operativo_privado.marc_write_allowed_124();
 FOR c IN SELECT * FROM operativo_privado.marc_onboard69_cases WHERE trashed_r72 IS NULL AND NOT test_r72 AND start_on<=today LOOP
  IF c.start_on>= (cfg.enabled_at AT TIME ZONE 'America/Merida')::date AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard72_docs WHERE case_id=c.id AND auto_key='entry') THEN PERFORM operativo_privado.marc_onboard72_emit(c.id,'entry','entry',NULL); END IF;
  FOREACH d IN ARRAY cfg.days LOOP
   IF c.state='active' AND c.start_on+d-1>= (cfg.enabled_at AT TIME ZONE 'America/Merida')::date AND c.start_on+d-1<=least(today,c.end_on) AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard72_docs WHERE case_id=c.id AND auto_key='day:'||d) THEN PERFORM operativo_privado.marc_onboard72_emit(c.id,'progress','day:'||d,NULL); END IF;
  END LOOP;
  IF c.closed_at>=cfg.enabled_at AND c.state<>'active' AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard72_docs WHERE case_id=c.id AND auto_key='final') THEN PERFORM operativo_privado.marc_onboard72_emit(c.id,'final','final',NULL); END IF;
 END LOOP;
END $tick72$;
CREATE OR REPLACE FUNCTION public.marc_onboard72(p_action text,p_data jsonb DEFAULT '{}') RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $rpc72$
DECLARE a public.perfiles%ROWTYPE; p public.perfiles%ROWTYPE; c operativo_privado.marc_onboard69_cases%ROWTYPE; cfg operativo_privado.marc_onboard69_config%ROWTYPE; conf operativo_privado.marc_onboard72_settings%ROWTYPE; doc operativo_privado.marc_onboard72_docs%ROWTYPE; admin boolean; daynum integer; daysv integer[]; startdate date; today date:=(now() AT TIME ZONE 'America/Merida')::date; k text; typ text; reason text; outj jsonb; tid uuid; cid uuid;
BEGIN
 SELECT * INTO a FROM public.perfiles WHERE id=auth.uid();
 IF a.id IS NULL OR a.activo IS DISTINCT FROM true OR a.rol::text NOT IN ('administrador','supervisor') OR operativo_privado.marc_session_valid_126() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 admin:=a.rol='administrador';
 IF p_action='settings' THEN IF NOT admin THEN RAISE EXCEPTION 'Solo coordinación'; END IF; SELECT * INTO conf FROM operativo_privado.marc_onboard72_settings WHERE id; RETURN to_jsonb(conf); END IF;
 IF p_action='trash_list' THEN IF NOT admin THEN RAISE EXCEPTION 'Solo coordinación'; END IF; RETURN jsonb_build_object('cases',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',c0.id,'name',c0.subject_name,'role',c0.role,'start',c0.start_on,'test',c0.test_r72,'deleted',c0.trashed_r72) ORDER BY c0.trashed_r72 DESC),'[]') FROM operativo_privado.marc_onboard69_cases c0 WHERE c0.trashed_r72 IS NOT NULL)); END IF;
 PERFORM pg_advisory_xact_lock(12004,124); PERFORM operativo_privado.marc_write_allowed_124();
 IF p_action='configure' THEN
  IF NOT admin THEN RAISE EXCEPTION 'Solo coordinación'; END IF;
  IF jsonb_typeof(p_data->'days') IS DISTINCT FROM 'array' OR jsonb_array_length(p_data->'days') NOT BETWEEN 1 AND 30 OR jsonb_typeof(p_data->'enabled') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Configuración inválida'; END IF;
  SELECT array_agg(DISTINCT v::int ORDER BY v::int) INTO daysv FROM jsonb_array_elements_text(p_data->'days') v;
  IF EXISTS(SELECT 1 FROM unnest(daysv) d WHERE d NOT BETWEEN 1 AND 365) OR cardinality(daysv)<>jsonb_array_length(p_data->'days') THEN RAISE EXCEPTION 'Días inválidos o repetidos'; END IF;
  UPDATE operativo_privado.marc_onboard72_settings SET days=daysv,enabled_at=CASE WHEN (p_data->>'enabled')::boolean AND NOT enabled THEN now() ELSE enabled_at END,enabled=(p_data->>'enabled')::boolean WHERE id;
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF p_action='start_test' THEN
  IF NOT admin THEN RAISE EXCEPTION 'Solo coordinación'; END IF;
  SELECT * INTO p FROM public.perfiles WHERE id=(p_data->>'subject')::uuid;
  startdate:=(p_data->>'start')::date;
  IF p.id IS NULL OR NOT p.activo OR p.rol::text NOT IN ('promotor','supervisor') OR p.sucursal_id IS NULL OR startdate IS NULL OR startdate>today+365 OR startdate<today-365 THEN RAISE EXCEPTION 'Perfil o fecha inválidos'; END IF;
  SELECT * INTO cfg FROM operativo_privado.marc_onboard69_config WHERE id;
  SELECT max(v::int) INTO daynum FROM jsonb_array_elements_text((cfg.settings->(p.rol::text)->'eval')||(cfg.settings->(p.rol::text)->'voice')) v;
  INSERT INTO operativo_privado.marc_onboard69_cases(subject,subject_name,role,branch,start_on,end_on,created_by,test_r72) VALUES(p.id,p.nombre,p.rol::text,p.sucursal_id,startdate,startdate+greatest(29,daynum-1),a.id,true) RETURNING id INTO cid;
  FOREACH k IN ARRAY ARRAY['eval','voice'] LOOP FOR daynum IN SELECT value::int FROM jsonb_array_elements_text(cfg.settings->(p.rol::text)->k) LOOP INSERT INTO operativo_privado.marc_onboard69_tasks(case_id,kind,day_no,due,form) VALUES(cid,k,daynum,startdate+daynum-1,cfg.forms->(p.rol::text||'_'||k)); END LOOP; END LOOP;
  RETURN jsonb_build_object('id',cid);
 END IF;
 SELECT * INTO c FROM operativo_privado.marc_onboard69_cases WHERE id=(p_data->>'case')::uuid FOR UPDATE;
 IF c.id IS NULL THEN RAISE EXCEPTION 'Expediente no disponible'; END IF;
 IF p_action IN ('trash','restore','purge') THEN
  IF NOT admin THEN RAISE EXCEPTION 'Solo coordinación'; END IF;
  reason:=trim(coalesce(p_data->>'reason','')); IF length(reason) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Indica motivo (1 a 500 caracteres)'; END IF;
  IF p_action='trash' THEN
   IF c.trashed_r72 IS NOT NULL THEN RAISE EXCEPTION 'Ya está en papelera'; END IF;
   UPDATE operativo_privado.marc_onboard69_cases SET trashed_r72=now(),trashed_by_r72=a.id WHERE id=c.id;
   UPDATE operativo_privado.marc_push_delivery_140 q SET state='cancelled',last_error='Expediente en papelera' WHERE q.kind='integracion_r71' AND q.state IN ('pending','leased') AND EXISTS(SELECT 1 FROM operativo_privado.marc_onboard71_events e WHERE e.case_id=c.id AND e.event_key=q.event_key);
  ELSIF p_action='restore' THEN
   IF c.trashed_r72 IS NULL THEN RAISE EXCEPTION 'No está en papelera'; END IF;
   UPDATE operativo_privado.marc_onboard69_cases SET trashed_r72=NULL,trashed_by_r72=NULL WHERE id=c.id;
  ELSE
   IF c.trashed_r72 IS NULL OR p_data->>'confirm' IS DISTINCT FROM 'ELIMINAR' THEN RAISE EXCEPTION 'Envía primero a papelera y confirma ELIMINAR'; END IF;
   INSERT INTO operativo_privado.marc_onboard72_suppressed(subject,start_on) VALUES(c.subject,c.start_on) ON CONFLICT DO NOTHING;
   INSERT INTO operativo_privado.marc_onboard72_suppressed(subject,start_on) SELECT c.subject,e.entry FROM operativo_privado.marc_onboard71_employment(c.subject) e WHERE e.entry IS NOT NULL ON CONFLICT DO NOTHING;
   DELETE FROM operativo_privado.marc_onboard72_docs WHERE case_id=c.id;
   DELETE FROM operativo_privado.marc_onboard71_events WHERE case_id=c.id;
   DELETE FROM operativo_privado.marc_onboard71_managed WHERE case_id=c.id;
   DELETE FROM operativo_privado.marc_onboard70_assign WHERE case_id=c.id;
   DELETE FROM operativo_privado.marc_onboard69_ref WHERE case_id=c.id;
   DELETE FROM operativo_privado.marc_onboard69_rest WHERE case_id=c.id;
   DELETE FROM operativo_privado.marc_onboard69_tasks WHERE case_id=c.id;
   DELETE FROM operativo_privado.marc_onboard69_cases WHERE id=c.id;
  END IF;
  INSERT INTO operativo_privado.marc_onboard72_delete_log(case_id,actor,action,reason) VALUES(c.id,a.id,p_action,reason);
  RETURN jsonb_build_object('ok',true);
 END IF;
 IF c.trashed_r72 IS NOT NULL OR NOT operativo_privado.marc_onboard70_can_eval(c.id,a.id) THEN RAISE EXCEPTION 'Acceso no autorizado'; END IF;
 IF p_action='docs' THEN RETURN jsonb_build_object('docs',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'kind',d.kind,'generated_at',d.generated_at,'auto_key',d.auto_key,'day',d.snapshot->'day') ORDER BY d.generated_at DESC),'[]') FROM operativo_privado.marc_onboard72_docs d WHERE d.case_id=c.id AND (admin OR d.kind<>'private'))); END IF;
 IF p_action='read' THEN
  SELECT * INTO doc FROM operativo_privado.marc_onboard72_docs WHERE id=(p_data->>'doc')::uuid AND case_id=c.id AND (admin OR kind<>'private'); IF doc.id IS NULL THEN RAISE EXCEPTION 'Documento no autorizado'; END IF; RETURN to_jsonb(doc);
 END IF;
 IF p_action='generate' THEN
  typ:=p_data->>'kind'; tid:=(p_data->>'task')::uuid;
  IF typ IS NULL OR typ NOT IN ('entry','progress','evaluation','final','private') OR (typ='private' AND NOT admin) THEN RAISE EXCEPTION 'Documento no autorizado'; END IF;
  IF typ='final' AND c.state='active' THEN RAISE EXCEPTION 'El expediente aún no se ha cerrado'; END IF;
  IF typ='evaluation' AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard69_tasks WHERE id=tid AND case_id=c.id AND kind='eval' AND answered_at IS NOT NULL) THEN RAISE EXCEPTION 'Selecciona una evaluación respondida'; END IF;
  cid:=operativo_privado.marc_onboard72_emit(c.id,typ,NULL,a.id,tid); SELECT * INTO doc FROM operativo_privado.marc_onboard72_docs WHERE id=cid; RETURN to_jsonb(doc);
 END IF;
 RAISE EXCEPTION 'Acción no reconocida';
END $rpc72$;
REVOKE ALL ON FUNCTION operativo_privado.marc_onboard72_snapshot(uuid,text,uuid),operativo_privado.marc_onboard72_emit(uuid,text,text,uuid,uuid),operativo_privado.marc_onboard72_tick(),public.marc_onboard72(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.marc_onboard72(text,jsonb) TO authenticated;
SELECT cron.schedule('marc-onboard72-docs','*/5 * * * *','SELECT operativo_privado.marc_onboard72_tick()');
COMMIT;
