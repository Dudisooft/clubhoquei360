-- Overrides are scoped to a verified club and internal roster identity.
-- Publications keep the effective value in the existing immutable revision snapshots.
create table app_private.callup_dorsal_overrides (
 club_id uuid not null references public.clubs(id),
 scope text not null check (scope in ('habitual','team','match')),
 context_id uuid not null,
 scoped_team_id uuid not null,
 player_id uuid not null,
 dorsal text check (dorsal ~ '^[0-9]{1,3}$'),
 revision bigint not null check (revision>0),
 changed_by uuid not null,
 changed_at timestamptz not null default now(),
 primary key (club_id,scope,context_id,scoped_team_id,player_id)
);
alter table app_private.callup_dorsal_overrides enable row level security;
revoke all on app_private.callup_dorsal_overrides from public,anon,authenticated,service_role;

create function app_private.callup_dorsal_values(p_club uuid,p_team uuid,p_fixture uuid,p_player uuid,p_catalogue uuid,p_existing text)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
  'dorsal',coalesce(m.dorsal,t.dorsal,h.dorsal,p_existing),
  'match',m.dorsal,'team',t.dorsal,'habitual',h.dorsal,'registered',p_existing,
  'match_revision',coalesce(m.revision,0),'team_revision',coalesce(t.revision,0),'habitual_revision',coalesce(h.revision,0))
 from (values (1)) root(anchor)
 left join app_private.callup_dorsal_overrides m on (m.club_id,m.scope,m.context_id,m.scoped_team_id,m.player_id)=(p_club,'match',p_fixture,p_team,p_player)
 left join app_private.callup_dorsal_overrides t on (t.club_id,t.scope,t.context_id,t.scoped_team_id,t.player_id)=(p_club,'team',p_team,p_team,p_player)
 left join app_private.callup_dorsal_overrides h on (h.club_id,h.scope,h.context_id,h.scoped_team_id,h.player_id)=(p_club,'habitual',p_club,p_club,coalesce(p_catalogue,p_player))
$$;
revoke all on function app_private.callup_dorsal_values(uuid,uuid,uuid,uuid,uuid,text) from public,anon,authenticated,service_role;

