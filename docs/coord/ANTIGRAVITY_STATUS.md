# Estat d’Antigravity — Sprint 03 (Continuïtat autònoma)

- **Branca Sprint 03 (publicada a GitHub):** `antigravity/sprint03-frontend`
- **Base verificada de partida:** `c5ae039` (`codex/sprint02-backend`, inclou `c9a8f60`, `2a93009`, `e4f3cec` i contractes `roster-v1` + `weekly-draft-xlsx-v1`)
- **Branques anteriors preservades:** `antigravity/sprint01-frontend` (`9c2bd9a`), `antigravity/sprint02-frontend` (`97f6d5f`)

## Funcionalitats desenvolupades al Sprint 03
- **A01 — Gestió integral de plantilles v2 (`club-roster-manager.js`, `club-roster-manager.css`):**
  - Detecció de duplicats multiequip (`detectCrossTeamDuplicates`) i avisos d'identitat sense incorporació automàtica.
  - Filtres en cascada per **Temporada**, **Categoria** (ordenació jeràrquica universal) i **Equip**, targetes `<details>` plegables automàticament per a clubs grans (> 4 equips), selecció ràpida per equip (`Selecciona llestos (N)`) i camp de justificació compartida per a revisions `unknown_position`.
  - Cerca incremental sobre `.roster-team-grid` que evita reconstruir el toolbar i conserva el focus en escriure.
- **A02 — Convocatòries operatives (`club-dashboard.js`, `club-dashboard.css`):**
  - Filtres ràpids tàctils (`Tots`, `Porters`, `Plantilla pròpia`, `Reforços`, `Seleccionats`) combinats amb cerca per nom i dorsal (retirant `#` inicial).
  - Alerta visual no bloquejant quan hi ha jugadors seleccionats sense cap porter (`Sense porter seleccionat`), preservant `#selectedCount` exacte (`N seleccionats`) per compatibilitat amb Playwright.
- **A03 — Panell del coordinador general v2 (`club-coordination-overview.js`, `club-dashboard.js`):**
  - Nous indicadors globals: `Esborranys desats`, `Tasques pendents` i `Dades incompletes`.
  - Botó directe a `Vista setmanal i esborrany` i filtres locals d'incidències (`Totes`, `Plantilles`, `Partits i convocatòries`).
- **A04 & A05 — Multidispositiu i rendiment (`club-dashboard.js`, `club-roster-manager.js`):**
  - Resolució de pistes pendents en lots paral·lels de 6 (`resolveMissingVenues`) amb memòria cau de sessió (`calendarReliabilityCache`, netejada a `club-auth-changed`).
  - Suport multitemporada al selector global sense bloquejar el coordinador quan el club té diverses temporades.
- **A06 — Traspàs estructurat per a Codex:** vegeu [SPRINT03_HANDOFF_FOR_CODEX.md](SPRINT03_HANDOFF_FOR_CODEX.md) i `docs/coord/antigravity-status.json`.
