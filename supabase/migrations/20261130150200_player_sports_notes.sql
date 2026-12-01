create table app_private.player_sports_notes (
 id uuid primary key,
 club_id uuid not null references public.clubs(id) on delete restrict,
 team_id uuid not null references public.teams(id) on delete restrict,
 player_id uuid not null references public.federation_players(id) on delete restrict,
 author_id uuid not null,
 author_label text not null,
 body text not null check (char_length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default clock_timestamp()
);
create index player_sports_notes_scope on app_private.player_sports_notes(club_id,team_id,player_id,created_at desc);
alter table app_private.player_sports_notes enable row level security;
revoke all on app_private.player_sports_notes from public,anon,authenticated,service_role;

create function app_private.can_access_player_sports_notes(p_club uuid,p_team uuid,p_player uuid)
returns boolean language sql stable set search_path='' as $$
 select auth.uid() is not null and exists (
  select 1 from public.teams t
  join public.federation_team_entries e on e.club_team_id=t.id
  join public.federation_competitions c on c.id=e.competition_id and c.club_id=t.club_id and c.season_id=t.season_id
  join public.federation_team_roster r on r.entry_id=e.id and r.player_id=p_player and r.role='player'
  where t.id=p_team and t.club_id=p_club and r.raw_data->>'active_in_latest_roster' is distinct from 'false'
  and (
   app_private.callup_can_publish(p_club)
   or app_private.callup_team_role(p_club,p_team,'coach')
   or app_private.callup_team_role(p_club,p_team,'section_coordinator')
   or exists (
    select 1 from app_private.callup_section_categories a
    join public.club_memberships m on m.user_id=a.user_id and m.club_id=a.club_id
    where a.user_id=auth.uid() and a.club_id=p_club and a.season_id=t.season_id
      and a.category=lower(btrim(t.category)) and m.role='section_coordinator'
   )
  )
 )
$$;

create function public.read_player_sports_notes(p_club uuid,p_team uuid,p_player uuid)
returns table (author_label text,body text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not app_private.can_access_player_sports_notes(p_club,p_team,p_player) then
  raise exception 'Anotacions esportives no autoritzades' using errcode='42501';
 end if;
 return query select n.author_label,n.body,n.created_at from app_private.player_sports_notes n
 where n.club_id=p_club and n.team_id=p_team and n.player_id=p_player
 order by n.created_at desc,n.id;
end
$$;

create function public.add_player_sports_note(p_club uuid,p_team uuid,p_player uuid,p_id uuid,p_body text)
returns void language plpgsql security definer set search_path='' as $$
declare author uuid:=auth.uid(); label text; content text:=btrim(p_body);
begin
 if not app_private.can_access_player_sports_notes(p_club,p_team,p_player) then
  raise exception 'Anotacions esportives no autoritzades' using errcode='42501';
 end if;
 if p_id is null or content is null or char_length(content) not between 1 and 2000 then
  raise exception 'L’anotació ha de tenir entre 1 i 2.000 caràcters' using errcode='22023';
 end if;
 select nullif(btrim(p.display_name),'') into label from public.profiles p where p.user_id=author;
 label:=coalesce(label,'Responsable esportiu');
 insert into app_private.player_sports_notes(id,club_id,team_id,player_id,author_id,author_label,body)
 values(p_id,p_club,p_team,p_player,author,label,content) on conflict(id) do nothing;
 if not found and not exists (
  select 1 from app_private.player_sports_notes n
  where n.id=p_id and n.club_id=p_club and n.team_id=p_team and n.player_id=p_player
    and n.author_id=author and n.body=content
 ) then raise exception 'Identificador d’anotació no disponible' using errcode='22023'; end if;
end
$$;

revoke all on function app_private.can_access_player_sports_notes(uuid,uuid,uuid),
 public.read_player_sports_notes(uuid,uuid,uuid),public.add_player_sports_note(uuid,uuid,uuid,uuid,text)
 from public,anon,authenticated,service_role;
grant execute on function public.read_player_sports_notes(uuid,uuid,uuid),
 public.add_player_sports_note(uuid,uuid,uuid,uuid,text) to authenticated;
