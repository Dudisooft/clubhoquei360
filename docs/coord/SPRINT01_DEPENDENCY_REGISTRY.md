# SPRINT01_DEPENDENCY_REGISTRY

- **Base comuna:** `ed4f242` (`ops/ihc-integrated` / `codex/sprint01-backend`)
- **Dependències de backend:** Cap migració nova requerida per `antigravity/sprint01-frontend`. Totes les millores reutilitzen les RPCs existents a `ed4f242` (`read_callup_week_workflow`, `read_club_callup_week`, `read_callup_week_draft_export`, `read_calendar_reliability`).
- **Dependències entre fitxers frontend:**
  - `match-cards.js` → `sport-category-display.js` (`categoryHierarchyRank`)
  - `club-dashboard.js` → `callup-week.js` (`summarizeCallupWeek`, `filterCallupWeekByStatus`), `callup-xlsx.js` (`weeklyDraftCallupRows`, `weeklyDraftFilename`), `callup-xlsx-template.js` (`clubWeeklyDraftCallupLayout`)
- **Risc de conflicte amb Codex:** Baix. Els canvis d'Antigravity es concentren en `sport-category-display.js`, `match-cards.js`, `match-cards.css`, `callup-week.js`, `club-dashboard.css`, `dashboard.html` (`#weekSummaryBar`), `club-dashboard.js` (només resum/filtres setmanals i missatge de confirmació de descàrrega), `tests/sprint01-frontend-coverage.test.mjs` i `docs/coord/`.
