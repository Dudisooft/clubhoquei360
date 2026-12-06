#!/usr/bin/env bash
# Load only application DDL into an empty, already-running PR53 database.
set -euo pipefail
source=ch360_ihc_main_db
target=ch360_pr53_db
docker_local() { docker --host=unix:///var/run/docker.sock "$@"; }
label() { docker_local inspect -f '{{index .Config.Labels "ch360.staging"}}' "$1"; }
[[ $(label "$source") == clubhoquei360-ihc-main ]]
[[ $(label "$target") == clubhoquei360-pr53-local ]]
target_sql() { docker_local exec -i "$target" psql -X -U postgres -v ON_ERROR_STOP=1 "$@"; }
[[ $(target_sql -Atc "select to_regclass('public.clubs') is null") == t ]]
target_sql -q -c "do \$\$ begin if not exists(select from pg_roles where rolname='supabase_admin') then create role supabase_admin nologin; end if; end \$\$;"
docker_local exec "$source" pg_dump -U postgres --schema-only --schema=public --schema=app_private --clean --if-exists postgres |
 target_sql --single-transaction -q
target_sql -q -c "create table app_private.pr53_identity(project_id text primary key);insert into app_private.pr53_identity values('clubhoquei360-pr53-local');"
