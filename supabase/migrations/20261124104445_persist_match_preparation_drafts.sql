create table app_private.match_preparation_drafts (
 match_id uuid not null references public.pilot_matches(id) on delete cascade,
 mode text not null check (mode in ('base','advanced')),
 selection text[],
 revision bigint not null check (revision>0),
 primary key (match_id,mode)
);
alter table app_private.match_preparation_drafts enable row level security;
revoke all on app_private.match_preparation_drafts from public,anon,authenticated;

create function public.match_preparation_draft(
 p_match uuid, p_mode text, p_revision bigint default null, p_selection text[] default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare draft app_private.match_preparation_drafts; allowed jsonb;
begin
 if p_mode is null or p_mode not in ('base','advanced') or not exists(
  select 1 from public.pilot_members where match_id=p_match and user_id=auth.uid() and role='operator'
 ) then raise exception 'Cal ser operador del partit.' using errcode='42501';end if;
 allowed:=app_private.match_mode_access(p_catalogue=>null,p_match=>p_match);
 if not coalesce((allowed->>p_mode)::boolean,false) then
  raise exception 'Mode no autoritzat.' using errcode='42501';
 end if;
 if p_revision is not null then
  perform pg_advisory_xact_lock(hashtextextended('pilot-preparation:'||p_match::text,0));
  if exists(select 1 from public.pilot_operator_state where match_id=p_match and
   (state->>'matchStarted'='true' or state->>'finished'='true' or coalesce(state->>'sec','0')<>'0'))
   or exists(select 1 from public.pilot_events where match_id=p_match and payload->>'kind' in ('basic_finished','gol','groga','blava','vermella') and payload#>>'{details,origin}'='basic')
  then raise exception 'El partit ja s’ha iniciat.' using errcode='55000';end if;
  if cardinality(p_selection)>80 or exists(select 1 from unnest(p_selection) item
    where item is null or item !~ '^[a-zA-Z0-9:_-]{1,160}$') then
   raise exception 'Selecció provisional no vàlida.' using errcode='22023';
  end if;
  if p_mode='advanced' and exists(select 1 from unnest(p_selection) item where not exists(
    select 1 from public.pilot_players p where p.match_id=p_match and p.id::text=item and p.federation_active
  )) then raise exception 'Jugador aliè al partit.' using errcode='42501';end if;
 end if;
 select * into draft from app_private.match_preparation_drafts where match_id=p_match and mode=p_mode;
 if p_revision is null then
  return jsonb_build_object('revision',coalesce(draft.revision,0),'selection',draft.selection);
 end if;
 if coalesce(draft.revision,0)<>p_revision then
  raise exception 'Hi ha una versió més recent del provisional.' using errcode='40001';
 end if;
 insert into app_private.match_preparation_drafts values(p_match,p_mode,p_selection,p_revision+1)
 on conflict (match_id,mode) do update set selection=excluded.selection,revision=excluded.revision
 returning * into draft;
 return jsonb_build_object('revision',draft.revision,'selection',draft.selection);
end $$;

create function public.pilot_withdraw_prepared_player(p_match uuid,p_player uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not app_private.pilot_can_prepare(p_match) then
  raise exception 'Actuació reservada a l’operador del partit.' using errcode='42501';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('pilot-preparation:'||p_match::text,0));
 if exists(select 1 from public.pilot_operator_state where match_id=p_match and
  (state->>'matchStarted'='true' or state->>'finished'='true' or coalesce(state->>'sec','0')<>'0')) then
  raise exception 'El partit ja s’ha iniciat.' using errcode='55000';
 end if;
 if exists(
  select 1 from (select payload from public.pilot_events where match_id=p_match and payload->>'kind'='basic_participants'
  order by created_at desc,id desc limit 1) last_base where last_base.payload#>'{details,ids}' ? p_player::text
 ) then raise exception 'El jugador està confirmat al Mode Base.' using errcode='55000';end if;
 update public.pilot_players set federation_active=false where match_id=p_match and id=p_player
  and (official_source like '%#season-roster=%' or official_source like 'operator:%');
 if not found then raise exception 'Jugador sense alta provisional.' using errcode='42501';end if;
 delete from public.pilot_prepared_lineups where match_id=p_match
  and (p_player=any(home_ids) or p_player=any(away_ids));
 if found then
  update public.pilot_operator_state set state=jsonb_set(state,'{startersConfirmed}','false'),
   revision=revision+1,updated_by=auth.uid(),updated_at=now() where match_id=p_match;
 end if;
 update app_private.match_preparation_drafts set selection=array_remove(selection,p_player::text),revision=revision+1
 where match_id=p_match and mode='advanced' and p_player::text=any(selection);
end $$;
revoke all on function public.match_preparation_draft(uuid,text,bigint,text[]),public.pilot_withdraw_prepared_player(uuid,uuid) from public,anon;
grant execute on function public.match_preparation_draft(uuid,text,bigint,text[]),public.pilot_withdraw_prepared_player(uuid,uuid) to authenticated;

create function app_private.clear_confirmed_match_draft() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update app_private.match_preparation_drafts set selection=null,revision=revision+1
 where match_id=new.match_id and mode=TG_ARGV[0] and selection is not null;
 return new;
end $$;
revoke all on function app_private.clear_confirmed_match_draft() from public,anon,authenticated;
create trigger clear_base_match_draft after insert on public.pilot_events
for each row when (new.payload->>'kind'='basic_participants' and new.payload#>>'{details,origin}'='basic')
execute function app_private.clear_confirmed_match_draft('base');
create trigger clear_advanced_match_draft after insert or update on public.pilot_prepared_lineups
for each row execute function app_private.clear_confirmed_match_draft('advanced');
