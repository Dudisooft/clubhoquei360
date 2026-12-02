create function public.workspace_scoped_roles(p_club uuid,p_team uuid default null,p_selected text default null)
 returns text[] language plpgsql stable security definer set search_path='' as $$
declare assigned text[];
begin
 if auth.uid() is null or not exists(select from public.clubs where id=p_club) or
  (p_team is not null and not exists(select from public.teams where id=p_team and club_id=p_club))
 then raise exception 'Àmbit de treball no autoritzat' using errcode='42501';end if;
 select coalesce(array_agg(role order by role),'{}'::text[]) into assigned from (
  select m.role::text role from public.club_memberships m
  where m.user_id=auth.uid() and m.club_id=p_club and m.role in ('admin','general_coordinator','section_coordinator','coach','delegate')
   and (m.team_id is null or exists(select from public.teams t where t.id=m.team_id and t.club_id=p_club
    and (p_team is null or t.id=p_team)))
  union
  select 'platform_superadmin' where app_private.is_platform_superadmin()
 ) roles;
 if p_selected is not null and not(p_selected=any(assigned)) then
  raise exception 'El rol no està assignat en aquest àmbit' using errcode='42501';end if;
 return assigned;
end $$;
revoke all on function public.workspace_scoped_roles(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.workspace_scoped_roles(uuid,uuid,text) to authenticated;
