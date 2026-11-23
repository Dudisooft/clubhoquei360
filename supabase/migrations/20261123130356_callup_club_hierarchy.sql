
-- Category assignments are scoped to one club and season. Existing team memberships
-- already support assigning one coordinator to multiple individual teams.
create table app_private.callup_section_categories (
 user_id uuid not null references auth.users(id) on delete cascade,
 club_id uuid not null references public.clubs(id) on delete cascade,
 season_id uuid not null references public.seasons(id) on delete cascade,
 category text not null check (category = lower(btrim(category)) and category <> ''),
 primary key (user_id, club_id, season_id, category)
);
alter table app_private.callup_section_categories enable row level security;
revoke all on app_private.callup_section_categories from public, anon, authenticated;

create function app_private.callup_can_publish(p_club uuid)
returns boolean language sql stable set search_path='' as $$
 select exists (
  select 1 from public.club_memberships m
  where m.user_id=auth.uid() and m.club_id=p_club and m.team_id is null
    and m.role='general_coordinator'
 )
$$;

create function app_private.callup_is_club_admin(p_club uuid)
returns boolean language sql stable set search_path='' as $$
 select exists (
  select 1 from public.club_memberships m
  where m.user_id=auth.uid() and m.club_id=p_club and m.team_id is null and m.role='admin'
 )
$$;

create function app_private.callup_team_role(p_club uuid,p_team uuid,p_role text)
returns boolean language sql stable set search_path='' as $$
 select exists (
  select 1 from public.club_memberships m
  where m.user_id=auth.uid() and m.club_id=p_club and m.team_id=p_team and m.role::text=p_role
 )
$$;

create or replace function app_private.callup_can_edit(p_club uuid,p_team uuid)
returns boolean language sql stable set search_path='' as $$
 select auth.uid() is not null and (
  app_private.callup_can_publish(p_club)
  or app_private.callup_team_role(p_club,p_team,'section_coordinator')
  or exists (
   select 1 from public.teams t join app_private.callup_section_categories a
     on a.club_id=t.club_id and a.season_id=t.season_id and a.category=lower(btrim(t.category))
   where t.id=p_team and t.club_id=p_club and a.user_id=auth.uid()
    and exists (select 1 from public.club_memberships m where m.user_id=a.user_id and m.club_id=a.club_id)
  )
 )
$$;

revoke execute on function app_private.callup_can_publish(uuid),
 app_private.callup_is_club_admin(uuid),app_private.callup_team_role(uuid,uuid,text) from public, anon, authenticated;


-- A proposed amendment is private while the published revision stays available.
create table app_private.callup_amendments (
 fixture_id uuid not null,
 team_id uuid not null,
 revision integer not null,
 players jsonb not null,
 staff jsonb not null,
 updated_at timestamptz not null default now(),
 primary key (fixture_id,team_id),
 foreign key (fixture_id,team_id) references app_private.club_callups(fixture_id,team_id) on delete cascade
);
alter table app_private.callup_amendments enable row level security;
revoke all on app_private.callup_amendments from public, anon, authenticated;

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
 if jsonb_array_length(players)<>cardinality(p_players) then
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

