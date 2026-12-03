create function app_private.historical_match_grant_directory()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not app_private.is_platform_superadmin()
 then raise exception 'Revisió reservada a l’administració global' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object(
  'match_id',p.match_id,'match',game.title,'account',p.user_id,'role',p.role,'club',c.name,
  'origin',case when p.source_membership_id is not null then 'club_assignment'
   when p.source_match_id is not null then 'reference_match' when p.source_platform then 'platform'
   else coalesce(r.decision,'unverified') end,
  'review',to_jsonb(r),'source_match_id',p.source_match_id,'source_membership_id',p.source_membership_id,
  'dependents',(select coalesce(jsonb_agg(jsonb_build_object('id',g.id,'title',g.title) order by g.title,g.id),'[]')
   from public.pilot_members d join public.pilot_matches g on g.id=d.match_id
   where d.source_match_id=p.match_id and d.user_id=p.user_id),
  'assignments',(select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'active',
   a.suspended_at is null and a.revoked_at is null and (a.access_until is null or a.access_until>statement_timestamp()))
   order by a.id),'[]') from public.club_memberships a where a.user_id=p.user_id and a.club_id=s.club_id
   and a.team_id is null and a.role='general_coordinator' and p.role='operator')
 ) order by c.name,game.title,p.match_id,p.user_id),'[]')
 from public.pilot_members p join public.pilot_matches game on game.id=p.match_id
 left join public.stats_matches s on s.match_id=p.match_id
 left join public.clubs c on c.id=s.club_id
 left join app_private.historical_match_grant_reviews r on r.match_id=p.match_id and r.user_id=p.user_id);
end $$;
create function public.historical_match_grant_directory()
returns jsonb language sql stable security invoker set search_path='' as $$
 select app_private.historical_match_grant_directory()
$$;
revoke all on function app_private.historical_match_grant_directory(),public.historical_match_grant_directory()
 from public,anon,authenticated,service_role;
grant execute on function app_private.historical_match_grant_directory(),public.historical_match_grant_directory()
 to authenticated;

-- Historical unknown grants keep their existing match, but cannot open a new context.
do $$
declare definition text:=pg_get_functiondef('app_private.basic_open_catalogue(uuid,uuid,boolean)'::regprocedure);
 marker constant text:='m.source_membership_id is null and m.source_match_id is null and not m.source_platform';
begin
 if strpos(definition,marker)=0 then raise exception 'Unexpected legacy reference authorization';end if;
 execute replace(definition,marker,marker||$condition$
  and exists(select from app_private.historical_match_grant_reviews r
   where r.match_id=m.match_id and r.user_id=m.user_id and r.decision='independent')
 $condition$);
end $$;
