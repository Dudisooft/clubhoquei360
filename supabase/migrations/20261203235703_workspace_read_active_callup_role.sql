-- Authenticated users can recover only their own session's selection.
create function public.read_active_callup_role(p_club uuid)
 returns text language sql stable security invoker set search_path='' as $$
 select app_private.callup_selected_role(p_club)
$$;
revoke all on function public.read_active_callup_role(uuid) from public,anon,authenticated,service_role;
grant execute on function public.read_active_callup_role(uuid) to authenticated;
