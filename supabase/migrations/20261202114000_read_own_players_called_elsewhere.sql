create function public.read_own_players_called_elsewhere(p_team uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare own public.teams;
begin
 select * into own from public.teams where id=p_team;
 if auth.uid() is null or own.id is null or not (
  coalesce(app_private.callup_can_edit(own.club_id,p_team),false) or
  coalesce(app_private.callup_team_role(own.club_id,p_team,'coach'),false)
 ) then raise exception 'Plantilla no autoritzada' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(to_jsonb(row) order by row.starts_at,row.player),'[]') from (
  select distinct f.fixture_id,f.starts_at,f.team_name,r.full_name as player
  from app_private.club_callups c
  join app_private.callup_fixtures f on f.team_id=c.team_id and c.fixture_id in (f.fixture_id,f.base_match_id)
  join app_private.callup_roster r on r.team_id=p_team and r.active
  where c.published and f.team_id<>p_team and f.club_id=own.club_id and f.season_id=own.season_id
   and f.starts_at>=now() and f.starts_at<now()+interval '30 days'
   and exists (
    select from app_private.callup_roster listed join public.teams origin on origin.id=listed.team_id
    where origin.club_id=own.club_id and origin.season_id=own.season_id
      and (listed.id=r.id or listed.catalogue_player_id=r.catalogue_player_id)
      and c.players @> jsonb_build_array(jsonb_build_object('id',listed.id))
   )
 ) row);
end $$;
revoke all on function public.read_own_players_called_elsewhere(uuid) from public,anon,authenticated,service_role;
grant execute on function public.read_own_players_called_elsewhere(uuid) to authenticated;
