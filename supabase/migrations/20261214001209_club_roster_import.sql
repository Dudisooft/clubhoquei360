-- Internal registrations are separate from federation observations and access grants.
create function app_private.roster_import_plan(p_club uuid,p_season uuid)
returns jsonb language sql stable set search_path='' set timezone='UTC' as $plan$
with evidence as materialized (
  select t.id team_id, t.category, t.verification_status, r.player_id,
         p.display_name full_name, p.external_player_id, p.federation,
         r.display_name reported_name, r.external_person_id, r.shirt_number,
         r.raw_data->>'position' as pos,
         coalesce(r.raw_data->>'verification'='official_roster'
             and r.raw_data->>'active_in_latest_roster'='true',false) as official,
         e.id entry_id, r.id roster_id, e.competition_id, e.external_team_id,
         exists(select from public.federation_team_entries other
           where other.competition_id=e.competition_id and other.external_team_id=e.external_team_id
             and other.club_team_id is not null and other.club_team_id<>t.id) ambiguous_team,
         r.fetched_at, c.federation source_federation
  from public.teams t
  join public.seasons s on s.id=t.season_id and s.club_id=t.club_id
  join public.federation_team_entries e on e.club_team_id=t.id
  join public.federation_competitions c on c.id=e.competition_id
     and c.club_id=t.club_id and c.season_id=t.season_id
  join public.federation_team_roster r on r.entry_id=e.id and r.role='player'
  left join public.federation_players p on p.id=r.player_id
     and p.federation=c.federation and p.external_player_id=r.external_person_id
  where t.club_id=p_club and t.season_id=p_season
), registrations as (
  select team_id,player_id,category,verification_status,min(full_name) full_name,
         bool_or(official) accredited, bool_or(ambiguous_team) ambiguous_team,
         bool_and(federation is not distinct from source_federation
           and nullif(trim(external_team_id),'') is not null
           and nullif(trim(external_player_id),'') is not null
           and external_player_id is not distinct from external_person_id
           and lower(trim(reported_name)) is not distinct from lower(trim(full_name))) coherent,
         count(distinct pos) filter(where official) positions,
         min(pos) filter(where official) as position,
         case when count(distinct shirt_number) filter(where official)=1
                   and min(shirt_number) filter(where official) ~ '^[0-9]{1,3}$'
              then min(shirt_number) filter(where official) end dorsal,
         jsonb_agg(jsonb_build_object('entry_id',entry_id,'roster_id',roster_id,
           'federation',source_federation,'competition_id',competition_id,'fetched_at',fetched_at,
           'official',official,'position',pos,'dorsal',shirt_number,'team_external_id',external_team_id,
           'player_external_id',external_person_id) order by roster_id) sources
  from evidence group by team_id,player_id,category,verification_status
), assessed as (
  select g.*,current_row.id internal_id,current_row.active,
    array_remove(array[
      case when not accredited then 'unverified_roster' end,
      case when ambiguous_team then 'ambiguous_team' end,
      case when verification_status is distinct from 'verified' then 'unverified_team' end,
      case when nullif(trim(category),'') is null then 'missing_category' end,
      case when player_id is null or not coherent or coalesce(length(trim(full_name)),0) not between 1 and 120
           then 'identity_mismatch' end,
      case when exists(select from registrations sibling where sibling.player_id<>g.player_id
                        and lower(trim(sibling.full_name))=lower(trim(g.full_name)))
             or exists(select from app_private.callup_roster r join public.teams ot on ot.id=r.team_id
                       where ot.club_id=p_club and ot.season_id=p_season
                         and r.catalogue_player_id is distinct from g.player_id
                         and lower(trim(r.full_name))=lower(trim(g.full_name)))
           then 'ambiguous_identity' end,
      case when current_row.active=false then 'inactive_internal' end,
      case when positions>1 or (position is not null and position not in ('field','goalkeeper'))
           then 'conflicting_position' end,
      case when position is null then 'unknown_position' end
    ],null) reasons
  from registrations g
  left join lateral (
    select r.id,r.active from app_private.callup_roster r
    where r.team_id=g.team_id and r.catalogue_player_id=g.player_id
    order by r.active desc,r.id limit 1
  ) current_row on true
), proposals as (
  select jsonb_build_object('team_id',a.team_id,'player_id',a.player_id,'full_name',a.full_name,
    'category',a.category,'position',a.position,'dorsal',a.dorsal,'sources',a.sources,
    'version',md5(to_jsonb(a)::text),'reasons',a.reasons,
    'status',case when a.active then 'existing'
                  when cardinality(a.reasons)=0 then 'ready'
                  when a.reasons=array['unknown_position'] then 'review'
                  else 'blocked' end) item
  from assessed a
)
select coalesce(jsonb_agg(item order by item->>'team_id',item->>'player_id'),'[]'::jsonb) from proposals
$plan$;
revoke all on function app_private.roster_import_plan(uuid,uuid) from public,anon,authenticated,service_role;

