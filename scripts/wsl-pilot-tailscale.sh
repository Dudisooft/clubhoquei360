#!/usr/bin/env bash
set -euo pipefail
umask 077
state="${CH360_STAGING_WORK:-$HOME/.local/state/clubhoquei360-wsl-pilot}"
socket="$state/tailscale.sock"
archive=tailscale_1.104.7_amd64.tgz
cache="$state/bin"
client="$cache/${archive%.tgz}/tailscale"
daemon="$cache/${archive%.tgz}/tailscaled"
mkdir -p -m 700 -- "$state" "$cache"
[[ $(stat -c '%u:%a' "$state") == "$(id -u):700" ]]
case "${1:-status}" in
  prepare)
    [[ $(uname -m) == x86_64 ]]
    cd -- "$cache"
    curl -fsSLo "$archive" "https://pkgs.tailscale.com/stable/$archive"
    curl -fsSLo "$archive.sha256" "https://pkgs.tailscale.com/stable/$archive.sha256"
    read -r hash _ < "$archive.sha256" || [[ -n "$hash" ]]
    [[ $hash =~ ^[0-9a-f]{64}$ ]]
    printf '%s  %s\n' "$hash" "$archive" | sha256sum -c
    tar -xzf "$archive" "${archive%.tgz}/tailscale" "${archive%.tgz}/tailscaled"
    "$client" version
    ;;
  daemon)
    mkdir -p -m 700 -- "$state/tailscale"
    exec "$daemon" --tun=userspace-networking --state=mem: --statedir="$state/tailscale" --socket="$socket"
    ;;
  login)
    exec "$client" --socket="$socket" up --hostname=clubhoquei360-pilot --accept-dns=false --accept-routes=false
    ;;
  serve)
    exec "$client" --socket="$socket" serve --https=443 http://127.0.0.1:56380
    ;;
  status)
    "$client" --socket="$socket" status
    "$client" --socket="$socket" serve status
    ;;
  *) echo 'Ús: bash scripts/wsl-pilot-tailscale.sh prepare|daemon|login|serve|status' >&2; exit 2 ;;
esac
