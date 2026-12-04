# ClubHoquei360 — Desenvolupament principal

Punt de represa del 24/11/2026. La conversa «CLUBHOQUEI360 — DESENVOLUPAMENT PRINCIPAL» és la conversa principal de Codex. L'original de les decisions és la conversa «Prompts ClubHoquei360» (`6ad2c004-f558-83eb-bb65-fc21fce236d2`) i l'encàrrec del 24/11.

- Desenvolupament al portàtil. Branca `ops/ihc-integrated`, base `5767c1d` i `f655a0d`. El pilot principal és [56382](http://127.0.0.1:56382/), amb API local pròpia. Git conserva les implementacions i migracions. Supabase productiu és font de només lectura durant el desenvolupament.
- Qualsevol desplegament, fusió de la PR #54 o contractació queda fora d'aquesta etapa.
- Es conserven converses, branques, worktrees, canvis pendents, pilots i còpies. L'arxivament és una decisió posterior a la verificació de cobertura.
- Estructura: aplicació web estàtica, GoTrue i PostgREST sobre PostgreSQL, permisos amb afiliacions i RLS, fonts FECAPA i RFEP. El gateway local manté Auth i REST al mateix origen que el web. Les Edge Functions, Realtime i serveis externs de producció tenen una cobertura local diferent.

## Principi arquitectònic permanent

Directriu aprovada el 4 de desembre de 2026. **El club complet és la unitat de gestió i d’acceptació funcional** de ClubHoquei360, plataforma interna i professional d’hoquei sobre patins. L’Igualada Hoquei Club és el model real per desenvolupar i validar tota l’estructura del club. La cobertura inclou tots els equips, categories masculines, femenines i mixtes i nivells, amb les persones acreditades, plantilles, competicions, calendaris, instal·lacions, convocatòries, reforços, partits, estadístiques, documentació, llicències i organització interna. Un equip o un partit pot servir de cas de prova. Les prioritats es fixen segons les necessitats del conjunt del club.

- **Motor universal.** Funcionalitats, components, processos, permisos, persistència, estadístiques i integracions compartides. La lògica comuna treballa amb el context autoritzat del club i amb configuració explícita. Cap funció general depèn del nom, identificador o particularitats d’una entitat.
- **Capa de club.** Identitat corporativa, escut, colors, estructura esportiva, organigrama, configuració, dades i àmbits d’autorització. El Club Patí Manresa valida la replicabilitat amb una estructura diferent. L’alta d’una entitat ha de consistir a configurar aquests elements i carregar les dades autoritzades, amb el mateix codi i els mateixos fluxos.
- **Experiència i aïllament.** Cada responsable treballa amb la identitat del club autoritzat. El selector global queda reservat al superadministrador. L’abast efectiu es verifica al servidor, incloses les peticions directes, i en les proves d’accés entre clubs i equips.
- **Dades i validació.** El pilot utilitza dades reals disponibles, acreditades i autoritzades. Les mancances es mantenen explícites. Les dades fictícies es reserven a proves automatitzades, verificacions de seguretat i simulacions aïllades.

La directriu s’aplica als desenvolupaments pendents i als criteris d’acceptació del [full de ruta](ROADMAP.md). Les implementacions existents es conserven i s’adapten quan calgui generalitzar un flux.

## Documents de referència

| Àmbit | Font |
|---|---|
| Estat, arquitectura local i inventari Git | [PROJECT_STATUS](PROJECT_STATUS.md) |
| Funcionalitats, rutes i permisos | [FUNCTIONAL_SPEC](FUNCTIONAL_SPEC.md) |
| Fonts, comptatges i mapatge | [DATA_INVENTORY](DATA_INVENTORY.md) |
| Pendents i criteris d'acceptació | [ROADMAP](ROADMAP.md) |
| Custòdia i restauració | [BACKUP_RECOVERY](BACKUP_RECOVERY.md) |
| Instruccions de treball | [AGENTS](AGENTS.md) |

Historial previ: [consolidació i verificacions de novembre](docs/FINAL_CONSOLIDATION_20261104.md), [represa funcional](docs/FUNCTIONAL_RESUMPTION_20261104.md), [registre Codex](docs/CODEX_PROGRESS.md) i [integració del disseny IHC](docs/INTEGRACIO_IHC.md). Els informes del directori pare `CLUBHOQUEI360_VERIFICACIO_20261109.md`, `ESTAT_BACKUP_I_FONTS_20261110.md` i `AUDITORIA_FEDERATIVA_20261116.md` són fonts complementàries locals.
