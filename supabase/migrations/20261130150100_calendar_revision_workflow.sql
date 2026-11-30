-- RC2 calendar corrections and provenance. No scheduled network jobs are created.
alter table public.federation_matches add column if not exists venue text;

create table app_private.calendar_revisions (
 match_id uuid not null references public.federation_matches(id) on delete cascade,
 revision bigint not null check (revision > 0),
 source text not null check (source in ('manual','federation')),
 reason text not null,
 previous jsonb not null,
 current jsonb not null,
 recorded_by uuid references auth.users(id) on delete set null,
 recorded_at timestamptz not null default clock_timestamp(),
 primary key (match_id,revision)
);
create table app_private.calendar_match_state (
 match_id uuid primary key references public.federation_matches(id) on delete cascade,
 revision bigint not null default 0,
 manual_values jsonb not null default '{}',
 manual_reason text,
 manual_by uuid references auth.users(id) on delete set null,
 manual_at timestamptz,
 official_status text,
 official_source text,
 official_at timestamptz
);
create table app_private.calendar_callup_reviews (
 match_id uuid not null references public.federation_matches(id) on delete cascade,
 team_id uuid not null references public.teams(id) on delete cascade,
 required_revision bigint not null,
 reviewed_revision bigint,
 reviewed_at timestamptz,
 reviewed_by uuid references auth.users(id) on delete set null,
 primary key (match_id,team_id),
 foreign key (match_id,required_revision) references app_private.calendar_revisions(match_id,revision) on delete cascade
);
create table app_private.calendar_source_scopes (
 competition_id uuid not null references public.federation_competitions(id) on delete cascade,
 source text not null check (source ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
 enabled boolean not null default false,
 authoritative boolean not null default false,
 primary key (competition_id,source)
);
create unique index calendar_one_authoritative_source on app_private.calendar_source_scopes(competition_id)
 where authoritative;
create table app_private.calendar_observations (
 match_id uuid not null references public.federation_matches(id) on delete cascade,
 source text not null,
 observed_at timestamptz not null,
 observed jsonb not null,
 result text not null check (result in ('accepted','discrepancy','outdated')),
 compared_to jsonb not null,
 primary key (match_id,source,observed_at)
);
create table app_private.calendar_sync_intervals (
 job text primary key,
 cadence interval check (cadence > interval '0 minutes'),
 enabled boolean not null default false
);
insert into app_private.calendar_sync_intervals(job,cadence) values
 ('upcoming',interval '6 hours'),('within_48_hours',interval '1 hour'),
 ('results_reports_standings',interval '1 day'),('rosters',interval '7 days'),('manual',null);

alter table app_private.calendar_match_state enable row level security;
alter table app_private.calendar_revisions enable row level security;
alter table app_private.calendar_callup_reviews enable row level security;
alter table app_private.calendar_source_scopes enable row level security;
alter table app_private.calendar_observations enable row level security;
alter table app_private.calendar_sync_intervals enable row level security;
revoke all on app_private.calendar_match_state,app_private.calendar_revisions,app_private.calendar_callup_reviews,app_private.calendar_source_scopes,
 app_private.calendar_observations,app_private.calendar_sync_intervals from public,anon,authenticated,service_role;

create function app_private.calendar_flag_callups() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.previous=new.current then return new; end if;
 insert into app_private.calendar_callup_reviews(match_id,team_id,required_revision)
 select distinct new.match_id,f.team_id,new.revision
 from app_private.callup_catalogue_fixtures f
 join app_private.club_callups c on c.team_id=f.team_id and c.fixture_id in (f.fixture_id,f.base_match_id)
 where f.fixture_id=new.match_id
 on conflict (match_id,team_id) do update set required_revision=excluded.required_revision;
 return new;
end
$$;
revoke all on function app_private.calendar_flag_callups() from public,anon,authenticated,service_role;
create trigger calendar_flag_callups after insert on app_private.calendar_revisions
 for each row execute function app_private.calendar_flag_callups();

create function app_private.calendar_can_correct(p_match uuid) returns boolean
language sql stable set search_path='' as $$
 select auth.uid() is not null and exists (
  select 1 from app_private.callup_catalogue_fixtures f
  where f.fixture_id=p_match and (
   app_private.is_platform_superadmin() or app_private.callup_is_club_admin(f.club_id)
   or app_private.callup_can_edit(f.club_id,f.team_id)
  )
 )
$$;

create function app_private.calendar_can_read(p_match uuid) returns boolean
language sql stable set search_path='' as $$
 select auth.uid() is not null and exists (
  select 1 from app_private.callup_catalogue_fixtures f where f.fixture_id=p_match and (
   app_private.is_platform_superadmin() or app_private.callup_can_edit(f.club_id,f.team_id)
   or exists (
    select 1 from public.club_memberships m where m.user_id=auth.uid() and m.club_id=f.club_id
     and (m.team_id is null or m.team_id=f.team_id)
   )
  )
 )
$$;

create function app_private.calendar_official(p_match public.federation_matches,p_status text) returns jsonb
language sql stable set search_path='' set timezone='UTC' as $$
 select jsonb_build_object('starts_at',p_match.federation_start_at,'venue',p_match.venue,
  'status',case when p_match.raw_data->>'report_status'='verified'
     and upper(btrim(p_match.raw_data#>>'{report_data,official_status}'))='FINALIZAT' then 'played'
   else coalesce(p_status,case when p_match.federation_start_at is null then 'unknown' else 'scheduled' end) end)
$$;

create function app_private.calendar_validate_values(p_values jsonb) returns jsonb
language plpgsql stable set search_path='' set timezone='UTC' as $$
declare cleaned jsonb:=p_values; field jsonb; proposed_time timestamptz;
begin
 if p_values is null or jsonb_typeof(p_values)<>'object' then
  raise exception 'Invalid calendar values' using errcode='22023';
 end if;
 if (p_values-array['starts_at','venue','status']::text[])<>'{}' then
  raise exception 'Unsupported calendar field' using errcode='22023';
 end if;
 field:=p_values->'starts_at';
 if field is not null and field<>'null'::jsonb then
  if jsonb_typeof(field)<>'string' or (p_values->>'starts_at') !~
   '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2}(\.[0-9]{1,6})?)?(Z|[+-][0-9]{2}:[0-9]{2})$' then
   raise exception 'Calendar time requires an explicit timezone' using errcode='22023';
  end if;
  proposed_time:=(p_values->>'starts_at')::timestamptz;
  cleaned:=cleaned||jsonb_build_object('starts_at',proposed_time);
 end if;
 field:=p_values->'venue';
 if field is not null and field<>'null'::jsonb then
  if jsonb_typeof(field)<>'string' or length(btrim(p_values->>'venue')) not between 1 and 180 then
   raise exception 'Invalid venue name' using errcode='22023';
  end if;
  cleaned:=cleaned||jsonb_build_object('venue',btrim(p_values->>'venue'));
 end if;
 if p_values ? 'status' and coalesce(p_values->>'status','') not in
    ('unknown','scheduled','postponed','suspended','rescheduled','cancelled','played') then
  raise exception 'Invalid calendar status' using errcode='22023';
 end if;
 return cleaned;
end
$$;

create function app_private.match_calendar_state(p_match uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare m public.federation_matches; saved app_private.calendar_match_state; official jsonb; effective jsonb;
 history jsonb; reviews jsonb; discrepancies bigint;
begin
 if not app_private.calendar_can_read(p_match) then
  raise exception 'Calendar access denied' using errcode='42501';
 end if;
 select * into strict m from public.federation_matches where id=p_match;
 select * into saved from app_private.calendar_match_state where match_id=p_match;
 official:=app_private.calendar_official(m,saved.official_status);
 effective:=official||coalesce(saved.manual_values,'{}');
 select coalesce(jsonb_agg(to_jsonb(event) order by event.revision desc),'[]')
 into history
 from (
  select r.revision,r.source,r.reason,r.previous,r.current,r.recorded_at as at,r.recorded_by as by
  from app_private.calendar_revisions r where r.match_id=p_match order by r.revision desc limit 30
 ) event;
 select coalesce(jsonb_agg(jsonb_build_object('team_id',f.team_id,'team_name',f.team_name,
  'revision',review.required_revision,'can_acknowledge',app_private.callup_can_edit(f.club_id,f.team_id),
  'overlap_count',case when app_private.callup_can_edit(f.club_id,f.team_id) then cardinality(
    app_private.callup_overlaps(f.fixture_id,f.club_id,(effective->>'starts_at')::timestamptz,
     array(select (p->>'id')::uuid from jsonb_array_elements(c.players) p
      where (p->>'id') ~ '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$')))
   end) order by f.team_name),'[]') into reviews
 from app_private.callup_catalogue_fixtures f
  join app_private.calendar_callup_reviews review on review.match_id=f.fixture_id and review.team_id=f.team_id
  join app_private.club_callups c on c.team_id=f.team_id and c.fixture_id in (f.fixture_id,f.base_match_id)
  where f.fixture_id=p_match and review.reviewed_revision is distinct from review.required_revision and (
   app_private.is_platform_superadmin() or app_private.callup_is_club_admin(f.club_id)
   or app_private.callup_can_edit(f.club_id,f.team_id)
   or app_private.callup_team_role(f.club_id,f.team_id,'delegate')
   or app_private.callup_team_role(f.club_id,f.team_id,'coach')
  ) and (c.published or app_private.is_platform_superadmin()
    or app_private.callup_can_edit(f.club_id,f.team_id));
 select count(*) into discrepancies from app_private.calendar_observations o
 where o.match_id=p_match and o.result='discrepancy'
 and (saved.official_at is null or o.observed_at>=saved.official_at);
 return jsonb_build_object('match_id',p_match,'can_correct',app_private.calendar_can_correct(p_match),
  'revision',coalesce(saved.revision,0),'official',official,'effective',effective,
  'official_source',saved.official_source,'official_at',saved.official_at,
  'manual',case when saved.manual_values<>'{}' then jsonb_build_object('reason',saved.manual_reason,
   'at',saved.manual_at,'by',saved.manual_by) end,
  'changes',history,'review_required',reviews<>'[]','reviews',reviews,'discrepancies',discrepancies);
end
$$;

create function app_private.match_calendar_acknowledge(p_match uuid,p_team uuid,p_revision bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists (
  select 1 from app_private.callup_catalogue_fixtures f where f.fixture_id=p_match and f.team_id=p_team
   and app_private.callup_can_edit(f.club_id,f.team_id)
 ) then raise exception 'Calendar review denied' using errcode='42501'; end if;
 update app_private.calendar_callup_reviews
 set reviewed_revision=p_revision,reviewed_at=clock_timestamp(),reviewed_by=auth.uid()
 where match_id=p_match and team_id=p_team and required_revision=p_revision;
 if not found then raise exception 'Calendar review changed' using errcode='40001'; end if;
 return app_private.match_calendar_state(p_match);
end
$$;

-- Called only from an already-authorized match venue setter; stored as a notice.
create function app_private.calendar_note_location(p_match uuid,p_previous jsonb,p_current jsonb) returns void
language plpgsql set search_path='' as $$
declare new_revision bigint;
begin
 if auth.uid() is null or p_previous is not distinct from p_current then return; end if;
 perform 1 from public.federation_matches f where f.id=p_match for update;
 insert into app_private.calendar_match_state(match_id,revision) values(p_match,1)
 on conflict(match_id) do update set revision=app_private.calendar_match_state.revision+1
 returning revision into new_revision;
 insert into app_private.calendar_revisions(match_id,revision,source,reason,previous,current,recorded_by)
 values(p_match,new_revision,'manual','Ubicació del partit verificada',
  coalesce(p_previous,'{}'),coalesce(p_current,'{}'),auth.uid());
end
$$;
revoke all on function app_private.calendar_note_location(uuid,jsonb,jsonb) from public,anon,authenticated,service_role;

create function app_private.match_calendar_correct(p_match uuid,p_revision bigint,p_changes jsonb,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m public.federation_matches; saved app_private.calendar_match_state; before_value jsonb; after_value jsonb;
 patch jsonb; reason text:=btrim(coalesce(p_reason,'')); local_value timestamp; utc_value timestamptz;
begin
 if not app_private.calendar_can_correct(p_match) then
  raise exception 'Calendar correction denied' using errcode='42501';
 end if;
 if p_revision is null or p_revision<0 or length(reason) not between 4 and 300 then
  raise exception 'A calendar correction requires a reason and revision' using errcode='22023';
 end if;
 if p_changes ? 'local_starts_at' then
  if p_changes ? 'starts_at' then raise exception 'Provide one calendar time' using errcode='22023'; end if;
  if p_changes->'local_starts_at'<>'null'::jsonb then
   if (p_changes->>'local_starts_at') !~
    '^[0-9]{4}-[0-9]{2}-[0-9]{2}T([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Invalid Madrid local time' using errcode='22023';
   end if;
   local_value:=(p_changes->>'local_starts_at')::timestamp;
   utc_value:=local_value at time zone 'Europe/Madrid';
   if (utc_value at time zone 'Europe/Madrid')<>local_value
    or ((utc_value-interval '1 hour') at time zone 'Europe/Madrid')=local_value
    or ((utc_value+interval '1 hour') at time zone 'Europe/Madrid')=local_value then
    raise exception 'Ambiguous or nonexistent Madrid time; provide an explicit offset' using errcode='22023';
   end if;
  end if;
  p_changes:=(p_changes-'local_starts_at')||jsonb_build_object('starts_at',utc_value);
 end if;
 patch:=app_private.calendar_validate_values(p_changes);
 select * into strict m from public.federation_matches where id=p_match for update;
 insert into app_private.calendar_match_state(match_id) values(p_match) on conflict do nothing;
 select * into strict saved from app_private.calendar_match_state where match_id=p_match;
 if saved.revision<>p_revision then raise exception 'Calendar revision changed' using errcode='40001'; end if;
 before_value:=app_private.calendar_official(m,saved.official_status)||saved.manual_values;
 if patch<>'{}' then patch:=saved.manual_values||patch; end if;
 after_value:=app_private.calendar_official(m,saved.official_status)||patch;
 if patch<>saved.manual_values then
  update app_private.calendar_match_state set revision=revision+1,manual_values=patch,
   manual_reason=reason,manual_by=auth.uid(),manual_at=clock_timestamp() where match_id=p_match;
  insert into app_private.calendar_revisions(match_id,revision,source,reason,previous,current,recorded_by)
   values(p_match,saved.revision+1,'manual',reason,before_value,after_value,auth.uid());
 end if;
 return app_private.match_calendar_state(p_match);
end
$$;

create function app_private.match_calendar_notices(p_matches uuid[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare id uuid; notices jsonb:='[]';
begin
 if auth.uid() is null then raise exception 'Calendar access denied' using errcode='42501'; end if;
 if coalesce(cardinality(p_matches),0)>100 then raise exception 'Too many fixtures' using errcode='22023'; end if;
 for id in select distinct value from unnest(p_matches) as value where value is not null loop
  if exists(select 1 from app_private.calendar_match_state s where s.match_id=id and s.revision>0)
   and app_private.calendar_can_read(id) then
   notices:=notices||jsonb_build_array(app_private.match_calendar_state(id));
  end if;
 end loop;
 return notices;
end
$$;

create function app_private.calendar_ingest_observation(p_competition uuid,p_external_match text,p_source text,
 p_observed_at timestamptz,p_values jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare scope app_private.calendar_source_scopes; m public.federation_matches; saved app_private.calendar_match_state;
 target_id uuid; matches uuid[]; patch jsonb; official_before jsonb; official_after jsonb; previous jsonb;
 result text; existing app_private.calendar_observations;
begin
 select * into scope from app_private.calendar_source_scopes where competition_id=p_competition and source=p_source;
 if not coalesce(scope.enabled,false) then raise exception 'Calendar source not enabled' using errcode='42501'; end if;
 if p_external_match is null or length(btrim(p_external_match)) not between 1 and 120
  or p_observed_at is null or not isfinite(p_observed_at) or p_observed_at>clock_timestamp()+interval '5 minutes' then
  raise exception 'Invalid calendar evidence' using errcode='22023';
 end if;
 patch:=app_private.calendar_validate_values(p_values);
 if patch='{}' then raise exception 'Empty calendar observation' using errcode='22023'; end if;
 select array_agg(f.id) into matches from public.federation_matches f
 join public.federation_groups g on g.id=f.group_id
 where g.competition_id=p_competition and f.external_match_id=p_external_match;
 if coalesce(cardinality(matches),0)<>1 then
  raise exception 'Calendar identifier does not resolve to one existing fixture' using errcode='22023';
 end if;
 target_id:=matches[1];
 select * into strict m from public.federation_matches f where f.id=target_id for update;
 insert into app_private.calendar_match_state(match_id) values(target_id) on conflict do nothing;
 select * into strict saved from app_private.calendar_match_state s where s.match_id=target_id;
 official_before:=app_private.calendar_official(m,saved.official_status);
 official_after:=official_before||patch;
 previous:=official_before||saved.manual_values;
 select * into existing from app_private.calendar_observations o
 where o.match_id=target_id and o.source=p_source and o.observed_at=p_observed_at;
 if found then
  if existing.observed<>patch then raise exception 'Evidence timestamp already used' using errcode='22023'; end if;
  return jsonb_build_object('match_id',target_id,'result',existing.result,'duplicate',true);
 end if;
 result:=case when saved.official_at is not null and p_observed_at<=saved.official_at then 'outdated'
  when not scope.authoritative and official_after<>official_before then 'discrepancy'
  when official_before->>'status'='played' and official_after<>official_before then 'discrepancy'
  else 'accepted' end;
 insert into app_private.calendar_observations(match_id,source,observed_at,observed,result,compared_to)
 values(target_id,p_source,p_observed_at,patch,result,official_before);
 if result='accepted' and scope.authoritative then
  if official_before->>'starts_at' is distinct from official_after->>'starts_at'
   or official_before->>'venue' is distinct from official_after->>'venue' then
   update public.federation_matches f set federation_start_at=(official_after->>'starts_at')::timestamptz,
    venue=official_after->>'venue' where f.id=target_id;
  end if;
  update app_private.calendar_match_state s set official_status=official_after->>'status',
   official_source=p_source,official_at=p_observed_at,
   revision=revision+(case when official_after<>official_before then 1 else 0 end)
  where s.match_id=target_id;
  if official_after<>official_before then
   insert into app_private.calendar_revisions(match_id,revision,source,reason,previous,current)
   values(target_id,saved.revision+1,'federation','Actualització de calendari · '||p_source,
    previous,official_after||saved.manual_values);
  end if;
 end if;
 return jsonb_build_object('match_id',target_id,'result',result,'duplicate',false);
end
$$;

create function public.match_calendar_state(p_match uuid) returns jsonb
language sql stable security invoker set search_path='' as $$select app_private.match_calendar_state(p_match)$$;
create function public.match_calendar_correct(p_match uuid,p_revision bigint,p_changes jsonb,p_reason text) returns jsonb
language sql security invoker set search_path='' as $$select app_private.match_calendar_correct(p_match,p_revision,p_changes,p_reason)$$;
create function public.match_calendar_notices(p_matches uuid[]) returns jsonb
language sql stable security invoker set search_path='' as $$select app_private.match_calendar_notices(p_matches)$$;
create function public.match_calendar_acknowledge(p_match uuid,p_team uuid,p_revision bigint) returns jsonb
language sql security invoker set search_path='' as $$select app_private.match_calendar_acknowledge(p_match,p_team,p_revision)$$;
create function public.calendar_ingest_observation(p_competition uuid,p_external_match text,p_source text,
 p_observed_at timestamptz,p_values jsonb) returns jsonb
language sql security definer set search_path='' as $$
 select app_private.calendar_ingest_observation(p_competition,p_external_match,p_source,p_observed_at,p_values)
$$;
revoke all on function app_private.calendar_can_correct(uuid),app_private.calendar_can_read(uuid),
 app_private.calendar_official(public.federation_matches,text),
 app_private.calendar_validate_values(jsonb),app_private.match_calendar_state(uuid),
 app_private.match_calendar_correct(uuid,bigint,jsonb,text),app_private.match_calendar_notices(uuid[]),
 public.match_calendar_state(uuid),public.match_calendar_correct(uuid,bigint,jsonb,text),
 public.match_calendar_notices(uuid[]),app_private.match_calendar_acknowledge(uuid,uuid,bigint),
 public.match_calendar_acknowledge(uuid,uuid,bigint),app_private.calendar_ingest_observation(uuid,text,text,timestamptz,jsonb),
 public.calendar_ingest_observation(uuid,text,text,timestamptz,jsonb) from public,anon,authenticated,service_role;
grant execute on function app_private.match_calendar_state(uuid),app_private.match_calendar_correct(uuid,bigint,jsonb,text),
 app_private.match_calendar_notices(uuid[]),public.match_calendar_state(uuid),
 public.match_calendar_correct(uuid,bigint,jsonb,text),public.match_calendar_notices(uuid[]),
 app_private.match_calendar_acknowledge(uuid,uuid,bigint),public.match_calendar_acknowledge(uuid,uuid,bigint) to authenticated;
grant execute on function public.calendar_ingest_observation(uuid,text,text,timestamptz,jsonb) to service_role;

-- A future trusted worker sees only enabled source scopes and configured intervals.
create function public.calendar_sync_plan() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'intervals',coalesce((select jsonb_agg(to_jsonb(i) order by i.job)
   from app_private.calendar_sync_intervals i),'[]'),
  'sources',coalesce((select jsonb_agg(to_jsonb(s) order by s.competition_id,s.source)
   from app_private.calendar_source_scopes s where s.enabled),'[]'))
$$;
revoke all on function public.calendar_sync_plan() from public,anon,authenticated,service_role;
grant execute on function public.calendar_sync_plan() to service_role;

-- Preserve existing call-up selection and overlap queries, with the effective date.
create or replace view app_private.callup_catalogue_fixtures as
 select distinct m.id fixture_id,t.id team_id,t.club_id,t.season_id,t.name team_name,mt.side,
        m.home_team,m.away_team,case when schedule.manual_values ? 'starts_at' then (schedule.manual_values->>'starts_at')::timestamptz else m.federation_start_at end starts_at,'catalogue'::text kind,
        (coalesce(m.raw_data->>'report_status'='verified',false) and exists(
         select 1 from public.federation_match_lineups l where l.match_id=m.id and l.side=mt.side
        )) or coalesce(shared_source.import_status='verified'
          and shared_source.official_data->>'source_kind' is distinct from 'verified_calendar'
          and (shared_source.official_data->'players') @> jsonb_build_array(jsonb_build_object('team',mt.side)),false) has_report,
        coalesce(m.raw_data->>'home_crest',m.raw_data->>'home_crest_url') home_crest,
        coalesce(m.raw_data->>'away_crest',m.raw_data->>'away_crest_url') away_crest,
        c.federation::text federation,coalesce(shared.match_id,b.pilot_match_id,linked.match_id) base_match_id
 from public.federation_matches m
 left join app_private.calendar_match_state schedule on schedule.match_id=m.id
 join public.federation_match_teams mt on mt.match_id=m.id
 join public.federation_team_entries e on e.id=mt.entry_id
 join public.teams t on t.id=e.club_team_id
 join public.federation_groups g on g.id=m.group_id and g.competition_id=e.competition_id
 join public.federation_competitions c on c.id=g.competition_id and c.club_id=t.club_id and c.season_id=t.season_id
 left join public.stats_matches shared on shared.match_id=m.id and shared.club_id=t.club_id
   and shared.season_id=t.season_id
   and t.id=case mt.side when 'home' then shared.home_team_id else shared.away_team_id end
 left join public.federation_match_sources shared_source on shared_source.match_id=shared.match_id
 left join public.basic_match_contexts b on b.catalogue_match_id=m.id and not b.practice
 left join lateral (
  select (array_agg(s.match_id))[1] match_id
  from public.stats_matches s
  join public.federation_match_sources src on src.match_id=s.match_id
  where s.club_id=t.club_id and s.season_id=t.season_id
    and t.id=case mt.side when 'home' then s.home_team_id else s.away_team_id end
    and (src.official_data->>'calendar_match_id'=m.id::text or
      (nullif(src.official_data->>'calendar_match_id','') is null
       and src.federation=c.federation and src.competition_id=c.external_competition_id
       and src.season_id=split_part(m.match_fingerprint,':',2)
       and src.federation_match_id=nullif(m.external_match_id,'')))
  having count(*)=1
 ) linked on true
 where mt.side in ('home','away');
