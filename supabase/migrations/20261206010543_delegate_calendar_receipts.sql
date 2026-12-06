-- A delegate reading an alert does not complete the coordinator's review.
create table app_private.delegate_calendar_receipts (
 match_id uuid not null,
 team_id uuid not null,
 revision bigint not null check (revision>0),
 delegate_id uuid not null references auth.users(id) on delete cascade,
 read_at timestamptz not null default now(),
 primary key (match_id,team_id,revision,delegate_id),
 foreign key (match_id,team_id) references app_private.calendar_callup_reviews(match_id,team_id) on delete cascade
);
alter table app_private.delegate_calendar_receipts enable row level security;
revoke all on app_private.delegate_calendar_receipts from public,anon,authenticated,service_role;

create function app_private.match_calendar_delegate_receipt(p_match uuid,p_team uuid,p_revision bigint)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists (
  select from app_private.callup_catalogue_fixtures f
  join app_private.club_callups c on c.team_id=f.team_id and c.fixture_id in(f.fixture_id,f.base_match_id)
  where f.fixture_id=p_match and f.team_id=p_team and c.published
   and app_private.callup_team_role(f.club_id,f.team_id,'delegate')
 ) then
  raise exception 'Cal una convocatòria publicada i una assignació activa de delegat.' using errcode='42501';
 end if;
 perform 1 from app_private.calendar_callup_reviews
 where match_id=p_match and team_id=p_team and required_revision=p_revision for share;
 if not found then raise exception 'L’avís de calendari ha canviat.' using errcode='40001'; end if;
 insert into app_private.delegate_calendar_receipts(match_id,team_id,revision,delegate_id)
 values(p_match,p_team,p_revision,auth.uid()) on conflict do nothing;
end $$;

create function public.match_calendar_delegate_receipt(p_match uuid,p_team uuid,p_revision bigint)
returns void language sql security invoker set search_path='' as $$
 select app_private.match_calendar_delegate_receipt(p_match,p_team,p_revision)
$$;
revoke all on function app_private.match_calendar_delegate_receipt(uuid,uuid,bigint),
 public.match_calendar_delegate_receipt(uuid,uuid,bigint) from public,anon,authenticated,service_role;
grant execute on function app_private.match_calendar_delegate_receipt(uuid,uuid,bigint),
 public.match_calendar_delegate_receipt(uuid,uuid,bigint) to authenticated;

do $$
declare definition text:=pg_get_functiondef('app_private.match_calendar_state(uuid)'::regprocedure);
 action_marker text:=$body$'revision',review.required_revision,'can_acknowledge',app_private.callup_can_edit(f.club_id,f.team_id),$body$;
 pending_marker text:=$body$review.reviewed_revision is distinct from review.required_revision and ($body$;
 receipt_condition text:=$body$(c.published and app_private.callup_team_role(f.club_id,f.team_id,'delegate') and not exists (
  select from app_private.delegate_calendar_receipts receipt
  where receipt.match_id=f.fixture_id and receipt.team_id=f.team_id and receipt.revision=review.required_revision
   and receipt.delegate_id=auth.uid()
 ))$body$;
begin
 if strpos(definition,action_marker)=0 or strpos(definition,pending_marker)=0 then
  raise exception 'Unexpected calendar review implementation';
 end if;
 definition:=replace(definition,action_marker,action_marker||' ''can_acknowledge_receipt'','||receipt_condition||',');
 definition:=replace(definition,pending_marker,
  '((review.reviewed_revision is distinct from review.required_revision and not app_private.callup_team_role(f.club_id,f.team_id,''delegate'')) or '
  ||receipt_condition||') and (');
 execute definition;
end $$;
