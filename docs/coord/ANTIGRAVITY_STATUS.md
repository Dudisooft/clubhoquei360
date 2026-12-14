# Estat d’Antigravity — Preparació Funcional del Pilot IHC

- **Branca actual (publicada a GitHub):** `antigravity/pilot-readiness`
- **Base Sprint 03 preservada:** `antigravity/sprint03-frontend` (`7062411`, sobre `c5ae039`)
- **Branques anteriors preservades:** `antigravity/sprint01-frontend` (`9c2bd9a`), `antigravity/sprint02-frontend` (`97f6d5f`)

## Millores de Preparació del Pilot (`antigravity/pilot-readiness`)
1. **Correcció de desplegables, focus i flux mòbil de delegat (`59b452a`):**
   - `club-coordination-overview.js`: `<details data-coord-incidents-details>` conserva el seu estat obert/tancat i restaura el focus al botó `[data-coord-inc-filter]` en filtrar incidències.
   - `club-roster-manager.js`: targetes `<details class="roster-team-card">` conserven l'estat obert/tancat per equip i restauren el focus després de `render()`.
   - `club-dashboard.js`: accés directe a `partit.html` (`Obre el registre del partit`) també al peu de l'editor de convocatòries en mòbil.
2. **Validador universal i informe de cobertura per club (`6d60c32`):**
   - `scripts/lib/club-coverage-audit.mjs` i `scripts/club-coverage-report.mjs`: avaluació independent d'equips (0, 1 o N) sobre 14 dimensions diferenciant `ok`, `app_error`, `missing_federation_data`, `pending_validation`, `not_applicable` i `access_restricted_ok`, sense inventar dades.
3. **Bateria de proves Node + Playwright per rols (`08708d0`):**
   - `tests/pilot-readiness-universal.test.mjs` i `tests/browser/pilot-roles-readiness.spec.mjs` (coordinador general, delegat mòbil `390×844` i aïllament/denegació d'accés).
4. **Traspàs automàtic per a Codex:** vegeu [PILOT_READINESS_HANDOFF_FOR_CODEX.md](PILOT_READINESS_HANDOFF_FOR_CODEX.md).
