#!/usr/bin/env bash
set -euo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
state="${CH360_STAGING_WORK:-$HOME/.local/state/clubhoquei360-wsl-pilot}"
mkdir -p -m 700 -- "$state"
export CH360_PILOT_SYNTHETIC=1
export CH360_STAGING_WORK="$(realpath -- "$state")"
[[ $(stat -c '%u:%a' "$state") == "$(id -u):700" ]] || {
  echo "El directori d'estat ha de pertànyer a l'usuari i tenir permisos 700." >&2
  exit 1
}
exec 9>"$state/lock"
flock -n 9
docker --host=unix:///var/run/docker.sock info --format '{{.ServerVersion}}' >/dev/null

running() {
  local pid
  [[ -f "$state/$1.pid" ]] && read -r pid < "$state/$1.pid" &&
    [[ $pid =~ ^[0-9]+$ && -r /proc/$pid/cmdline ]] &&
    grep -Fzxq "$PWD/scripts/$1.mjs" "/proc/$pid/cmdline"
}
launch() {
  if running "$1"; then return; fi
  nohup node "$PWD/scripts/$1.mjs" </dev/null >>"$state/$1.log" 2>&1 9>&- &
  echo "$!" > "$state/$1.pid"
}
halt() {
  local pid
  if running "$1"; then
    read -r pid < "$state/$1.pid"
    kill -- "$pid"
  fi
}
wait_http() {
  for attempt in {1..30}; do
    if curl --silent --fail --max-time 2 "$1" >/dev/null; then return; fi
    sleep 1
  done
  echo "No respon $1. Consulta els registres privats." >&2
  return 1
}
case "${1:-status}" in
  start)
    if running wsl-pilot-web || running staging-api; then
      echo 'Ja hi ha una sessió del pilot. Consulta status o executa stop.' >&2
      exit 1
    fi
    [[ -r node_modules/@supabase/supabase-js/dist/umd/supabase.js ]] || {
      echo 'Executa npm ci abans de l’arrencada.' >&2; exit 1;
    }
    cleanup_failed_start() {
      if [[ $? != 0 ]]; then
        halt wsl-pilot-web
        halt staging-api
      fi
    }
    trap cleanup_failed_start EXIT
    node scripts/staging-runtime.mjs start
    launch staging-api
    wait_http http://127.0.0.1:56321/auth/v1/health
    node scripts/staging-provision.mjs
    launch wsl-pilot-web
    wait_http http://127.0.0.1:56380/
    echo 'Pilot disponible a http://127.0.0.1:56380/ (mantén aquesta sessió WSL oberta).'
    trap - EXIT
    exec 9>&-
    trap 'bash scripts/wsl-pilot.sh stop' INT TERM
    read -r web_pid < "$state/wsl-pilot-web.pid"
    wait "$web_pid"
    ;;
  stop)
    halt wsl-pilot-web
    halt staging-api
    node scripts/staging-runtime.mjs stop
    ;;
  status)
    for service in staging-api wsl-pilot-web; do
      if running "$service"; then echo "$service actiu"; else echo "$service aturat"; fi
    done
    docker --host=unix:///var/run/docker.sock ps -a --filter label=ch360.staging=clubhoquei360-3a3-local --format '{{.Names}} {{.Status}} {{.Ports}}'
    ;;
  verify)
    node scripts/wsl-pilot-smoke.mjs
    ;;
  backup|restore)
    bash scripts/wsl-pilot-backup.sh "$@"
    ;;
  *) echo 'Ús: bash scripts/wsl-pilot.sh start|stop|status|verify|backup|restore FITXER' >&2; exit 2 ;;
esac