create or replace function app_private.read_club_callups(p_fixture uuid,p_team uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare f app_private.callup_fixtures; c app_private.club_callups; editor boolean; coach boolean; delegate boolean; candidates jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_fixture is null then
  return coalesce((
   select jsonb_agg(to_jsonb(q) order by past,case when past then -extract(epoch from starts_at) else extract(epoch from starts_at) end nulls last,fixture_id,team_id) from (
    select x.*,cl.name club_name,branding.primary_color,branding.header_color,branding.crest_url club_crest,
      access.can_edit,app_private.callup_team_role(x.club_id,x.team_id,'coach') can_request_reinforcement,
      saved.published,saved.revision,amendment.revision is not null pending_amendment,
      coalesce(x.starts_at<now()-interval '90 minutes',false) past,
      exists(select 1 from app_private.club_callup_history h where h.fixture_id=saved.fixture_id
        and h.team_id=x.team_id and h.revision<saved.revision) modified
    from app_private.callup_fixtures x
    join public.clubs cl on cl.id=x.club_id
    left join app_private.callup_club_branding branding on branding.club_id=x.club_id
    cross join lateral (select app_private.callup_can_edit(x.club_id,x.team_id) can_edit) access
    left join lateral (
     select candidate.* from app_private.club_callups candidate where candidate.team_id=x.team_id
       and candidate.fixture_id in (x.fixture_id,x.base_match_id) and (access.can_edit or (candidate.published and app_private.callup_team_role(x.club_id,x.team_id,'delegate')))
     order by (candidate.fixture_id=x.fixture_id) desc limit 1
    ) saved on true
    left join app_private.callup_amendments amendment on access.can_edit and amendment.fixture_id=saved.fixture_id
     and amendment.team_id=x.team_id
    where (p_team is null or x.team_id=p_team)
      and (x.starts_at is null or x.starts_at>=now()-interval '90 minutes' or saved.fixture_id is not null)
      and (access.can_edit or app_private.callup_team_role(x.club_id,x.team_id,'coach') or saved.published)
   ) q
  ),'[]'::jsonb);
 end if;
 if p_team is null then
  return coalesce((
   select jsonb_agg(app_private.read_club_callups(x.fixture_id,x.team_id) order by x.side,x.team_id)
   from app_private.callup_fixtures x
   where p_fixture in (x.fixture_id,x.base_match_id)
     and (app_private.callup_can_edit(x.club_id,x.team_id) or app_private.callup_team_role(x.club_id,x.team_id,'coach')
      or (app_private.callup_team_role(x.club_id,x.team_id,'delegate') and exists (
       select 1 from app_private.club_callups published where published.team_id=x.team_id and published.published
         and published.fixture_id in (x.fixture_id,x.base_match_id)
      )))
  ),'[]'::jsonb);
 end if;
 select * into f from app_private.callup_fixtures x where p_fixture in (x.fixture_id,x.base_match_id)
  and x.team_id=p_team order by (x.fixture_id=p_fixture) desc limit 1;
 editor:=app_private.callup_can_edit(f.club_id,f.team_id);
 coach:=app_private.callup_team_role(f.club_id,f.team_id,'coach');
 delegate:=app_private.callup_team_role(f.club_id,f.team_id,'delegate');
 select * into c from app_private.club_callups x where x.fixture_id in (f.fixture_id,f.base_match_id)
  and x.team_id=p_team and (editor or (delegate and x.published))
  order by (x.fixture_id=f.fixture_id) desc limit 1;
 if f.fixture_id is null or not (editor or coach or (delegate and c.published is true)) then
  raise exception 'Team access required' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into candidates
 from app_private.callup_candidates(p_team) r where editor or (coach and not r.reinforcement);
 return jsonb_build_object('fixture',to_jsonb(f),'can_edit',editor,'can_publish',app_private.callup_can_publish(f.club_id),
  'can_request_reinforcement',coach and not f.has_report and not coalesce(f.starts_at<now(),false),'callup',case when c.fixture_id is not null then to_jsonb(c) end,
  'candidates',candidates,
  'amendment',case when editor then (select to_jsonb(a) from app_private.callup_amendments a
    where a.fixture_id=c.fixture_id and a.team_id=p_team) end,
  'overlaps',case when editor then to_jsonb(app_private.callup_overlaps(f.fixture_id,f.club_id,f.starts_at,
    array(select (j->>'id')::uuid from jsonb_array_elements(candidates) j))) else '[]'::jsonb end,
  'history',coalesce((select jsonb_agg(to_jsonb(h)-'published_by' order by h.revision desc)
    from app_private.club_callup_history h where h.fixture_id=c.fixture_id and h.team_id=p_team),'[]'::jsonb));
end
$$;

create or replace function app_private.read_club_callup_week(p_monday date,p_club uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Cal iniciar sessió.' using errcode='42501'; end if;
 if p_monday is null or extract(isodow from p_monday)<>1 then
  raise exception 'Indica el dilluns de la setmana.' using errcode='22023';
 end if;
 return coalesce((
  select jsonb_agg(to_jsonb(q) order by starts_at,team_name,fixture_id,team_id) from (
   select x.*,cl.name club_name,
    app_private.callup_can_edit(x.club_id,x.team_id) can_edit,
    app_private.callup_team_role(x.club_id,x.team_id,'coach') can_request_reinforcement,
    saved.published,saved.revision,amendment.revision is not null pending_amendment,
    saved.published and saved.revision>1 and exists(select 1 from app_private.club_callup_history h
      where h.fixture_id=saved.fixture_id and h.team_id=x.team_id and h.revision<saved.revision) modified,
    case when saved.published then saved.players end published_players,
    case when saved.published then saved.staff end published_staff
   from app_private.callup_fixtures x
   join public.clubs cl on cl.id=x.club_id
   left join lateral (
    select c.* from app_private.club_callups c where c.team_id=x.team_id
    and c.fixture_id in (x.fixture_id,x.base_match_id)
    and (app_private.callup_can_edit(x.club_id,x.team_id) or (c.published and app_private.callup_team_role(x.club_id,x.team_id,'delegate')))
    order by (c.fixture_id=x.fixture_id) desc limit 1
   ) saved on true
   left join app_private.callup_amendments amendment on app_private.callup_can_edit(x.club_id,x.team_id)
    and amendment.fixture_id=saved.fixture_id and amendment.team_id=x.team_id
   where x.starts_at>=p_monday::timestamp at time zone 'Europe/Madrid'
    and x.starts_at<(p_monday+7)::timestamp at time zone 'Europe/Madrid'
    and (p_club is null or x.club_id=p_club)
    and (app_private.callup_can_edit(x.club_id,x.team_id)
     or app_private.callup_team_role(x.club_id,x.team_id,'coach') or saved.published)
  ) q
 ),'[]'::jsonb);
end
$$;

create or replace function app_private.callup_roster_evidence(p_fixture uuid,p_team uuid,p_side text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare f app_private.callup_fixtures; e public.federation_team_entries; m public.federation_matches;
 c public.federation_competitions; target_side text; scope jsonb; appearances jsonb; official jsonb; entries integer;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_side is not null and p_side not in ('home','away') then raise exception 'Invalid side' using errcode='22023'; end if;
 select * into f from app_private.callup_fixtures x where p_fixture in(x.fixture_id,x.base_match_id)
  and (p_team is null or x.team_id=p_team)
  and (app_private.callup_can_edit(x.club_id,x.team_id)
   or (p_side is not null and (app_private.stats_can_read(x.base_match_id) or exists(
    select 1 from public.pilot_members pm where pm.match_id=x.base_match_id and pm.user_id=auth.uid()))))
  order by (x.fixture_id=p_fixture) desc,x.team_id limit 1;
 if f.fixture_id is null then raise exception 'Fixture access denied' using errcode='42501'; end if;
 target_side:=coalesce(p_side,f.side);
 if f.kind<>'catalogue' then return jsonb_build_object('scope',null,'reason','Sense vinculació inequívoca al catàleg.'); end if;
 select * into m from public.federation_matches where id=f.fixture_id;
 select fc.* into c from public.federation_groups g join public.federation_competitions fc on fc.id=g.competition_id where g.id=m.group_id;
 select count(*) into entries from public.federation_match_teams mt join public.federation_team_entries en on en.id=mt.entry_id
  where mt.match_id=m.id and mt.side=target_side and en.competition_id=c.id;
 if entries<>1 then return jsonb_build_object('scope',null,'reason','Identitat d’equip absent o ambigua.'); end if;
 select en.* into e from public.federation_match_teams mt join public.federation_team_entries en on en.id=mt.entry_id
  where mt.match_id=m.id and mt.side=target_side and en.competition_id=c.id;
 if e.external_team_id is null or m.federation_start_at is null or m.raw_data->>(target_side||'_team_id') is distinct from e.external_team_id or
  (p_side is null and e.club_team_id is distinct from f.team_id) then
  return jsonb_build_object('scope',null,'reason','Identitat o data insuficient.');
 end if;
 scope:=jsonb_build_object('entry_id',e.id,'season_id',c.season_id,'competition_id',c.id,'federation',c.federation,
  'match_id',m.id,'cutoff',m.federation_start_at,'side',target_side);
 -- Bound work to twelve previous verified reports of the exact registration.
 with prior as (
  select pm.*,mt.side prior_side from public.federation_match_teams mt
  join public.federation_matches pm on pm.id=mt.match_id
  join public.federation_groups g on g.id=pm.group_id and g.competition_id=c.id
  where mt.entry_id=e.id and mt.side in('home','away') and pm.id<>m.id
   and pm.raw_data->>'report_status'='verified' and pm.federation_start_at<m.federation_start_at
   and pm.raw_data->>(mt.side||'_team_id')=e.external_team_id
   and not exists(select 1 from public.federation_match_teams other where other.match_id=mt.match_id and other.entry_id=e.id and other.side<>mt.side)
  order by pm.federation_start_at desc,pm.id limit 12
 ), rows as (
  select jsonb_build_object('player_id',l.player_id,'external_player_id',(select fp.external_player_id from public.federation_players fp where fp.id=l.player_id and fp.federation=c.federation),'full_name',l.display_name,'dorsal',l.shirt_number,
   'position',case when to_jsonb(l)->>'is_goalkeeper'='true' then 'goalkeeper' when to_jsonb(l)->>'is_goalkeeper'='false' then 'field' end,
   'entry_id',e.id,'season_id',c.season_id,'competition_id',c.id,'match_id',p.id,'at',p.federation_start_at,
   'verified',true,'source_url',coalesce(p.raw_data#>>'{report,source_url}',p.raw_data->>'source_url')) item
  from prior p join public.federation_match_lineups l on l.match_id=p.id and l.side=p.prior_side
  join public.federation_players fp on fp.id=l.player_id and fp.federation=c.federation
  where nullif(btrim(l.display_name),'') is not null order by p.federation_start_at desc,l.id limit 500
 ) select coalesce(jsonb_agg(item),'[]') into appearances from rows;
 select coalesce(jsonb_agg(jsonb_build_object('player_id',l.player_id,'external_player_id',(select fp.external_player_id from public.federation_players fp where fp.id=l.player_id and fp.federation=c.federation),'full_name',l.display_name,'dorsal',l.shirt_number,
  'position',case when to_jsonb(l)->>'is_goalkeeper'='true' then 'goalkeeper' when to_jsonb(l)->>'is_goalkeeper'='false' then 'field' end,
  'entry_id',e.id,'season_id',c.season_id,'competition_id',c.id,'match_id',m.id,'at',m.federation_start_at,
  'verified',true,'source_url',coalesce(m.raw_data#>>'{report,source_url}',m.raw_data->>'source_url')) order by l.id),'[]') into official
 from public.federation_match_lineups l where l.match_id=m.id and l.side=target_side and m.raw_data->>'report_status'='verified';
 return jsonb_build_object('scope',scope,'appearances',appearances,'official',official,
  'official_verified',coalesce(m.raw_data->>'report_status'='verified',false));
end $$;

create or replace function app_private.acknowledge_callup(p_fixture uuid,p_team uuid,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; f jsonb; saved jsonb; r app_private.callup_receipts;
begin
 if auth.uid() is null or not exists (select 1 from public.teams t where t.id=p_team and app_private.callup_team_role(t.club_id,t.id,'delegate')) then raise exception 'Delegate required' using errcode='42501'; end if;
 result:=app_private.read_club_callups(p_fixture,p_team); f:=result->'fixture';
 perform pg_advisory_xact_lock(hashtextextended('club-callup:'||(f->>'club_id'),0));
 result:=app_private.read_club_callups(p_fixture,p_team); saved:=result->'callup';
 if saved is null or not coalesce((saved->>'published')::boolean,false) or (saved->>'revision')::int is distinct from p_revision then
  raise exception 'La convocatòria ha canviat o no està publicada. Recarrega-la.' using errcode='PT409'; end if;
 insert into app_private.callup_receipts(fixture_id,team_id,revision,reader_id)
 values((saved->>'fixture_id')::uuid,p_team,p_revision,auth.uid()) on conflict do nothing;
 select * into r from app_private.callup_receipts where fixture_id=(saved->>'fixture_id')::uuid and team_id=p_team and revision=p_revision and reader_id=auth.uid();
 return to_jsonb(r);
end $$;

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
  where r.active and ((r.catalogue_player_id=p_player and t.club_id=club and t.season_id=(select season_id from public.teams where id=p_team))
   or (r.team_id=p_team and lower(btrim(r.full_name))=lower(btrim(row->>'full_name'))))) then
  raise exception 'Possible duplicate or reinforcement: review internal identity and eligibility' using errcode='22023'; end if;
 insert into app_private.callup_roster(team_id,full_name,dorsal,position,catalogue_player_id)
 values(p_team,row->>'full_name',case when row->>'dorsal'~'^[0-9]{1,3}$' then row->>'dorsal' end,reviewed_position,p_player) returning id into new_id;
 insert into app_private.callup_proposal_reviews(team_id,player_id,reviewed_by,evidence) values(p_team,p_player,auth.uid(),row||jsonb_build_object('reviewed_position',reviewed_position))
 on conflict(team_id,player_id) do update set reviewed_by=excluded.reviewed_by,reviewed_at=now(),evidence=excluded.evidence;
 return new_id;
end $$;

create or replace function app_private.club_setup_access()
returns jsonb language sql stable security definer set search_path='' as $$
 with access as (select auth.uid() uid, app_private.is_platform_superadmin() global_admin),
 teams as (
  select t.id,t.club_id,t.season_id,t.name team_name,t.category,s.label season_name,c.name club_name,
   app_private.callup_can_edit(t.club_id,t.id)
    or app_private.callup_team_role(t.club_id,t.id,'coach') or app_private.callup_team_role(t.club_id,t.id,'delegate') operational,
   app_private.callup_can_edit(t.club_id,t.id) roster_import,
   app_private.callup_team_role(t.club_id,t.id,'coach') can_read_roster
  from public.teams t join public.seasons s on s.id=t.season_id and s.club_id=t.club_id
  join public.clubs c on c.id=t.club_id cross join access a where a.uid is not null
 ),
 clubs as (
  select c.id,c.name from public.clubs c cross join access a where a.uid is not null
   and app_private.callup_is_club_admin(c.id)
 )
 select jsonb_build_object(
  'global_admin',coalesce(a.global_admin,false) and a.uid is not null,
  'clubs',coalesce((select jsonb_agg(to_jsonb(c) order by c.name,c.id) from clubs c),'[]'::jsonb),
  'seasons',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'club_id',s.club_id,'label',s.label)
    order by s.label desc,s.id) from public.seasons s join clubs c on c.id=s.club_id),'[]'::jsonb),
  'teams',coalesce((select jsonb_agg(to_jsonb(t) order by t.club_name,t.season_name desc,t.team_name,t.id)
    from teams t where t.operational or t.roster_import),'[]'::jsonb)
 ) from access a;
$$;

create or replace function app_private.import_club_csv(p_kind text,p_scope uuid,p_rows jsonb,p_preview jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 club uuid;
 item jsonb;
 pos integer:=0;
 name text;
 csv_category text;
 dorsal text;
 player_position text;
 starts date;
 ends date;
 identity_key text;
 seen text[]:='{}';
 duplicates integer;
 decision text;
 plan jsonb:='[]';
begin
 if auth.uid() is null then raise exception 'Cal iniciar sessió.' using errcode='42501'; end if;
 case p_kind
  when 'clubs' then
   if p_scope is not null or not coalesce(app_private.is_platform_superadmin(),false) then
    raise exception 'Cal permís de superadministració.' using errcode='42501';
   end if;
  when 'seasons' then select c.id into club from public.clubs c where c.id=p_scope;
  when 'teams' then select s.club_id into club from public.seasons s where s.id=p_scope;
  when 'roster' then select t.club_id into club from public.teams t where t.id=p_scope;
  else raise exception 'Tipus d’importació desconegut.' using errcode='22023';
 end case;
 if p_kind<>'clubs' and (club is null or not coalesce(
  case when p_kind='roster' then app_private.callup_can_edit(club,p_scope)
   else app_private.callup_is_club_admin(club) end,false)) then
  raise exception 'No tens permís per importar en aquest àmbit.' using errcode='42501';
 end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or octet_length(p_rows::text)>300000 then
  raise exception 'Fitxer CSV no vàlid o massa gran.' using errcode='22023';
 end if;
 if jsonb_array_length(p_rows) not between 1 and 500 then
  raise exception 'El CSV ha de contenir entre 1 i 500 files de dades.' using errcode='22023';
 end if;
 if p_preview is not null then
  perform pg_advisory_xact_lock(hashtextextended('club-csv:'||coalesce(club::text,'clubs'),0));
 end if;
 for item in select value from jsonb_array_elements(p_rows) loop
  pos:=pos+1;
  name:=btrim(regexp_replace(coalesce(item->>'nom',''),'[[:space:]]+',' ','g'));
  csv_category:=nullif(btrim(item->>'categoria'),'');
  dorsal:=nullif(btrim(item->>'dorsal'),'');
  player_position:=item->>'posicio';
  identity_key:=app_private.club_import_key(name);
  if jsonb_typeof(item)<>'object' or length(name) not between 1 and 120 then
   raise exception 'Fila %: el nom ha de tenir entre 1 i 120 caràcters.',pos+1 using errcode='22023';
  end if;
  case p_kind
   when 'clubs' then
    select count(*) into duplicates from public.clubs c where app_private.club_import_key(c.name)=identity_key;
   when 'seasons' then
    if coalesce(item->>'inici','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
     or coalesce(item->>'fi','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
     raise exception 'Fila %: les dates han de seguir el format AAAA-MM-DD.',pos+1 using errcode='22023';
    end if;
    starts:=(item->>'inici')::date;
    ends:=(item->>'fi')::date;
    if starts>=ends then raise exception 'Fila %: la data final ha de ser posterior a la inicial.',pos+1 using errcode='22023'; end if;
    select count(*) into duplicates from public.seasons s where s.club_id=club and app_private.club_import_key(s.label)=identity_key;
   when 'teams' then
    if csv_category is null or length(csv_category)>120 then
     raise exception 'Fila %: la categoria és obligatòria i té un màxim de 120 caràcters.',pos+1 using errcode='22023';
    end if;
    select count(*) into duplicates from public.teams t where t.season_id=p_scope
     and app_private.club_import_key(t.name)=identity_key
     and (nullif(btrim(t.category),'') is null
      or app_private.club_import_key(t.category)=app_private.club_import_key(csv_category));
    identity_key:=jsonb_build_array(identity_key,app_private.club_import_key(csv_category))::text;
   when 'roster' then
    if (dorsal is not null and dorsal !~ '^[0-9]{1,3}$')
     or coalesce(player_position,'') not in ('pista','porteria') then
     raise exception 'Fila %: revisa el dorsal i la posició (pista o porteria).',pos+1 using errcode='22023';
    end if;
    select count(*) into duplicates from app_private.callup_roster r where r.team_id=p_scope and app_private.club_import_key(r.full_name)=identity_key;
  end case;
  decision:=case when identity_key=any(seen) then 'repeated'
   when duplicates>1 then 'ambiguous' when duplicates=1 then 'existing' else 'new' end;
  seen:=array_append(seen,identity_key);
  plan:=plan||jsonb_build_array(jsonb_build_object('row',pos+1,'name',name,'status',decision,
   'category',csv_category,'dorsal',dorsal,'position',player_position,
   'starts_on',case when p_kind='seasons' then starts end,
   'ends_on',case when p_kind='seasons' then ends end));
  if p_preview is not null and decision='new' then
   case p_kind
    when 'clubs' then insert into public.clubs(name) values(name);
    when 'seasons' then insert into public.seasons(club_id,label,starts_on,ends_on) values(club,name,starts,ends);
    when 'teams' then insert into public.teams(club_id,season_id,name,category) values(club,p_scope,name,csv_category);
    when 'roster' then insert into app_private.callup_roster(team_id,full_name,dorsal,position)
     values(p_scope,name,dorsal,case player_position when 'porteria' then 'goalkeeper' else 'field' end);
   end case;
  end if;
 end loop;
 if p_preview is not null and p_preview is distinct from plan then
  raise exception 'Les dades han canviat. Torna a previsualitzar el fitxer.' using errcode='40001';
 end if;
 return plan;
end
$$;

create table app_private.callup_reinforcement_requests (
 fixture_id uuid not null,
 team_id uuid not null references public.teams(id) on delete cascade,
 player_id uuid not null references app_private.callup_roster(id) on delete cascade,
 requested_by uuid not null references auth.users(id) on delete cascade,
 reason text not null check (length(reason) between 1 and 500),
 requested_at timestamptz not null default now(),
 primary key (fixture_id, team_id, player_id, requested_by)
);
alter table app_private.callup_reinforcement_requests enable row level security;
revoke all on app_private.callup_reinforcement_requests from public, anon, authenticated;

create function app_private.request_callup_reinforcement(p_fixture uuid,p_team uuid,p_player uuid,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare f app_private.callup_fixtures; reason_text text; storage_id uuid;
begin
 select * into f from app_private.callup_fixtures x
 where p_fixture in (x.fixture_id,x.base_match_id) and x.team_id=p_team
 order by (x.fixture_id=p_fixture) desc limit 1;
 if f.fixture_id is null or not app_private.callup_team_role(f.club_id,p_team,'coach') then
  raise exception 'Cal ser entrenador de l’equip.' using errcode='42501';
 end if;
 if f.has_report or f.starts_at<=now() then
  raise exception 'El partit ja s’ha disputat o ha començat.' using errcode='22023';
 end if;
 reason_text:=btrim(regexp_replace(coalesce(p_reason,''),'[[:space:]]+',' ','g'));
 if length(reason_text) not between 1 and 500 then
  raise exception 'Justifica la petició amb un màxim de 500 caràcters.' using errcode='22023';
 end if;
 if not exists (select 1 from app_private.callup_candidates(p_team) c where c.id=p_player and c.reinforcement) then
  raise exception 'El reforç no és elegible per a aquest equip.' using errcode='22023';
 end if;
 -- Keep the same request if the operational fixture later acquires a catalogue link.
 perform pg_advisory_xact_lock(hashtextextended('club-callup:'||f.club_id::text,0));
 select r.fixture_id into storage_id from app_private.callup_reinforcement_requests r
 where r.fixture_id in (f.fixture_id,f.base_match_id) and r.team_id=p_team
  and r.player_id=p_player and r.requested_by=auth.uid()
 order by (r.fixture_id=f.fixture_id) desc limit 1;
 insert into app_private.callup_reinforcement_requests(fixture_id,team_id,player_id,requested_by,reason)
 values(coalesce(storage_id,f.fixture_id),p_team,p_player,auth.uid(),reason_text)
 on conflict (fixture_id,team_id,player_id,requested_by) do update
 set reason=excluded.reason,requested_at=now();
end
$$;

create function public.request_callup_reinforcement(p_fixture uuid,p_team uuid,p_player uuid,p_reason text)
returns void language sql security invoker set search_path='' as $$
 select app_private.request_callup_reinforcement(p_fixture,p_team,p_player,p_reason)
$$;

revoke execute on function app_private.request_callup_reinforcement(uuid,uuid,uuid,text),
 public.request_callup_reinforcement(uuid,uuid,uuid,text) from public, anon, authenticated;
grant execute on function app_private.request_callup_reinforcement(uuid,uuid,uuid,text),
 public.request_callup_reinforcement(uuid,uuid,uuid,text) to authenticated;

create function app_private.set_callup_section_category(p_season uuid,p_category text,p_user uuid,p_enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare club uuid; category_key text:=lower(btrim(p_category));
begin
 select s.club_id into club from public.seasons s where s.id=p_season;
 if club is null or not app_private.callup_can_publish(club) then
  raise exception 'Cal ser coordinador general del club.' using errcode='42501';
 end if;
 if p_enabled is null or p_user is null or coalesce(category_key,'')='' then
  raise exception 'Indica la categoria, el compte i l’acció.' using errcode='22023';
 end if;
 if p_enabled then
  if not exists (select 1 from public.club_memberships m where m.user_id=p_user and m.club_id=club)
   or not exists (select 1 from public.teams t where t.club_id=club and t.season_id=p_season
     and lower(btrim(t.category))=category_key) then
   raise exception 'Cal un membre i una categoria del club i la temporada indicats.' using errcode='22023';
  end if;
  insert into app_private.callup_section_categories values(p_user,club,p_season,category_key)
  on conflict do nothing;
 else
  delete from app_private.callup_section_categories a
  where a.user_id=p_user and a.club_id=club and a.season_id=p_season and a.category=category_key;
 end if;
end
$$;

create function public.set_callup_section_category(p_season uuid,p_category text,p_user uuid,p_enabled boolean)
returns void language sql security invoker set search_path='' as $$
 select app_private.set_callup_section_category(p_season,p_category,p_user,p_enabled)
$$;
revoke execute on function app_private.set_callup_section_category(uuid,text,uuid,boolean),
 public.set_callup_section_category(uuid,text,uuid,boolean) from public, anon, authenticated;
grant execute on function app_private.set_callup_section_category(uuid,text,uuid,boolean),
 public.set_callup_section_category(uuid,text,uuid,boolean) to authenticated;

create or replace function app_private.read_callup_workflow(p_fixture uuid,p_team uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; f jsonb; saved jsonb; receipts jsonb; pref app_private.callup_preferences; meta jsonb; evidence jsonb; internal_rows jsonb; can_request boolean; editor boolean;
begin
 result:=app_private.read_callup_manual_review(p_fixture,p_team); f:=result->'fixture'; saved:=result->'callup';
 editor:=(result->>'can_edit')::boolean;
 can_request:=(result->>'can_request_reinforcement')::boolean;
 select * into pref from app_private.callup_preferences where team_id=p_team;
 select coalesce(jsonb_agg(jsonb_build_object('reader_id',r.reader_id,'read_at',r.read_at) order by r.read_at),'[]') into receipts
 from app_private.callup_receipts r where r.fixture_id=(saved->>'fixture_id')::uuid and r.team_id=p_team
  and r.revision=(saved->>'revision')::int and coalesce((saved->>'published')::boolean,false);
 select jsonb_build_object('competition_name',coalesce(to_jsonb(c)->>'name',to_jsonb(c)->>'display_name'),
  'round',m.raw_data->>'round','venue',m.raw_data->>'venue','maps_url',m.raw_data->>'maps_url',
  'maps_verified',m.raw_data->>'maps_verified'='true','address',m.raw_data->>'address',
  'address_verified',m.raw_data->>'address_verified'='true','provisional',m.raw_data->>'provisional'='true') into meta
 from public.federation_matches m join public.federation_groups g on g.id=m.group_id
 join public.federation_competitions c on c.id=g.competition_id where m.id=(f->>'fixture_id')::uuid;
 evidence:=case when coalesce((result->>'can_edit')::boolean,false) then app_private.callup_roster_evidence(p_fixture,p_team,null) else null end;
 if evidence->'scope' is not null and evidence->'scope'<>'null' then
  with latest as (
   select distinct on (h.fixture_id) h.*,past.starts_at from app_private.club_callup_history h
   join app_private.callup_fixtures past on past.fixture_id=h.fixture_id and past.team_id=h.team_id
   join public.federation_matches pm on pm.id=past.fixture_id
   join public.federation_groups pg on pg.id=pm.group_id and pg.competition_id=(evidence#>>'{scope,competition_id}')::uuid
   where h.team_id=p_team and past.club_id=(f->>'club_id')::uuid and past.season_id=(f->>'season_id')::uuid
    and past.starts_at<(f->>'starts_at')::timestamptz and h.fixture_id not in ((f->>'fixture_id')::uuid,coalesce((f->>'base_match_id')::uuid,(f->>'fixture_id')::uuid))
   order by h.fixture_id,h.revision desc
  ), prior as (select * from latest order by starts_at desc,fixture_id limit 12) select coalesce(jsonb_agg(jsonb_build_object('player_id',coalesce(p.value->>'catalogue_player_id',p.value->>'id'),
    'full_name',p.value->>'full_name','dorsal',p.value->>'dorsal','position',p.value->>'position',
    'entry_id',evidence#>>'{scope,entry_id}','competition_id',evidence#>>'{scope,competition_id}',
    'season_id',evidence#>>'{scope,season_id}','match_id',prior.fixture_id,'at',prior.starts_at,'verified',true,
    'source_kind','internal_published_callup')),'[]') into internal_rows from prior
    cross join lateral jsonb_array_elements(prior.players) p(value);
  evidence:=evidence||jsonb_build_object('appearances',coalesce(evidence->'appearances','[]')||internal_rows);
 end if;
 return result||jsonb_build_object('workflow_supported',true,'receipt_supported',true,
  'can_acknowledge',app_private.callup_team_role((f->>'club_id')::uuid,p_team,'delegate') and coalesce((saved->>'published')::boolean,false),
  'receipts',receipts,'preferences',coalesce(pref.preferences,'{}'),'preferences_revision',coalesce(pref.revision,0),
  'message_fields',coalesce(meta,'{}'),
  'evidence',evidence,
  'reinforcement_options',case when can_request then coalesce((
   select jsonb_agg(jsonb_build_object('id',c.id,'full_name',c.full_name,'origin_team',c.origin_team)
     order by c.full_name,c.origin_team,c.id)
   from app_private.callup_candidates(p_team) c where c.reinforcement
  ),'[]') else '[]' end,
  'reinforcement_requests',coalesce((
   select jsonb_agg(jsonb_build_object('full_name',roster.full_name,'origin_team',t.name,
     'reason',r.reason,'requested_at',r.requested_at) order by r.requested_at desc)
   from app_private.callup_reinforcement_requests r
   join app_private.callup_roster roster on roster.id=r.player_id
   join public.teams t on t.id=roster.team_id
   where r.fixture_id in ((f->>'fixture_id')::uuid,(f->>'base_match_id')::uuid) and r.team_id=p_team
    and (editor or r.requested_by=auth.uid() and app_private.callup_team_role((f->>'club_id')::uuid,p_team,'coach'))
  ),'[]'));
end $$;

create or replace function app_private.read_callup_week_workflow(p_monday date,p_club uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare matches jsonb;
begin
 matches:=app_private.read_club_callup_week(p_monday,p_club);
 return coalesce((select jsonb_agg(item.value||jsonb_build_object(
  'competition_name',coalesce(to_jsonb(comp)->>'name',to_jsonb(comp)->>'display_name'),
  'round',m.raw_data->>'round','provisional',m.raw_data->>'provisional'='true',
  'receipt_state',case when saved.published then case when exists(select 1 from app_private.callup_receipts r
   where r.fixture_id=saved.fixture_id and r.team_id=saved.team_id and r.revision=saved.revision)
   then 'read' else 'pending' end end) order by item.value->>'starts_at',item.value->>'team_name')
 from jsonb_array_elements(matches) item(value)
 left join public.federation_matches m on m.id=(item.value->>'fixture_id')::uuid
 left join public.federation_groups g on g.id=m.group_id
 left join public.federation_competitions comp on comp.id=g.competition_id
 left join lateral(select cc.* from app_private.club_callups cc
  where cc.team_id=(item.value->>'team_id')::uuid
   and cc.fixture_id in((item.value->>'fixture_id')::uuid,(item.value->>'base_match_id')::uuid)
   and cc.published and item.value->>'published'='true' order by (cc.fixture_id=(item.value->>'fixture_id')::uuid) desc limit 1) saved on true),'[]');
end $$;

create function app_private.read_callup_team_roster(p_team uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare club uuid;
begin
 select t.club_id into club from public.teams t where t.id=p_team;
 if club is null or not app_private.callup_team_role(club,p_team,'coach') then
  raise exception 'Cal ser entrenador de l’equip.' using errcode='42501';
 end if;
 return coalesce((select jsonb_agg(to_jsonb(c) order by c.full_name,c.id)
  from app_private.callup_candidates(p_team) c where not c.reinforcement),'[]');
end
$$;

create function public.read_callup_team_roster(p_team uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select app_private.read_callup_team_roster(p_team)
$$;
revoke execute on function app_private.read_callup_team_roster(uuid),
 public.read_callup_team_roster(uuid) from public, anon, authenticated;
grant execute on function app_private.read_callup_team_roster(uuid),
 public.read_callup_team_roster(uuid) to authenticated;
