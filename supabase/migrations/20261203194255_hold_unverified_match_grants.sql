alter table public.pilot_members add column historical_hold_at timestamptz;

create table app_private.historical_match_grant_hold_audit (
 id bigint generated always as identity primary key,
 match_id uuid not null,
 user_id uuid not null,
 actor_id uuid not null,
 held boolean not null,
 reason text not null check(length(btrim(reason)) between 1 and 500),
 recorded_at timestamptz not null default statement_timestamp()
);
alter table app_private.historical_match_grant_hold_audit enable row level security;
revoke all on app_private.historical_match_grant_hold_audit from public,anon,authenticated,service_role;

create or replace view app_private.effective_pilot_members with (security_invoker=true) as
 select m.* from public.pilot_members m
 where m.historical_hold_at is null and
  app_private.pilot_operator_origin_valid(m.user_id,m.source_membership_id,m.source_match_id,m.source_platform);
alter policy current_pilot_operator_origin on public.pilot_members
 using(historical_hold_at is null and
  app_private.pilot_operator_origin_valid(user_id,source_membership_id,source_match_id,source_platform));

do $$
declare definition text:=pg_get_functiondef('app_private.pilot_operator_origin_valid(uuid,uuid,uuid,boolean)'::regprocedure);
 marker constant text:='m.match_id=p_reference and m.user_id=p_user';
begin
 if strpos(definition,marker)=0 then raise exception 'Unexpected reference authorization';end if;
 execute replace(definition,marker,marker||' and m.historical_hold_at is null');
end $$;

create function app_private.set_historical_match_grant_hold(
 p_match uuid,p_account uuid,p_hold boolean,p_reason text
) returns boolean language plpgsql security definer set search_path='' as $$
declare grant_row public.pilot_members;
begin
 if auth.uid() is null or not app_private.is_platform_superadmin()
 then raise exception 'Revisió reservada a l’administració global' using errcode='42501';end if;
 if p_hold is null or p_reason is null or length(btrim(p_reason)) not between 1 and 500
 then raise exception 'Cal indicar el motiu de la restricció o de la represa' using errcode='22023';end if;
 select * into grant_row from public.pilot_members where match_id=p_match and user_id=p_account for update;
 if not found or p_hold and (
  grant_row.source_membership_id is not null or grant_row.source_match_id is not null or grant_row.source_platform
  or exists(select from app_private.historical_match_grant_reviews where match_id=p_match and user_id=p_account)
 ) then raise exception 'Només es poden restringir els permisos d’origen pendent' using errcode='22023';end if;
 if (grant_row.historical_hold_at is not null)=p_hold then return p_hold;end if;
 update public.pilot_members set historical_hold_at=case when p_hold then statement_timestamp() end
 where match_id=p_match and user_id=p_account;
 insert into app_private.historical_match_grant_hold_audit(match_id,user_id,actor_id,held,reason)
 values(p_match,p_account,auth.uid(),p_hold,btrim(p_reason));
 return p_hold;
end $$;

create function public.set_historical_match_grant_hold(p_match uuid,p_account uuid,p_hold boolean,p_reason text)
 returns boolean language sql security invoker set search_path='' as $$
 select app_private.set_historical_match_grant_hold(p_match,p_account,p_hold,p_reason)
$$;
revoke all on function app_private.set_historical_match_grant_hold(uuid,uuid,boolean,text),
 public.set_historical_match_grant_hold(uuid,uuid,boolean,text) from public,anon,authenticated,service_role;
grant execute on function app_private.set_historical_match_grant_hold(uuid,uuid,boolean,text),
 public.set_historical_match_grant_hold(uuid,uuid,boolean,text) to authenticated;

do $$
declare definition text:=pg_get_functiondef('app_private.historical_match_grant_directory()'::regprocedure);
 marker constant text:='''review'',to_jsonb(r),';
begin
 if strpos(definition,marker)=0 then raise exception 'Unexpected historical grant directory';end if;
 execute replace(definition,marker,marker||$fields$
  'held',p.historical_hold_at is not null,
  'hold_history',(select coalesce(jsonb_agg(jsonb_build_object('held',h.held,'reason',h.reason,
    'actor',h.actor_id,'date',h.recorded_at) order by h.id desc),'[]')
   from app_private.historical_match_grant_hold_audit h where h.match_id=p.match_id and h.user_id=p.user_id),
 $fields$);
end $$;
