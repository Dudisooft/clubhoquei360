-- An undated calendar item remains readable, but cannot create a scheduled record.
create or replace function app_private.match_mode_access_with_schedule(p_catalogue uuid,p_match uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select case when (capabilities->>'read')::boolean and p_catalogue is not null and capabilities->>'operational' is null and
   exists(select 1 from public.federation_matches where id=p_catalogue and federation_start_at is null)
 then capabilities || jsonb_build_object('activate_base',false,'activate_advanced',false,'activation_requires_date',true)
 else capabilities end
 from (select app_private.match_mode_access(p_catalogue,p_match) as capabilities) checked
$$;

revoke all on function app_private.match_mode_access_with_schedule(uuid,uuid) from public,anon;
grant execute on function app_private.match_mode_access_with_schedule(uuid,uuid) to authenticated;

create or replace function public.match_mode_access(p_catalogue uuid default null,p_match uuid default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 select app_private.match_mode_access_with_schedule(p_catalogue,p_match)
$$;

create or replace function public.match_activate_catalogue(p_catalogue uuid,p_mode text,p_practice boolean default false)
returns uuid language plpgsql security invoker set search_path='' as $$
begin
 if (public.match_mode_access(p_catalogue,null)->>'activation_requires_date')::boolean is true then
  raise exception 'El partit encara no té data publicada.' using errcode='22023';
 end if;
 return app_private.match_activate_catalogue(p_catalogue,p_mode,p_practice);
end
$$;
