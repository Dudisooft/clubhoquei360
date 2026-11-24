# Estat verificat el 24/11/2026

| Port web | Codi | Backend | Observació |
|---|---|---|---|
| 56380 | `ops/wsl-private-pilot`, `60f6255` | 56321, proves | Port sense listener durant la sessió. Codi i clúster conservats. |
| 56381 | `ops/ihc-redesign`, `4e49e16` | 56321, proves | Listener a 127.0.0.1. Contenidors antics actius, gateway 56321 sense listener. |
| 56382 | `ops/ihc-integrated`, base `5767c1d` / `f655a0d` | **56327, principal** | Web i GoTrue responen. Esquema instal·lat: 45 taules públiques amb RLS, 1 superadministrador global autoritzat i 7.333 files federatives i de suport importades. |

El clúster antic és `ch360_3a3_db`, volum `ch360_3a3_pgdata`, xarxa `ch360_3a3_isolated`. Inicialment es va tornar a invocar la seva rutina d'arrencada quan va fallar l'eina d'edició. Els contenidors seguien en marxa, la rutina va reafirmar els propietaris de dues funcions Auth i no va executar el provisionament de fixtures.

El principal té contenidors `ch360_ihc_main_db`, `ch360_ihc_main_auth` i `ch360_ihc_main_rest`, volum `ch360_ihc_main_pgdata`, xarxa interna `ch360_ihc_main_isolated`, JWT i contrasenyes pròpies. Els contenidors no publiquen ports. Gateway i web lligats a 127.0.0.1. Estat privat WSL de root a `/root/.local/state/clubhoquei360-ihc-main`. La sessió de navegador usa una clau d'emmagatzematge pròpia.

Proves amb el backend nou: HTTP 200 al web, full d'estil, Base, Consulta, Convocatòries, Estadístiques i salut GoTrue. REST retorna 401 sense clau, amb la clau antiga i amb el JWT antic presentat amb la clau nova. Signup al web retorna 404, GoTrue el denega amb 422 i el login de laboratori retorna 400. La comprovació de denegacions esportives per rol depèn de l'esquema i dels comptes. Amb l’esquema instal·lat, REST denega amb 401 la lectura anònima d’equips, identitats i alineacions, l’escriptura d’equips i l’execució de la RPC antiga de reclamació.

## Represa

Des del worktree `clubhoquei360-ihc-integrated`, amb dependències instal·lades:

```powershell
wsl -u root -- env PATH=/root/clubhoquei360-pilot/node-v24.16.0-linux-x64/bin:/usr/bin:/bin bash scripts/ihc-main.sh
```

La sessió manté el web i el gateway. Aturar-la conserva PostgreSQL i el volum. Els pilots antics tenen la seva [guia pròpia](docs/WSL_PRIVATE_PILOT.md). Per recrear l’esquema en una base principal buida, `scripts/ihc-main-schema.sh` rep el DDL privat extret del backup i aplica les migracions posteriors en una sola transacció. Les instruccions de la font i de la còpia del destí són a [BACKUP_RECOVERY](BACKUP_RECOVERY.md). Cap script que acabi provisionant fixtures s’ha d’utilitzar per preparar les dades del principal.

L'alta personal com a superadministrador global ha estat autoritzada el 24/11. L'ordre local següent demana el correu habitual i la contrasenya nova amb l'entrada de contrasenya oculta. Verifica una sessió sense afiliació abans de l'assignació i el permís global després.

```powershell
wsl -u root -- env PATH=/root/clubhoquei360-pilot/node-v24.16.0-linux-x64/bin:/usr/bin:/bin bash scripts/ihc-main-superadmin.sh
```

La càrrega federativa del 24/11 es va fer amb `scripts/ihc-main-export-readonly.sql` (snapshot de només lectura) i `scripts/ihc-main-import.mjs` (stdin privat, destí principal fix, validació de recomptes, FK i conflictes, i transacció). La còpia posterior a l'alta es va restaurar correctament abans d'importar. L'alta havia fallat perquè la restauració d'esquema ometia el permís USAGE sobre app_private. La migració 20261124100222 el restitueix a authenticated. S'ha completat l'alta sobre l'únic compte existent i s'ha verificat l'accés global via GoTrue i PostgREST.

