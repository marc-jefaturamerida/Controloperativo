-- MARC r70 · Integración de talleres al seguimiento, primera instalación de validación.
-- No activa cron, push, altas o bajas automáticas; no modifica calificaciones ni vencimientos nativos.
BEGIN;
SET LOCAL lock_timeout='10s';
SELECT pg_catalog.pg_advisory_xact_lock(12004,124);
DO $$ BEGIN
 IF to_regclass('operativo_privado.marc_onboard69_cases') IS NULL OR to_regclass('public.marc_taller_cycle_140') IS NULL OR to_regprocedure('operativo_privado.taller_status_140(uuid)') IS NULL OR to_regprocedure('operativo_privado.taller_eligible_140(jsonb,uuid)') IS NULL OR to_regprocedure('operativo_privado.taller_cancelled_142(uuid)') IS NULL OR to_regprocedure('operativo_privado.taller_revoked_142(uuid)') IS NULL OR to_regprocedure('operativo_privado.marc_session_valid_126()') IS NULL THEN RAISE EXCEPTION 'Falta infraestructura r69 o talleres'; END IF;
END $$;
CREATE TABLE IF NOT EXISTS operativo_privado.marc_onboard70_plan (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), role text NOT NULL CHECK(role IN ('promotor','supervisor')), workshop_id uuid NOT NULL,
 day_no integer NOT NULL CHECK(day_no BETWEEN 1 AND 365), days_limit integer NOT NULL CHECK(days_limit BETWEEN 1 AND 365), mandatory boolean NOT NULL DEFAULT true,
 enabled boolean NOT NULL DEFAULT true, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(day_no+days_limit<=365));
CREATE UNIQUE INDEX IF NOT EXISTS marc_onboard70_plan_unique ON operativo_privado.marc_onboard70_plan(role,workshop_id) WHERE enabled;
CREATE TABLE IF NOT EXISTS operativo_privado.marc_onboard70_assign (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), case_id uuid NOT NULL REFERENCES operativo_privado.marc_onboard69_cases(id), plan_id uuid,
 workshop_id uuid NOT NULL, title text NOT NULL, day_no integer NOT NULL CHECK(day_no BETWEEN 1 AND 365), scheduled date NOT NULL, days_limit integer NOT NULL CHECK(days_limit BETWEEN 1 AND 365),
 mandatory boolean NOT NULL, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), extra boolean NOT NULL DEFAULT false,
 -- Fecha y ciclo de una aprobación reconocida al cierre: conserva el estado histórico del expediente.
 final_status text, final_previous_state text, final_approved_at timestamptz, final_cycle uuid, final_due date,
 UNIQUE(case_id,workshop_id));
