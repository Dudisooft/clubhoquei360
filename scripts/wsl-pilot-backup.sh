#!/usr/bin/env bash
set -euo pipefail
umask 077

db=ch360_3a3_db
docker=(docker --host=unix:///var/run/docker.sock)
[[ $("${docker[@]}" inspect -f '{{index .Config.Labels "ch360.staging"}}' "$db") == clubhoquei360-3a3-local ]]
pg() { "${docker[@]}" exec -i "$db" "$@"; }
[[ $(pg psql -X -U postgres -Atc 'select project_id from app_private.staging_identity') == clubhoquei360-3a3-local ]]

key="$CH360_STAGING_WORK/backup-passphrase"
scratch=$(mktemp -d)
trap 'rm -f -- "$scratch/source.tar" "$scratch/database.dump" "$scratch/archive.tar" "$scratch/backup-passphrase"; rmdir -- "$scratch"' EXIT

case "$1" in
  backup)
    destination=/mnt/c/Users/dudis/ClubHoquei360-local-backups
    mkdir -p -- "$destination"
    if [[ ! -s $key ]]; then
      openssl rand -hex 32 > "$scratch/backup-passphrase"
      mv -- "$scratch/backup-passphrase" "$key"
    fi
    revision=$(git.exe rev-parse --short HEAD | tr -d '\r')
    git.exe archive --format=tar HEAD > "$scratch/source.tar"
    pg pg_dump -U postgres -Fc postgres > "$scratch/database.dump"
    output=$(mktemp --suffix=.tar.gpg "$destination/pilot-$(date -u +%Y%m%dT%H%M%SZ)-$revision-XXXXXX")
    if ! tar -C "$scratch" -cf - source.tar database.dump |
      gpg --batch --yes --pinentry-mode loopback --passphrase-file "$key" --symmetric --cipher-algo AES256 --output "$output"; then
      rm -f -- "$output"
      exit 1
    fi
    printf '%s\n' "$output"
    ;;
  restore)
    [[ -s $key && -f ${2:-} ]]
    gpg --batch --pinentry-mode loopback --passphrase-file "$key" --decrypt --output "$scratch/archive.tar" "$2"
    for member in source.tar database.dump; do
      tar -xOf "$scratch/archive.tar" "$member" > "$scratch/$member"
    done
    revision=$(git.exe get-tar-commit-id < "$scratch/source.tar" | tr -d '\r')
    target="ch360_restore_$(date -u +%Y%m%d%H%M%S)_$$"
    recovery="$CH360_STAGING_WORK/$target"
    mkdir -m 700 -- "$recovery"
    tar -xf "$scratch/source.tar" -C "$recovery"
    pg createdb -U postgres -T template0 "$target"
    if ! pg pg_restore -U postgres --single-transaction --exit-on-error -d "$target" < "$scratch/database.dump"; then
      pg dropdb -U postgres "$target"
      exit 1
    fi
    pg psql -X -U postgres -d "$target" -v ON_ERROR_STOP=1 -c 'select project_id from app_private.staging_identity'
    printf 'Base local independent restaurada: %s\n' "$target"
    printf 'Codi i configuració versionada (%s): %s\n' "$revision" "$recovery"
    ;;
esac
