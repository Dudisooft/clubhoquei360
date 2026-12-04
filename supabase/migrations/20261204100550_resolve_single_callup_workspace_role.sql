create function app_private.callup_workspace_roles(p_club uuid,p_team uuid)
 returns text[] language sql stable security definer set search_path='' as $$
 select array(select role from (
  select m.role::text role from app_private.effective_club_memberships m
  where m.user_id=auth.uid() and m.club_id=p_club and (m.team_id is null or p_team is null or m.team_id=p_team)
   and m.role in ('admin','general_coordinator','section_coordinator','coach','delegate')
  union
  select 'section_coordinator' where exists(
   select from app_private.callup_section_categories a join public.teams t
    on t.club_id=a.club_id and t.season_id=a.season_id and lower(btrim(t.category))=a.category
   where a.user_id=auth.uid() and a.club_id=p_club and (p_team is null or t.id=p_team)
    and exists(select from app_private.effective_club_memberships m where m.user_id=a.user_id and m.club_id=a.club_id)
  )
  union
  select 'platform_superadmin' where app_private.is_platform_superadmin()
 ) roles
 where p_team is null or exists(select from public.teams where id=p_team and club_id=p_club)
 order by role)
$$;
revoke all on function app_private.callup_workspace_roles(uuid,uuid) from public,anon,authenticated,service_role;

create function app_private.callup_effective_role(p_club uuid,p_team uuid)
 returns text language sql stable security definer set search_path='' as $$
 select case when selected is not null then case when selected=any(roles) then selected end
  when cardinality(roles)=1 then roles[1] end
 from (select app_private.callup_selected_role(p_club) selected,app_private.callup_workspace_roles(p_club,p_team) roles) scope
$$;
revoke all on function app_private.callup_effective_role(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function app_private.callup_effective_role(uuid,uuid) to authenticated;

create or replace function public.workspace_scoped_roles(p_club uuid,p_team uuid default null,p_selected text default null)
 returns text[] language plpgsql stable security definer set search_path='' as $$
declare assigned text[];
begin
 if auth.uid() is null or not exists(select from public.clubs where id=p_club) or
  (p_team is not null and not exists(select from public.teams where id=p_team and club_id=p_club))
 then raise exception 'Àmbit de treball no autoritzat' using errcode='42501';end if;
 assigned:=app_private.callup_workspace_roles(p_club,p_team);
 if p_selected is not null and not(p_selected=any(assigned)) then
  raise exception 'El rol no està assignat en aquest àmbit' using errcode='42501';
 end if;
 return assigned;
end $$;

create or replace function app_private.callup_team_role(p_club uuid,p_team uuid,p_role text)
 returns boolean language sql stable set search_path='' as $$
 select coalesce(app_private.callup_effective_role(p_club,p_team)=p_role,false) and exists (
  select from app_private.effective_club_memberships m
  where m.user_id=auth.uid() and m.club_id=p_club and m.team_id=p_team and m.role::text=p_role
 )
$$;
create or replace function app_private.callup_can_edit(p_club uuid,p_team uuid)
 returns boolean language sql stable set search_path='' as $$
 select p_team is not null and coalesce(app_private.callup_effective_role(p_club,p_team) in ('general_coordinator','section_coordinator'),false)
$$;
create or replace function app_private.callup_can_publish_as_active(p_club uuid,p_team uuid)
 returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(app_private.callup_effective_role(p_club,p_team)='general_coordinator',false)
$$;
