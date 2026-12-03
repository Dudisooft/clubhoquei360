alter table public.pilot_members
 add column source_membership_id uuid,
 add column source_match_id uuid,
 add column source_platform boolean not null default false,
 add constraint pilot_member_single_origin
 check (num_nonnulls(source_membership_id,source_match_id,nullif(source_platform,false))<=1),
 add constraint pilot_member_distinct_source_match check (source_match_id<>match_id);

create function app_private.pilot_operator_origin_valid(
 p_user uuid,p_membership uuid,p_reference uuid,p_platform boolean
) returns boolean language sql stable security definer set search_path='' as $$
 select case
  when not (p_user is not distinct from auth.uid()) then
   p_membership is null and p_reference is null and not p_platform
  when p_platform then app_private.is_platform_superadmin()
  when p_membership is not null then exists(
   select from app_private.effective_club_memberships m
   where m.id=p_membership and m.user_id=p_user and m.role='general_coordinator' and m.team_id is null
  )
  when p_reference is not null then exists(
   select from public.pilot_members m
   where m.match_id=p_reference and m.user_id=p_user and m.role='operator'
    and m.source_membership_id is null and m.source_match_id is null and not m.source_platform
  )
  else true
 end
$$;
revoke all on function app_private.pilot_operator_origin_valid(uuid,uuid,uuid,boolean) from public,anon;
grant execute on function app_private.pilot_operator_origin_valid(uuid,uuid,uuid,boolean) to authenticated;

create view app_private.effective_pilot_members with (security_invoker=true) as
 select * from public.pilot_members m
 where app_private.pilot_operator_origin_valid(m.user_id,m.source_membership_id,m.source_match_id,m.source_platform);
revoke all on app_private.effective_pilot_members from public,anon;
grant select on app_private.effective_pilot_members to authenticated;
create policy current_pilot_operator_origin on public.pilot_members as restrictive for select to authenticated
 using(app_private.pilot_operator_origin_valid(user_id,source_membership_id,source_match_id,source_platform));

-- A direct reference is kept only for the existing reference-based workflow.
-- Derived rows can operate their own context but cannot seed another match.
do $$
declare routine record; definition text; command text;
  original_insert constant text := 'insert into public.pilot_members(match_id,user_id,role) values(target,actor,''operator'') on conflict(match_id,user_id) do nothing;';
begin
 for routine in
  select p.oid,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','app_private') and p.prosrc ~* 'from public\.pilot_members\M'
   and p.proname in ('basic_open_catalogue','callup_roster_evidence','match_activate_catalogue',
    'match_mode_access','match_mode_access_before_temporary','mode_basic_calendar_ready','mode_basic_correction_target',
    'mode_context','mode_official_operator','mode_operator_eligible','pilot_can_prepare_before_modes',
    'stats_grant_before_temporary','match_preparation_draft')
 loop
  definition:=replace(pg_get_functiondef(routine.oid),'from public.pilot_members','from app_private.effective_pilot_members');
  if routine.proname='basic_open_catalogue' then
   definition:=replace(definition,'m.match_id=p_reference and m.user_id=actor and m.role=''operator''',
    'm.match_id=p_reference and m.user_id=actor and m.role=''operator'' and m.source_membership_id is null and m.source_match_id is null and not m.source_platform');
   command:=$insert$
    insert into public.pilot_members(match_id,user_id,role,source_match_id,source_platform)
    values(target,actor,'operator',case when not app_private.is_platform_superadmin() and target<>p_reference then p_reference end,app_private.is_platform_superadmin())
    on conflict(match_id,user_id) do nothing;
   $insert$;
  elsif routine.proname='match_activate_catalogue' then
   command:=$insert$
    insert into public.pilot_members(match_id,user_id,role,source_membership_id,source_platform)
    select target,actor,'operator',origin.id,origin.platform from (
     select null::uuid id,true platform where app_private.is_platform_superadmin()
     union all
     select id,false from app_private.effective_club_memberships
     where user_id=actor and club_id=c.club_id and team_id is null and role='general_coordinator'
      and not app_private.is_platform_superadmin()
    ) origin order by origin.id limit 1
    on conflict(match_id,user_id) do nothing;
   $insert$;
  elsif routine.proname='mode_operator_eligible' then
   -- A grant for one match is sufficient only for that match in the current workflow.
   definition:=$function$
    create or replace function app_private.mode_operator_eligible(p_context jsonb) returns boolean
    language sql stable security definer set search_path='' as $body$
     select auth.uid() is not null and coalesce((p_context->>'read')::boolean,false) and (
      coalesce((p_context->>'privileged')::boolean,false) or exists(
       select from app_private.effective_pilot_members m
       where m.match_id=(p_context->>'operational')::uuid and m.user_id=auth.uid() and m.role='operator'
      ))
    $body$
   $function$;
  end if;
  if routine.proname in ('basic_open_catalogue','match_activate_catalogue') then
   if strpos(definition,original_insert)=0 then raise exception 'Unexpected operator insert in %',routine.proname;end if;
   definition:=replace(definition,original_insert,command);
   if routine.proname='match_activate_catalogue' then
    definition:=replace(definition,'return target;',$check$
     if not app_private.is_platform_superadmin() and not coalesce((ctx->>'privileged')::boolean,false)
      and target is distinct from (ctx->>'operational')::uuid
     then raise exception 'Match grant only applies to its own context' using errcode='42501';end if;
     return target;
    $check$);
   end if;
  end if;
  execute definition;
 end loop;
end $$;
