create table app_private.club_invitation_drafts (
 id uuid primary key default gen_random_uuid(),
 club_id uuid not null references public.clubs(id),
 team_id uuid,
 role text not null,
 email text not null,
 created_by uuid not null,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '48 hours'),
 revoked_at timestamptz,
 foreign key(team_id,club_id) references public.teams(id,club_id)
);
alter table app_private.club_invitation_drafts enable row level security;
revoke all on app_private.club_invitation_drafts from public, anon, authenticated, service_role;
create unique index club_invitation_drafts_pending on app_private.club_invitation_drafts
 (club_id, team_id, role, email) nulls not distinct where revoked_at is null;

create function public.manage_club_invitation_drafts(
 p_club uuid, p_action text, p_email text default null, p_role text default null,
 p_team uuid default null, p_id uuid default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare platform_admin boolean := coalesce(app_private.is_platform_superadmin(),false);
begin
 if auth.uid() is null or not (
  platform_admin or exists (select from public.club_memberships m
   where m.club_id=p_club and m.user_id=auth.uid() and m.team_id is null and m.role='admin')
 ) then raise exception 'Administració del club no autoritzada' using errcode='42501'; end if;

 case p_action
 when 'create' then
  p_email := lower(btrim(p_email));
  if p_email is null or length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or p_role is null or p_role not in ('admin','general_coordinator','section_coordinator','coach','delegate')
    or (p_role='admin' and not platform_admin)
    or ((p_role in ('admin','general_coordinator')) <> (p_team is null))
    or (p_team is not null and not exists(select from public.teams where id=p_team and club_id=p_club))
  then raise exception 'Destinatari, rol o equip no vàlid' using errcode='22023'; end if;
  insert into app_private.club_invitation_drafts(club_id,team_id,role,email,created_by)
   values(p_club,p_team,p_role,p_email,auth.uid())
   on conflict(club_id,team_id,role,email) where revoked_at is null do update
   set expires_at=excluded.expires_at, created_at=excluded.created_at, created_by=excluded.created_by
   where app_private.club_invitation_drafts.expires_at<=now();
 when 'revoke' then
  update app_private.club_invitation_drafts set revoked_at=now()
   where id=p_id and club_id=p_club and revoked_at is null and expires_at>now() and (platform_admin or role<>'admin');
  if not found then raise exception 'Esborrany pendent no disponible' using errcode='42501'; end if;
 when 'list' then null;
 else raise exception 'Acció no vàlida' using errcode='22023';
 end case;
 return (select jsonb_build_object('canAssignAdmin',platform_admin,'drafts',
   coalesce(jsonb_agg(jsonb_build_object('id',d.id,'email',d.email,'role',d.role,'team',t.name,
    'status',case when d.revoked_at is not null then 'revoked' when d.expires_at<=now() then 'expired' else 'pending' end)
    order by d.created_at desc),'[]'))
  from app_private.club_invitation_drafts d left join public.teams t on t.id=d.team_id and t.club_id=d.club_id
  where d.club_id=p_club and (platform_admin or d.role<>'admin'));
end $$;
revoke all on function public.manage_club_invitation_drafts(uuid,text,text,text,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.manage_club_invitation_drafts(uuid,text,text,text,uuid,uuid) to authenticated;
