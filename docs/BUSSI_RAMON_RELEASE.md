# Candidata Bussi i Ramon

## Preparació de producció

La base d’acceptació local és `61c2e3a`. Les quatre migracions del bloc són
`20261206005731_callup_dorsal_overrides.sql`,
`20261206010355_confirm_callup_dorsal_snapshot.sql`,
`20261206010543_delegate_calendar_receipts.sql` i `20261206013035_authorize_weekly_drive_export.sql`, en aquest ordre.

1. Abans d’autoritzar l’aplicació, compara les signatures i les definicions productives amb
   les assajades. Les substitucions de les funcions existents comproven el text esperat.
   Revisa també els permisos d’execució i la versió de PostgreSQL.
2. Captura una còpia xifrada actualitzada de producció i en verifica la restauració aïllada.
   Desa en privat les definicions exactes anteriors de
   `app_private.save_club_callup_with_staff(uuid,uuid,integer,uuid[],boolean,uuid[],jsonb)`
   i `app_private.match_calendar_state(uuid)`, inclosos els permisos i la propietat.
3. En una còpia restaurada, aplica les quatre migracions en una transacció i verifica
   la publicació amb rols ordinaris dels dos clubs, les denegacions, els dorsals
   publicats i la independència entre la lectura del delegat i la revisió de coordinació.
4. Després de l’autorització final, aplica la mateixa seqüència sobre producció,
   actualitza la memòria cau de PostgREST i verifica les RPC abans de publicar el frontend.

## Reversió

Recupera el frontend anterior. Restaura les dues definicions desades i revoca
l’execució de les RPC noves. Recarrega la memòria cau de PostgREST. Conserva les
taules noves i les revisions de convocatòries per preservar les escriptures
posteriorment autoritzades. Assaja aquesta seqüència sobre la còpia restaurada
abans d’adoptar-la com a reversió productiva. La còpia completa queda com a recurs
de recuperació per a una incidència que no es pugui revertir amb aquests canvis.

## Activació de Drive

El pilot de Windows s’obre a `http://127.0.0.1:46382/`. El selector de Drive,
l’adaptador v3 i el registre local amb historial estan connectats al gateway.
El servidor genera el fitxer des de les convocatòries publicades de la temporada
i del club autoritzats. L’XLSX independent continua disponible.

El gateway queda desactivat fins que hi hagi autorització expressa. Després de
l’autorització, cal lliurar al servei un token temporal amb l’abast `drive.file`
per a un fitxer o carpeta concedits al mateix client OAuth. La configuració de
prova llegeix `weekly-drive-private.json` al directori privat del pilot, amb
permisos 0600. Requereix la correspondència exacta d’usuari, club, temporada,
carpetes, abast i caducitat. No existeix un consentiment automàtic al navegador
ni renovació de tokens. No utilitzar aquest mecanisme de fitxer com a custòdia
de producció. A producció cal custòdia segura i un registre compartit amb
bloqueig entre processos i instàncies. La implementació local té un únic
procés i un registre persistent separat per clau.

El circuit s’ha provat amb transport simulat i amb sessions GoTrue locals que
acrediten l’autorització i la denegació quan Drive està desactivat. La
substitució exigeix confirmació, comprovació de la versió i una etiqueta de
versió retornada per Drive. La compatibilitat de la substitució amb la carpeta
real és una comprovació posterior al consentiment.

## Delta de migracions i còpia de producció

El punt de comparació és el commit publicat `124f1e0` acreditat al projecte.
El delta Git no equival al ledger de Supabase. Aquestes migracions requereixen
conciliació amb el ledger i les definicions restaurades abans d’aplicar-les.
L’assaig amb dades productives continua pendent d’una còpia recent,
restaurable i autoritzada. La còpia local verificada té l’identificador
`pre-dorsals-afcd9bd.eh7RIS` i preserva les definicions prèvies de les funcions
modificades pel bloc de dorsals i avisos.

