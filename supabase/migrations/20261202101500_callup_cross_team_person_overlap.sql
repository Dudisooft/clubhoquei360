-- Preserve the published roster IDs while recognizing the same verified person
-- on separate team rosters within the same club and season.
create or replace function app_private.callup_overlaps(p_fixture uuid,p_club uuid,p_starts timestamptz,p_players uuid[])
returns uuid[] language sql stable set search_path='' as $$
 select coalesce(array_agg(distinct u.player_id),'{}'::uuid[])
 from app_private.club_callups c
 join app_private.callup_fixtures f on f.team_id=c.team_id and c.fixture_id in (f.fixture_id,f.base_match_id)
 cross join unnest(p_players) u(player_id)
 left join app_private.callup_roster candidate on candidate.id=u.player_id
 left join public.teams candidate_team on candidate_team.id=candidate.team_id
 where c.published and f.club_id=p_club and f.fixture_id<>p_fixture
 and p_starts<f.starts_at+interval '90 minutes' and f.starts_at<p_starts+interval '90 minutes'
 and (
  c.players @> jsonb_build_array(jsonb_build_object('id',u.player_id))
  or (
   candidate.catalogue_player_id is not null and candidate_team.club_id=p_club and candidate_team.season_id=f.season_id
   and exists (
    select from app_private.callup_roster other
    join public.teams other_team on other_team.id=other.team_id
    where other.catalogue_player_id=candidate.catalogue_player_id
      and other_team.club_id=p_club and other_team.season_id=f.season_id
      and c.players @> jsonb_build_array(jsonb_build_object('id',other.id))
   )
  )
 )
$$;
