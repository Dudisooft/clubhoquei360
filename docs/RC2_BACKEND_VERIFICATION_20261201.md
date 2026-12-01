# RC2 — verificació dirigida de producció i correccions (01/12/2026)

## Resultat prioritari: les dues migracions ESTAN APLICADES

Projecte Supabase de producció existent, consultes exclusivament `BEGIN READ ONLY` / `ROLLBACK`.
Ledger: 53 versions, incloses `20261130150000_shared_match_venues` i `20261130150100_calendar_revision_workflow`.
No s'ha aplicat ni repetit cap migració, exportació, restauració o canvi de permisos.

Contrast amb el codi publicat `675abc11854ff9e788c808b3f478a562d349539a`:
- 8/8 taules privades presents, propietat postgres, RLS activada.
- Cap SELECT/INSERT/UPDATE/DELETE/TRUNCATE directe d'anon/authenticated/service_role en aquestes taules.
- 20/20 funcions presents; cossos comparats mitjançant MD5 d'ambdós textos i tots coincidents.
- RPC d'usuari amb EXECUTE per authenticated i sense anon; ingesta/pla reservats a service_role.
- search_path buit, wrappers i definidor segons la migració.
- Trigger calendar_flag_callups habilitat, columna federation_matches.venue present.
- USAGE d'authenticated a app_private present; vista de convocatòries incorpora calendar_match_state.
- TRUNCATE efectiu de client en taules public: **0**. El bloqueig antic de 49 concessions no descriu l'estat actual.

## Persistència: què es pot acreditar sense escriure dades reals

Pavellons 0; assignacions 0; revisions 0; estats 0; revisions de convocatòria 0; observacions 0.
Cinc cadències configurades però totes deshabilitades; fonts habilitades 0. No s'ha activat cap job.
No hi ha una ubicació real desada que permeti contrastar-ne la recuperació entre dos dispositius.
No s'han suplantat identitats, creat comptes ni desat registres de prova en partits reals.
Les estructures i permisos productius són compatibles; una escriptura real amb Auth autoritzat i lectura des d'un segon dispositiu continua sense executar. La prova amb dos clients ficticis no es presenta com aquesta validació.

## Defectes reproduïts i correccions sense publicar

1. El diàleg WhatsApp/Maps carregava les ubicacions només la primera vegada. Després d'un desament des d'un altre client, reobrir-lo mantenia les dades antigues. Ara consulta de nou en cada obertura.
2. Una lectura compartida fallida s'ocultava. Ara mostra l'error, manté les dades visibles, deshabilita el desament fins a recuperar la lectura i permet reintentar en reobrir. Un token impedeix que una lectura antiga sobreescrigui un desament explícit.
3. L'historial comprovava source='official', però la migració desa 'federation'. Ara reconeix ambdós valors i mostra la procedència Federació.

Proves de callbacks amb DOM/RPC explícitament ficticis, executades al V8 de l'orquestrador: els tres casos fallen amb el codi publicat i passen amb la correcció.
Regressions versionades a tests/match-venue-refresh.test.mjs; la prova Chromium existent s'amplia amb un segon context que modifica Maps i recàrrega del primer.
**Node natiu, Chromium i check/build del nou increment encara pendents:** l'entorn Cloud està starting, sense fallada explícita. Les proves de l'increment publicat (349 Node, build 72) no es reclassifiquen com a prova del nou codi.
No s'ha executat cap desplegament ni modificat el workflow manual.

## Fonts federatives — cas ja identificat

Partit intern `858d9c6a-27a6-f7f6-9d68-8ac6f213347e`, FECAPA competició 4786, Manlleu A 11302 / Igualada D 12413.
Lectura productiva: 19/12/2026 13:45 Europe/Madrid; pavelló nul, codi d'acta nul, cap correcció manual.
Consulta pública puntual [HoqueiHub 94335](https://hoqueihub.cat/match/94335-martinelia-manlleu-a-vs-igualada-hc-d): 04/12/2026 20:30, PISTA MANLLEU.
El [portal oficial FECAPA 4786](https://www.hoqueipatins.fecapa.cat/league/4786) no és accessible amb el transport web utilitzat; no es pot atribuir aquesta fallada a una causa HTTP concreta.
L'ID 94335 és d'HoqueiHub, no acredita un número d'acta FECAPA. La discrepància es conserva documentalment, sense modificar el calendari productiu ni inventar pavellons, convocats o identificadors.
No s'ha desplegat un connector nou ni habilitat cap font alternativa com a autoritativa.

## Pendents mínims

- Executar les regressions Node/Chromium dirigides quan l'executor estigui disponible i deixar-ne el resultat al checkpoint.
- Revisió i autorització de publicació de la correcció frontend, sense reaplicar SQL ja instal·lat.
- Validar un desament legítim amb Auth real i recuperació des d'un segon dispositiu quan hi hagi dades autoritzades. No utilitzar dades falses a producció per obtenir un PASS.
- Resoldre la discrepància del Manlleu amb evidència oficial accessible; mantenir deshabilitada la ingesta automàtica fins a contrastar transport i procedència.

No repetir backups o restauracions acreditats per fer aquesta verificació. Cap canvi productiu efectuat.
