#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
read -r -p 'Correu habitual de ClubHoquei360: ' account_email
read -r -s -p 'Contrasenya nova del pilot (mínim 16 caràcters): ' account_password
printf '\n'
read -r -s -p 'Repeteix la contrasenya: ' account_confirm
printf '\n'
[[ "$account_password" == "$account_confirm" ]] || { echo 'Les contrasenyes no coincideixen.' >&2; exit 1; }
printf '%s\n%s\n' "$account_email" "$account_password" | CH360_IHC_MAIN=1 node scripts/ihc-main-superadmin.mjs