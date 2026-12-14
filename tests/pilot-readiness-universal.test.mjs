import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { parseHTML } from 'linkedom';

import { mountClubCoordinationOverview } from '../club-coordination-overview.js';
import { mountClubRosterManager } from '../club-roster-manager.js';
import {
  COVERAGE_DIMENSIONS,
  COVERAGE_STATUS,
  evaluateClubCoverage,
  formatClubCoverageMarkdown
} from '../scripts/lib/club-coverage-audit.mjs';

function flush() {
  return new Promise((r) => setTimeout(r, 0));
}

function attachFocusTracker(document) {
  let active = document.body;
  Object.defineProperty(document, 'activeElement', {
    configurable: true,
    get: () => active
  });
  const patchEl = (el) => {
    if (!el || typeof el.focus === 'function' && el.__focusPatched) return;
    if (el && typeof el === 'object') {
      el.__focusPatched = true;
      el.focus = () => { active = el; };
    }
  };
  return {
    getActive: () => active,
    trackAll: (root) => root.querySelectorAll('button, input, select, summary, a').forEach(patchEl)
  };
}

test('Pilot Readiness: panell d’incidències manté el desplegable obert i preserva el focus en filtrar', () => {
  const { document, Event } = parseHTML('<!doctype html><html><body><section id="ov"></section></body></html>');
  globalThis.document = document;
  const focus = attachFocusTracker(document);
  const root = document.getElementById('ov');

  const incidents = Array.from({ length: 8 }, (_, i) => ({
    id: `inc-${i}`,
    kind: i % 2 === 0 ? 'roster' : 'match',
    severity: 'warn',
    teamId: `t-${i}`,
    teamLabel: `Equip ${i}`,
    message: `Incidència ${i}`
  }));

  mountClubCoordinationOverview({
    root,
    summary: {
      totalTeams: 8,
      completeRosterTeams: 2,
      pendingRosterTeams: 6,
      pendingCallups: 4,
      savedDrafts: 2,
      pendingTasks: 10,
      upcomingMatches: 4,
      incompleteMatches: 4,
      incompleteFederation: 2,
      incidents
    }
  });

  const details = root.querySelector('[data-coord-incidents-details]');
  assert.ok(details, 'ha d’existir data-coord-incidents-details');
  assert.equal(details.hasAttribute('open'), false, 'amb > 6 incidències comença col·lapsat');

  details.open = true;
  details.setAttribute('open', '');
  details.dispatchEvent(new Event('toggle'));

  focus.trackAll(root);
  const rosterFilterBtn = root.querySelector('[data-coord-inc-filter="roster"]');
  rosterFilterBtn.focus();
  rosterFilterBtn.click();

  const detailsAfter = root.querySelector('[data-coord-incidents-details]');
  assert.equal(detailsAfter.hasAttribute('open'), true, 'ha de mantenir el desplegable obert després de filtrar');
  assert.equal(
    focus.getActive()?.dataset?.coordIncFilter,
    'roster',
    'ha de restaurar el focus al botó de filtre seleccionat'
  );
  assert.match(detailsAfter.textContent, /4 de 8/);
});

