/**
 * ClubHoquei360 — Panell de coordinació general del club (Sprint 02 · A04)
 * Visió global de plantilles, convocatòries i incidències pendents.
 * ESM pur · CSP-strict (zero scripts inline ni onclick=).
 */

import { categoryHierarchyRank, formatTeamLabel } from './sport-category-display.js';

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cssEsc = (v) => (typeof globalThis.CSS?.escape === 'function' ? globalThis.CSS.escape(String(v)) : String(v).replace(/["\\]/g, '\\$&'));

export function buildClubCoordinationSummary({ clubId, teams = new Map(), fixtures = [], rosterSimulation = null }) {
  const clubTeams = [...(teams instanceof Map ? teams.entries() : [])]
    .filter(([, t]) => !clubId || t.club_id === clubId)
    .map(([id, t]) => ({
      id,
      label: formatTeamLabel({ category: t.category, name: t.team_name || t.name }),
      category: t.category || ''
    }))
    .sort(
      (a, b) =>
        categoryHierarchyRank(a.category || a.label) - categoryHierarchyRank(b.category || b.label) ||
        a.label.localeCompare(b.label, 'ca', { numeric: true, sensitivity: 'base' })
    );

  const candidates = Array.isArray(rosterSimulation?.candidates) ? rosterSimulation.candidates : [];
  const simByTeam = new Map();
  for (const c of candidates) {
    if (!simByTeam.has(c.team_id)) simByTeam.set(c.team_id, { existing: 0, ready: 0, review: 0, blocked: 0 });
    const entry = simByTeam.get(c.team_id);
    if (c.status === 'existing') entry.existing += 1;
    else if (c.status === 'ready') entry.ready += 1;
    else if (c.status === 'review') entry.review += 1;
    else entry.blocked += 1;
  }

  let completeRosterTeams = 0;
  let pendingRosterTeams = 0;
  const incidents = [];

  for (const team of clubTeams) {
    const stats = simByTeam.get(team.id);
    if (rosterSimulation) {
      if (stats && stats.existing > 0 && stats.ready === 0 && stats.review === 0 && stats.blocked === 0) {
        completeRosterTeams += 1;
      } else {
        pendingRosterTeams += 1;
        if (stats && (stats.blocked > 0 || stats.review > 0 || stats.ready > 0)) {
          incidents.push({
            id: `roster-${team.id}`,
            kind: 'roster',
            severity: stats.blocked > 0 ? 'warn' : 'info',
            teamId: team.id,
            teamLabel: team.label,
            message: `${team.label}: ${stats.ready} llestos · ${stats.review} per revisar · ${stats.blocked} bloquejats.`
          });
        } else {
          incidents.push({
            id: `roster-empty-${team.id}`,
            kind: 'roster',
            severity: 'warn',
            teamId: team.id,
            teamLabel: team.label,
            message: `${team.label}: sense plantilla interna acreditada.`
          });
        }
      }
    }
  }

  const clubFixtures = fixtures.filter((f) => (!clubId || f.club_id === clubId) && !f.past);
  const pendingCallups = clubFixtures.filter((f) => f.can_edit && !f.published).length;
  const savedDrafts = clubFixtures.filter((f) => f.published === false && Number(f.revision || 0) > 0).length;
  const pendingAmendments = clubFixtures.filter((f) => f.pending_amendment).length;
  const upcomingMatches = clubFixtures.length;
  const incompleteMatchesList = clubFixtures.filter((f) => !f.starts_at || f.pending_amendment || f.provisional);
  const incompleteFederation = clubFixtures.filter((f) => !f.starts_at || f.provisional || !f.venue).length;

  for (const f of incompleteMatchesList) {
    const teamLabel = formatTeamLabel({ category: teams.get(f.team_id)?.category, name: f.team_name || f.team_id });
    const reasons = [];
    if (!f.starts_at) reasons.push('horari pendent');
    if (f.provisional) reasons.push('data provisional');
    if (f.pending_amendment) reasons.push('modificació pendent');
    incidents.push({
      id: `match-${f.fixture_id}-${f.team_id}`,
      kind: 'match',
      severity: f.pending_amendment ? 'warn' : 'info',
      teamId: f.team_id,
      teamLabel,
      message: `${teamLabel} (${f.home_team} – ${f.away_team}): ${reasons.join(', ')}.`
    });
  }

  return {
    totalTeams: clubTeams.length,
    completeRosterTeams,
    pendingRosterTeams,
    pendingCallups,
    savedDrafts,
    pendingTasks: pendingCallups + pendingAmendments + pendingRosterTeams,
    upcomingMatches,
    incompleteMatches: incompleteMatchesList.length,
    incompleteFederation,
    incidents
  };
}

export function mountClubCoordinationOverview({
  root,
  summary,
  onOpenRosterManager = null,
  onSelectTeam = null,
  onOpenWeekly = null
}) {
  if (!root || !summary) {
    if (root) {
      root.hidden = true;
      root.replaceChildren();
    }
    return;
  }

  let incidentFilter = 'all';
  let incidentsOpen = summary.incidents.length <= 6;

  function renderOverview() {
    const filteredIncidents = summary.incidents.filter(
      (inc) => incidentFilter === 'all' || inc.kind === incidentFilter
    );

    root.hidden = false;
    root.innerHTML = `
      <div class="section-heading">
        <div>
          <h2>Panell de coordinació general</h2>
          <p class="roster-muted">Estat global de plantilles, convocatòries i partits del club en una sola vista.</p>
        </div>
        <div class="actions">
          ${typeof onOpenWeekly === 'function' ? '<button type="button" data-coord-open-weekly>Vista setmanal i esborrany</button>' : ''}
          <button type="button" data-coord-open-roster>Obre gestió de plantilles</button>
        </div>
      </div>
      <div class="coord-kpi-grid">
        <span class="coord-kpi">Equips del club: <strong>${summary.totalTeams}</strong></span>
        <span class="coord-kpi">Plantilles completes: <strong>${summary.completeRosterTeams}</strong></span>
        <span class="coord-kpi">Plantilles pendents: <strong>${summary.pendingRosterTeams}</strong></span>
        <span class="coord-kpi">Convocatòries pendents: <strong>${summary.pendingCallups}</strong></span>
        <span class="coord-kpi">Esborranys desats: <strong>${summary.savedDrafts ?? 0}</strong></span>
        <span class="coord-kpi">Tasques pendents: <strong>${summary.pendingTasks ?? summary.pendingCallups}</strong></span>
        <span class="coord-kpi">Partits pròxims: <strong>${summary.upcomingMatches}</strong></span>
        <span class="coord-kpi">Dades incompletes: <strong>${summary.incompleteFederation ?? summary.incompleteMatches}</strong></span>
      </div>
      ${
        summary.incidents.length
          ? `<details data-coord-incidents-details ${incidentsOpen ? 'open' : ''}>
              <summary>Incidències que requereixen revisió (${filteredIncidents.length} de ${summary.incidents.length})</summary>
              <div class="coord-filter-pills" role="group" aria-label="Filtra incidències">
                ${[
                  ['all', 'Totes'],
                  ['roster', 'Plantilles'],
                  ['match', 'Partits i convocatòries']
                ]
                  .map(
                    ([id, label]) =>
                      `<button type="button" data-coord-inc-filter="${id}" aria-pressed="${incidentFilter === id}">${esc(label)}</button>`
                  )
                  .join('')}
              </div>
              ${
                filteredIncidents.length
                  ? `<ul class="coord-incidents">
                      ${filteredIncidents
                        .map(
                          (inc) => `
                          <li class="coord-incident" data-severity="${esc(inc.severity)}">
                            <span>${esc(inc.message)}</span>
                            <button type="button" data-coord-team="${esc(inc.teamId)}" data-coord-kind="${esc(inc.kind)}">
                              ${inc.kind === 'roster' ? 'Revisa plantilla' : 'Obre equip'}
                            </button>
                          </li>
                        `
                        )
                        .join('')}
                    </ul>`
                  : '<p class="roster-muted">Cap incidència en aquesta categoria.</p>'
              }
            </details>`
          : '<p class="roster-muted">Sense incidències pendents al club.</p>'
      }
    `;

    const weeklyBtn = root.querySelector('[data-coord-open-weekly]');
    if (weeklyBtn && typeof onOpenWeekly === 'function') {
      weeklyBtn.addEventListener('click', () => onOpenWeekly());
    }

    const openRosterBtn = root.querySelector('[data-coord-open-roster]');
    if (openRosterBtn && typeof onOpenRosterManager === 'function') {
      openRosterBtn.addEventListener('click', () => onOpenRosterManager());
    }

    const detailsEl = root.querySelector('[data-coord-incidents-details]');
    if (detailsEl) {
      detailsEl.addEventListener('toggle', () => {
        incidentsOpen = detailsEl.open;
      });
    }

    root.querySelectorAll('[data-coord-inc-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        incidentFilter = btn.dataset.coordIncFilter;
        incidentsOpen = true;
        renderOverview();
        root.querySelector(`[data-coord-inc-filter="${cssEsc(incidentFilter)}"]`)?.focus({ preventScroll: true });
      });
    });

    root.querySelectorAll('[data-coord-team]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.coordKind === 'roster' && typeof onOpenRosterManager === 'function') {
          onOpenRosterManager(btn.dataset.coordTeam);
        } else if (typeof onSelectTeam === 'function') {
          onSelectTeam(btn.dataset.coordTeam);
        }
      });
    });
  }

  renderOverview();
}
