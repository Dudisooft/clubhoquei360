-- A second internal registration requires the existing own-team review and
-- evidence of an active federation roster registration, beyond an appearance.
create or replace function app_private.accept_callup_proposal(p_fixture uuid,p_team uuid,p_player uuid,p_confirmed boolean,p_position text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare club uuid; evidence jsonb; row jsonb; reviewed_position text; existing app_private.callup_roster; new_id uuid;
begin
 select club_id into club from public.teams where id=p_team;
 if p_confirmed is distinct from true or auth.uid() is null or not app_private.callup_can_edit(club,p_team) then raise exception 'Roster review permission required' using errcode='42501'; end if;
 evidence:=app_private.callup_roster_evidence(p_fixture,p_team,null);
 select value into row from jsonb_array_elements(case when evidence->>'official_verified'='true' then evidence->'official' else evidence->'appearances' end)
  where value->>'player_id'=p_player::text order by value->>'at' desc limit 1;
 if row is null then raise exception 'No verified own-team evidence' using errcode='22023'; end if;
 reviewed_position:=coalesce(row->>'position',p_position);
 if reviewed_position is null or reviewed_position not in ('field','goalkeeper') then raise exception 'Review player position before incorporation' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended('club-csv:'||club::text,0));
 select * into existing from app_private.callup_roster where team_id=p_team and catalogue_player_id=p_player and active;
 if existing.id is not null then return existing.id; end if;
 if exists(select 1 from app_private.callup_roster where team_id=p_team and catalogue_player_id=p_player) then raise exception 'Existing inactive identity: review internal roster' using errcode='22023'; end if;
 if exists(select 1 from app_private.callup_roster r join public.teams t on t.id=r.team_id
  where r.active and ((r.catalogue_player_id=p_player and t.club_id=club and t.season_id=(select season_id from public.teams where id=p_team)
     and not exists(
      select from public.federation_team_roster roster
      join public.federation_team_entries entry on entry.id=roster.entry_id and entry.club_team_id=p_team
      join public.federation_competitions competition on competition.id=entry.competition_id and competition.club_id=club
      join public.teams target on target.id=p_team and target.season_id=competition.season_id
      where roster.player_id=p_player and roster.role='player'
        and roster.raw_data->>'verification'='official_roster'
        and roster.raw_data->>'active_in_latest_roster'='true'
     ))
   or (r.team_id=p_team and lower(btrim(r.full_name))=lower(btrim(row->>'full_name'))))) then
  raise exception 'Possible duplicate or reinforcement: review internal identity and eligibility' using errcode='22023'; end if;
 insert into app_private.callup_roster(team_id,full_name,dorsal,position,catalogue_player_id)
 values(p_team,row->>'full_name',case when row->>'dorsal'~'^[0-9]{1,3}$' then row->>'dorsal' end,reviewed_position,p_player) returning id into new_id;
 insert into app_private.callup_proposal_reviews(team_id,player_id,reviewed_by,evidence) values(p_team,p_player,auth.uid(),row||jsonb_build_object('reviewed_position',reviewed_position))
 on conflict(team_id,player_id) do update set reviewed_by=excluded.reviewed_by,reviewed_at=now(),evidence=excluded.evidence;
 return new_id;
end $$;
