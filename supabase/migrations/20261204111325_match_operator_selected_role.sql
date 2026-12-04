create function app_private.pilot_derived_operator_selected(p_match uuid,p_user uuid,p_membership uuid)
 returns boolean language sql stable security definer set search_path='' as $$
 select p_membership is null or (p_user=auth.uid() and exists(
  select from public.stats_matches s join app_private.effective_club_memberships m on m.club_id=s.club_id
  where s.match_id=p_match and m.id=p_membership and m.user_id=p_user
   and app_private.stats_workspace_role(s.club_id,s.home_team_id,s.away_team_id)='general_coordinator'
 ))
$$;
revoke all on function app_private.pilot_derived_operator_selected(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function app_private.pilot_derived_operator_selected(uuid,uuid,uuid) to authenticated;

create or replace view app_private.effective_pilot_members with (security_invoker=true) as
 select m.* from public.pilot_members m
 where m.historical_hold_at is null and
  app_private.pilot_operator_origin_valid(m.user_id,m.source_membership_id,m.source_match_id,m.source_platform)
  and app_private.pilot_derived_operator_selected(m.match_id,m.user_id,m.source_membership_id);
alter policy current_pilot_operator_origin on public.pilot_members
 using(historical_hold_at is null and
  app_private.pilot_operator_origin_valid(user_id,source_membership_id,source_match_id,source_platform)
  and app_private.pilot_derived_operator_selected(match_id,user_id,source_membership_id));

do $$
declare definition text:=pg_get_functiondef('app_private.mode_context(uuid,uuid)'::regprocedure);
 marker constant text:='principal:=app_private.is_platform_superadmin() or exists';
 readable_marker constant text:='readable:=principal or exists';
begin
 if strpos(definition,marker)=0 or strpos(definition,readable_marker)=0
 then raise exception 'Unexpected match role checks';end if;
 definition:=replace(definition,'age text; principal boolean','age text; workspace_role text; principal boolean');
 definition:=replace(definition,marker,$role$
 workspace_role:=app_private.stats_workspace_role(cid,tids[1],tids[2]);
 principal:=app_private.is_platform_superadmin() or coalesce(workspace_role='general_coordinator',false) and exists
 $role$);
 definition:=replace(definition,readable_marker,'readable:=principal or workspace_role is not null and exists');
 execute definition;
end $$;
