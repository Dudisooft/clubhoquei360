# Estat d’Antigravity — Sprint 01 i Sprint 02

- **Branca Sprint 01 (publicada a GitHub):** `antigravity/sprint01-frontend` (`4d5415a`, `7966637`, `2df0a99`, `9c2bd9a`)
- **Branca Sprint 02:** `antigravity/sprint02-frontend`
- **Base de partida:** `33895f7` (`codex/sprint02-backend`, inclou contracte `2fa571c` + integració Sprint 01)
- **Estat:** Desenvolupament funcional Sprint 02 completat i verificat amb dades sintètiques

## Lliurables implementats al Sprint 02
- **A01 — Publicació Sprint 01 i base Sprint 02:** `antigravity/sprint01-frontend` publicada a `origin`; treball concurrent iniciat a `antigravity/sprint02-frontend` des de `33895f7`.
- **A02 — Gestió integral de plantilles (`club-roster-manager.js`, `club-roster-manager.css`, `callup-workflow.js`):**
  - Implementa íntegrament el contracte provisional `2fa571c` (`simulate_club_roster_import`, `confirm_club_roster_import`).
  - Agrupa tots els equips del club per jerarquia esportiva, identifica equips complets vs incomplets, permet filtrar i cercar, mostra fonts federatives i excepcions (`review` / `blocked`), exigeix posició + motiu justificat per a `unknown_position`, bloqueja candidats dubtosos/bloquejats i obliga a **previsualitzar abans de confirmar**.
  - Fallback segur davant `PGRST202` (manté operatiu el flux manual existent), gestió d'errors `42501`, `22023`, `40001` (re-simulació) i protecció contra respostes obsoletes.
  - Reforçada la validació de posició abans de confirmar a `callup-workflow.js` («Valida i incorpora a la plantilla interna»).
- **A03 — Convocatòries operatives (`club-dashboard.js`):** botó ràpid `#selectOwnRoster` («Plantilla pròpia»), comptador detallat (`propis · reforços · porters`) i cerca combinada per nom i dorsal.
- **A04 — Panell de coordinació general (`club-coordination-overview.js`, `dashboard.html`, `club-dashboard.js`):** visió global d'equips, plantilles completes/pendents, convocatòries pendents, partits pròxims, partits incomplets i llista d'incidències accionables sense missatgeria interna. Preserva intacte el contracte `read_callup_week_draft_export` (`ed4f242`).
- **A05 — Coordinació automatitzada (`scripts/coord-sync.mjs`):** lectura automatitzada de `docs/coord/`, càlcul de hash SHA-256 d'`INTERFACE_CONTRACTS.md`, resum de tasques/incidències i detecció de solapaments potencials amb `origin/integration/sprint02-candidate`.

## Dependències i sol·licitud de revisió a Codex
- **Contracte esperat al backend:** `simulate_club_roster_import(p_club, p_season)` i `confirm_club_roster_import(p_club, p_season, p_items)` segons `docs/coord/INTERFACE_CONTRACTS.md` (Sprint 02 · Plantilles internes v1).
- **Sense canvis SQL d'Antigravity:** no s'han modificat migracions ni funcions de servidor; cap conflicte amb fitxers de backend.
- **Revisió sol·licitada:** validar compatibilitat dels payloads quan s'incorporin les dues RPCs al backend i integrar `antigravity/sprint02-frontend` a `integration/sprint02-candidate`.
