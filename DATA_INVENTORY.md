# Inventari i correspondència de dades

Font Supabase `oevprbchlhyglhvopnvy`, només lectura. Recomptes federatius repetits el 24/11 amb una consulta per club IHC, les seves inscripcions, partits vinculats i competicions. El pilot principal ja conté les dades federatives i de suport verificades. La càrrega del 24/11 ha inserit 7.333 files, totes les quals concordaven amb els recomptes i les empremtes de l’origen per taula. Una segona execució ha inserit zero files.

| Conjunt | Font i clau de correspondència | Supabase | Laboratori anterior, abans → després | Principal, abans → després |
|---|---|---:|---|---:|
| Equips | `teams.club_id`, temporada `seasons` | 36 | 7 → 7 | 0 → 36 |
| Partits | `federation_matches.id` a través de `federation_match_teams.entry_id` | 560 | 9 → 9 | 0 → 560 |
| Identitats | `federation_players.id` referenciat per `federation_team_roster.player_id` | 237 | 0 → 0 | 0 → 237 |
| Plantilla federativa | `federation_team_roster.entry_id → federation_team_entries.id` | 983 | 0 → 0 | 0 → 983 |
| Alineacions | `federation_match_lineups.match_id` | 2.769 | 0 → 0 | 0 → 2.769 |
| Estadística federativa | `federation_player_competition_stats.competition_id` | 510 | Taula absent | 0 → 510 |
| Incidències federatives | `federation_match_events.match_id` | 422 | Taula absent | 0 → 422 |
| Partits / fitxes operatives | `pilot_matches` / `pilot_players`, pendent verificar origen | 34 / 225¹ | 8 / 16 → 8 / 16 | 0 |
| Partits / esdeveniments / sessions d'estadístiques | `stats_matches` / `stats_events` / `stats_sessions`, pendent verificar origen | 30 / 3 / 1¹ | 8 / 0 / 0 → 8 / 0 / 0 | 0 |

¹ Informe de «Recupera dades reals de ClubHoquei360» (`01a2093a-12b3-7161-b7af-bbcd25d2bbb3`); no recomptat en aquesta sessió. Les seves còpies de l'origen donen 506 partits FECAPA i 54 RFEP, 193 resultats i 182 partits amb alguna alineació.

La càrrega també conserva 22 competicions, 36 grups, 38 inscripcions, 566 enllaços entre partits i inscripcions, 261 identitats de staff i 891 presències de staff, i les files de club i temporada. La sessió global ha confirmat els recomptes via REST i a Chrome s'han verificat els equips, el selector amb 560 partits, una fitxa federativa i una alineació oficial. El resum d'historial operatiu continua a zero perquè el comptador es refereix a registres interns del mòdul pilot, pendents de verificar per separat.

S'han recomptat 38 inscripcions i 22 competicions, amb 36 equips. Les 38 inscripcions CSV/JSON i la instantània dels 54 partits RFEP del 10/11 són fonts de consulta de l'aplicació. Els 983 registres són plantilla **federativa** i la cobertura de plantilles esportives operatives i convocatòries reals segueix pendent d'acreditació. Els registres d'un partit poden incloure l'equip rival. Cal que l'abast d'una dada de partit derivi del partit autoritzat i el rol corresponent.

## Dependències i diferències

En les 13 taules troncals del primer import, s'han comparat amb Supabase actiu els noms, l'ordre, els tipus i la nul·labilitat de columnes, i les definicions de totes les restriccions. Les 13 coincideixen. Això permet conservar les claus sense transformar les columnes d'aquest conjunt. Els continguts i les dependències externes encara s'han de validar amb l'exportació concreta.

