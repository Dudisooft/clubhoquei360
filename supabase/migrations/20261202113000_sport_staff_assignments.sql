create table app_private.sport_staff_people (
 id uuid primary key default gen_random_uuid(),
 club_id uuid not null references public.clubs(id),
 name text not null check(length(btrim(name)) between 1 and 120),
 unique(id,club_id)
);
create table app_private.sport_staff_assignments (
 id uuid primary key default gen_random_uuid(),
 person_id uuid not null,
 club_id uuid not null,
 team_id uuid not null,
 role text not null check(role in ('coach','delegate','coordinator')),
 assigned_at timestamptz not null default now(),
 assigned_by uuid not null,
 ended_at timestamptz,
 ended_by uuid,
 foreign key(person_id,club_id) references app_private.sport_staff_people(id,club_id),
 foreign key(team_id,club_id) references public.teams(id,club_id)
);
create unique index sport_staff_active_scope on app_private.sport_staff_assignments(person_id,team_id,role)
 where ended_at is null;
alter table app_private.sport_staff_people enable row level security;
alter table app_private.sport_staff_assignments enable row level security;
revoke all on app_private.sport_staff_people, app_private.sport_staff_assignments from public,anon,authenticated,service_role;

create function public.manage_sport_staff(p_club uuid,p_action text,p_person uuid default null,
 p_name text default null,p_team uuid default null,p_role text default null,p_assignment uuid default null)
 returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not (coalesce(app_private.callup_is_club_admin(p_club),false)
  or coalesce(app_private.is_platform_superadmin(),false))
  or not exists(select from public.clubs where id=p_club) then
  raise exception 'Administració del club no autoritzada' using errcode='42501';
 end if;
 case p_action
 when 'create' then
  if p_name is null or length(btrim(p_name)) not between 1 and 120 then
   raise exception 'Nom de tècnic no vàlid' using errcode='22023';end if;
  insert into app_private.sport_staff_people(club_id,name) values(p_club,btrim(p_name));
 when 'assign' then
  if p_role is null or p_role not in ('coach','delegate','coordinator')
   or not exists(select from app_private.sport_staff_people where id=p_person and club_id=p_club)
   or not exists(select from public.teams where id=p_team and club_id=p_club)
  then raise exception 'Responsabilitat o àmbit esportiu no vàlid' using errcode='22023';end if;
  insert into app_private.sport_staff_assignments(person_id,team_id,club_id,role,assigned_by)
   values(p_person,p_team,p_club,p_role,auth.uid())
   on conflict(person_id,team_id,role) where ended_at is null do nothing;
 when 'end' then
  update app_private.sport_staff_assignments set ended_at=now(),ended_by=auth.uid()
   where id=p_assignment and club_id=p_club and ended_at is null;
  if not found then raise exception 'Responsabilitat no disponible' using errcode='42501';end if;
 when 'list' then null;
 else raise exception 'Acció no vàlida' using errcode='22023';
 end case;
 return (select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'assignments',(
   select coalesce(jsonb_agg(jsonb_build_object('id',a.id,'role',a.role,'team',t.name,
    'season',s.label,'assigned_at',a.assigned_at,'ended_at',a.ended_at) order by a.assigned_at,a.id),'[]')
   from app_private.sport_staff_assignments a join public.teams t on t.id=a.team_id and t.club_id=a.club_id
   left join public.seasons s on s.id=t.season_id and s.club_id=a.club_id
   where a.person_id=p.id and a.club_id=p.club_id
  )) order by p.name,p.id),'[]') from app_private.sport_staff_people p where p.club_id=p_club);
end $$;
revoke all on function public.manage_sport_staff(uuid,text,uuid,text,uuid,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.manage_sport_staff(uuid,text,uuid,text,uuid,text,uuid) to authenticated;
