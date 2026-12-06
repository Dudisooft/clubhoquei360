-- Compare the preview against effective values under the publication lock.
create function app_private.publish_callup_dorsal_snapshot(p_fixture uuid,p_team uuid,p_revision integer,
 p_players uuid[],p_acknowledged uuid[],p_staff jsonb,p_dorsals jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare f app_private.callup_fixtures; current_dorsals jsonb;
begin
 select * into f from app_private.callup_fixtures x where x.team_id=p_team and p_fixture in(x.fixture_id,x.base_match_id)
 order by (x.fixture_id=p_fixture) desc limit 1;
 if auth.uid() is null or f.fixture_id is null or not app_private.callup_can_publish_as_active(f.club_id,p_team) then
  raise exception 'Cal el rol actiu de coordinació general.' using errcode='42501';
 end if;
 if jsonb_typeof(p_dorsals) is distinct from 'object' or octet_length(p_dorsals::text)>10000
    or p_players is null or cardinality(p_players) not between 1 and 100 then
  raise exception 'Selecció de dorsals no vàlida.' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('club-callup:'||f.club_id::text,0));
 select coalesce(jsonb_object_agg(c.id::text,app_private.callup_dorsal_values(f.club_id,p_team,f.fixture_id,c.id,c.catalogue_player_id,c.dorsal)->'dorsal'),'{}'::jsonb)
 into current_dorsals from app_private.callup_candidates(p_team) c where c.id=any(p_players);
 if p_dorsals is distinct from current_dorsals then
  raise exception 'Els dorsals han canviat. Torna a revisar la convocatòria.' using errcode='40001';
 end if;
 return app_private.save_club_callup_with_staff(p_fixture,p_team,p_revision,p_players,true,p_acknowledged,p_staff);
end $$;

create function public.publish_callup_dorsal_snapshot(p_fixture uuid,p_team uuid,p_revision integer,
 p_players uuid[],p_acknowledged uuid[],p_staff jsonb,p_dorsals jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select app_private.publish_callup_dorsal_snapshot(p_fixture,p_team,p_revision,p_players,p_acknowledged,p_staff,p_dorsals)
$$;
revoke all on function app_private.publish_callup_dorsal_snapshot(uuid,uuid,integer,uuid[],uuid[],jsonb,jsonb),
 public.publish_callup_dorsal_snapshot(uuid,uuid,integer,uuid[],uuid[],jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function app_private.publish_callup_dorsal_snapshot(uuid,uuid,integer,uuid[],uuid[],jsonb,jsonb),
 public.publish_callup_dorsal_snapshot(uuid,uuid,integer,uuid[],uuid[],jsonb,jsonb) to authenticated;
