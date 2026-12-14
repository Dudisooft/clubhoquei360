-- Only for a pilot where the preflight confirmed both functions were absent.
-- Restrict rollback to these signatures. A new dependency aborts the transaction.
begin;
set local lock_timeout = '5s';
drop function public.read_callup_week_draft_export(date,uuid) restrict;
drop function app_private.read_callup_week_draft_export(date,uuid) restrict;
commit;
