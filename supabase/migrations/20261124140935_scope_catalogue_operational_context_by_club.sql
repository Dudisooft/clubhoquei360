-- Competition and report codes can repeat across independent club snapshots.
create or replace function app_private.mode_context(p_catalogue uuid,p_match uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare f public.federation_matches; c public.federation_competitions; sm public.stats_matches;
 mid uuid:=p_match; cid uuid; sid uuid; tids uuid[]; age text; principal boolean; allowed boolean; readable boolean;
begin
 if auth.uid() is null or (p_catalogue is null)=(p_match is null) then return jsonb_build_object('read',false,'base',false,'advanced',false);end if;
 if p_match is not null then
  select * into sm from public.stats_matches where match_id=p_match;
  if exists(select 1 from public.basic_match_contexts b join public.federation_match_sources s on s.match_id=b.pilot_match_id
   where b.pilot_match_id=p_match and s.official_data->>'calendar_match_id' is not null and s.official_data->>'calendar_match_id'<>b.catalogue_match_id::text) then
   return jsonb_build_object('read',false,'base',false,'advanced',false);end if;
  select m.* into f from public.federation_matches m where m.id=(select b.catalogue_match_id from public.basic_match_contexts b where b.pilot_match_id=p_match)
   or m.id::text=(select s.official_data->>'calendar_match_id' from public.federation_match_sources s where s.match_id=p_match) limit 1;
 else select * into f from public.federation_matches where id=p_catalogue;end if;
 if f.id is not null then
  select comp.* into c from public.federation_competitions comp join public.federation_groups g on g.competition_id=comp.id where g.id=f.group_id;
  cid:=c.club_id;sid:=c.season_id;
  select array_agg(distinct t.id) into tids from public.teams t join public.federation_team_entries e on e.club_team_id=t.id
   join public.federation_match_teams mt on mt.entry_id=e.id where mt.match_id=f.id and e.competition_id=c.id and t.club_id=cid and t.season_id=sid;
  if sm.match_id is not null and (sm.club_id<>cid or sm.season_id<>sid or not exists(select 1 from public.teams t where t.id=any(array[sm.home_team_id,sm.away_team_id]) and t.id=any(tids) and t.club_id=cid)) then
   return jsonb_build_object('read',false,'base',false,'advanced',false);end if;
  if mid is null then
   select b.pilot_match_id into mid from public.basic_match_contexts b
   left join public.stats_matches owner on owner.match_id=b.pilot_match_id
   where b.catalogue_match_id=f.id and not b.practice
     and (owner.match_id is null or (owner.club_id=cid and owner.season_id=sid));
   if mid is null then
    select s.match_id into mid from public.federation_match_sources s
    left join public.stats_matches owner on owner.match_id=s.match_id
    where s.federation=c.federation and s.competition_id=c.external_competition_id
      and ((owner.club_id=cid and owner.season_id=sid) or (owner.match_id is null and s.official_data->>'calendar_match_id'=f.id::text))
      and (s.official_data->>'calendar_match_id'=f.id::text or
           (s.official_data->>'calendar_match_id' is null and f.external_match_id is not null
            and s.federation_match_id=f.external_match_id and s.season_id=split_part(f.match_fingerprint,':',2)))
    order by (s.official_data->>'calendar_match_id'=f.id::text) desc nulls last,s.match_id limit 1;
   end if;
  end if;
 elsif sm.match_id is not null then cid:=sm.club_id;sid:=sm.season_id;tids:=array_remove(array[sm.home_team_id,sm.away_team_id],null);
 else return jsonb_build_object('read',false,'base',false,'advanced',false);end if;
 if cid is null or coalesce(cardinality(tids),0)=0 then return jsonb_build_object('read',false,'base',false,'advanced',false);end if;
 principal:=app_private.is_platform_superadmin() or exists(select 1 from public.club_memberships m where m.user_id=auth.uid() and m.club_id=cid and m.team_id is null and m.role='general_coordinator');
 readable:=principal or exists(select 1 from public.club_memberships m where m.user_id=auth.uid() and m.club_id=cid and (m.team_id is null or m.team_id=any(tids)))
  or exists(select 1 from public.pilot_members m where m.match_id=mid and m.user_id=auth.uid())
  or exists(select 1 from public.stats_assignments a where a.match_id=mid and a.user_id=auth.uid() and a.revoked_at is null and a.expires_at>now());
 -- Unknown/conflicting evidence fails closed for ordinary Advanced access.
 select case when bool_or(t.age_group='youth') then 'youth' when bool_or(t.age_group is null or nullif(trim(t.age_group_source),'') is null) then 'unknown'
  when bool_or(t.age_group='junior') then 'junior' when bool_and(t.age_group='senior') then 'senior' else 'unknown' end into age
 from public.teams t where t.id=any(tids) and t.club_id=cid and t.season_id=sid;
 allowed:=principal or age in('senior','junior');
 return jsonb_build_object('read',readable,'base',readable,'advanced',readable and allowed,'age_group',coalesce(age,'unknown'),'privileged',principal,
  'club_id',cid,'season_id',sid,'catalogue_id',f.id,'operational',mid,'competition_id',c.external_competition_id,'federation',c.federation,
  'finalized',coalesce(f.raw_data->>'report_status'='verified' and upper(trim(f.raw_data#>>'{report_data,official_status}'))='FINALIZAT',false));
end $$;
