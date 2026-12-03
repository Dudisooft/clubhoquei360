create table app_private.callup_publication_roles (
 user_id uuid not null references auth.users(id) on delete cascade,
 session_id uuid not null,
 club_id uuid not null references public.clubs(id) on delete cascade,
 role text not null,
 primary key(user_id,session_id,club_id)
);
alter table app_private.callup_publication_roles enable row level security;
revoke all on app_private.callup_publication_roles from public,anon,authenticated,service_role;

create function app_private.callup_publication_session()
 returns uuid language sql stable set search_path='' as $$
 select (nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid
$$;
revoke all on function app_private.callup_publication_session() from public,anon,authenticated,service_role;

create function app_private.set_callup_publication_role(p_club uuid,p_team uuid,p_role text)
 returns text language plpgsql security definer set search_path='' as $$
declare session_key uuid:=app_private.callup_publication_session();
begin
 if auth.uid() is null or session_key is null
 then raise exception 'Cal una sessió autenticada per canviar el rol de publicació' using errcode='42501';end if;
 perform public.workspace_scoped_roles(p_club,p_team,p_role);
 if p_role is null then
  delete from app_private.callup_publication_roles
  where user_id=auth.uid() and session_id=session_key and club_id=p_club;
 else
  insert into app_private.callup_publication_roles(user_id,session_id,club_id,role)
  values(auth.uid(),session_key,p_club,p_role)
  on conflict(user_id,session_id,club_id) do update set role=excluded.role;
 end if;
 return p_role;
end $$;
create function public.set_callup_publication_role(p_club uuid,p_team uuid,p_role text)
 returns text language sql security invoker set search_path='' as $$
 select app_private.set_callup_publication_role(p_club,p_team,p_role)
$$;
revoke all on function app_private.set_callup_publication_role(uuid,uuid,text),
 public.set_callup_publication_role(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function app_private.set_callup_publication_role(uuid,uuid,text),
 public.set_callup_publication_role(uuid,uuid,text) to authenticated;

create function app_private.callup_can_publish_as_active(p_club uuid,p_team uuid)
 returns boolean language sql stable security definer set search_path='' as $$
 select app_private.callup_can_publish(p_club) and coalesce((
  select role='general_coordinator' from app_private.callup_publication_roles
  where user_id=auth.uid() and session_id=app_private.callup_publication_session() and club_id=p_club
 ),not exists(
  select from app_private.effective_club_memberships m
  where m.user_id=auth.uid() and m.club_id=p_club and m.role<>'general_coordinator'
   and (m.team_id is null or m.team_id=p_team)
 ) and not app_private.is_platform_superadmin() and not exists(
  select from app_private.callup_section_categories a join public.teams t
   on t.club_id=a.club_id and t.season_id=a.season_id and lower(btrim(t.category))=a.category
  where a.user_id=auth.uid() and t.id=p_team and t.club_id=p_club
 ))
$$;
revoke all on function app_private.callup_can_publish_as_active(uuid,uuid)
 from public,anon,authenticated,service_role;

-- Both public save overloads share this implementation. Keep other uses of the
-- club's general-coordinator permission independent of publication selection.
do $$
declare definition text; signature regprocedure; marker text; replacement text;
begin
 foreach signature in array array[
  'app_private.save_club_callup_with_staff(uuid,uuid,integer,uuid[],boolean,uuid[],jsonb)'::regprocedure,
  'app_private.read_club_callups(uuid,uuid)'::regprocedure
 ] loop
  definition:=pg_get_functiondef(signature);
  marker:='app_private.callup_can_publish(f.club_id)';
  replacement:='app_private.callup_can_publish_as_active(f.club_id,f.team_id)';
  if strpos(definition,marker)=0 then raise exception 'Unexpected publication guard in %',signature;end if;
  execute replace(definition,marker,replacement);
 end loop;
end $$;
