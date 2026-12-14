import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';

import {
  detectCrossTeamDuplicates,
  mountClubRosterManager
} from '../club-roster-manager.js';
import {
  buildClubCoordinationSummary,
  mountClubCoordinationOverview
} from '../club-coordination-overview.js';

function flush() {
  return new Promise((r) => setTimeout(r, 0));
}

test('A01: detectCrossTeamDuplicates identifica coincidències multiequip i motius federatius', () => {
  const teams = new Map([
    ['t1', { team_name: 'Okplata', category: 'Okplata' }],
    ['t2', { team_name: 'Sènior B', category: 'Nacional' }],
    ['t3', { team_name: 'Júnior A', category: 'Júnior' }]
  ]);
  const candidates = [
    { team_id: 't1', player_id: 'p1', full_name: 'Marc Soler', status: 'ready', reasons: [] },
    { team_id: 't2', player_id: 'p1', full_name: 'Marc Soler', status: 'ready', reasons: [] },
    { team_id: 't3', player_id: 'p2', full_name: 'Oriol Pons', status: 'review', reasons: ['ambiguous_identity'] }
  ];
  const { duplicateKeys, duplicateByKey } = detectCrossTeamDuplicates(candidates, teams);
  assert.equal(duplicateKeys.size, 3);
  assert.match(duplicateByKey.get('t1::p1'), /Present en 2 equips/);
  assert.match(duplicateByKey.get('t3::p2'), /duplicat federatiu/);
});

test('A01/A05: Roster Manager v2 suporta 36 equips plegables, filtres en cascada, temporada, motiu compartit i cerca incremental', async () => {
  const { document, Event } = parseHTML('<!doctype html><html><body><section id="rm"></section></body></html>');
  globalThis.document = document;
  globalThis.CSS = { escape: (s) => String(s).replace(/([^\w-])/g, '\\$1') };
  const root = document.getElementById('rm');

  // Construïm 6 equips en 2 categories per validar plegat automàtic (>4) i filtres en cascada
  const teams = new Map([
    ['t1', { club_id: 'c1', season_id: 's26', team_name: 'Okplata', category: 'OK Lliga' }],
    ['t2', { club_id: 'c1', season_id: 's26', team_name: 'Júnior A', category: 'Júnior' }],
    ['t3', { club_id: 'c1', season_id: 's26', team_name: 'Júnior B', category: 'Júnior' }],
    ['t4', { club_id: 'c1', season_id: 's26', team_name: 'Juvenil A', category: 'Juvenil' }],
    ['t5', { club_id: 'c1', season_id: 's26', team_name: 'Infantil A', category: 'Infantil' }],
    ['t6', { club_id: 'c1', season_id: 's26', team_name: 'Aleví A', category: 'Aleví' }]
  ]);

  let selectedSeason = null;
  const db = {
    async rpc(name) {
      if (name === 'simulate_club_roster_import') {
        return {
          data: {
            club_id: 'c1',
            season_id: 's26',
            summary: { ready: 2, review: 1, existing: 0, blocked: 1 },
            candidates: [
              { team_id: 't1', player_id: 'p1', full_name: 'Joan Vidal', position: 'field', dorsal: '9', status: 'ready', reasons: [], version: 1, sources: [] },
              { team_id: 't2', player_id: 'p2', full_name: 'Pau Mas', position: 'field', dorsal: '7', status: 'ready', reasons: [], version: 1, sources: [] },
              { team_id: 't2', player_id: 'p3', full_name: 'Jan Serra', position: null, dorsal: '1', status: 'review', reasons: ['unknown_position'], version: 1, sources: [] },
              { team_id: 't6', player_id: 'p4', full_name: 'Candidat Bloquejat', position: 'field', dorsal: '4', status: 'blocked', reasons: ['unverified_roster'], version: 1, sources: [] }
            ]
          }
        };
      }
      return { data: null };
    }
  };

  const dispose = mountClubRosterManager({
    root,
    db,
    clubId: 'c1',
    seasonId: 's26',
    seasons: [{ id: 's25', label: '2025/26' }, { id: 's26', label: '2026/27' }],
    onSelectSeason: (id) => { selectedSeason = id; },
    teams
  });
  await flush();

  // Amb 6 equips (>4), les targetes comencen plegades per rendiment
  const detailsEls = [...root.querySelectorAll('details.roster-team-card')];
  assert.equal(detailsEls.length, 6);
  assert.equal(detailsEls.every((d) => !d.hasAttribute('open')), true);

  // Selector de temporada
  const seasonSel = root.querySelector('[data-rm-season]');
  assert.ok(seasonSel);
  seasonSel.querySelector('option[value="s25"]').selected = true;
  Object.defineProperty(seasonSel, 'value', { value: 's25', configurable: true });
  seasonSel.dispatchEvent(new Event('change'));
  assert.equal(selectedSeason, 's25');

  // Filtre per categoria 'Júnior' deixa 2 equips i els desplega automàticament
  const catSel = root.querySelector('[data-rm-category]');
  catSel.querySelector('option[value="Júnior"]').selected = true;
  Object.defineProperty(catSel, 'value', { value: 'Júnior', configurable: true });
  catSel.dispatchEvent(new Event('change'));
  const juniorCards = [...root.querySelectorAll('details.roster-team-card')];
  assert.equal(juniorCards.length, 2);
  assert.equal(juniorCards.every((d) => d.hasAttribute('open')), true);

  // Cerca incremental conserva el mateix element <input data-rm-search> (sense destruir toolbar)
  const searchBefore = root.querySelector('[data-rm-search]');
  searchBefore.value = 'Jan';
  searchBefore.dispatchEvent(new Event('input'));
  assert.equal(root.querySelector('[data-rm-search]'), searchBefore);
  assert.equal(root.querySelectorAll('details.roster-team-card').length, 1);

  // Motiu compartit per a unknown_position
  const batchInp = root.querySelector('[data-rm-batch-reason]');
  batchInp.value = 'Fitxa federativa vigent';
  batchInp.dispatchEvent(new Event('input'));
  const cb = root.querySelector('input[data-rm-select="t2::p3"]');
  cb.checked = true;
  cb.dispatchEvent(new Event('change'));
  assert.equal(root.querySelector('[data-rm-reason="t2::p3"]').value, 'Fitxa federativa vigent');

  dispose();
});