- 20261202101500_callup_cross_team_person_overlap.sql
- 20261202102000_confirmed_multi_team_player_affiliation.sql
- 20261202102500_callup_unique_player_selection.sql
- 20261202110500_club_access_directory_assignment_scope.sql
- 20261202113000_sport_staff_assignments.sql
- 20261202114000_read_own_players_called_elsewhere.sql
- 20261202123000_callup_reinforcement_review.sql
- 20261202124500_workspace_scoped_roles.sql
- 20261203100000_effective_access_assignments.sql
- 20261203185304_create_existing_club_access_assignment.sql
- 20261203190513_bind_catalogue_operator_to_club_assignment.sql
- 20261203191458_review_historical_match_grant.sql
- 20261203192209_historical_match_grant_review_panel.sql
- 20261203192420_stats_validate_video_bookmarks.sql
- 20261203194255_hold_unverified_match_grants.sql
- 20261203195220_callup_publication_active_role.sql
- 20261203235354_callup_workflow_active_role.sql
- 20261203235703_workspace_read_active_callup_role.sql
- 20261204100550_resolve_single_callup_workspace_role.sql
- 20261204100750_scope_private_notes_to_active_role.sql
- 20261204101128_enforce_active_club_administration.sql
- 20261204102059_stats_selected_role_scope.sql
- 20261204111325_match_operator_selected_role.sql
- 20261205004953_read_club_setup_progress.sql
- 20261205093248_delegate_assigned_team_roster.sql
- 20261206005731_callup_dorsal_overrides.sql
- 20261206010355_confirm_callup_dorsal_snapshot.sql
- 20261206010543_delegate_calendar_receipts.sql
- 20261206013035_authorize_weekly_drive_export.sql

## Expedient del permís històric

Consulta de només lectura al pilot del partit Vicio PHC Sant Cugat A – Igualada
HC A. Hi ha un permís `operator` sense origen acreditat. No té assignació font,
partit de referència, origen de plataforma ni revisió documentada. No està
restringit. El pilot retorna zero permisos descendents per referència i zero
assignacions estadístiques separades per al mateix compte i partit.

Mantenir-lo conserva l’accés d’operador al partit original mentre no hi hagi
un altre impediment de rol. La via de referència exigeix una acreditació
explícita per obrir nous contextos. La restricció retiraria l’autorització
derivada d’aquest registre i conservaria el partit, les dades i les altres
autoritzacions que tinguin una base independent.

Recomanació tècnica. Si el superadministrador no pot aportar evidència, aplicar
una restricció reversible després de l’autorització expressa. Al panell
de revisió, comprovar l’impacte, consignar el motiu i registrar la restricció.
Verificar una sessió oberta i conservar l’auditoria. Si cal revertir-la,
retirar la restricció des del mateix panell amb un motiu documentat. El registre
continua pendent de decisió i no s’ha modificat.

## Proves consolidades

- En una restauració xifrada local, s’han aplicat les quatre migracions, comprovat
  RLS i l’absència d’execució anònima, restaurat les dues funcions originals
  i revocat les entrades noves. Les empremtes de les funcions i els comptatges
  d’equips, partits i accions estadístiques coincideixen amb els previs.
- Recorregut autenticat GoTrue al navegador amb dos clubs i comptes ficticis:
  selecció (inclòs un reforç al primer club), dorsals, canvi de setmana,
  publicació, descàrrega XLSX, reentrada, recepció i lectura dels avisos,
  intent d’obertura de WhatsApp interceptat i denegació amb la sessió revocada.
  El coordinador activa el context i el delegat rep una autorització
  específica del partit durant l’assaig. El rol de delegat sol no activa
  el registre. Als dos clubs, s’han seleccionat els dos convocats al Mode Base, desat el provisional i comprovat que es recupera en recarregar.
- El club de prova secundari modela un club independent. El contrast amb
  l’àmbit real de l’Igualada i del Manresa correspon a les proves GoTrue
  del gateway, amb comptes ficticis i sense escriure cap partit real.

## Criteris pendents

- Validació del nou Excel amb coordinació sobre una setmana representativa.
- Autorització OAuth i selecció de carpeta real, custòdia de producció i assaig
  de la substitució amb les condicions aplicades pel servei real.
- Decisió expressa sobre el permís històric.
- Assaig del delta complet i de la reversió amb una còpia actualitzada
  i autoritzada de producció.