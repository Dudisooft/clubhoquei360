create function app_private.callup_can_read_assigned_roster(p_club uuid,p_team uuid)
returns boolean language sql stable set search_path='' as $$
 select app_private.callup_team_role(p_club,p_team,'coach')
     or app_private.callup_team_role(p_club,p_team,'delegate')
$$;
revoke all on function app_private.callup_can_read_assigned_roster(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function app_private.read_callup_team_roster(p_team uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare club uuid;
begin
 select t.club_id into club from public.teams t where t.id=p_team;
 if auth.uid() is null or club is null or not app_private.callup_can_read_assigned_roster(club,p_team) then
  raise exception 'Cal una assignació activa d’entrenador o delegat de l’equip.' using errcode='42501';
 end if;
 return coalesce((select jsonb_agg(to_jsonb(c) order by c.full_name,c.id)
  from app_private.callup_candidates(p_team) c where not c.reinforcement),'[]');
end $$;

do $$
declare definition text:=pg_get_functiondef('app_private.club_setup_access()'::regprocedure);
 marker text:='app_private.callup_team_role(t.club_id,t.id,''coach'') can_read_roster';
begin
 if strpos(definition,marker)=0 then raise exception 'Unexpected roster capability in club setup access'; end if;
 execute replace(definition,marker,'app_private.callup_can_read_assigned_roster(t.club_id,t.id) can_read_roster');
end $$;
