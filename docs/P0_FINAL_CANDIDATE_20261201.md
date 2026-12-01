# Candidata P0 — resultat verificat del 01/12/2026

## Resultat operatiu

PR55 actualitzada; PR56 prepara la reconciliació aïllada amb les eines privades RC2. Una sola aplicació i Dashboard. No hi ha desplegament ni SQL productiu aplicat.

**Manlleu–Infantil D continua pendent de correcció real.** El responsable autoritza només el UUID858d9c6a-27a6-f7f6-9d68-8ac6f213347e, FECAPA4786/grup4920/jornada13. Darrera lectura sense canvis:19/12/2026 13:45 Europe/Madrid, revisió0, manual_values{}, acta/pavelló nuls. Font interna confirmada: Drive IHC Convocatòries26-27,5-6Des!B21:B23,04/12/2026 20:30 (2026-12-04T19:30Z). Conservar oficial antic i historial mitjançant match_calendar_correct.
El connector disponible és postgres sense auth.uid ni claims; no hi ha sessió del navegador connectada. No s'ha escrit ni suplantat cap usuari. L'autorització no falta; falta un transport legítim amb la sessió del responsable.

## Canvis i evidència

| Bloc | Resultat | Límit |
|---|---|---|
| Fixture integració | Transport de metadades i RLS de fixture mínims; dos scripts complets PASS | Esquema de prova explícit, no còpia de RLS productiu |
| Maps | Patch aplicat, Pista/enllaç principal/capçaleres duplicades comprovats | Pavelló del partit real encara nul |
| Confirmació | Permís existent, historial, revalidació72h i marca de canvis posteriors | Requereix nova migració aprovada |
| Federació indisponible | Correcció interna raonada es pot confirmar preservant discrepàncies | Mai etiquetada com confirmació federativa |
| WhatsApp | Dades pendents/caducades, canvi crític o estat no operatiu bloquegen còpia definitiva | Esborrany segueix editable; aplicació publicada encara no té P0 |
| Sheets | Lectura GET amb OAuth propi, seccions3/4/5 i21/22/23 configurables, revisió i evidència explícita | Consentiment real de l'aplicació pendent |
| Manual | JSON de calendari restringit; camps de dades personals rebutjats | No importar full complet |
| Comparador | Implementació existent de17e7188 compartida amb CLI | SHA b2f3183 local encara no accessible |
| Eines privades | PR56 conserva notes, documents i accessos amb servidor/RLS | No afirmar instal·lació/publicació |

La configuració és per club en el navegador;35 mappings existents revisables. Minis pendent; Rigat absent del full. Correspondències amb rival no úniques requereixen selecció exacta explícita; no fuzzy matching ni identificadors inventats.
El temporitzador de revisió només funciona amb pàgina oberta i token vigent, normal6h/intensiu1h des de dimecres18h Madrid, mínim15min. No és un planificador backend permanent. Lectura no desa evidències automàticament; l'usuari revisa i desa. No canvis de visibilitat/compartició Drive, ni ús de credencials ChatGPT.

## CI completa, codi exacte

