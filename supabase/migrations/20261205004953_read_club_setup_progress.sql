create function app_private.read_club_setup_progress(p_club uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not (
  coalesce(app_private.callup_is_club_admin(p_club),false)
  or coalesce(app_private.is_platform_superadmin(),false)
 ) or not exists(select 1 from public.clubs where id=p_club) then
  raise exception 'Configuració del club no autoritzada' using errcode='42501';
 end if;
 return (select jsonb_build_object(
  'venues',(select count(*) from app_private.club_venues v where v.club_id=p_club),
  'staff_assignments',(select count(*) from app_private.sport_staff_assignments a
   where a.club_id=p_club and a.ended_at is null),
  'access_assignments',(select count(*) from app_private.effective_club_memberships m where m.club_id=p_club),
  'catalogue_fixtures',count(f.id),
  'verified_reports',count(f.id) filter(where f.raw_data->>'report_status'='verified')
 )
 from public.federation_matches f
 join public.federation_groups g on g.id=f.group_id
 join public.federation_competitions c on c.id=g.competition_id
 where c.club_id=p_club);
end $$;

create function public.read_club_setup_progress(p_club uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select app_private.read_club_setup_progress(p_club)
$$;

revoke all on function app_private.read_club_setup_progress(uuid),public.read_club_setup_progress(uuid)
 from public,anon,authenticated,service_role;
grant execute on function app_private.read_club_setup_progress(uuid),public.read_club_setup_progress(uuid)
 to authenticated;
