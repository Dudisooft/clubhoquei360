# SPRINT01_INTERFACE_CONTRACTS_FRONTEND

Contractes entre `antigravity/sprint01-frontend` i el backend de `codex/sprint01-backend` (base `ed4f242`):

## 1. Exportació setmanal de l'esborrany (Excel)
- **RPC consumida:** `db.rpc('read_callup_week_draft_export', { p_monday, p_club }, { get: true })`
- **Requisit de servidor (`ed4f242`):** només `general_coordinator` actiu de `p_club`; retorna esborranys amb `published === false` i `draft_players` no buit sense publicar ni generar rebuts/avisos.
- **Comportament frontend:**
  - `#downloadCallupWeekDraft` només és visible i actiu quan `read_callup_week_draft_export` retorna esborranys vàlids per a l'abast actual.
  - Descarrega `convocatories-ESBORRANY-<YYYY-MM-DD>.xlsx` i informa `#workspaceStatus` sense modificar l'exportació habitual `#downloadCallupWeek` (`convocatories-<YYYY-MM-DD>.xlsx`).

## 2. Vista setmanal de coordinació i filtres locals
- **RPC consumida:** `read_callup_week_workflow(p_monday, p_club)` (amb fallback a `read_club_callup_week`).
- **Camps utilitzats per `callup-week.js`:** `published`, `revision`, `pending_amendment`, `starts_at`, `team_name`, `team_id`, `club_id`.
- **Resum i filtres:** processats íntegrament en client (`summarizeCallupWeek`, `filterCallupWeekByStatus`) sense noves peticions al servidor ni canvis de schema.

## 3. Jerarquia de categories i equips
- **Mòduls:** `sport-category-display.js` (`categoryHierarchyRank`, `formatTeamLabel`) i `match-cards.js`.
- **Contracte esperat:** qualsevol equip nou o categoria federativa (`OK Lliga`, `OK Lliga Femenina`, `Okplata`, `Nacional Catalana`, `1a/2a/3a Catalana`, `Sènior`–`Prebenjamí`, `Fem9`–`Fem17`, `Mixt`, `Escola`/`Minis`) s'ordena automàticament sense hardcoding per club.
