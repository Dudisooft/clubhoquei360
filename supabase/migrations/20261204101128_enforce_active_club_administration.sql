create or replace function app_private.callup_is_club_admin(p_club uuid)
 returns boolean language sql stable set search_path='' as $$
 select coalesce(app_private.callup_effective_role(p_club,null)='admin',false)
$$;

-- These RPCs predate the shared administration check. Preserve their existing
-- actions and platform authorization while binding club access to the session.
do $$
declare routine record; definition text; updated text; scope text;
begin
 for routine in
  select p.oid,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname in ('club_access_directory','manage_club_invitation_drafts',
   'manage_lab_invitation','lab_invitation_history')
 loop
  definition:=pg_get_functiondef(routine.oid);
  scope:=case when routine.proname='manage_lab_invitation' then 'invitation.club_id' else 'p_club' end;
  updated:=regexp_replace(definition,
   $pattern$exists\s*\(\s*select\s+from\s+app_private\.effective_club_memberships(?:\s+m)?\s+where\s+[^()]*\([^()]*\)[^()]*role='admin'\s*\)$pattern$,
   'app_private.callup_is_club_admin('||scope||')');
  if updated=definition then raise exception 'Unexpected club authorization in %',routine.proname;end if;
  execute updated;
 end loop;
end $$;
