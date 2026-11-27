#!/usr/bin/env bash
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
state="$HOME/.local/state/clubhoquei360-ihc-main"
schema=$(realpath -- "${1:?Indica el DDL privat extret amb pg_restore --schema-only.}")
[[ -d "$state" && ! -L "$state" && $(stat -c '%u:%a' "$state") == "$(id -u):700" ]]
[[ "$schema" == "$state/"* && -f "$schema" && $(stat -c '%u:%a' "$schema") == "$(id -u):600" ]]
container=ch360_ihc_main_db
docker=(docker --host=unix:///var/run/docker.sock)
[[ $("${docker[@]}" inspect --format '{{index .Config.Labels "ch360.staging"}}' "$container") == clubhoquei360-ihc-main ]]
[[ $("${docker[@]}" inspect --format '{{range .Mounts}}{{.Name}}{{end}}' "$container") == ch360_ihc_main_pgdata ]]
log=$(mktemp "$state/schema-install.XXXXXX")
{
  cat <<'SQL'
BEGIN;
SELECT pg_advisory_xact_lock(56382);
DO $$
BEGIN
  IF EXISTS (SELECT FROM auth.users)
    OR EXISTS (SELECT FROM pg_tables WHERE schemaname = 'public')
    OR to_regnamespace('app_private') IS NOT NULL THEN
    RAISE EXCEPTION 'IHC bootstrap expects an empty database';
  END IF;
END $$;
CREATE SCHEMA app_private;
CREATE PUBLICATION supabase_realtime;
CREATE ROLE supabase_admin NOLOGIN;
SQL
  cat "$schema"
  for migration in supabase/migrations/20261027170248_match_mode_access.sql \
    supabase/migrations/20261027183214_temporary_match_operators.sql \
    supabase/migrations/202611{16,17,23}*.sql \
    supabase/migrations/20261124092829_revoke_legacy_pilot_claim.sql \
    supabase/migrations/20261124100222_restore_authenticated_private_schema_usage.sql \
    supabase/migrations/20261124102623_assigned_workspace_roles.sql \
    supabase/migrations/20261124103218_mark_undated_catalogue_consultation_only.sql \
    supabase/migrations/20261124104445_persist_match_preparation_drafts.sql \
    supabase/migrations/20261124140935_scope_catalogue_operational_context_by_club.sql \
    supabase/migrations/20261127110835_match_whatsapp_scope.sql; do
    printf '\n'
    cat "$migration"
  done
  cat <<'SQL'

DO $$
BEGIN
  IF EXISTS (
    SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r' AND NOT c.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Public table without RLS';
  END IF;
  IF has_function_privilege('authenticated', 'public.pilot_claim_eduard_access()', 'EXECUTE')
    OR has_function_privilege('anon', 'public.pilot_claim_eduard_access()', 'EXECUTE') THEN
    RAISE EXCEPTION 'Legacy claim still executable by client roles';
  END IF;
END $$;
NOTIFY pgrst, 'reload schema';
COMMIT;
SQL
} | "${docker[@]}" exec -i "$container" psql -X -U postgres -v ON_ERROR_STOP=1 >"$log" 2>&1 || {
  echo "Ha fallat la instal·lació de l'esquema. Consulta el registre privat: $log" >&2
  exit 1
}
echo "Esquema IHC instal·lat. Registre privat: $log"