ALTER TABLE operativo_privado.marc_onboard70_assign ADD COLUMN IF NOT EXISTS final_previous_state text;
ALTER TABLE operativo_privado.marc_onboard70_plan ENABLE ROW LEVEL SECURITY;
ALTER TABLE operativo_privado.marc_onboard70_assign ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON operativo_privado.marc_onboard70_plan,operativo_privado.marc_onboard70_assign FROM PUBLIC,anon,authenticated,service_role;
-- Acceso a expediente: reproduce la jerarquía de r69. Nunca devuelve respuestas de voz.
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard70_can_eval(cid uuid,uid uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard69_cases c JOIN public.perfiles a ON a.id=uid LEFT JOIN public.perfiles p ON p.id=c.subject WHERE c.id=cid AND a.activo AND (a.rol='administrador' OR (a.rol='supervisor' AND c.role='promotor' AND a.sucursal_id IS NOT NULL AND p.sucursal_id=a.sucursal_id AND p.activo AND p.rol='promotor')))
$$;
-- Respeta descansos consecutivos en la fecha de asignación y en el vencimiento.
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard70_deadline(cid uuid,scheduled date,days_limit integer) RETURNS date LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT operativo_privado.marc_onboard69_due(cid,operativo_privado.marc_onboard69_due(cid,scheduled)+days_limit)
$$;
-- Consulta TODAS las aprobaciones válidas del taller, incluso de ciclos históricos.
-- El motor nativo determina approved/approved_at; no se interpreta la calificación ni se recalcula.
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard70_status(aid uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SET search_path='' AS $$
DECLARE x operativo_privado.marc_onboard70_assign%ROWTYPE; c operativo_privado.marc_onboard69_cases%ROWTYPE; w public.marc_taller_140%ROWTYPE; p public.perfiles%ROWTYPE; due_on date; effective date; today date:=(now() AT TIME ZONE 'America/Merida')::date; approved_at timestamptz; approved_cycle uuid; last_cycle uuid; last_status jsonb; eligible boolean; available boolean; state text; approved boolean:=false;
BEGIN
 SELECT * INTO STRICT x FROM operativo_privado.marc_onboard70_assign WHERE id=aid;
 SELECT * INTO STRICT c FROM operativo_privado.marc_onboard69_cases WHERE id=x.case_id;
 SELECT * INTO w FROM public.marc_taller_140 WHERE id=x.workshop_id;
 SELECT * INTO p FROM public.perfiles WHERE id=c.subject;
 effective:=operativo_privado.marc_onboard69_due(c.id,x.scheduled);
 due_on:=operativo_privado.marc_onboard70_deadline(c.id,x.scheduled,x.days_limit);
 IF x.final_status IS NOT NULL THEN RETURN jsonb_build_object('state',x.final_status,'approved',x.final_status IN ('approved','approved_late'),'approved_at',x.final_approved_at,'cycle',x.final_cycle,'effective_on',effective,'due',x.final_due,'available',false); END IF;
 -- Se excluyen ciclos cancelados y se consulta el estado nativo actualizado (incluye rectificaciones).
 SELECT y.id, (s.st->>'approved_at')::timestamptz INTO approved_cycle,approved_at
 FROM public.marc_taller_cycle_140 y CROSS JOIN LATERAL (SELECT operativo_privado.taller_status_140(y.id) st) s
 WHERE y.user_id=c.subject AND y.workshop_id=x.workshop_id AND NOT operativo_privado.taller_cancelled_142(y.id) AND coalesce((s.st->>'approved')::boolean,false)
 ORDER BY (s.st->>'approved_at')::timestamptz NULLS LAST,y.cycle LIMIT 1;
 approved:=approved_cycle IS NOT NULL;
 SELECT y.id,operativo_privado.taller_status_140(y.id) INTO last_cycle,last_status FROM public.marc_taller_cycle_140 y WHERE y.user_id=c.subject AND y.workshop_id=x.workshop_id ORDER BY y.cycle DESC LIMIT 1;
 eligible:=coalesce(w.config->>'state'='publicado' AND operativo_privado.taller_eligible_140(w.config,c.subject),false);
 available:=eligible AND last_cycle IS NOT NULL AND NOT operativo_privado.taller_cancelled_142(last_cycle) AND EXISTS(SELECT 1 FROM public.marc_taller_cycle_140 z WHERE z.id=last_cycle AND z.available_at<=now());
 state:=CASE WHEN approved THEN CASE WHEN approved_at IS NOT NULL AND (approved_at AT TIME ZONE 'America/Merida')::date>due_on THEN 'approved_late' ELSE 'approved' END WHEN c.state<>'active' OR p.activo IS DISTINCT FROM true THEN 'cancelled' WHEN NOT eligible OR (last_cycle IS NOT NULL AND operativo_privado.taller_cancelled_142(last_cycle)) THEN 'unavailable' WHEN today<effective THEN CASE WHEN today<x.scheduled THEN 'scheduled' ELSE 'rest' END WHEN today>due_on THEN 'overdue' WHEN coalesce((last_status->>'open')::int,0)>0 THEN 'in_progress' WHEN coalesce((last_status->>'used')::int,0)>0 THEN 'not_approved' ELSE 'pending' END;
 RETURN jsonb_build_object('state',state,'approved',approved,'approved_at',approved_at,'cycle',coalesce(approved_cycle,last_cycle),'effective_on',effective,'due',due_on,'available',available,'native_state',w.config->>'state','native_eligible',eligible,'used',coalesce((last_status->>'used')::int,0),'historical',approved_at IS NOT NULL AND (approved_at AT TIME ZONE 'America/Merida')::date<x.scheduled);
END $$;
-- Invita solo cuando no existe ningún ciclo. Para un ciclo futuro vigente, permite el acceso anticipado de ese usuario sin cambiar el vencimiento ni las reglas del taller.
-- Un ciclo cancelado no se reactiva ni se sustituye automáticamente.
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard70_invite(aid uuid,actor uuid) RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE x operativo_privado.marc_onboard70_assign%ROWTYPE; c operativo_privado.marc_onboard69_cases%ROWTYPE; w public.marc_taller_140%ROWTYPE; cid uuid; existing public.marc_taller_cycle_140%ROWTYPE;
BEGIN
 SELECT * INTO STRICT x FROM operativo_privado.marc_onboard70_assign WHERE id=aid;
 SELECT * INTO STRICT c FROM operativo_privado.marc_onboard69_cases WHERE id=x.case_id;
 IF c.state<>'active' OR NOT EXISTS(SELECT 1 FROM public.perfiles p WHERE p.id=c.subject AND p.activo AND p.rol::text=c.role) THEN RETURN; END IF;
 SELECT * INTO w FROM public.marc_taller_140 WHERE id=x.workshop_id;
 IF w.id IS NULL OR w.config->>'state' IS DISTINCT FROM 'publicado' OR NOT coalesce(operativo_privado.taller_eligible_140(w.config,c.subject),false) THEN RETURN; END IF;
 IF coalesce((operativo_privado.marc_onboard70_status(aid)->>'approved')::boolean,false) THEN RETURN; END IF;
 SELECT * INTO existing FROM public.marc_taller_cycle_140 z WHERE z.workshop_id=x.workshop_id AND z.user_id=c.subject ORDER BY z.cycle DESC LIMIT 1 FOR UPDATE;
 IF existing.id IS NOT NULL THEN
  IF NOT operativo_privado.taller_cancelled_142(existing.id) AND existing.available_at>clock_timestamp() THEN
   UPDATE public.marc_taller_cycle_140 SET available_at=clock_timestamp() WHERE id=existing.id;
   INSERT INTO public.marc_taller_log_140(actor_id,action,target,detail) VALUES(actor,'invite',existing.id,jsonb_build_object('user',c.subject,'source','onboard70','assignment',aid,'early_access',true,'previous_available_at',existing.available_at));
   PERFORM operativo_privado.taller_notice_sync_140(c.subject);
  END IF;
  RETURN;
 END IF;
 INSERT INTO public.marc_taller_cycle_140(workshop_id,user_id,cycle,source,deadline) VALUES(w.id,c.subject,1,'invitacion',CASE WHEN coalesce((w.config->>'deadline_days')::int,0)>0 THEN clock_timestamp()+make_interval(days=>(w.config->>'deadline_days')::int) END) ON CONFLICT(workshop_id,user_id,cycle) DO NOTHING RETURNING id INTO cid;
 IF cid IS NOT NULL THEN INSERT INTO public.marc_taller_log_140(actor_id,action,target,detail) VALUES(actor,'invite',cid,jsonb_build_object('user',c.subject,'source','onboard70','assignment',aid)); PERFORM operativo_privado.taller_notice_sync_140(c.subject); END IF;
END $$;
-- Agrega instantánea de las reglas del programa a un expediente; no duplica talleres.
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard70_apply(cid uuid,actor uuid) RETURNS integer LANGUAGE plpgsql SET search_path='' AS $$
DECLARE c operativo_privado.marc_onboard69_cases%ROWTYPE; x record; n integer:=0; aid uuid;
BEGIN
 SELECT * INTO STRICT c FROM operativo_privado.marc_onboard69_cases WHERE id=cid FOR UPDATE;
 IF c.state<>'active' THEN RAISE EXCEPTION 'El expediente no está activo'; END IF;
 FOR x IN SELECT pl.*,w.config->>'name' AS title FROM operativo_privado.marc_onboard70_plan pl JOIN public.marc_taller_140 w ON w.id=pl.workshop_id WHERE pl.role=c.role AND pl.enabled AND w.config->>'state'='publicado' ORDER BY pl.day_no,pl.id LOOP
  IF c.start_on+x.day_no-1>c.end_on THEN CONTINUE; END IF;
  aid:=NULL;
  INSERT INTO operativo_privado.marc_onboard70_assign(case_id,plan_id,workshop_id,title,day_no,scheduled,days_limit,mandatory,created_by) VALUES(c.id,x.id,x.workshop_id,coalesce(x.title,'Taller'),x.day_no,c.start_on+x.day_no-1,x.days_limit,x.mandatory,actor) ON CONFLICT(case_id,workshop_id) DO NOTHING RETURNING id INTO aid;
  IF aid IS NOT NULL THEN PERFORM operativo_privado.marc_onboard70_invite(aid,actor); n:=n+1; END IF;
 END LOOP;
 RETURN n;
END $$;
-- Nuevo expediente: programa vigente. Los expedientes antiguos solo reciben el programa mediante acción expresa.
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard70_new_case() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN PERFORM pg_catalog.pg_advisory_xact_lock(12004,124); PERFORM operativo_privado.marc_onboard70_apply(NEW.id,NEW.created_by); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS marc_onboard70_new_case ON operativo_privado.marc_onboard69_cases;
CREATE TRIGGER marc_onboard70_new_case AFTER INSERT ON operativo_privado.marc_onboard69_cases FOR EACH ROW EXECUTE FUNCTION operativo_privado.marc_onboard70_new_case();
-- Cierre: congela el estado a la fecha real de cierre; no cancela ni altera el taller nativo.
CREATE OR REPLACE FUNCTION operativo_privado.marc_onboard70_close() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE x record; s jsonb;
BEGIN
 IF OLD.state='active' AND NEW.state<>'active' THEN
  FOR x IN SELECT id FROM operativo_privado.marc_onboard70_assign WHERE case_id=OLD.id AND final_status IS NULL LOOP
   s:=operativo_privado.marc_onboard70_status(x.id);
   UPDATE operativo_privado.marc_onboard70_assign SET final_status=CASE WHEN coalesce((s->>'approved')::boolean,false) THEN s->>'state' ELSE 'cancelled' END,final_previous_state=s->>'state',final_approved_at=(s->>'approved_at')::timestamptz,final_cycle=(s->>'cycle')::uuid,final_due=(s->>'due')::date WHERE id=x.id;
  END LOOP;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS marc_onboard70_close ON operativo_privado.marc_onboard69_cases;
CREATE TRIGGER marc_onboard70_close BEFORE UPDATE OF state ON operativo_privado.marc_onboard69_cases FOR EACH ROW EXECUTE FUNCTION operativo_privado.marc_onboard70_close();
CREATE OR REPLACE FUNCTION public.marc_onboard70(p_action text,p_data jsonb DEFAULT '{}'::jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.perfiles%ROWTYPE; c operativo_privado.marc_onboard69_cases%ROWTYPE; w public.marc_taller_140%ROWTYPE; p public.perfiles%ROWTYPE; r operativo_privado.marc_onboard70_plan%ROWTYPE; x operativo_privado.marc_onboard70_assign%ROWTYPE; admin boolean; can_eval boolean; rolekey text; dn integer; lim integer; scheduled date; aid uuid; n integer; today date:=(now() AT TIME ZONE 'America/Merida')::date;
BEGIN
 SELECT * INTO a FROM public.perfiles WHERE id=auth.uid();
 IF a.id IS NULL OR a.activo IS DISTINCT FROM true OR a.rol::text NOT IN ('administrador','supervisor','promotor') OR operativo_privado.marc_session_valid_126() IS DISTINCT FROM true THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 admin:=a.rol='administrador';
 IF p_action='catalog' THEN
  IF NOT admin THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
  RETURN jsonb_build_object('workshops',(SELECT coalesce(jsonb_agg(jsonb_build_object('id',w0.id,'name',w0.config->>'name','roles',w0.config->'roles','branches',w0.config->'branches','activation',w0.config->>'activation') ORDER BY w0.config->>'name'),'[]') FROM public.marc_taller_140 w0 WHERE w0.config->>'state'='publicado'),'plans',(SELECT coalesce(jsonb_agg(to_jsonb(pl)||jsonb_build_object('title',w0.config->>'name','workshop_state',w0.config->>'state') ORDER BY pl.role,pl.day_no),'[]') FROM operativo_privado.marc_onboard70_plan pl LEFT JOIN public.marc_taller_140 w0 ON w0.id=pl.workshop_id));
 END IF;
 IF p_action IN ('plan_save','plan_disable') THEN
  IF NOT admin THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(12004,124); PERFORM operativo_privado.marc_write_allowed_124();
  IF p_action='plan_disable' THEN UPDATE operativo_privado.marc_onboard70_plan SET enabled=false,updated_at=now() WHERE id=(p_data->>'id')::uuid AND enabled; IF NOT FOUND THEN RAISE EXCEPTION 'Regla no disponible'; END IF; RETURN jsonb_build_object('ok',true); END IF;
  rolekey:=p_data->>'role'; dn:=(p_data->>'day')::int; lim:=(p_data->>'days_limit')::int;
  SELECT * INTO w FROM public.marc_taller_140 WHERE id=(p_data->>'workshop')::uuid;
  IF rolekey IS NULL OR rolekey NOT IN ('promotor','supervisor') OR dn IS NULL OR lim IS NULL OR dn NOT BETWEEN 1 AND 364 OR lim NOT BETWEEN 1 AND 364 OR dn+lim>365 OR jsonb_typeof(p_data->'mandatory') IS DISTINCT FROM 'boolean' OR w.id IS NULL OR w.config->>'state' IS DISTINCT FROM 'publicado' OR NOT coalesce(w.config->'roles' @> jsonb_build_array(rolekey),false) THEN RAISE EXCEPTION 'Regla inválida: taller publicado y compatible con el rol, días y plazo válidos'; END IF;
  IF p_data->>'id' IS NULL THEN INSERT INTO operativo_privado.marc_onboard70_plan(role,workshop_id,day_no,days_limit,mandatory,created_by) VALUES(rolekey,w.id,dn,lim,(p_data->>'mandatory')::boolean,a.id) RETURNING * INTO r;
  ELSE UPDATE operativo_privado.marc_onboard70_plan SET role=rolekey,workshop_id=w.id,day_no=dn,days_limit=lim,mandatory=(p_data->>'mandatory')::boolean,updated_at=now() WHERE id=(p_data->>'id')::uuid AND enabled RETURNING * INTO r; IF r.id IS NULL THEN RAISE EXCEPTION 'Regla no disponible'; END IF; END IF;
  RETURN jsonb_build_object('ok',true,'id',r.id);
 END IF;
 SELECT * INTO c FROM operativo_privado.marc_onboard69_cases WHERE id=(p_data->>'case')::uuid;
 IF c.id IS NULL THEN RAISE EXCEPTION 'Expediente no disponible'; END IF;
 can_eval:=operativo_privado.marc_onboard70_can_eval(c.id,a.id);
 IF NOT (can_eval OR a.id=c.subject) THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 IF p_action='detail' THEN RETURN jsonb_build_object('assignments',(SELECT coalesce(jsonb_agg(to_jsonb(y)||st.v||jsonb_build_object('certificates',CASE WHEN admin OR a.id=c.subject THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('title',aw.title,'issued_at',aw.issued_at) ORDER BY aw.issued_at),'[]') FROM public.marc_taller_award_140 aw WHERE aw.cycle_id=(st.v->>'cycle')::uuid AND aw.kind='certificado' AND coalesce((st.v->>'approved')::boolean,false) AND NOT operativo_privado.taller_revoked_142(aw.id)) ELSE '[]'::jsonb END) ORDER BY y.scheduled,y.title),'[]') FROM operativo_privado.marc_onboard70_assign y CROSS JOIN LATERAL (SELECT operativo_privado.marc_onboard70_status(y.id) v) st WHERE y.case_id=c.id),'workshops',CASE WHEN can_eval AND c.state='active' THEN (SELECT coalesce(jsonb_agg(jsonb_build_object('id',w0.id,'name',w0.config->>'name') ORDER BY w0.config->>'name'),'[]') FROM public.marc_taller_140 w0 WHERE w0.config->>'state'='publicado' AND operativo_privado.taller_eligible_140(w0.config,c.subject) AND NOT EXISTS(SELECT 1 FROM operativo_privado.marc_onboard70_assign y WHERE y.case_id=c.id AND y.workshop_id=w0.id)) ELSE '[]'::jsonb END,'today',today); END IF;
 IF NOT can_eval THEN RAISE EXCEPTION 'Acceso no autorizado' USING ERRCODE='42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(12004,124); PERFORM operativo_privado.marc_write_allowed_124();
 SELECT * INTO STRICT c FROM operativo_privado.marc_onboard69_cases WHERE id=c.id FOR UPDATE;
 SELECT * INTO p FROM public.perfiles WHERE id=c.subject;
 IF NOT operativo_privado.marc_onboard70_can_eval(c.id,a.id) OR c.state<>'active' OR p.activo IS DISTINCT FROM true OR p.rol::text IS DISTINCT FROM c.role THEN RAISE EXCEPTION 'Expediente no activo o no autorizado'; END IF;
 IF p_action='apply' THEN IF NOT admin THEN RAISE EXCEPTION 'Solo coordinación aplica el programa global'; END IF; n:=operativo_privado.marc_onboard70_apply(c.id,a.id); RETURN jsonb_build_object('added',n);
 ELSIF p_action='extra' THEN
  scheduled:=(p_data->>'date')::date; lim:=(p_data->>'days_limit')::int; dn:=scheduled-c.start_on+1;
  SELECT * INTO w FROM public.marc_taller_140 WHERE id=(p_data->>'workshop')::uuid;
  IF scheduled IS NULL OR scheduled<greatest(today,c.start_on) OR scheduled>c.end_on OR lim IS NULL OR lim NOT BETWEEN 1 AND 364 OR dn+lim>365 OR jsonb_typeof(p_data->'mandatory') IS DISTINCT FROM 'boolean' OR w.id IS NULL OR w.config->>'state' IS DISTINCT FROM 'publicado' OR NOT coalesce(operativo_privado.taller_eligible_140(w.config,c.subject),false) THEN RAISE EXCEPTION 'Asignación inválida o taller no elegible'; END IF;
  INSERT INTO operativo_privado.marc_onboard70_assign(case_id,workshop_id,title,day_no,scheduled,days_limit,mandatory,created_by,extra) VALUES(c.id,w.id,coalesce(w.config->>'name','Taller'),dn,scheduled,lim,(p_data->>'mandatory')::boolean,a.id,true) RETURNING id INTO aid;
  PERFORM operativo_privado.marc_onboard70_invite(aid,a.id); RETURN jsonb_build_object('id',aid);
 ELSIF p_action='retry_invite' THEN
  SELECT * INTO x FROM operativo_privado.marc_onboard70_assign WHERE id=(p_data->>'assignment')::uuid AND case_id=c.id;
  IF x.id IS NULL THEN RAISE EXCEPTION 'Taller no disponible en el expediente'; END IF;
  PERFORM operativo_privado.marc_onboard70_invite(x.id,a.id); RETURN operativo_privado.marc_onboard70_status(x.id);
 END IF;
 RAISE EXCEPTION 'Acción no reconocida';
END $$;
-- Las funciones auxiliares nunca quedan expuestas a los clientes.
REVOKE ALL ON FUNCTION operativo_privado.marc_onboard70_can_eval(uuid,uuid),operativo_privado.marc_onboard70_deadline(uuid,date,integer),operativo_privado.marc_onboard70_status(uuid),operativo_privado.marc_onboard70_invite(uuid,uuid),operativo_privado.marc_onboard70_apply(uuid,uuid),operativo_privado.marc_onboard70_new_case(),operativo_privado.marc_onboard70_close() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.marc_onboard70(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.marc_onboard70(text,jsonb) TO authenticated;
COMMIT;
