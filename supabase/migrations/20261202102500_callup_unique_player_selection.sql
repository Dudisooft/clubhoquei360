-- A club may retain several roster registrations for the same person, but a
-- single call-up can select that person only once.
create or replace function app_private.save_club_callup_with_staff(p_fixture uuid,p_team uuid,p_revision integer,p_players uuid[],
 p_publish boolean,p_acknowledged uuid[],p_staff jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare f app_private.callup_fixtures; c app_private.club_callups; players jsonb; conflicts uuid[]; next_revision integer; storage_id uuid; staff_snapshot jsonb; amendment app_private.callup_amendments;
begin
 select * into f from app_private.callup_fixtures x where p_fixture in (x.fixture_id,x.base_match_id)
  and x.team_id=p_team order by (x.fixture_id=p_fixture) desc limit 1;
 if f.fixture_id is null or not app_private.callup_can_edit(f.club_id,f.team_id) then
  raise exception 'Coordinator access required' using errcode='42501';
 end if;
 if p_publish and not app_private.callup_can_publish(f.club_id) then
  raise exception 'Només la coordinació general del club pot aprovar i publicar.' using errcode='42501';
 end if;
 if p_publish is null or p_revision is null or p_players is null or cardinality(p_players)>100
  or (p_publish and cardinality(p_players)=0) then
  raise exception 'Invalid call-up selection' using errcode='22023';
 end if;
 -- Serialize all publications in a club so overlap checks see prior commits.
 perform pg_advisory_xact_lock(hashtextextended('club-callup:'||f.club_id::text,0));
 select * into c from app_private.club_callups x where x.fixture_id in (f.fixture_id,f.base_match_id)
  and x.team_id=p_team order by (x.fixture_id=f.fixture_id) desc limit 1;
 storage_id:=coalesce(c.fixture_id,f.fixture_id);
 select * into amendment from app_private.callup_amendments a where a.fixture_id=storage_id and a.team_id=p_team;
 staff_snapshot:=coalesce(app_private.normalize_callup_staff(p_staff),amendment.staff,c.staff,'{}'::jsonb);
 if p_revision<>coalesce(amendment.revision,c.revision,0) then
  raise exception 'La convocatòria ha canviat. Torna a carregar-la.' using errcode='40001';
 end if;
 select coalesce(jsonb_agg(to_jsonb(r) order by r.id),'[]'::jsonb) into players
 from app_private.callup_candidates(p_team) r where r.id=any(p_players);
 if jsonb_array_length(players)<>cardinality(p_players) or exists (
  select from jsonb_array_elements(players) player
  where player->>'catalogue_player_id' is not null
  group by player->>'catalogue_player_id' having count(*)>1
 ) then
  raise exception 'Selection contains duplicate or ineligible players' using errcode='22023';
 end if;
 conflicts:=app_private.callup_overlaps(f.fixture_id,f.club_id,f.starts_at,p_players);
 if p_publish and not (conflicts <@ coalesce(p_acknowledged,'{}'::uuid[])) then
  return jsonb_build_object('requires_confirmation',true,'overlaps',conflicts);
 end if;
 if c.published and not p_publish then
  if coalesce(amendment.players,c.players)=players and coalesce(amendment.staff,c.staff)=staff_snapshot then
   return jsonb_build_object('revision',p_revision,'overlaps',conflicts);
  end if;
  insert into app_private.callup_amendments(fixture_id,team_id,revision,players,staff)
  values(storage_id,p_team,p_revision+1,players,staff_snapshot)
  on conflict(fixture_id,team_id) do update
   set revision=excluded.revision,players=excluded.players,staff=excluded.staff,updated_at=now();
  insert into app_private.club_callup_draft_history(fixture_id,team_id,revision,players,staff,saved_at,saved_by)
   values(storage_id,p_team,p_revision+1,players,staff_snapshot,now(),auth.uid());
  return jsonb_build_object('revision',p_revision+1,'overlaps',conflicts);
 end if;
 if amendment.revision is null and c.players=players and c.published=p_publish and c.staff=staff_snapshot then
  return jsonb_build_object('revision',c.revision,'overlaps',conflicts);
 end if;
 next_revision:=p_revision+1;
 insert into app_private.club_callups(fixture_id,team_id,revision,published,players,updated_at,staff)
 values(storage_id,p_team,next_revision,p_publish,players,now(),staff_snapshot)
 on conflict(fixture_id,team_id) do update
 set revision=excluded.revision,published=excluded.published,players=excluded.players,updated_at=excluded.updated_at,staff=excluded.staff;
 if p_publish then
  delete from app_private.callup_amendments a where a.fixture_id=storage_id and a.team_id=p_team;
  insert into app_private.club_callup_history(fixture_id,team_id,revision,players,published_by,staff)
  values(storage_id,p_team,next_revision,players,auth.uid(),staff_snapshot);
 end if;
 return jsonb_build_object('revision',next_revision,'overlaps',conflicts);
end
$$;
