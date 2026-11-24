#!/usr/bin/env bash
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
export CH360_IHC_MAIN=1
state="$HOME/.local/state/clubhoquei360-ihc-main"
mkdir -p -m 700 -- "$state"
[[ ! -L "$state" && $(stat -c '%u:%a' "$state") == "$(id -u):700" ]]
exec 9>"$state/lock"
flock -n 9
[[ -r node_modules/@supabase/supabase-js/dist/umd/supabase.js ]]
node scripts/staging-runtime.mjs start
node scripts/staging-api.mjs >"$state/api.log" 2>&1 &
api=$!
trap 'kill "$api" "${web:-$api}" 2>/dev/null || true' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
for attempt in {1..30}; do
  kill -0 "$api"
  if curl -fsS --max-time 2 http://127.0.0.1:56327/auth/v1/health >/dev/null 2>&1; then break; fi
  sleep 1
done
curl -fsS --max-time 2 http://127.0.0.1:56327/auth/v1/health >/dev/null
node scripts/wsl-pilot-web.mjs >"$state/web.log" 2>&1 &
web=$!
wait -n "$api" "$web"