- Ordre relacional: clubs → temporades → equips, competicions i grups → inscripcions → partits i enllaços → identitats referenciades → plantilles, alineacions, estadístiques de competició i incidències. Conservar les claus d'origen i validar també les claus externes, dependències d'staff i possibles files sense `player_id`.
- El [baseline de proves](tests/staging/baseline.sql) omet columnes productives com `clubs.short_name`, `teams.verification_status`, `federation_team_entries.group_id` i camps oficials de les alineacions. El codi existent a `supabase/` inclou SQL de suport, però cal reconciliar-lo amb `supabase/migrations/`, l'esquema productiu complet, les FK, els índexs, els grants i les polítiques abans de fer un import. El marcador i la càrrega de `staging-provision.mjs` són de laboratori.
- Import separat per a dades operatives una vegada contrastades. L'alta local i les afiliacions autoritzades tenen identitats GoTrue noves. Excloure `auth`, comptes, rols/credencials productius, membres de prova, sessions i camps d'actor sense correspondència autoritzada.
- **SIMAR–Vic** `RFEP 3575/35559`: l'acta local acredita 10 participants per costat i 1–1. Segons l'informe anterior, Supabase té el resultat i 0 alineacions per a aquest partit. Les anotacions del replay PGlite són d'assaig. [Captura i replay](docs/RFEP_35559_CAPTURE_AND_REPLAY_20261105.md). Documentació local complementària a `../ClubHoquei360/docs/SIMAR_VIC_REPLAY_20261102.md`.


## Prova de compatibilitat de l’esquema

S'ha extret el DDL de `public` i `app_private` del dump xifrat del 16/11, sense restaurar dades ni copiar `auth` o Vault. L'artefacte d'esquema verificat ha quedat fora de Git a l'estat privat WSL del principal. L'extracció enumera 45 taules públiques, 79 polítiques i 46 activacions de RLS als esquemes extrets. Una transacció revertida en PostgreSQL nou ha acceptat el DDL i les set migracions versionades dels dies 16, 17 i 23/11. La prova va afegir els prerequisits locals `app_private`, la publicació buida `supabase_realtime` i el rol NOLOGIN `supabase_admin` dins de la mateixa transacció. Després de validar la migració de revocació, s’ha instal·lat l’esquema amb `scripts/ihc-main-schema.sh`. Els recomptes del destí després de la instal·lació donen zero a les set taules d’import i a `auth.users`.

La inspecció de grants abans del rollback va trobar una RPC de reclamació antiga (`pilot_claim_eduard_access`) executada com a definidor i accessible al rol autenticat. La migració `20261124092829_revoke_legacy_pilot_claim.sql` li revoca l’EXECUTE a PUBLIC, anon i authenticated. La comprovació de PostgreSQL, inclosa en la instal·lació atòmica, valida aquesta revocació i totes les taules esportives públiques amb RLS. Queda pendent confirmar les dependències de Vault dels imports de servidor i les denegacions esportives amb comptes/afiliacions autoritzats.

## Prova CP Manresa 2026/27 · 24/11/2026

El [web del club](https://infoclubpatimanresa.wordpress.com/) acredita la identitat institucional. [HoqueiCAT](https://hoqueicat.cat/clubs/cp-manresa) i [JOK](https://jok.cat/club/260/MANRESA,%2BCLUB%2B%2BPATI) coincideixen en les 11 entrades de catàleg consultades. S'han carregat amb el flux CSV existent i amb l'estat «Pendent de verificació federativa directa». L'alta de temporada segueix l'article 1.69 del [Reglament de Competicions FCP](https://www.fcpatinatge.cat/wp-content/uploads/2024/11/rgcllibre1disposicionscomunes.pdf).

La prova de transport dels adaptadors existents ha obtingut HTTP 403 al calendari FECAPA i a l'API pública RFEP. La [portada RFEP](https://www.hockeypatines.fep.es/) també mostra l'avís sobre reutilització. S'ha recuperat un únic partit prebenjamí amb resultat i referències d'escuts a partir de les metadades federatives de l'acta 156372 ja conservades al PostgreSQL local per a l'IHC. El registre del Manresa té una competició, un grup i una inscripció propis. Només se n'han copiat camps de calendari i resultat, amb la procedència `preexisting_official_match_metadata`. Cap plantilla, nom de jugador, dorsal, alineació, classe estadística ni dada personal s'ha traspassat d'un club a l'altre. Les presències de l'acta original en l'àmbit IHC continuen sent evidència històrica.
