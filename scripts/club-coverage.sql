-- Run with psql -X -q --csv -v ON_ERROR_STOP=1 -v club='...' -f ...
-- Local operator only. Never return names of individuals or credentials.
begin transaction isolation level repeatable read read only;
set local statement_timeout = '30s';
set local timezone = 'Europe/Madrid';
with scope as (
  select t.*, c.name as club, s.label as season, s.club_id as season_club
  from public.teams t join public.clubs c on c.id=t.club_id
  left join public.seasons s on s.id=t.season_id
  where c.name=:'club'
), entries as (
  select t.id team, e.id entry, e.group_id, e.external_team_id, e.competition_id,
         c.federation, c.club_id is distinct from t.club_id
           or c.season_id is distinct from t.season_id as wrong_scope
  from scope t join public.federation_team_entries e on e.club_team_id=t.id
  left join public.federation_competitions c on c.id=e.competition_id
), fixtures as (
  select e.team, m.id, mt.side, m.federation_start_at as scheduled, m.fetched_at,
         nullif(trim(m.raw_data->>'date'),'') as source_date,
         nullif(trim(m.raw_data->>'time'),'') as source_time,
         m.home_score is not null and m.away_score is not null as scored,
         (m.home_score is null) <> (m.away_score is null) as partial_score,
         e.competition_id is distinct from g.competition_id or m.id is null as broken,
         e.group_id <> m.group_id and
           (g.external_group_id is null or (m.raw_data->>'group_id') is distinct from g.external_group_id)
           as different_group
  from entries e join public.federation_match_teams mt on mt.entry_id=e.entry
  left join public.federation_matches m on m.id=mt.match_id
  left join public.federation_groups g on g.id=m.group_id
)
select t.club, t.season, t.category, t.name as team,
       nullif(trim(t.category),'') is not null and t.season_club is not distinct from t.club_id and t.season_id is not null as structure_ok,
       (select string_agg(distinct federation::text, '+' order by federation::text) from entries where team=t.id) as sources,
       (select count(distinct competition_id) from entries where team=t.id) as competitions,
       (select count(distinct r.player_id) from entries e join public.federation_team_roster r on r.entry_id=e.entry
          where e.team=t.id and r.role='player') as catalogue_players,
       (select count(distinct r.player_id) from entries e join public.federation_team_roster r on r.entry_id=e.entry
          where e.team=t.id and r.role='player' and r.raw_data->>'verification'='official_roster'
            and r.raw_data->>'active_in_latest_roster'='true') as verified_players,
       candidates.own, candidates.reinforcements,
       calendar.matches, calendar.scored, calendar.upcoming, calendar.missing_score, calendar.snapshot_before_match, calendar.date_only, calendar.undated, calendar.unparsed,
       (select count(distinct l.match_id) from fixtures f join public.federation_match_lineups l
          on l.match_id=f.id and l.side=f.side where f.team=t.id) as with_lineups,
       (select count(distinct st.id) from entries e join public.federation_player_competition_stats st
          on st.competition_id=e.competition_id and st.team_external_id=e.external_team_id where e.team=t.id) as stat_rows,
       (select count(*) from public.stats_events where team_id=t.id) as internal_events,
       (select count(*) from app_private.callup_fixtures where team_id=t.id) as callup_fixtures,
       (select count(*) from app_private.club_callups where team_id=t.id) as callups,
       (select count(*) from app_private.effective_club_memberships a
          where a.club_id=t.club_id and (a.team_id=t.id or a.team_id is null)) as effective_assignments,
       calendar.group_review, calendar.partial_scores,
       calendar.bad_links + (select count(*) from entries where team=t.id and wrong_scope)
         + (select count(*) from app_private.callup_eligibility a
             left join app_private.callup_roster r on r.id=a.player_id
             left join public.teams o on o.id=r.team_id
             where a.team_id=t.id and (o.club_id is distinct from t.club_id or o.season_id is distinct from t.season_id))
         as invalid_links
from scope t
cross join lateral (
  select count(*) filter(where not reinforcement) as own, count(*) filter(where reinforcement) as reinforcements
  from app_private.callup_candidates(t.id)
) candidates
cross join lateral (
  select count(distinct id) as matches, count(distinct id) filter(where scored) as scored,
         count(distinct id) filter(where not scored and scheduled>=now()) as upcoming,
         count(distinct id) filter(where not scored and scheduled<now()) as missing_score,
         count(distinct id) filter(where not scored and scheduled<now() and fetched_at<scheduled) as snapshot_before_match,
         count(distinct id) filter(where not scored and scheduled is null and source_date is not null and source_time is null) as date_only,
         count(distinct id) filter(where not scored and scheduled is null and source_date is null) as undated,
         count(distinct id) filter(where not scored and scheduled is null and source_date is not null and source_time is not null) as unparsed,
         count(*) filter(where different_group) as group_review,
         count(*) filter(where partial_score) as partial_scores,
         count(*) filter(where broken) as bad_links
  from fixtures where team=t.id
) calendar
order by t.season,t.category,t.name,t.id;
rollback;
