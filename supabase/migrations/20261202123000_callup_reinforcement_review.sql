create table app_private.callup_reinforcement_reviews (
 id uuid primary key default gen_random_uuid(),
 fixture_id uuid not null,
 team_id uuid not null,
 player_id uuid not null,
 requested_by uuid not null,
 requested_at timestamptz not null,
 decision text not null check(decision in ('supported','declined')),
 reason text not null check(length(btrim(reason)) between 1 and 500),
 reviewed_by uuid not null,
 reviewed_at timestamptz not null default now(),
 foreign key(fixture_id,team_id,player_id,requested_by)
 references app_private.callup_reinforcement_requests(fixture_id,team_id,player_id,requested_by)
);
alter table app_private.callup_reinforcement_reviews enable row level security;
revoke all on app_private.callup_reinforcement_reviews from public,anon,authenticated,service_role;

create function public.review_callup_reinforcements(p_fixture uuid,p_team uuid,p_player uuid default null,
 p_requester uuid default null,p_requested_at timestamptz default null,p_decision text default null,
 p_reason text default null,p_acknowledge_conflict boolean default false)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare fixture app_private.callup_fixtures; request app_private.callup_reinforcement_requests;
begin
 select * into fixture from app_private.callup_fixtures f where f.team_id=p_team
  and p_fixture in(f.fixture_id,f.base_match_id) order by (f.fixture_id=p_fixture) desc limit 1;
 if auth.uid() is null or fixture.fixture_id is null or not coalesce(app_private.callup_can_edit(fixture.club_id,p_team),false)
 then raise exception 'Revisió de reforços no autoritzada' using errcode='42501';end if;
 if p_decision is not null then
  perform pg_advisory_xact_lock(hashtextextended('club-callup:'||fixture.club_id::text,0));
  select * into request from app_private.callup_reinforcement_requests r where r.team_id=p_team
   and r.fixture_id in(fixture.fixture_id,fixture.base_match_id) and r.player_id=p_player
   and r.requested_by=p_requester and r.requested_at=p_requested_at for update;
  if request.fixture_id is null then raise exception 'La sol·licitud ha canviat' using errcode='40001';end if;
  if p_decision not in ('supported','declined') or p_reason is null or length(btrim(p_reason)) not between 1 and 500
   or fixture.has_report or fixture.starts_at is null or fixture.starts_at<=now()
  then raise exception 'Decisió de reforç no vàlida' using errcode='22023';end if;
  if p_decision='supported' and not exists(select from app_private.callup_candidates(p_team) c where c.id=p_player and c.reinforcement)
  then raise exception 'El jugador ja no és elegible' using errcode='22023';end if;
  if p_decision='supported' and p_acknowledge_conflict is distinct from true and
   cardinality(app_private.callup_overlaps(fixture.fixture_id,fixture.club_id,fixture.starts_at,array[p_player]))>0
  then raise exception 'Cal revisar el conflicte horari abans de donar suport' using errcode='22023';end if;
  insert into app_private.callup_reinforcement_reviews(fixture_id,team_id,player_id,requested_by,requested_at,decision,reason,reviewed_by)
   select request.fixture_id,p_team,p_player,p_requester,p_requested_at,p_decision,btrim(p_reason),auth.uid()
   where not coalesce((
    select v.decision=p_decision and v.reason=btrim(p_reason) and v.reviewed_by=auth.uid()
    from app_private.callup_reinforcement_reviews v
    where v.fixture_id=request.fixture_id and v.team_id=p_team and v.player_id=p_player
     and v.requested_by=p_requester and v.requested_at=p_requested_at
    order by v.reviewed_at desc,v.id limit 1
   ),false);
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('player_id',r.player_id,'requester',r.requested_by,
  'requested_at',r.requested_at,'name',player.full_name,'reason',r.reason,'decision',review.decision,
  'conflict',cardinality(app_private.callup_overlaps(fixture.fixture_id,fixture.club_id,fixture.starts_at,array[r.player_id]))>0)
  order by r.requested_at desc),'[]')
 from app_private.callup_reinforcement_requests r join app_private.callup_roster player on player.id=r.player_id
 left join lateral(select x.decision from app_private.callup_reinforcement_reviews x
  where x.fixture_id=r.fixture_id and x.team_id=r.team_id and x.player_id=r.player_id
   and x.requested_by=r.requested_by and x.requested_at=r.requested_at order by x.reviewed_at desc,x.id limit 1) review on true
 where r.team_id=p_team and r.fixture_id in(fixture.fixture_id,fixture.base_match_id));
end $$;
revoke all on function public.review_callup_reinforcements(uuid,uuid,uuid,uuid,timestamptz,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.review_callup_reinforcements(uuid,uuid,uuid,uuid,timestamptz,text,text,boolean) to authenticated;
