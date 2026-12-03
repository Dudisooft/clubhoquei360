create function app_private.callup_selected_role(p_club uuid)
 returns text language sql stable security definer set search_path='' as $$
 select role from app_private.callup_publication_roles
 where user_id=auth.uid() and session_id=app_private.callup_publication_session() and club_id=p_club
$$;
revoke all on function app_private.callup_selected_role(uuid) from public,anon,authenticated,service_role;
grant execute on function app_private.callup_selected_role(uuid) to authenticated;

create or replace function app_private.callup_team_role(p_club uuid,p_team uuid,p_role text)
 returns boolean language sql stable set search_path='' as $$
 select coalesce(app_private.callup_selected_role(p_club)=p_role,true) and exists (
  select from app_private.effective_club_memberships m
  where m.user_id=auth.uid() and m.club_id=p_club and m.team_id=p_team and m.role::text=p_role
 )
$$;

create or replace function app_private.callup_can_edit(p_club uuid,p_team uuid)
 returns boolean language sql stable set search_path='' as $$
 select auth.uid() is not null and (
  (coalesce(app_private.callup_selected_role(p_club)='general_coordinator',true)
   and app_private.callup_can_publish(p_club))
  or app_private.callup_team_role(p_club,p_team,'section_coordinator')
  or (coalesce(app_private.callup_selected_role(p_club)='section_coordinator',true) and exists (
   select from public.teams t join app_private.callup_section_categories a
    on a.club_id=t.club_id and a.season_id=t.season_id and a.category=lower(btrim(t.category))
   where t.id=p_team and t.club_id=p_club and a.user_id=auth.uid()
    and exists(select from app_private.effective_club_memberships m where m.user_id=a.user_id and m.club_id=a.club_id)
  ))
 )
$$;
