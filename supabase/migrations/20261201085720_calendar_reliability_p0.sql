-- P0 calendar reliability. Generated with Supabase CLI; production application requires authorization.
-- Depends on the two installed RC2 migrations. Preserves all existing sporting records.
create table app_private.calendar_confirmations (
 match_id uuid not null references public.federation_matches(id),
 evidence_at timestamptz not null,
 revision bigint not null, effective jsonb not null,
 confirmed_by uuid not null references auth.users(id), confirmed_at timestamptz not null default clock_timestamp(),
 reason text not null check(length(reason) between 4 and 300),
 id uuid primary key default gen_random_uuid()
);
alter table app_private.calendar_confirmations enable row level security;
revoke all on app_private.calendar_confirmations from public,anon,authenticated,service_role;

create table app_private.calendar_source_checks (
 match_id uuid not null references public.federation_matches(id),
 source text not null,
 checked_at timestamptz not null default clock_timestamp(),
 checked_values jsonb not null,
 primary key(match_id,source)
);
alter table app_private.calendar_source_checks enable row level security;
revoke all on app_private.calendar_source_checks from public,anon,authenticated,service_role;

create function app_private.read_calendar_reliability(p_match uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare state jsonb; confirmation app_private.calendar_confirmations; conflicts bigint; status text; maps text; verified_at timestamptz; stale boolean;
begin
 state:=app_private.match_calendar_state(p_match); -- existing authenticated club/team check
 select * into confirmation from app_private.calendar_confirmations where match_id=p_match order by confirmed_at desc limit 1;
 with latest as(
  select distinct on(o.source) o.* from app_private.calendar_observations o where o.match_id=p_match
   and (confirmation.match_id is null or confirmation.revision<>(state->>'revision')::bigint
    or confirmation.effective is distinct from state->'effective' or o.observed_at>confirmation.evidence_at)
  order by o.source,o.observed_at desc
 ) select count(*) into conflicts from latest o where exists(
  select 1 from jsonb_each(o.observed) field
  where (state->'effective'->field.key) is distinct from field.value
 );
 if confirmation.match_id is not null and
   (confirmation.revision<>(state->>'revision')::bigint or confirmation.effective is distinct from state->'effective' or conflicts>0 or exists(select 1 from app_private.calendar_observations changed where changed.match_id=p_match and changed.observed_at>confirmation.evidence_at and changed.result='discrepancy')) then status:='changed_after_confirmation';
 elsif conflicts>0 then status:='discrepancy';
 elsif confirmation.match_id is not null then status:='coordination_confirmed';
 elsif state->>'official_source' is not null and state->>'official_at' is not null and state->'manual'='null'::jsonb then status:='federation_confirmed';
 else status:='pending';end if;
 select greatest(confirmation.confirmed_at,case when confirmation.match_id is null then (state->>'official_at')::timestamptz end,
  (select max(checks.checked_at) from app_private.calendar_source_checks checks
   where checks.match_id=p_match and checks.checked_values ? 'starts_at'
   and not exists(select 1 from jsonb_each(checks.checked_values) field where state->'effective'->field.key is distinct from field.value)))
 into verified_at;
 stale:=verified_at is not null and verified_at<now()-interval '72 hours';
 if (stale or state#>>'{effective,status}' in('postponed','suspended','cancelled','unknown')) and status in('coordination_confirmed','federation_confirmed') then status:='pending';end if;
 select v.maps_url into maps from app_private.fixture_venue_choices choice
 join app_private.club_venues v on v.id=choice.venue_id and v.club_id=choice.club_id
 where choice.fixture_id=p_match and v.status not in('closed','works') and v.name=state#>>'{effective,venue}';
 if maps is null then select f.raw_data->>'maps_url' into maps from public.federation_matches f
  where f.id=p_match and f.venue=state#>>'{effective,venue}' and f.raw_data->>'maps_verified'='true';end if;
 return jsonb_build_object('supported',true,'match_id',p_match,'status',status,'revision',state->'revision',
  'effective',(state->'effective')||jsonb_build_object('maps_url',maps),'review_required',state->'review_required','conflicts',conflicts,
  'operational_blocked',state#>>'{effective,status}' in('postponed','suspended','cancelled','unknown'),'last_verified_at',verified_at,'stale',coalesce(stale,false),'confirmed_at',confirmation.confirmed_at,'confirmation_kind',case when confirmation.match_id is not null then 'coordination' end);
end $$;

create function app_private.record_club_calendar_evidence(p_match uuid,p_revision bigint,p_values jsonb,p_source_ref jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare state jsonb; patch jsonb; source_key text; observation app_private.calendar_observations; result text;
begin
 if auth.uid() is null or not app_private.calendar_can_correct(p_match) then
  raise exception 'Coordination permission required' using errcode='42501';end if;
 if jsonb_typeof(p_source_ref) is distinct from 'object' or octet_length(p_source_ref::text)>2000
  or (p_source_ref-array['kind','document_id','tab_id','range','source_url']::text[])<>'{}'::jsonb
  or coalesce(p_source_ref->>'kind','') not in('club_sheet','club_manual') then
  raise exception 'Invalid calendar-only source reference' using errcode='22023';end if;
 if p_source_ref->>'kind'='club_sheet' and
  (coalesce(p_source_ref->>'document_id','')!~'^[A-Za-z0-9_-]{10,150}$'
   or coalesce(p_source_ref->>'tab_id','')!~'^[0-9]+$'
   or coalesce(p_source_ref->>'range','')!~'^[A-Z]{1,2}[0-9]{1,3}:[A-Z]{1,2}[0-9]{1,3}$') then
  raise exception 'Invalid sheet calendar range' using errcode='22023';end if;
 patch:=app_private.calendar_validate_values(p_values);
 if patch='{}'::jsonb then raise exception 'Blank cells are not calendar evidence' using errcode='22023';end if;
 perform 1 from public.federation_matches where id=p_match for update;
 state:=app_private.match_calendar_state(p_match);
 if p_revision is distinct from (state->>'revision')::bigint then raise exception 'Calendar changed' using errcode='PT409';end if;
 source_key:=p_source_ref->>'kind';
 insert into app_private.calendar_source_checks(match_id,source,checked_at,checked_values)
 values(p_match,source_key,clock_timestamp(),patch)
 on conflict(match_id,source) do update set checked_at=excluded.checked_at,checked_values=excluded.checked_values;
 select * into observation from app_private.calendar_observations o where o.match_id=p_match and o.source=source_key
  order by o.observed_at desc limit 1;
 if found and observation.observed=patch and observation.compared_to->'source_ref'=p_source_ref then return app_private.read_calendar_reliability(p_match)||jsonb_build_object('duplicate',true);end if;
 result:=case when exists(select 1 from jsonb_each(patch) field where state->'effective'->field.key is distinct from field.value)
  then 'discrepancy' else 'accepted' end;
 insert into app_private.calendar_observations(match_id,source,observed_at,observed,result,compared_to)
 values(p_match,source_key,clock_timestamp(),patch,result,(state->'effective')||jsonb_build_object('source_ref',p_source_ref,'recorded_by',auth.uid()));
 return app_private.read_calendar_reliability(p_match)||jsonb_build_object('duplicate',false);
end $$;

create function app_private.confirm_calendar_reliability(p_match uuid,p_revision bigint,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare state jsonb; gate jsonb;
begin
 if auth.uid() is null or not app_private.calendar_can_correct(p_match) then
  raise exception 'Coordination permission required' using errcode='42501';end if;
 if length(btrim(coalesce(p_reason,''))) not between 4 and 300 then raise exception 'Confirmation needs a reason' using errcode='22023';end if;
 perform 1 from public.federation_matches where id=p_match for update;
 state:=app_private.match_calendar_state(p_match);gate:=app_private.read_calendar_reliability(p_match);
 if p_revision is distinct from (state->>'revision')::bigint then raise exception 'Calendar changed' using errcode='PT409';end if;
 -- An authorized, reasoned operational correction can supersede an older external date.
 -- Keep all conflicting observations and their watermark; later observations require review again.
 if (gate->>'conflicts')::bigint>0 and state->'manual'='null'::jsonb then
  raise exception 'Choose and justify the effective operational values before confirmation' using errcode='22023';end if;
 if state#>>'{effective,status}' in('postponed','suspended','cancelled','unknown') then raise exception 'Resolve the operational date and status before confirmation' using errcode='22023';end if;
 if state#>>'{effective,starts_at}' is null or nullif(btrim(state#>>'{effective,venue}'),'') is null then
  raise exception 'Verify time and venue before confirmation' using errcode='22023';end if;
 if exists(select 1 from app_private.calendar_confirmations c where c.match_id=p_match
  and c.revision=p_revision and c.effective=state->'effective' and c.confirmed_at>clock_timestamp()-interval '5 minutes'
  and c.evidence_at=coalesce((select max(o.observed_at) from app_private.calendar_observations o where o.match_id=p_match),'1970-01-01'::timestamptz)) then
  return app_private.read_calendar_reliability(p_match);end if;
 insert into app_private.calendar_confirmations(match_id,revision,evidence_at,effective,confirmed_by,reason)
 values(p_match,p_revision,coalesce((select max(o.observed_at) from app_private.calendar_observations o where o.match_id=p_match),'1970-01-01'::timestamptz),state->'effective',auth.uid(),btrim(p_reason))
;
 return app_private.read_calendar_reliability(p_match);
end $$;
revoke all on function app_private.read_calendar_reliability(uuid),app_private.record_club_calendar_evidence(uuid,bigint,jsonb,jsonb),
 app_private.confirm_calendar_reliability(uuid,bigint,text) from public,anon,authenticated,service_role;
grant execute on function app_private.read_calendar_reliability(uuid),app_private.record_club_calendar_evidence(uuid,bigint,jsonb,jsonb),
 app_private.confirm_calendar_reliability(uuid,bigint,text) to authenticated;

create function public.read_calendar_reliability(p_match uuid) returns jsonb language sql stable security invoker set search_path='' as $$select app_private.read_calendar_reliability(p_match)$$;
create function public.record_club_calendar_evidence(p_match uuid,p_revision bigint,p_values jsonb,p_source_ref jsonb) returns jsonb language sql security invoker set search_path='' as $$select app_private.record_club_calendar_evidence(p_match,p_revision,p_values,p_source_ref)$$;
create function public.confirm_calendar_reliability(p_match uuid,p_revision bigint,p_reason text) returns jsonb language sql security invoker set search_path='' as $$select app_private.confirm_calendar_reliability(p_match,p_revision,p_reason)$$;
revoke all on function public.read_calendar_reliability(uuid),public.record_club_calendar_evidence(uuid,bigint,jsonb,jsonb),public.confirm_calendar_reliability(uuid,bigint,text) from public,anon,authenticated,service_role;
grant execute on function public.read_calendar_reliability(uuid),public.record_club_calendar_evidence(uuid,bigint,jsonb,jsonb),public.confirm_calendar_reliability(uuid,bigint,text) to authenticated;

-- Extend the existing scoped notice stream: source evidence also requires review.
create or replace function app_private.match_calendar_notices(p_matches uuid[]) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare v_match_id uuid; notices jsonb:='[]';state jsonb;gate jsonb;
begin
 if auth.uid() is null then raise exception 'Calendar access denied' using errcode='42501';end if;
 if coalesce(cardinality(p_matches),0)>100 then raise exception 'Too many fixtures' using errcode='22023';end if;
 for v_match_id in select distinct value from unnest(p_matches) value where value is not null loop
  if app_private.calendar_can_read(v_match_id) and (
   exists(select 1 from app_private.calendar_match_state s where s.match_id=v_match_id and s.revision>0)
   or exists(select 1 from app_private.calendar_observations o where o.match_id=v_match_id)
   or exists(select 1 from app_private.calendar_confirmations c where c.match_id=v_match_id)) then
   state:=app_private.match_calendar_state(v_match_id);gate:=app_private.read_calendar_reliability(v_match_id);
   notices:=notices||jsonb_build_array(state||jsonb_build_object('calendar_reliability_status',gate->>'status',
    'review_required',coalesce((state->>'review_required')::boolean,false) or gate->>'status' in('pending','discrepancy','changed_after_confirmation')));
  end if;
 end loop;
 return notices;
end $$;