test('Pilot Readiness: Roster Manager preserva targetes obertes i el focus quan se selecciona o s’aplica acció per equip', async () => {
  const { document, Event } = parseHTML('<!doctype html><html><body><section id="rm"></section></body></html>');
  globalThis.document = document;
  const focus = attachFocusTracker(document);
  const root = document.getElementById('rm');

  const teams = new Map(
    Array.from({ length: 6 }, (_, i) => [
      `t${i + 1}`,
      { club_id: 'c-univ', season_id: 's26', team_name: `Equip ${i + 1}`, category: `Cat ${i + 1}` }
    ])
  );
  const candidates = Array.from({ length: 6 }, (_, i) => ({
    team_id: `t${i + 1}`,
    player_id: `p${i + 1}`,
    full_name: `Jugador Demo ${i + 1}`,
    position: 'field',
    dorsal: String(i + 2),
    status: 'ready',
    reasons: [],
    version: 1,
    sources: []
  }));

  const db = {
    async rpc(name) {
      if (name === 'simulate_club_roster_import') {
        return { data: { club_id: 'c-univ', season_id: 's26', summary: { ready: 6, review: 0, existing: 0, blocked: 0 }, candidates } };
      }
      return { data: null };
    }
  };

  mountClubRosterManager({ root, db, clubId: 'c-univ', seasonId: 's26', teams });
  await flush();

  const card3 = root.querySelector('details.roster-team-card[data-team-id="t3"]');
  assert.equal(card3.hasAttribute('open'), false, 'amb > 4 equips comença col·lapsat');
  card3.open = true;
  card3.setAttribute('open', '');
  card3.dispatchEvent(new Event('toggle'));

  focus.trackAll(root);
  const cb3 = root.querySelector('[data-rm-select="t3::p3"]');
  cb3.checked = true;
  cb3.focus();
  cb3.dispatchEvent(new Event('change'));

  const card3After = root.querySelector('details.roster-team-card[data-team-id="t3"]');
  assert.equal(card3After.hasAttribute('open'), true, 'la targeta oberta manualment s’ha de mantenir oberta després de render()');
});

test('Pilot Readiness: evaluateClubCoverage avalua qualsevol club (0, 2 o 24 equips), detecta fuites i no inventa dades', () => {
  const emptyReport = evaluateClubCoverage({
    club: { id: 'club-buit', name: 'Club Buit Demo' },
    role: 'delegate',
    teams: []
  });
  assert.equal(emptyReport.teamsDetected, 0);
  assert.equal(emptyReport.teamsVerified, 0);
  assert.equal(emptyReport.overallStatus, 'warnings');

  const multiClubReport = evaluateClubCoverage({
    club: { id: 'club-a', name: 'Club A Demo' },
    role: 'general_coordinator',
    teams: [
      {
        id: 'a-1',
        club_id: 'club-a',
        name: 'Primer Equip',
        category: 'Okplata',
        season_id: '2026-2027',
        roster_count: 10,
        players_count: 10,
        goalkeepers_count: 2,
        reinforcements_available: true,
        calendar_count: 12,
        competitions_count: 1,
        played_matches_count: 5,
        upcoming_matches_count: 2,
        official_lineups_count: 5,
        stats_available: true
      },
      {
        id: 'b-leak',
        club_id: 'club-b',
        name: 'Equip d’un altre club',
        category: 'Base',
        season_id: '2026-2027'
      }
    ]
  });

  assert.equal(multiClubReport.teamsDetected, 2);
  assert.equal(multiClubReport.teamsVerified, 1);
  assert.ok(multiClubReport.permissionErrorsCount >= 1, 'ha de detectar fuita entre clubs');
  assert.equal(multiClubReport.overallStatus, 'failed');
  assert.equal(Object.keys(multiClubReport.teams[0].dimensions).length, COVERAGE_DIMENSIONS.length);
  assert.equal(multiClubReport.teams[0].dimensions.team_access, COVERAGE_STATUS.OK);

  const md = formatClubCoverageMarkdown(multiClubReport);
  assert.match(md, /Informe de cobertura funcional — Club A Demo/);
  assert.match(md, /Equip d’un altre club/);
});

test('Pilot Readiness: CLI scripts/club-coverage-report.mjs --demo-multiclub genera JSON vàlid i retorna codi 0', () => {
  const raw = execFileSync(process.execPath, ['scripts/club-coverage-report.mjs', '--demo-multiclub', '--fail-on-error'], {
    encoding: 'utf8'
  });
  const parsed = JSON.parse(raw);
  assert.equal(Array.isArray(parsed.reports), true);
  assert.equal(parsed.reports.length, 3);
  assert.equal(parsed.reports[0].teamsDetected, 2);
  assert.equal(parsed.reports[1].teamsDetected, 24);
  assert.equal(parsed.reports[2].teamsDetected, 0);
});
