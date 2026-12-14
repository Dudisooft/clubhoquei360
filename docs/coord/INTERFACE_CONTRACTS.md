# Contractes compartits

Codex manté SQL, funcions de servidor, adaptadors i proves de backend. Antigravity manté la interfície i les proves visuals al seu clon. Canvis a mòduls compartits requereixen acord previ.

## Excel d’esborrany

La vista setmanal consulta read_callup_week_draft_export(p_monday date, p_club uuid) amb la sessió actual. Dilluns local Europe/Madrid. Només coordinació general activa amb assignació vigent de club, permisos efectius i esborrany desat amb participants. Una assignació d’equip o l’edició no són suficients. La resposta és una llista de partits amb team_id, club_id, fixture_id, starts_at, revision, draft_players i draft_staff. Vegeu [la migració](../../supabase/migrations/20261208153000_weekly_draft_xlsx_export.sql).

Buida, denegada (42501) o funció absent: amaga l’acció. Dilluns incorrecte: 22023. Reinicia l’estat en canviar de rol, club, setmana o equip i torna a consultar en descarregar. Conserva ESBORRANY i l’exportació publicada independent. Cap notificació ni operació de publicació.

## Fonts federatives

Conserva l’àmbit federació, temporada, competició, grup, jornada i identificadors dels rivals. Un zero observat és vàlid. Un resultat absent, una acta incompleta i una plantilla acreditada tenen significats diferents. Els diagnòstics SQL són d’operació interna i no s’exposen com a RPC.

## Sprint 02 · Plantilles internes v1

Contracte contrastat amb les [dues RPC](../../supabase/migrations/20261214001209_club_roster_import.sql) en PostgreSQL aïllat i [els camps estructurats](contracts/roster-v1.json). El panell utilitza la temporada de l’equip escollit quan n’hi ha més d’una. Un canvi de sessió, rol, club o temporada invalida les seleccions. L’error 40001 força una nova simulació sense confirmar cap canvi. La denegació 42501 retira el panell.

Branca integration/sprint02-candidate. Contracte per a antigravity/sprint02-frontend. Les dues RPC exigeixen sessió autenticada, rol actiu general_coordinator i assignació efectiva del club sencer. Els identificadors són UUID. El client descarta la resposta si canvia la sessió, el rol, el club o la temporada.

- `simulate_club_roster_import(p_club, p_season)` retorna JSON sense escriptures. Camps `club_id, season_id, summary, candidates`. El resum conté recomptes `ready, review, existing, blocked` per inscripció jugador/equip. Cada candidat conté `team_id, player_id, full_name, position, dorsal, status, reasons, version, sources`. Cada font té `entry_id, roster_id, federation, competition_id, fetched_at`. Agrupa per equip i permet revisar les excepcions.
- `confirm_club_roster_import(p_club, p_season, p_items)` rep una llista JSON de `{team_id, player_id, version}` seleccionats explícitament. Per a review amb únic motiu unknown_position cal afegir `position` (field o goalkeeper) i `reason` justificat. Cap acceptació automàtica de propostes. Retorna `{inserted, existing}`. Després cal refrescar la simulació.
- ready requereix identitat federativa coherent, equip i temporada del club, categoria present, alta oficial vigent i posició coneguda. existing indica una afiliació ja activa. blocked requereix corregir la font o revisar la identitat i repetir la simulació. Les aparicions en actes no acrediten una plantilla. Una persona pot tenir diverses afiliacions. No es concedeixen permisos ni elegibilitat de reforç.
- Errors SQLSTATE: 42501 accés, 22023 selecció, àmbit o excepció invàlids, 40001 versió caducada. Torna a simular en cas de conflicte. Si la RPC és absent, mantén el flux manual actual.
- Transacció indivisible amb revalidació al servidor. Registre intern d’autor, data, origen, versió i decisió. Els errors reverteixen el lot. Després de confirmar, cal revisar dependències abans de desactivar una afiliació. Cap esborrament massiu.