| Branca | Runtime SHA | Node | Chromium | CI |
|---|---|---:|---:|---|
| PR55 | b30c723d5493383e5586d57678d168a62d8d6180 |377/377|124/124|[46718049804](https://github.com/Dudisooft/clubhoquei360/actions/runs/46718049804)|
| PR56 |6d347abde61d1de9540cf65d103cb34f526b0d51|382/382|124/124|[46718063437](https://github.com/Dudisooft/clubhoquei360/actions/runs/46718063437)|

Node:0fallades/0omeses/0cancel·lades. Check/build PASS (P0:75 comprovats/77 distribuïbles; conjunta77/79). Chromium complet, sense reduir suites. PostgreSQL17.11 de regressió nativa PASS amb dades fictícies, preservació ACL/RLS/idempotència i informe oficial.
AMBDÓS scripts d'integració PASS: futurRFEP consulta/activació explícita/estadística/recàrrega (1context,1membre,1event,0oficials); FEM15 concessió/acotació/anàlisi/pausa/recàrrega/revocació/caducitat (2events,0afiliacions externes,assignacions/acta preservades).
El pas separat de checkout de dependència es considera skipped perquè el SQL ja forma part de la branca integrada; el pas real que executa els DOS scripts és success.
El transport SQL/PGlite i Auth fictici no acrediten GoTrue real ni Auth productiu. Proves de dos contextos no equivalen a tres dispositius físics.
Evidències resumides sense dades personals: ops/calendar-p0/CI_FINAL_20261201.json.

## Migració candidata i comprovacions per a l'autorització

Única nova migració P0: **20261201085720_calendar_reliability_p0.sql**, encara NO aplicada. No regenerar-ne timestamp ni aplicar db push global.
- Taules privades RLS calendar_confirmations (historial) i calendar_source_checks (última verificació); sense DML directe anon/authenticated/service_role.
- Tres RPC públics invoker autenticats: read_calendar_reliability, record_club_calendar_evidence, confirm_calendar_reliability; definidors privats amb search_path buit.
- Substitució acotada de match_calendar_notices; no substitueix l'autorització de match_calendar_correct.
- Usa calendar_can_correct/lectura existents; no permisos nous de club o d'acta.

Ordre preparat, NO executat:
1. Revalidar ledger/definicions predecessor, taules/columnes calendar_match_state/calendar_observations, federation_matches, auth.users, funcions calendar_can_correct/consulta. Les dues RC220261130150000/20261130150100 ja instal·lades en evidència vigent; no reaplicar. Aturar si falta dependència o objecte P0 ja existeix sense la versió esperada.
2. Revisar el SQL exacte i concessió/funcions. Preservar definició prèvia match_calendar_notices i instantània agregada d'integritat sense dades personals. Reutilitzar backup/restauració acreditats quan siguin vàlids; no s'han repetit.
3. Obtenir autorització específica de migració P0. Executar únicament aquesta en transacció supervisada. No canvis automàtics de dades, identitats, calendaris ni RLS general.
4. Preflight posterior: ledger i objectes esperats, RLS de les dues taules, sense DML directe, EXECUTE anònim denegat, permisos de club/rol, sense duplicats ni canvis de recomptes esportius. Proves d'escriptura sintètiques només en staging.
5. Autorització separada de publicació de codi. Si RPC falta/falla, guard deixa només esborrany; no obrir la còpia per amagar l'error.
6. Amb sessió real, completar la correcció EXCLUSIVA ja autoritzada del Manlleu (no necessita esperar aquest SQL); confirmar operativament després del desplegament P0 quan l'usuari autoritzat ho decideixi. No inventar Maps. Validar data en calendari i text WhatsApp, recàrrega i sessions independents.
7. Si desplegament falla: tornar frontend al codi anterior acreditat; no eliminar historial/evidències ni restaurar dades a cegues. Si falla SQL abans de commit, rollback transaccional; després, mantenir historial i preparar correcció progressiva revisada, no down migration destructiva.

La reconciliació opcional PR56 porta també20261130150200_player_sports_notes.sql,20261130223000_private_callup_documents.sql i20261130223500_club_access_directory.sql. Primer comprovar estat real de cada versió/estructures, sense assumir que totes manquen ni que ja estan instal·lades. No les instal·la aquest treball. Les dades privades continuen protegides pel servidor, no per botons ocults.

## Configuració Google necessària

Vegeu [instruccions exactes](COORDINATION_CALENDAR_OAUTH.md). Cal un client OAuth web públic del projecte Google del club, Sheets API habilitada, origen JavaScript https://dudisooft.github.io i scope spreadsheets.readonly; en Testing afegir com a test user el compte que ja té lectura del full. No client secret al navegador, cap token al xat, cap publicació del document.
Quan existeixi una candidata autoritzada en un origen segur, introduir ClientID públic al panell, consentir i provar lectura. Alternativa manual de calendari disponible a la candidata.

## Veredicte

**CANDIDATES VERIFICADES EN CI; PUBLICACIÓ PENDENT D'AUTORITZACIÓ I VALIDACIÓ OPERATIVA.**
Incidència real Manlleu oberta fins a correcció amb sessió Auth legítima, verificació de la data efectiva i concordança calendari/WhatsApp. No s'ha incorporat cap delegat real ni canviat producció.
