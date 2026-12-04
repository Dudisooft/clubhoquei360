create function app_private.stats_workspace_role(p_club uuid,p_home uuid,p_away uuid)
 returns text language sql stable security definer set search_path='' as $$
 select case when selected is not null then case when selected=any(roles) then selected end
  when cardinality(roles)=1 then roles[1] end
 from (select app_private.callup_selected_role(p_club) selected,array(
  select distinct candidate.role
  from (select id from public.teams where club_id=p_club and id=any(array[p_home,p_away])) team
  cross join lateral unnest(app_private.callup_workspace_roles(p_club,team.id)) candidate(role)
 ) roles) scope
$$;
revoke all on function app_private.stats_workspace_role(uuid,uuid,uuid) from public,anon,authenticated,service_role;

create or replace function app_private.stats_club_manager_before_modes(p_match uuid)
 returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
  select from public.stats_matches s where s.match_id=p_match and (
   app_private.is_platform_superadmin() or
   case app_private.stats_workspace_role(s.club_id,s.home_team_id,s.away_team_id)
    when 'admin' then app_private.has_club_role(s.club_id,array['admin'])
    when 'general_coordinator' then app_private.has_club_role(s.club_id,array['general_coordinator'])
    when 'section_coordinator' then app_private.has_team_role(s.home_team_id,array['section_coordinator'])
     or app_private.has_team_role(s.away_team_id,array['section_coordinator'])
    else false
   end
  )
 )
$$;

create or replace function app_private.stats_can_read_before_modes(p_match uuid)
 returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (
  app_private.stats_club_manager(p_match)
  or exists(select from public.stats_matches s where s.match_id=p_match
   and app_private.stats_workspace_role(s.club_id,s.home_team_id,s.away_team_id)='coach'
   and (app_private.has_team_role(s.home_team_id,array['coach']) or app_private.has_team_role(s.away_team_id,array['coach'])))
  or exists(select from public.stats_assignments a where a.match_id=p_match and a.user_id=auth.uid()
   and a.revoked_at is null and a.expires_at>now())
 )
$$;

do $$
declare routine regprocedure:='app_private.stats_register_match(uuid,uuid)'::regprocedure;
 definition text:=pg_get_functiondef(routine);
begin
 if strpos(definition,'app_private.has_club_role(t.club_id,')=0
 then raise exception 'Unexpected statistics registration authorization';end if;
 definition:=replace(definition,'app_private.has_club_role(t.club_id,array[''admin'',''general_coordinator''])',
  '(app_private.callup_effective_role(t.club_id,t.id) in (''admin'',''general_coordinator'') and app_private.has_club_role(t.club_id,array[''admin'',''general_coordinator'']))');
 definition:=replace(definition,'app_private.has_team_role(t.id,array[''section_coordinator''])',
  '(app_private.callup_effective_role(t.club_id,t.id)=''section_coordinator'' and app_private.has_team_role(t.id,array[''section_coordinator'']))');
 -- SQL NULL represents an unresolved role, and must deny the PL/pgSQL branch.
 definition:=replace(definition,'or not (app_private.is_platform_superadmin()', 'or not coalesce((app_private.is_platform_superadmin()');
 definition:=replace(definition,'then raise exception ''Verified club management required''',
  ',false) then raise exception ''Verified club management required''');
 execute definition;
end $$;
