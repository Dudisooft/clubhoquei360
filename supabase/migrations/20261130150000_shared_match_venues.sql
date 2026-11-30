create table app_private.club_venues (
 id uuid primary key default gen_random_uuid(),
 club_id uuid not null references public.clubs(id),
 federation text not null,
 host_key text not null,
 name text not null check (length(name) between 1 and 200),
 address text check (length(address) <= 350),
 maps_url text not null check (length(maps_url) <= 2048 and maps_url ~* '^https://(maps\.app\.goo\.gl/|maps\.google\.com/|goo\.gl/maps/|(www\.)?google\.com/maps([/?#]|$))' and maps_url !~ '[[:space:]\\]'),
 status text not null check (status in ('usual','alternative','closed','works','verified')),
 verified_at timestamptz not null default now(),
 verified_by uuid not null,
 unique (id,club_id),
 unique (club_id,federation,host_key,maps_url)
);
create unique index club_venues_one_usual on app_private.club_venues(club_id,federation,host_key) where status='usual';
create table app_private.fixture_venue_choices (
 fixture_id uuid primary key references public.federation_matches(id),
 club_id uuid not null,
 venue_id uuid not null,
 verified_at timestamptz not null default now(),
 verified_by uuid not null,
 foreign key (venue_id,club_id) references app_private.club_venues(id,club_id)
);
alter table app_private.club_venues enable row level security;
alter table app_private.fixture_venue_choices enable row level security;
revoke all on app_private.club_venues,app_private.fixture_venue_choices from public,anon,authenticated,service_role;

create function app_private.venue_fixture_scope(p_fixture uuid)
returns table (club_id uuid,federation text,host_key text,host_name text)
language sql stable security invoker set search_path='' as $$
 select c.club_id,c.federation,
 case when f.raw_data->>'home_club_id' ~ '^[0-9]+$' then 'club:'||(f.raw_data->>'home_club_id')
      when f.raw_data->>'home_crest' ~ '^https://(sidgad\.cloud|www\.server2\.sidgad\.es)/(fecapa|rfep)/images/logos_clubes/[0-9]+(_[0-9]+)?\.png$'
       then 'club:'||substring(f.raw_data->>'home_crest' from '/([0-9]+)(?:_[0-9]+)?\.png$')
      when f.raw_data->>'home_team_id' ~ '^[0-9]+$' then 'team:'||(f.raw_data->>'home_team_id')
      else 'fixture:'||f.id::text end,
 coalesce(nullif(trim(f.raw_data->>'home_club_name'),''),f.home_team)
 from public.federation_matches f
 join public.federation_groups g on g.id=f.group_id
 join public.federation_competitions c on c.id=g.competition_id
 where f.id=p_fixture and exists(select from public.match_whatsapp_teams(p_fixture) t where t.club_id=c.club_id)
$$;

create function public.read_match_venues(p_fixture uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare scope record; chosen uuid; options jsonb;
begin
 select * into scope from app_private.venue_fixture_scope(p_fixture);
 if not found then raise exception 'Partit no autoritzat' using errcode='42501'; end if;
 select c.venue_id into chosen from app_private.fixture_venue_choices c
 join app_private.club_venues v on v.id=c.venue_id and v.club_id=c.club_id
 where c.fixture_id=p_fixture and c.club_id=scope.club_id;
 select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'name',v.name,'address',v.address,
  'maps_url',v.maps_url,'status',v.status,'verified_at',v.verified_at,'selected',v.id is not distinct from chosen)
  order by (v.id is not distinct from chosen) desc,v.name,v.id),'[]'::jsonb)
 into options from app_private.club_venues v
 where v.club_id=scope.club_id and v.federation=scope.federation and v.host_key=scope.host_key;
 return jsonb_build_object('host_name',scope.host_name,'options',options);
end $$;

