create function public.may_export_weekly_callup(p_club uuid,p_season uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select auth.uid() is not null
  and exists(select from public.seasons s where s.club_id=p_club and s.id=p_season)
  and app_private.callup_effective_role(p_club,null) is not distinct from 'general_coordinator'
$$;
revoke all on function public.may_export_weekly_callup(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.may_export_weekly_callup(uuid,uuid) to authenticated;
