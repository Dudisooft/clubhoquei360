-- Server-side read-only RPC for exporting weekly callup drafts (XLSX)
-- Only authorized coordinators of the target club may export drafts.
-- Never publishes callups, never writes receipts/history, never sends notices.

create or replace function app_private.read_callup_week_draft_export(p_monday date, p_club uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception 'Cal iniciar sessió.' using errcode = '42501';
  end if;

  if p_club is null then
    raise exception 'Indica el club de l’esborrany.' using errcode = '22023';
  end if;

  if p_monday is null or extract(isodow from p_monday) <> 1 then
    raise exception 'Indica el dilluns de la setmana.' using errcode = '22023';
  end if;

  if app_private.callup_effective_role(p_club, null) is distinct from 'general_coordinator'
    or not exists (
      select 1 from app_private.effective_club_memberships m
      where m.user_id = v_actor and m.club_id = p_club
        and m.team_id is null and m.role = 'general_coordinator'
    )
  then
    raise exception 'Només el coordinador autoritzat del mateix club pot exportar l’esborrany.' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'fixture_id', q.fixture_id,
        'base_match_id', q.base_match_id,
        'club_id', q.club_id,
        'club_name', q.club_name,
        'season_id', q.season_id,
        'team_id', q.team_id,
        'team_name', q.team_name,
        'starts_at', q.starts_at,
        'home_team', q.home_team,
        'away_team', q.away_team,
        'venue', q.venue,
        'competition_name', q.competition_name,
        'round', q.round,
        'published', false,
        'revision', q.revision,
        'draft_players', q.draft_players,
        'draft_staff', q.draft_staff
      )
      order by q.starts_at, q.team_name, q.fixture_id, q.team_id
    )
    from (
      select
        x.fixture_id,
        x.base_match_id,
        x.club_id,
        cl.name as club_name,
        x.season_id,
        x.team_id,
        x.team_name,
        x.starts_at,
        x.home_team,
        x.away_team,
        m.venue,
        coalesce(to_jsonb(comp)->>'name', to_jsonb(comp)->>'display_name') as competition_name,
        m.raw_data->>'round' as round,
        saved.revision,
        saved.players as draft_players,
        saved.staff as draft_staff
      from app_private.callup_fixtures x
      join public.clubs cl on cl.id = x.club_id
      join lateral (
        select c.*
        from app_private.club_callups c
        where c.team_id = x.team_id
          and c.fixture_id in (x.fixture_id, x.base_match_id)
          and c.published = false
          and jsonb_array_length(coalesce(c.players, '[]'::jsonb)) > 0
        order by (c.fixture_id = x.fixture_id) desc
        limit 1
      ) saved on true
      left join public.federation_matches m on m.id = x.fixture_id
      left join public.federation_groups g on g.id = m.group_id
      left join public.federation_competitions comp on comp.id = g.competition_id
      where x.club_id = p_club
        and x.starts_at >= p_monday::timestamp at time zone 'Europe/Madrid'
        and x.starts_at < (p_monday + 7)::timestamp at time zone 'Europe/Madrid'
        and app_private.callup_can_edit(x.club_id, x.team_id)
    ) q
  ), '[]'::jsonb);
end
$$;

create or replace function public.read_callup_week_draft_export(p_monday date, p_club uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select app_private.read_callup_week_draft_export(p_monday, p_club)
$$;

revoke all on function app_private.read_callup_week_draft_export(date, uuid), public.read_callup_week_draft_export(date, uuid) from public, anon, authenticated, service_role;
grant execute on function app_private.read_callup_week_draft_export(date, uuid), public.read_callup_week_draft_export(date, uuid) to authenticated;
