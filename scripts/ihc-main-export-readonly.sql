-- Export on the source inside a single read-only snapshot. This output contains
-- personal data. Pipe it to the private importer or store it encrypted.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
WITH
  scoped_clubs AS (SELECT * FROM public.clubs WHERE name = 'Igualada Hoquei Club'),
  scoped_seasons AS (SELECT * FROM public.seasons WHERE club_id IN (SELECT id FROM scoped_clubs)),
  scoped_teams AS (SELECT * FROM public.teams WHERE club_id IN (SELECT id FROM scoped_clubs)),
  scoped_competitions AS (
    SELECT * FROM public.federation_competitions WHERE club_id IN (SELECT id FROM scoped_clubs)
  ),
  scoped_groups AS (
    SELECT * FROM public.federation_groups WHERE competition_id IN (SELECT id FROM scoped_competitions)
  ),
  scoped_entries AS (
    SELECT * FROM public.federation_team_entries WHERE club_team_id IN (SELECT id FROM scoped_teams)
  ),
  scoped_links AS (
    SELECT * FROM public.federation_match_teams WHERE entry_id IN (SELECT id FROM scoped_entries)
  ),
  scoped_matches AS (
    SELECT * FROM public.federation_matches WHERE id IN (SELECT match_id FROM scoped_links)
  ),
  scoped_roster AS (
    SELECT * FROM public.federation_team_roster WHERE entry_id IN (SELECT id FROM scoped_entries)
  ),
  scoped_lineups AS (
    SELECT * FROM public.federation_match_lineups WHERE match_id IN (SELECT id FROM scoped_matches)
  ),
  scoped_stats AS (
    SELECT * FROM public.federation_player_competition_stats
    WHERE competition_id IN (SELECT id FROM scoped_competitions)
  ),
  scoped_events AS (
    SELECT * FROM public.federation_match_events WHERE match_id IN (SELECT id FROM scoped_matches)
  ),
  scoped_match_staff AS (
    SELECT * FROM public.federation_match_staff WHERE match_id IN (SELECT id FROM scoped_matches)
  ),
  scoped_players AS (
    SELECT * FROM public.federation_players WHERE id IN (
      SELECT player_id FROM scoped_roster UNION SELECT player_id FROM scoped_lineups
      UNION SELECT player_id FROM scoped_stats UNION SELECT player_id FROM scoped_events
    )
  ),
  scoped_staff AS (
    SELECT * FROM public.club_staff_people WHERE club_id IN (SELECT id FROM scoped_clubs) AND id IN (
      SELECT staff_person_id FROM scoped_roster UNION SELECT staff_person_id FROM scoped_match_staff
    )
  ),
  rows_to_export AS (
    SELECT 'clubs' AS name, to_jsonb(t) AS row FROM scoped_clubs t
    UNION ALL SELECT 'seasons', to_jsonb(t) FROM scoped_seasons t
    UNION ALL SELECT 'teams', to_jsonb(t) FROM scoped_teams t
    UNION ALL SELECT 'federation_competitions', to_jsonb(t) FROM scoped_competitions t
    UNION ALL SELECT 'federation_groups', to_jsonb(t) FROM scoped_groups t
    UNION ALL SELECT 'federation_team_entries', to_jsonb(t) FROM scoped_entries t
    UNION ALL SELECT 'federation_match_teams', to_jsonb(t) FROM scoped_links t
    UNION ALL SELECT 'federation_matches', to_jsonb(t) FROM scoped_matches t
    UNION ALL SELECT 'federation_players', to_jsonb(t) FROM scoped_players t
    UNION ALL SELECT 'club_staff_people', to_jsonb(t) FROM scoped_staff t
    UNION ALL SELECT 'federation_team_roster', to_jsonb(t) FROM scoped_roster t
    UNION ALL SELECT 'federation_match_lineups', to_jsonb(t) FROM scoped_lineups t
    UNION ALL SELECT 'federation_player_competition_stats', to_jsonb(t) FROM scoped_stats t
    UNION ALL SELECT 'federation_match_events', to_jsonb(t) FROM scoped_events t
    UNION ALL SELECT 'federation_match_staff', to_jsonb(t) FROM scoped_match_staff t
  )
SELECT jsonb_build_object(
  'clubs', '[]'::jsonb, 'seasons', '[]'::jsonb, 'teams', '[]'::jsonb,
  'federation_competitions', '[]'::jsonb, 'federation_groups', '[]'::jsonb,
  'federation_team_entries', '[]'::jsonb, 'federation_match_teams', '[]'::jsonb,
  'federation_matches', '[]'::jsonb, 'federation_players', '[]'::jsonb,
  'club_staff_people', '[]'::jsonb, 'federation_team_roster', '[]'::jsonb,
  'federation_match_lineups', '[]'::jsonb, 'federation_player_competition_stats', '[]'::jsonb,
  'federation_match_events', '[]'::jsonb, 'federation_match_staff', '[]'::jsonb
) || COALESCE(jsonb_object_agg(name, payload), '{}'::jsonb)
FROM (
  SELECT name, jsonb_agg(replace(encode(convert_to(row::text, 'UTF8'), 'base64'), E'\n', '')) AS payload
  FROM rows_to_export GROUP BY name
) grouped;
COMMIT;