## Inventari Git

Carpetes germanes. La columna «pendents» és el nombre d'entrades del porcelain Git al començament de l'auditoria, inclosos fitxers nous. Hi ha clons/còpies separats i worktrees que comparteixen el Git comú de `release-selector-20261114`; el directori pare és un espai de treball, no un repositori.

| Carpeta | Branca o referència | HEAD inicial | Pendents |
|---|---|---|---:|
| ClubHoquei360 | feat/functional-pilots-20261102 | 7baf003 | 36 |
| ClubHoquei360-federacio | feat/convocatories-partit-diferit-20261113 | e009f4d | 30 |
| clubhoquei360-ihc-integrated | ops/ihc-integrated | f655a0d | 0 |
| clubhoquei360-ihc-review | ops/ihc-redesign | 4e49e16 | 4 |
| clubhoquei360-wsl-pilot | ops/wsl-private-pilot | 60f6255 | 14 |
| convocatories-mvp | chore/align-manual-callup-migration | d6f2832 | 16 |
| federation-event-grants | fix/official-event-service-grants | 7681daa | 0 |
| federation-readonly-ui | fix/advanced-read-only-refresh | 3225868 | 0 |
| federation-transport-phase4 | chore/fecapa-transport-lab | 1018046 | 0 |
| federation-transport-review | chore/federation-transport-diagnostics | 6217170 | 0 |
| integration-20261109-e361ec8008fd45fc9a6e2bdd06b825f8 | integration/provisional-lineups-20261109 | 7baf003 | 174 |
| pr54-hierarquia | desconnectada | 6931868 | 15 |
| pr54-pilots-review | desconnectada | 6931868 | 2 |
| release-selector-20261114 | fix/federation-catalogue-reconciliation | 287ab95 | 0 |

Historial integrat: `6931868` referència local de PR #54 → `e0bf0ab` pilot privat → `383cb48` jerarquia → `60f6255` verificació WSL → `4e49e16` disseny → `5767c1d` reintegració → `f655a0d` verificació. El tracking local d'`origin/main` apunta a `83b5468`. L'estat remot no s'ha actualitzat amb fetch.

## Converses

S'han pogut llegir el traspàs ChatGPT i deu converses Codex recents del projecte via el connector, incloent «Recupera dades reals de ClubHoquei360», «Recupera l’aplicació IHC completa», «Redissenya el pilot ClubHoquei360», «Integra jerarquia ClubHoquei360» i «Diagnostica l’inici de sessió local». Les sortides finals s'han contrastat amb el codi i els informes; els adjunts, les converses anteriors i les decisions que només puguin constar en sortides truncades tenen cobertura pendent.

Candidats futurs després de revisar el contingut complet i els fitxers pendents associats: «Recupera l’aplicació IHC completa» (commits integrats i matriu), «Redissenya el pilot ClubHoquei360» (commit i disseny), «Integra jerarquia ClubHoquei360» (commits i guia). Es mantenen de moment les converses de recuperació de dades i còpies, amb feina activa. No hi ha cap arxivament verificat com a segur encara.

## Aïllament multiclub

El selector del tauler parteix del catàleg autoritzat per PostgreSQL i limita equips i targetes al club actiu. Els enllaços conserven el club i les consultes directes comproven que l'equip o el partit els pertany. Canviar de club tanca la convocatòria anterior i invalida les seves peticions pendents.

La migració `20261124140935_scope_catalogue_operational_context_by_club.sql` resol el vincle entre calendari i registre operatiu dins el club i la temporada. Els codis de competició i d'acta poden coincidir en dues còpies. L'historial combina les dades internes només amb la còpia del club corresponent. El nom i el resultat d'un rival en una fitxa federativa segueixen disponibles segons les polítiques del catàleg. Les plantilles i les operacions internes mantenen els controls de club, equip i assignació al partit.

La regressió usa dos clubs sintètics en una base descartable. El pilot actual conserva el compte global existent. La verificació de comptes operatius al navegador queda pendent fins que se n'autoritzin les afiliacions.
