-- Ejecutar después de la migración. Solo consultas, no modifica datos.
SELECT to_regprocedure('public.marc_onboard69(text,jsonb)') AS rpc,
       has_function_privilege('authenticated','public.marc_onboard69(text,jsonb)','EXECUTE') AS authenticated_rpc,
       has_function_privilege('anon','public.marc_onboard69(text,jsonb)','EXECUTE') AS anon_rpc;
SELECT c.relname AS tabla,c.relrowsecurity AS rls,
       has_table_privilege('authenticated',c.oid,'SELECT') AS lectura_directa_auth,
       has_table_privilege('anon',c.oid,'SELECT') AS lectura_directa_anon,
       has_table_privilege('authenticated',c.oid,'UPDATE') AS escritura_directa_auth
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='operativo_privado' AND c.relname IN ('marc_onboard69_config','marc_onboard69_cases','marc_onboard69_tasks','marc_onboard69_rest','marc_onboard69_ref') ORDER BY c.relname;
SELECT k AS cuestionario,jsonb_array_length(v) AS preguntas FROM operativo_privado.marc_onboard69_config CROSS JOIN LATERAL jsonb_each(forms) AS f(k,v) ORDER BY k;
SELECT settings AS configuracion, (SELECT count(*) FROM operativo_privado.marc_onboard69_cases) AS expedientes FROM operativo_privado.marc_onboard69_config;