create function app_private.simulate_club_roster_import(p_club uuid,p_season uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare candidates jsonb;
begin
 if auth.uid() is null or app_private.callup_effective_role(p_club,null) is distinct from 'general_coordinator'
    or not exists(select from app_private.effective_club_memberships m
      where m.user_id=auth.uid() and m.club_id=p_club and m.team_id is null and m.role='general_coordinator')
 then raise exception 'Missing active general coordinator grant' using errcode='42501'; end if;
 if not exists(select from public.seasons where id=p_season and club_id=p_club)
 then raise exception 'Invalid club season' using errcode='22023'; end if;
 candidates:=app_private.roster_import_plan(p_club,p_season);
 return jsonb_build_object('club_id',p_club,'season_id',p_season,'candidates',candidates,
  'summary',(select jsonb_build_object(
   'ready',count(*) filter(where item->>'status'='ready'),
   'review',count(*) filter(where item->>'status'='review'),
   'blocked',count(*) filter(where item->>'status'='blocked'),
   'existing',count(*) filter(where item->>'status'='existing'))
   from jsonb_array_elements(candidates) item));
end $$;

create function app_private.confirm_club_roster_import(p_club uuid,p_season uuid,p_items jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 plan jsonb; choice jsonb; candidate jsonb; selected_position text;
 inserted integer:=0; existing integer:=0;
begin
 if jsonb_typeof(p_items) is distinct from 'array' then
   raise exception 'Expected selection array' using errcode='22023';
 end if;
 if jsonb_array_length(p_items) not between 1 and 2000 or exists(
    select from jsonb_array_elements(p_items) i group by i->>'team_id',i->>'player_id' having count(*)>1)
 then raise exception 'Invalid or duplicate selection' using errcode='22023'; end if;
 -- Share the existing lock with CSV imports and single-player reviews.
 perform pg_advisory_xact_lock(hashtextextended('club-csv:'||p_club::text,0));
 plan:=app_private.simulate_club_roster_import(p_club,p_season)->'candidates';
 for choice,candidate in
   select i.item, p.item from jsonb_array_elements(p_items) i(item)
   left join jsonb_array_elements(plan) p(item)
   on p.item->>'team_id'=i.item->>'team_id' and p.item->>'player_id'=i.item->>'player_id'
 loop
   if candidate is null or candidate->>'status'='blocked' then
     raise exception 'Not an eligible candidate' using errcode='22023';
   end if;
   if candidate->>'status'='existing' then existing:=existing+1; continue; end if;
   if choice->>'version' is distinct from candidate->>'version' then
     raise exception 'Stale roster proposal' using errcode='40001';
   end if;
   selected_position:=candidate->>'position';
   if candidate->>'status'='review' then
     selected_position:=choice->>'position';
     if selected_position is null or selected_position not in ('field','goalkeeper')
       or jsonb_typeof(choice->'reason') is distinct from 'string'
       or length(trim(choice->>'reason')) not between 1 and 500
     then raise exception 'Position and review reason required' using errcode='22023'; end if;
   elsif choice ? 'position' and choice->>'position' is distinct from selected_position then
     raise exception 'Cannot replace verified position' using errcode='22023';
   end if;
   insert into app_private.callup_roster(team_id,catalogue_player_id,full_name,position,dorsal)
   values((candidate->>'team_id')::uuid,(candidate->>'player_id')::uuid,
          candidate->>'full_name',selected_position,candidate->>'dorsal');
   insert into app_private.callup_proposal_reviews(team_id,player_id,reviewed_by,evidence)
   values((candidate->>'team_id')::uuid,(candidate->>'player_id')::uuid,auth.uid(),
          candidate||jsonb_build_object('reviewed_position',selected_position,'origin','club_roster_import',
           'season_id',p_season,'reason',case when candidate->>'status'='review' then choice->>'reason' end));
   inserted:=inserted+1;
 end loop;
 return jsonb_build_object('inserted',inserted,'existing',existing);
end $$;

create function public.simulate_club_roster_import(p_club uuid,p_season uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select app_private.simulate_club_roster_import(p_club,p_season)
$$;
create function public.confirm_club_roster_import(p_club uuid,p_season uuid,p_items jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select app_private.confirm_club_roster_import(p_club,p_season,p_items)
$$;
revoke all on function public.simulate_club_roster_import(uuid,uuid),
 public.confirm_club_roster_import(uuid,uuid,jsonb),app_private.simulate_club_roster_import(uuid,uuid),
 app_private.confirm_club_roster_import(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.simulate_club_roster_import(uuid,uuid),
 public.confirm_club_roster_import(uuid,uuid,jsonb),app_private.simulate_club_roster_import(uuid,uuid),
 app_private.confirm_club_roster_import(uuid,uuid,jsonb) to authenticated;