create function app_private.callup_dorsal_workspace(p_fixture uuid,p_team uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare f app_private.callup_fixtures;
begin
 select * into f from app_private.callup_fixtures x where x.team_id=p_team and p_fixture in(x.fixture_id,x.base_match_id)
 order by (x.fixture_id=p_fixture) desc limit 1;
 if auth.uid() is null or f.fixture_id is null or not app_private.callup_can_publish_as_active(f.club_id,p_team) then
  raise exception 'Cal el rol actiu de coordinació general.' using errcode='42501';
 end if;
 return jsonb_build_object('editable',not f.has_report and f.starts_at>now(),
  'players',coalesce((select jsonb_object_agg(c.id::text,app_private.callup_dorsal_values(f.club_id,p_team,f.fixture_id,c.id,c.catalogue_player_id,c.dorsal))
   from app_private.callup_candidates(p_team) c),'{}'::jsonb));
end $$;

create function app_private.set_callup_dorsal(p_fixture uuid,p_team uuid,p_player uuid,p_scope text,p_dorsal text,p_revision bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare f app_private.callup_fixtures; c record; k uuid; scope_team uuid; person uuid; current_revision bigint; value text;
begin
 select * into f from app_private.callup_fixtures x where x.team_id=p_team and p_fixture in(x.fixture_id,x.base_match_id)
 order by (x.fixture_id=p_fixture) desc limit 1;
 if auth.uid() is null or f.fixture_id is null or not app_private.callup_can_publish_as_active(f.club_id,p_team) then
  raise exception 'Cal el rol actiu de coordinació general.' using errcode='42501';
 end if;
 if f.has_report is distinct from false or f.starts_at is null or f.starts_at<=now() then
  raise exception 'Els dorsals d’un partit iniciat o sense horari confirmable es conserven.' using errcode='22023';
 end if;
 value:=nullif(btrim(p_dorsal),'');
 if p_scope is null or p_scope not in ('habitual','team','match') or value !~ '^[0-9]{1,3}$' then
  raise exception 'Revisa l’àmbit i el dorsal.' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('club-callup:'||f.club_id::text,0));
 select * into c from app_private.callup_candidates(p_team) r where r.id=p_player;
 if not found then raise exception 'Jugador fora de la llista elegible.' using errcode='42501'; end if;
 k:=case p_scope when 'habitual' then f.club_id when 'team' then p_team else f.fixture_id end;
 scope_team:=case when p_scope='habitual' then f.club_id else p_team end;
 person:=case when p_scope='habitual' then coalesce(c.catalogue_player_id,p_player) else p_player end;
 select o.revision into current_revision from app_private.callup_dorsal_overrides o
 where (o.club_id,o.scope,o.context_id,o.scoped_team_id,o.player_id)=(f.club_id,p_scope,k,scope_team,person);
 if p_revision is distinct from coalesce(current_revision,0) then
  raise exception 'El dorsal ha canviat. Torna a carregar la convocatòria.' using errcode='40001';
 end if;
 insert into app_private.callup_dorsal_overrides(club_id,scope,context_id,scoped_team_id,player_id,dorsal,revision,changed_by)
 values(f.club_id,p_scope,k,scope_team,person,value,coalesce(current_revision,0)+1,auth.uid())
 on conflict(club_id,scope,context_id,scoped_team_id,player_id) do update
 set dorsal=excluded.dorsal,revision=excluded.revision,changed_by=excluded.changed_by,changed_at=now();
 return app_private.callup_dorsal_values(f.club_id,p_team,f.fixture_id,c.id,c.catalogue_player_id,c.dorsal);
end $$;

create function public.callup_dorsal_workspace(p_fixture uuid,p_team uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select app_private.callup_dorsal_workspace(p_fixture,p_team)
$$;
create function public.set_callup_dorsal(p_fixture uuid,p_team uuid,p_player uuid,p_scope text,p_dorsal text,p_revision bigint)
returns jsonb language sql security invoker set search_path='' as $$
 select app_private.set_callup_dorsal(p_fixture,p_team,p_player,p_scope,p_dorsal,p_revision)
$$;
revoke all on function app_private.callup_dorsal_workspace(uuid,uuid),public.callup_dorsal_workspace(uuid,uuid),
 app_private.set_callup_dorsal(uuid,uuid,uuid,text,text,bigint),public.set_callup_dorsal(uuid,uuid,uuid,text,text,bigint)
 from public,anon,authenticated,service_role;
grant execute on function app_private.callup_dorsal_workspace(uuid,uuid),public.callup_dorsal_workspace(uuid,uuid),
 app_private.set_callup_dorsal(uuid,uuid,uuid,text,text,bigint),public.set_callup_dorsal(uuid,uuid,uuid,text,text,bigint)
 to authenticated;

-- Every save path shares the same versioned publication implementation.
do $$
declare definition text:=pg_get_functiondef('app_private.save_club_callup_with_staff(uuid,uuid,integer,uuid[],boolean,uuid[],jsonb)'::regprocedure);
 marker text:='select coalesce(jsonb_agg(to_jsonb(r) order by r.id)';
 conflict_marker text:=' conflicts:=app_private.callup_overlaps';
begin
 if strpos(definition,marker)=0 or strpos(definition,conflict_marker)=0 then
  raise exception 'Unexpected call-up save implementation';
 end if;
 definition:=replace(definition,marker,$body$select coalesce(jsonb_agg(to_jsonb(r)||jsonb_build_object('dorsal',
  app_private.callup_dorsal_values(f.club_id,p_team,f.fixture_id,r.id,r.catalogue_player_id,r.dorsal)->'dorsal') order by r.id)$body$);
 definition:=replace(definition,conflict_marker,$body$ if p_publish and exists (
  select from jsonb_array_elements(players) player
  where player->>'dorsal' is not null
  group by (player->>'dorsal')::integer having count(*)>1
 ) then
  raise exception 'Hi ha dorsals duplicats entre els convocats.' using errcode='22023';
 end if;
$body$||conflict_marker);
 execute definition;
end $$;
