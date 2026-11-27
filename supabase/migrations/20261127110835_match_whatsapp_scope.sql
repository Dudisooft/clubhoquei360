create function public.match_whatsapp_teams(p_fixture uuid)
returns table (id uuid, club_id uuid, name text, category text)
language sql stable security definer set search_path='' as $$
 select distinct t.id,t.club_id,t.name,t.category
 from public.federation_matches f
 join public.federation_groups g on g.id=f.group_id
 join public.federation_competitions c on c.id=g.competition_id
 join public.federation_match_teams link on link.match_id=f.id
 join public.federation_team_entries e on e.id=link.entry_id and e.competition_id=c.id
 join public.teams t on t.id=e.club_team_id and t.club_id=c.club_id and t.season_id=c.season_id
 where f.id=p_fixture and auth.uid() is not null and (
  app_private.is_platform_superadmin() or app_private.callup_is_club_admin(t.club_id)
  or app_private.callup_can_edit(t.club_id,t.id)
  or app_private.callup_team_role(t.club_id,t.id,'coach')
  or app_private.callup_team_role(t.club_id,t.id,'delegate')
 )
 order by t.name,t.id
$$;
revoke all on function public.match_whatsapp_teams(uuid) from public,anon;
grant execute on function public.match_whatsapp_teams(uuid) to authenticated;
