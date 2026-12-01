# Reconciliació aïllada RC2/P0 — resultat final

PR56 sobre PR55; runtime conjunt **6d347abde61d1de9540cf65d103cb34f526b0d51**, private original **17e71887d322f47edfb07cbc0e81599dba951d1b**. Originals preservats; main i producció intactes.

CI [46718063437](https://github.com/Dudisooft/clubhoquei360/actions/runs/46718063437): **382/382 Node, 124/124 Chromium**, zero fallades Node/zero omissions. Check77/build79, regressions PostgreSQL17.11 i els DOS scripts conjunts de modes/operadors temporals PASS. Fixtures/Auth sintètic explícits, no verificació Cloud amb comptes reals. Compareu PR55 [46718049804](https://github.com/Dudisooft/clubhoquei360/actions/runs/46718049804):377/124.

S'integren notes esportives privades, llibre de documents dels convocats, directori d'accessos, exportació setmanal i estat del calendari. Conflicte club-dashboard resolt conservant la revisió Sheets/estats P0 i afegint l'accés documental només a una convocatòria publicada; cap càrrega automàtica de PDF. El comparador es conserva en una sola implementació calendar-observation.js; el CLI antic el reexporta.

El fixture compartit de metadades reconcilia els contractes de lectura sense DML addicional: RLS via match_mode_access i tests anònim/outsider/POST. No canvis RLS productius.

Les taules privades i RPC del bloc17e es mantenen amb controls de club/equip/rol. No s'ha aplicat SQL ni creat afiliacions. Migracions privades existents20261130150200,20261130223000,20261130223500 i candidataP0: revisar ledger/estructures i autoritzar separadament qualsevol instal·lació; no inferir-ne l'estat productiu d'una prova local.

El checkpoint documental incorpora la documentació final de P0 sense canviar runtime. No repetir les suites per aquest canvi documental. PR56 en esborrany i dependent; NO fusionar ni desplegar. La correcció exclusiva Manlleu autoritzada continua pendent de sessió Auth legítima, no del connector postgres sense auth.uid. No incorporar delegats reals.

Vegeu [informe P0](P0_FINAL_CANDIDATE_20261201.md), [Google OAuth](COORDINATION_CALENDAR_OAUTH.md) i [progrés](CODEX_PROGRESS.md).
