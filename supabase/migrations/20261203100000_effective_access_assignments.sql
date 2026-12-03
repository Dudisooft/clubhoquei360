alter table public.club_memberships
 add column if not exists id uuid not null default gen_random_uuid(),
 add column suspended_at timestamptz,
 add column revoked_at timestamptz,
 add column access_until timestamptz;

create view app_private.effective_club_memberships with (security_invoker=true) as
 select * from public.club_memberships
 where suspended_at is null and revoked_at is null and (access_until is null or access_until>statement_timestamp());
revoke all on app_private.effective_club_memberships from public,anon,authenticated,service_role;
grant select on app_private.effective_club_memberships to authenticated;

create policy active_club_memberships on public.club_memberships as restrictive for select to authenticated
 using(suspended_at is null and revoked_at is null and (access_until is null or access_until>statement_timestamp()));

-- Rebind the existing authorization routines without changing their role
-- hierarchy. The invitation's raw membership check still prevents duplicates.
do $$
declare routine record;
begin
 for routine in
  select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','app_private') and p.prosrc like '%public.club_memberships%'
   and p.proname in ('calendar_can_read','callup_can_edit','callup_can_publish','callup_is_club_admin',
    'callup_team_role','can_access_player_sports_notes','has_club_role','has_team_role','mode_context',
    'set_callup_section_category','stats_grant_before_temporary','temporary_can_manage',
    'club_access_directory','lab_invitation_history','manage_club_invitation_drafts','manage_lab_invitation',
    'workspace_roles','workspace_scoped_roles','federation_request_team_sync','federation_can_manage_team')
 loop
  execute replace(pg_get_functiondef(routine.oid),'public.club_memberships','app_private.effective_club_memberships');
 end loop;
end $$;

do $$
begin
 if exists(select from pg_policies where schemaname='public' and tablename='discipline_rule_sets'
  and policyname='discipline_rules_staff_read') then
  alter policy discipline_rules_staff_read on public.discipline_rule_sets
   using(exists(select from app_private.effective_club_memberships m where m.user_id=auth.uid()
    and m.role in ('admin','general_coordinator','section_coordinator','coach','delegate')));
 end if;
end $$;

create table app_private.access_assignment_history (
 id bigint generated always as identity primary key,
 assignment_id uuid not null,
 club_id uuid not null,
 actor_id uuid not null,
 action text not null,
 reason text not null check(length(btrim(reason)) between 1 and 500),
 previous_state jsonb not null,
 new_state jsonb not null,
 changed_at timestamptz not null default now()
);
alter table app_private.access_assignment_history enable row level security;
revoke all on app_private.access_assignment_history from public,anon,authenticated,service_role;

create function public.manage_access_assignments(p_club uuid,p_assignment uuid default null,
 p_action text default 'list',p_reason text default null,p_access_until timestamptz default null)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare previous public.club_memberships; updated public.club_memberships;
 platform boolean := coalesce(app_private.is_platform_superadmin(),false);
begin
 if auth.uid() is null or not(platform or app_private.callup_is_club_admin(p_club))
 then raise exception 'Administració del club no autoritzada' using errcode='42501';end if;
 if p_action<>'list' then
  select * into previous from public.club_memberships where id=p_assignment and club_id=p_club for update;
  if previous.id is null or previous.user_id=auth.uid() or (previous.role='admin' and not platform)
  then raise exception 'Assignació no administrable' using errcode='42501';end if;
  if previous.revoked_at is not null or p_action not in ('suspend','resume','revoke','set_expiry')
   or p_reason is null or length(btrim(p_reason)) not between 1 and 500
   or (p_action='set_expiry' and p_access_until<=statement_timestamp())
  then raise exception 'Canvi d’assignació no vàlid' using errcode='22023';end if;

  update public.club_memberships set
   suspended_at=case p_action when 'suspend' then coalesce(previous.suspended_at,statement_timestamp())
    when 'resume' then null else previous.suspended_at end,
   revoked_at=case when p_action='revoke' then statement_timestamp() else previous.revoked_at end,
   access_until=case when p_action='set_expiry' then p_access_until else previous.access_until end
   where id=previous.id returning * into updated;
  if to_jsonb(previous)<>to_jsonb(updated) then
   insert into app_private.access_assignment_history(assignment_id,club_id,actor_id,action,reason,previous_state,new_state)
    values(previous.id,p_club,auth.uid(),p_action,btrim(p_reason),to_jsonb(previous),to_jsonb(updated));
  end if;
 end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',m.id,'account',m.user_id,'role',m.role,
  'team',t.name,'season',s.label,'access_until',m.access_until,'status',case
   when m.revoked_at is not null then 'revoked' when m.suspended_at is not null then 'suspended'
   when m.access_until<=statement_timestamp() then 'expired' else 'active' end,
  'history',(select coalesce(jsonb_agg(jsonb_build_object('actor',h.actor_id,'date',h.changed_at,
   'reason',h.reason,'action',h.action) order by h.id desc),'[]')
   from app_private.access_assignment_history h where h.assignment_id=m.id and h.club_id=m.club_id))
  order by m.user_id,m.role,t.name),'[]')
  from public.club_memberships m left join public.teams t on t.id=m.team_id and t.club_id=m.club_id
  left join public.seasons s on s.id=t.season_id and s.club_id=m.club_id
  where m.club_id=p_club and (platform or m.role<>'admin'));
end $$;
revoke all on function public.manage_access_assignments(uuid,uuid,text,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.manage_access_assignments(uuid,uuid,text,text,timestamptz) to authenticated;