test('A03: buildClubCoordinationSummary i mountClubCoordinationOverview calculen esborranys/tasques i filtren incidències', () => {
  const teams = new Map([
    ['t1', { club_id: 'c1', team_name: 'OK Lliga', category: 'OK Lliga' }],
    ['t2', { club_id: 'c1', team_name: 'Infantil A', category: 'Infantil' }]
  ]);
  const fixtures = [
    { fixture_id: 'f1', club_id: 'c1', team_id: 't1', team_name: 'OK Lliga', home_team: 'Club', away_team: 'Rival 1', starts_at: '2026-12-20T12:00Z', venue: 'Pavelló', can_edit: true, published: true, revision: 2 },
    { fixture_id: 'f2', club_id: 'c1', team_id: 't2', team_name: 'Infantil A', home_team: 'Club', away_team: 'Rival 2', starts_at: null, can_edit: true, published: false, revision: 1, pending_amendment: true }
  ];
  const rosterSimulation = {
    club_id: 'c1',
    candidates: [
      { team_id: 't1', player_id: 'p1', full_name: 'J1', status: 'existing', reasons: [] },
      { team_id: 't2', player_id: 'p2', full_name: 'J2', status: 'blocked', reasons: ['unverified_roster'] }
    ]
  };

  const summary = buildClubCoordinationSummary({ clubId: 'c1', teams, fixtures, rosterSimulation });
  assert.equal(summary.savedDrafts, 1);
  assert.equal(summary.incompleteFederation, 1);
  assert.equal(summary.pendingTasks, 3); // 1 pendingCallup + 1 amendment + 1 pendingRosterTeam

  const { document } = parseHTML('<!doctype html><html><body><section id="ov"></section></body></html>');
  const root = document.getElementById('ov');
  let weeklyOpened = false;
  mountClubCoordinationOverview({
    root,
    summary,
    onOpenWeekly: () => { weeklyOpened = true; }
  });

  root.querySelector('[data-coord-open-weekly]').click();
  assert.equal(weeklyOpened, true);

  root.querySelector('[data-coord-inc-filter="roster"]').click();
  assert.equal(root.querySelectorAll('.coord-incident').length, 1);
  assert.match(root.querySelector('.coord-incident').textContent, /Infantil/);
});

test('A02/A05: club-dashboard.js manté #selectedCount exacte, afegeix filtres ràpids i memòria cau per lot de pistes', () => {
  const js = readFileSync(new URL('../club-dashboard.js', import.meta.url), 'utf8');
  assert.match(js, /\$\('selectedCount'\)\.textContent=selection\.size\+' seleccionats'/);
  assert.match(js, /Sense porter seleccionat/);
  assert.match(js, /data-callup-quick-filter="goalkeepers"/);
  assert.match(js, /calendarReliabilityCache/);
  assert.match(js, /resolveMissingVenues/);
});
