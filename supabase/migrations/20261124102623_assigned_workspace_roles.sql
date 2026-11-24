create function public.workspace_roles(p_selected text default null)
returns text[] language plpgsql stable security definer set search_path='' as $$
declare assigned text[];
begin
 if auth.uid() is null then raise exception 'Cal iniciar sessió.' using errcode='42501'; end if;
 select coalesce(array_agg(role order by role), '{}'::text[]) into assigned from (
   select m.role::text as role from public.club_memberships m
   where m.user_id=auth.uid() and m.role in ('admin','general_coordinator','section_coordinator','coach','delegate')
   union
   select 'platform_superadmin' where app_private.is_platform_superadmin()
 ) roles;
 if p_selected is not null and not (p_selected=any(assigned)) then
   raise exception 'El rol no està assignat al compte.' using errcode='42501';
 end if;
 return assigned;
end $$;
revoke all on function public.workspace_roles(text) from public,anon;
grant execute on function public.workspace_roles(text) to authenticated;
