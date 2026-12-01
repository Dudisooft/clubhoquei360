create function public.club_access_directory(p_club uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not (
  app_private.is_platform_superadmin() or exists(
   select from public.club_memberships m where m.user_id=auth.uid() and m.club_id=p_club and m.team_id is null and m.role='admin'
  )
 ) then raise exception 'Administració del club no autoritzada' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('account',m.user_id,'role',m.role,'team',t.name)
  order by m.user_id,m.role,t.name),'[]') into result
 from public.club_memberships m left join public.teams t on t.id=m.team_id and t.club_id=m.club_id
 where m.club_id=p_club and (m.team_id is null or t.id is not null);
 return result;
end $$;
revoke all on function public.club_access_directory(uuid) from public,anon,authenticated,service_role;
grant execute on function public.club_access_directory(uuid) to authenticated;