create function public.save_match_venue(p_fixture uuid,p_name text,p_address text,p_maps_url text,
 p_status text,p_assign boolean,p_venue uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare scope record; venue_id uuid; previous_location jsonb; current_location jsonb;
begin
 select * into scope from app_private.venue_fixture_scope(p_fixture);
 if not found then raise exception 'Partit no autoritzat' using errcode='42501'; end if;
 if p_status is null or p_status not in ('usual','alternative','closed','works','verified')
    or p_assign is null or (p_assign and p_status in ('closed','works')) then
  raise exception 'Estat de pavelló no vàlid' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(scope.club_id::text||':'||scope.federation||':'||scope.host_key,0));
 select jsonb_build_object('venue',v.name,'maps_url',v.maps_url,'status',v.status) into previous_location
 from app_private.fixture_venue_choices c join app_private.club_venues v on v.id=c.venue_id and v.club_id=c.club_id
 where c.fixture_id=p_fixture;
 if p_status='usual' and exists(select from app_private.club_venues v
  where v.club_id=scope.club_id and v.federation=scope.federation and v.host_key=scope.host_key
  and v.status='usual' and v.id is distinct from p_venue and v.maps_url is distinct from trim(p_maps_url)) then
  raise exception 'Ja hi ha un pavelló habitual. Tria una ubicació alternativa.' using errcode='22023';
 end if;
 if p_venue is null then
  insert into app_private.club_venues(club_id,federation,host_key,name,address,maps_url,status,verified_by)
  values(scope.club_id,scope.federation,scope.host_key,trim(p_name),nullif(trim(p_address),''),trim(p_maps_url),p_status,auth.uid())
  on conflict (club_id,federation,host_key,maps_url) do nothing
  returning id into venue_id;
  if not found then raise exception 'Selecciona el pavelló existent abans de modificar-lo.' using errcode='22023'; end if;
 else
  if p_assign and exists(select from app_private.club_venues v
   where v.id=p_venue and v.club_id=scope.club_id and v.federation=scope.federation and v.host_key=scope.host_key
   and v.status='usual' and (v.name is distinct from trim(p_name) or v.maps_url is distinct from trim(p_maps_url))) then
   raise exception 'Desa l’excepció com a pavelló nou, sense modificar l’habitual.' using errcode='22023';
  end if;
  update app_private.club_venues v set name=trim(p_name),address=nullif(trim(p_address),''),
   maps_url=trim(p_maps_url),status=p_status,verified_at=now(),verified_by=auth.uid()
  where v.id=p_venue and v.club_id=scope.club_id and v.federation=scope.federation and v.host_key=scope.host_key
  returning v.id into venue_id;
  if not found then raise exception 'Pavelló no autoritzat' using errcode='42501'; end if;
 end if;
 if p_assign then
  insert into app_private.fixture_venue_choices(fixture_id,club_id,venue_id,verified_by)
  values(p_fixture,scope.club_id,venue_id,auth.uid())
  on conflict (fixture_id) do update set venue_id=excluded.venue_id,verified_at=now(),verified_by=excluded.verified_by;
 end if;
 select jsonb_build_object('venue',v.name,'maps_url',v.maps_url,'status',v.status) into current_location
 from app_private.fixture_venue_choices c join app_private.club_venues v on v.id=c.venue_id and v.club_id=c.club_id
 where c.fixture_id=p_fixture;
 if previous_location is distinct from current_location and
    to_regprocedure('app_private.calendar_note_location(uuid,jsonb,jsonb)') is not null then
  perform app_private.calendar_note_location(p_fixture,previous_location,current_location);
 end if;
 return public.read_match_venues(p_fixture);
end $$;

revoke all on function app_private.venue_fixture_scope(uuid),public.read_match_venues(uuid),
 public.save_match_venue(uuid,text,text,text,text,boolean,uuid) from public,anon,authenticated,service_role;
grant execute on function public.read_match_venues(uuid),public.save_match_venue(uuid,text,text,text,text,boolean,uuid) to authenticated;
