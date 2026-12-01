-- Remove only client TRUNCATE. Leave service roles and row-level DML unchanged.
do $$
declare target record;
begin
 for target in
  select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind in ('r','p')
    and (has_table_privilege('anon',c.oid,'TRUNCATE')
      or has_table_privilege('authenticated',c.oid,'TRUNCATE'))
 loop
  execute format('revoke truncate on table public.%I from public, anon, authenticated',target.relname);
 end loop;
 if exists (
  select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='public' and c.relkind in ('r','p')
    and (has_table_privilege('anon',c.oid,'TRUNCATE')
      or has_table_privilege('authenticated',c.oid,'TRUNCATE'))
 ) then raise exception 'Unexpected inherited client TRUNCATE grant'; end if;
end $$;
alter default privileges for role postgres in schema public
 revoke truncate on tables from public, anon, authenticated;
