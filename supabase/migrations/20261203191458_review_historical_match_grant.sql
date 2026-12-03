create table app_private.historical_match_grant_reviews (
 match_id uuid not null,
 user_id uuid not null,
 reviewed_by uuid not null,
 reviewed_at timestamptz not null default statement_timestamp(),
 decision text not null check (decision in ('independent','club_assignment')),
 membership_id uuid,
 evidence text not null check (length(btrim(evidence)) between 1 and 500),
 primary key(match_id,user_id),
 check ((decision='club_assignment')=(membership_id is not null))
);
alter table app_private.historical_match_grant_reviews enable row level security;
revoke all on app_private.historical_match_grant_reviews from public,anon,authenticated,service_role;

create function app_private.review_historical_match_grant(
 p_match uuid,p_account uuid,p_decision text,p_membership uuid,p_evidence text,
 p_confirm_dependents boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare existing public.pilot_members; context_club uuid; dependent_count integer; reviewed jsonb;
begin
 if auth.uid() is null or not app_private.is_platform_superadmin()
 then raise exception 'Revisió reservada a l’administració global' using errcode='42501';end if;

 select * into existing from public.pilot_members
 where match_id=p_match and user_id=p_account for update;
 if not found then raise exception 'Permís de partit inexistent' using errcode='22023';end if;
 select club_id into context_club from public.stats_matches where match_id=p_match;
 select count(*) into dependent_count from public.pilot_members
 where user_id=p_account and source_match_id=p_match;
 select to_jsonb(r) into reviewed from app_private.historical_match_grant_reviews r
 where match_id=p_match and user_id=p_account;

 if p_decision is not null then
  if reviewed is not null or existing.source_membership_id is not null
   or existing.source_match_id is not null or existing.source_platform
  then raise exception 'El permís ja té un origen registrat' using errcode='22023';end if;
  if p_decision not in ('independent','club_assignment') or p_evidence is null
   or length(btrim(p_evidence)) not between 1 and 500
   or (p_decision='club_assignment') is distinct from (p_membership is not null)
  then raise exception 'Cal una decisió vàlida i la referència de l’evidència' using errcode='22023';end if;

  if p_membership is not null then
   if existing.role<>'operator' or not exists(
    select from public.club_memberships m where m.id=p_membership and m.user_id=p_account
     and m.club_id=context_club and m.team_id is null and m.role='general_coordinator'
   ) then raise exception 'L’assignació no correspon al compte i club del partit' using errcode='22023';end if;
   if dependent_count>0 and p_confirm_dependents is distinct from true
   then raise exception 'Cal confirmar la retirada dels permisos que depenen d’aquest partit' using errcode='22023';end if;
   update public.pilot_members set source_membership_id=p_membership
   where match_id=p_match and user_id=p_account;
   existing.source_membership_id:=p_membership;
  end if;

  insert into app_private.historical_match_grant_reviews as r
   (match_id,user_id,reviewed_by,decision,membership_id,evidence)
  values(p_match,p_account,auth.uid(),p_decision,p_membership,btrim(p_evidence))
  returning to_jsonb(r) into reviewed;
 end if;

 return jsonb_build_object('match_id',p_match,'account',p_account,'club_id',context_club,
  'role',existing.role,'dependent_count',dependent_count,'review',reviewed,
  'origin',case when existing.source_membership_id is not null then 'club_assignment'
   when existing.source_match_id is not null then 'reference_match'
   when existing.source_platform then 'platform'
   else coalesce(reviewed->>'decision','unverified') end);
end $$;

create function public.review_historical_match_grant(
 p_match uuid,p_account uuid,p_decision text default null,p_membership uuid default null,
 p_evidence text default null,p_confirm_dependents boolean default false
) returns jsonb language sql security invoker set search_path='' as $$
 select app_private.review_historical_match_grant(
  p_match,p_account,p_decision,p_membership,p_evidence,p_confirm_dependents)
$$;
revoke all on function app_private.review_historical_match_grant(uuid,uuid,text,uuid,text,boolean),
 public.review_historical_match_grant(uuid,uuid,text,uuid,text,boolean) from public,anon,authenticated,service_role;
grant execute on function app_private.review_historical_match_grant(uuid,uuid,text,uuid,text,boolean),
 public.review_historical_match_grant(uuid,uuid,text,uuid,text,boolean) to authenticated;
