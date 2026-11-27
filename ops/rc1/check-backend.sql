BEGIN READ ONLY;
SELECT current_database(), current_user, current_setting('server_version');
SELECT has_schema_privilege('authenticated','app_private','USAGE') AS auth_private_usage,
       has_schema_privilege('anon','app_private','USAGE') AS anon_private_usage;
SELECT count(*) AS authenticator_pre_request_overrides
FROM pg_db_role_setting s JOIN pg_roles r ON r.oid=s.setrole
WHERE r.rolname='authenticator' AND EXISTS (
 SELECT FROM unnest(s.setconfig) AS settings(setting) WHERE setting LIKE 'pgrst.db_pre_request=%'
);
SELECT count(*) FILTER(WHERE has_table_privilege('anon',c.oid,'TRUNCATE')) AS anon_truncate,
       count(*) FILTER(WHERE has_table_privilege('authenticated',c.oid,'TRUNCATE')) AS authenticated_truncate,
       count(*) FILTER(WHERE NOT c.relrowsecurity AND
         (has_table_privilege('anon',c.oid,'SELECT') OR has_table_privilege('authenticated',c.oid,'SELECT'))) AS readable_without_rls
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind IN ('r','p');
SELECT to_regprocedure('public.match_mode_access(uuid,uuid)') IS NOT NULL AS modes,
       to_regclass('app_private.match_preparation_drafts') IS NOT NULL AS match_drafts,
       to_regprocedure('public.match_whatsapp_teams(uuid)') IS NOT NULL AS whatsapp;
ROLLBACK;
