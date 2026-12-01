create table app_private.lab_invitation_history (
 id bigint generated always as identity primary key,
 invitation_id uuid not null,
 club_id uuid not null,
 account_id uuid,
 actor_id uuid,
 action text not null check (action in ('issued','accepted','suspended','resumed','revoked','renewed')),
 recorded_at timestamptz not null default now(),
 access_until timestamptz
);
alter table app_private.lab_invitation_history enable row level security;
revoke all on app_private.lab_invitation_history from public,anon,authenticated,service_role;

create function app_private.record_lab_invitation_change() returns trigger
 language plpgsql security definer set search_path='' as $$
declare event text;
begin
 event:=case
  when old.revoked_at is null and new.revoked_at is not null then 'revoked'
  when old.accepted_at is null and new.accepted_at is not null then 'accepted'
  when old.suspended is distinct from new.suspended then case when new.suspended then 'suspended' else 'resumed' end
  when old.token_digest is distinct from new.token_digest and new.token_digest is not null then 'issued'
  when old.expires_at is distinct from new.expires_at then 'renewed'
 end;
 if event is not null then
  insert into app_private.lab_invitation_history(invitation_id,club_id,account_id,actor_id,action,access_until)
   values(new.id,new.club_id,new.account_id,auth.uid(),event,new.access_until);
 end if;
 return null;
end $$;
revoke all on function app_private.record_lab_invitation_change() from public,anon,authenticated,service_role;
create trigger record_lab_invitation_change after update on app_private.club_invitation_drafts
 for each row execute function app_private.record_lab_invitation_change();

create function public.lab_invitation_history(p_club uuid,p_invitation uuid) returns jsonb
 language plpgsql stable security definer set search_path='' as $$
declare platform boolean := coalesce(app_private.is_platform_superadmin(),false);
begin
 if auth.uid() is null or not (
  platform or exists(select from public.club_memberships
   where user_id=auth.uid() and club_id=p_club and team_id is null and role='admin')
 ) then raise exception 'Historial no autoritzat' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('action',h.action,'at',h.recorded_at,
   'actor',h.actor_id,'access_until',h.access_until) order by h.id),'[]')
  from app_private.lab_invitation_history h join app_private.club_invitation_drafts d on d.id=h.invitation_id
  where h.club_id=p_club and h.invitation_id=p_invitation and (platform or d.role<>'admin'));
end $$;
revoke all on function public.lab_invitation_history(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.lab_invitation_history(uuid,uuid) to authenticated;
