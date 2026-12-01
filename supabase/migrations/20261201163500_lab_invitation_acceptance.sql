alter table app_private.club_invitation_drafts
 add column token_digest bytea,
 add column accepted_at timestamptz,
 add column account_id uuid references auth.users(id),
 add column access_until timestamptz,
 add column suspended boolean not null default false;
create unique index club_invitation_account on app_private.club_invitation_drafts(account_id) where account_id is not null;
create unique index club_invitation_token on app_private.club_invitation_drafts(token_digest) where token_digest is not null;

create function public.manage_lab_invitation(p_id uuid,p_action text,p_digest text default null,p_access_until timestamptz default null)
 returns text language plpgsql security definer set search_path='' as $$
declare invitation app_private.club_invitation_drafts;
 platform boolean := coalesce(app_private.is_platform_superadmin(),false);
begin
 select * into invitation from app_private.club_invitation_drafts where id=p_id for update;
 if auth.uid() is null or invitation.id is null or not (
  platform or (invitation.role<>'admin' and exists(select from public.club_memberships
   where user_id=auth.uid() and club_id=invitation.club_id and team_id is null and role='admin'))
 ) or invitation.email !~ '^[a-z0-9._+-]+@example[.]invalid$'
 then raise exception 'Invitació de laboratori no autoritzada' using errcode='42501';end if;
 if p_action='issue' and current_setting('ch360.lab_session_checked',true)='yes'
   and invitation.accepted_at is null and invitation.revoked_at is null and invitation.expires_at>now()
   and p_digest ~ '^[0-9a-f]{64}$' and (p_access_until is null or p_access_until>now()) then
  update app_private.club_invitation_drafts set token_digest=decode(p_digest,'hex'),access_until=p_access_until where id=p_id;
  return invitation.email;
 elsif p_action in ('suspend','resume','revoke') and invitation.revoked_at is null then
  update app_private.club_invitation_drafts set suspended=p_action='suspend',
   revoked_at=case when p_action='revoke' then now() end where id=p_id;
  return p_action;
 end if;
 raise exception 'Estat d’invitació no vàlid' using errcode='22023';
end $$;

create function public.accept_lab_invitation(p_token text) returns uuid
 language plpgsql security definer set search_path='' as $$
declare invitation app_private.club_invitation_drafts;
 actor uuid := auth.uid();
begin
 if current_setting('ch360.lab_session_checked',true) is distinct from 'yes'
  or actor is null or p_token is null or p_token !~ '^[0-9a-f]{64}$' then
  raise exception 'Invitació no disponible' using errcode='42501';end if;
 select * into invitation from app_private.club_invitation_drafts
  where token_digest=sha256(convert_to(p_token,'UTF8')) for update;
 if invitation.id is null or invitation.accepted_at is not null or invitation.revoked_at is not null
  or invitation.suspended or invitation.expires_at<=now() or invitation.access_until<=now()
  or not exists(select from auth.users u where u.id=actor and u.email_confirmed_at is not null
    and lower(u.email)=invitation.email)
  or app_private.is_platform_superadmin()
  or exists(select from public.club_memberships where user_id=actor)
 then raise exception 'Invitació no disponible' using errcode='42501';end if;
 insert into public.club_memberships(club_id,user_id,role,team_id)
  values(invitation.club_id,actor,invitation.role,invitation.team_id);
 update app_private.club_invitation_drafts set account_id=actor,accepted_at=now(),token_digest=null where id=invitation.id;
 return invitation.club_id;
end $$;

create function public.lab_session_allowed() returns boolean
 language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and not exists(
  select from app_private.club_invitation_drafts where account_id=auth.uid() and
   (suspended or revoked_at is not null or access_until<=now())
 )
$$;
revoke all on function public.manage_lab_invitation(uuid,text,text,timestamptz),
 public.accept_lab_invitation(text),public.lab_session_allowed() from public,anon,authenticated,service_role;
grant execute on function public.manage_lab_invitation(uuid,text,text,timestamptz),
 public.accept_lab_invitation(text),public.lab_session_allowed() to authenticated;

create function public.enforce_lab_session() returns void
 language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is not null and not public.lab_session_allowed() then
  raise exception 'Accés de laboratori inactiu' using errcode='42501';
 end if;
 perform set_config('ch360.lab_session_checked','yes',true);
end $$;
revoke all on function public.enforce_lab_session() from public,anon,authenticated,service_role;
grant execute on function public.enforce_lab_session() to anon,authenticated;

create or replace function public.manage_club_invitation_drafts(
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
   set expires_at=excluded.expires_at, created_at=excluded.created_at, created_by=excluded.created_by,
       token_digest=null, access_until=null, suspended=false
   where app_private.club_invitation_drafts.expires_at<=now() and app_private.club_invitation_drafts.accepted_at is null;
 when 'revoke' then
  update app_private.club_invitation_drafts set revoked_at=now()
   where id=p_id and club_id=p_club and revoked_at is null and accepted_at is null and expires_at>now() and (platform_admin or role<>'admin');
  if not found then raise exception 'Esborrany pendent no disponible' using errcode='42501'; end if;
 when 'list' then null;
 else raise exception 'Acció no vàlida' using errcode='22023';
 end case;
 return (select jsonb_build_object('canAssignAdmin',platform_admin,'drafts',
   coalesce(jsonb_agg(jsonb_build_object('id',d.id,'email',d.email,'role',d.role,'team',t.name,
    'status',case when d.revoked_at is not null then 'revoked' when d.accepted_at is not null then
     case when d.access_until<=now() then 'expired' when d.suspended then 'suspended' else 'accepted' end
     when d.expires_at<=now() then 'expired' else 'pending' end)
    order by d.created_at desc),'[]'))
  from app_private.club_invitation_drafts d left join public.teams t on t.id=d.team_id and t.club_id=d.club_id
  where d.club_id=p_club and (platform_admin or d.role<>'admin'));
end $$;
