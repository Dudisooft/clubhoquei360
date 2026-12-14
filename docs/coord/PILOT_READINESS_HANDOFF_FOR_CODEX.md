# Traspàs Automàtic — Preparació Funcional del Pilot IHC (`antigravity/pilot-readiness`)

Aquest document posa a disposició de Codex tots els avanços independents preparats durant la seva pausa de quota per accelerar la integració al pilot real.

## 1. Commits publicats a `origin/antigravity/pilot-readiness` (des de `7062411`)
1. **`59b452a`** — `fix(pilot-readiness): preserve collapsible state, focus and mobile delegate flow`
   - Fitxers: `club-coordination-overview.js`, `club-roster-manager.js`, `club-dashboard.js`.
2. **`6d60c32`** — `feat(pilot-readiness): add universal club coverage evaluator and CLI report`
   - Fitxers: `scripts/lib/club-coverage-audit.mjs`, `scripts/club-coverage-report.mjs`.
3. **`08708d0`** — `test(pilot-readiness): add universal coverage tests and Playwright role readiness suite`
   - Fitxers: `tests/pilot-readiness-universal.test.mjs`, `tests/browser/pilot-roles-readiness.spec.mjs`.
4. **Commit d'estat i traspàs**: `docs/coord/antigravity-status.json`, `docs/coord/ANTIGRAVITY_STATUS.md`, `docs/coord/PILOT_READINESS_HANDOFF_FOR_CODEX.md`.

## 2. Ordres exactes d'execució per a Codex
```bash
# 1. Incorporar branca d'Antigravity (sense conflictes amb supabase/ ni ops/)
git fetch origin antigravity/pilot-readiness
git diff c5ae039..origin/antigravity/pilot-readiness --stat

# 2. Proves Node universals + regressions
node --test tests/pilot-readiness-universal.test.mjs tests/sprint03-frontend.test.mjs tests/sprint02-frontend.test.mjs tests/sprint01-frontend-coverage.test.mjs

# 3. Informe de cobertura multiclub (o sobre un snapshot JSON de qualsevol club real)
node scripts/club-coverage-report.mjs --demo-multiclub --fail-on-error
# node scripts/club-coverage-report.mjs --input /ruta/snapshot-club.json --out-md coverage.md --fail-on-error

# 4. Proves de navegador Playwright amb PostgreSQL aïllat de Codex
npx playwright test tests/browser/pilot-roles-readiness.spec.mjs

# 5. Verificació estàtica i estat de coordinació
node scripts/verify.mjs
node scripts/coord/status.mjs
```

## 3. Dependències i estat de verificació
- **Cap migració SQL requerida** ni modificació a `supabase/`, `ops/`, `scripts/coord/` ni `docs/coord/agent-tasks.json`.
- **Verificat per Antigravity:** bateria Node completa (`43/43` proves), `scripts/club-coverage-report.mjs --demo-multiclub`, `scripts/verify.mjs` (`98` fitxers) i `scripts/coord/status.mjs`.
- **Pendent de backend real / runner Codex:** execució E2E de `tests/browser/pilot-roles-readiness.spec.mjs` contra PostgreSQL aïllat i generació d'un snapshot JSON real del pilot per passar-lo a `scripts/club-coverage-report.mjs --input`.
