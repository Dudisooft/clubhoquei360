create table app_private.player_federation_documents (
 club_id uuid not null references public.clubs(id),
 player_id uuid not null,
 pdf bytea not null check (octet_length(pdf) between 8 and 1048576 and substring(pdf from 1 for 5)=decode('255044462d','hex')),
 reviewed_at timestamptz not null default now(),
 primary key (club_id,player_id)
);
alter table app_private.player_federation_documents enable row level security;
revoke all on app_private.player_federation_documents from public,anon,authenticated,service_role;

create function public.callup_federation_documents(p_fixture uuid,p_team uuid,p_player uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare access jsonb; club uuid; result jsonb;
begin
 if auth.uid() is null then raise exception 'Fitxes no autoritzades' using errcode='42501';end if;
 access:=app_private.read_callup_workflow(p_fixture,p_team);
 club:=(access#>>'{fixture,club_id}')::uuid;
 if club is null or access#>>'{callup,published}' is distinct from 'true'
    or not (app_private.is_platform_superadmin() or app_private.callup_is_club_admin(club)
      or app_private.callup_can_edit(club,p_team)
      or app_private.callup_team_role(club,p_team,'coach')
      or app_private.callup_team_role(club,p_team,'delegate')) then
  raise exception 'Fitxes no autoritzades' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.value->>'id','name',p.value->>'full_name',
  'available',d.player_id is not null,'pdf',case when p_player is not null then encode(d.pdf,'base64') end)
  order by p.ordinality),'[]'::jsonb) into result
 from jsonb_array_elements(access#>'{callup,players}') with ordinality p(value,ordinality)
 left join app_private.player_federation_documents d on d.club_id=club and d.player_id=(p.value->>'id')::uuid
 where p_player is null or (p.value->>'id')::uuid=p_player;
 if p_player is not null and result='[]'::jsonb then
  raise exception 'Fitxa no autoritzada' using errcode='42501';
 end if;
 return result;
end $$;
revoke all on function public.callup_federation_documents(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.callup_federation_documents(uuid,uuid,uuid) to authenticated;
