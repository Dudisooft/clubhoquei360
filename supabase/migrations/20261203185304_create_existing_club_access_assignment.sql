create function public.create_existing_club_access_assignment(
 p_club uuid,p_account uuid,p_role text,p_team uuid,p_reason text,p_access_until timestamptz default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 created public.club_memberships;
 platform boolean := coalesce(app_private.is_platform_superadmin(),false);
begin
 if auth.uid() is null or not(platform or app_private.callup_is_club_admin(p_club))
  or p_account=auth.uid() or (p_role='admin' and not platform)
 then raise exception 'Assignació no autoritzada' using errcode='42501';end if;

 if p_role is null or not (
  (p_role in ('admin','general_coordinator') and p_team is null)
  or (p_role in ('section_coordinator','coach','delegate','registrar') and p_team is not null)
 ) or p_reason is null or length(btrim(p_reason)) not between 1 and 500
  or p_access_until<=statement_timestamp()
 then raise exception 'Rol, abast, motiu o caducitat no vàlids' using errcode='22023';end if;

 -- Lock the supporting affiliation so it stays valid until the new grant is recorded.
 perform 1 from app_private.effective_club_memberships
 where club_id=p_club and user_id=p_account and (platform or role<>'admin')
 order by id limit 1 for update;
 if not found or (p_team is not null and not exists(
  select from public.teams where id=p_team and club_id=p_club
 ))
 then raise exception 'Compte o equip fora del club administrable' using errcode='42501';end if;

 if exists(select from public.club_memberships
  where club_id=p_club and user_id=p_account and role=p_role and team_id is not distinct from p_team)
 then raise exception 'L’assignació ja consta a l’historial del compte' using errcode='23505';end if;

 insert into public.club_memberships(club_id,user_id,role,team_id,access_until)
 values(p_club,p_account,p_role,p_team,p_access_until) returning * into created;
 insert into app_private.access_assignment_history(assignment_id,club_id,actor_id,action,reason,previous_state,new_state)
 values(created.id,p_club,auth.uid(),'create',btrim(p_reason),'{}',to_jsonb(created));
 return public.manage_access_assignments(p_club);
end $$;
revoke all on function public.create_existing_club_access_assignment(uuid,uuid,text,uuid,text,timestamptz)
 from public,anon,authenticated,service_role;
grant execute on function public.create_existing_club_access_assignment(uuid,uuid,text,uuid,text,timestamptz)
 to authenticated;
