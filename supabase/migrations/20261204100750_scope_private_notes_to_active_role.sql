create or replace function app_private.can_access_player_sports_notes(p_club uuid,p_team uuid,p_player uuid)
returns boolean language sql stable set search_path='' as $$
 select auth.uid() is not null and exists (
  select from public.teams t
  join public.federation_team_entries e on e.club_team_id=t.id
  join public.federation_competitions c on c.id=e.competition_id and c.club_id=t.club_id and c.season_id=t.season_id
  join public.federation_team_roster r on r.entry_id=e.id and r.player_id=p_player and r.role='player'
  where t.id=p_team and t.club_id=p_club and r.raw_data->>'active_in_latest_roster' is distinct from 'false'
  and case app_private.callup_effective_role(p_club,p_team)
   when 'general_coordinator' then app_private.callup_can_publish(p_club)
   when 'coach' then app_private.callup_team_role(p_club,p_team,'coach')
   when 'section_coordinator' then app_private.callup_team_role(p_club,p_team,'section_coordinator') or exists (
    select from app_private.callup_section_categories a
    join app_private.effective_club_memberships m on m.user_id=a.user_id and m.club_id=a.club_id
    where a.user_id=auth.uid() and a.club_id=p_club and a.season_id=t.season_id
     and a.category=lower(btrim(t.category)) and m.role='section_coordinator'
   )
   else false end
 )
$$;
