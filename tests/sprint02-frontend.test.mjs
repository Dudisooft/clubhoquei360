import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { parseHTML } from 'linkedom';

import {
  summarizeClubRosterSimulation,
  validateImportSelection,
  mountClubRosterManager
} from '../club-roster-manager.js';
import {
  buildClubCoordinationSummary,
  mountClubCoordinationOverview
} from '../club-coordination-overview.js';
import { mountCallupWorkflow } from '../callup-workflow.js';
import { inspectCoordinationState } from '../scripts/coord-sync.mjs';

function flush() {
  return new Promise((r) => setTimeout(r, 0));
}

test('A02: validateImportSelection protegeix identitats dubtoses/bloquejades i exigeix posició+motiu en unknown_position', () => {
  const candidates = [
    { team_id: 't1', player_id: 'p1', full_name: 'Jugador Llest', status: 'ready', reasons: [], version: 1 },
    { team_id: 't1', player_id: 'p2', full_name: 'Jugador Posició', status: 'review', reasons: ['unknown_position'], version: 2 },
    { team_id: 't1', player_id: 'p3', full_name: 'Jugador Duplicat', status: 'review', reasons: ['duplicate_identity'], version: 1 },
    { team_id: 't1', player_id: 'p4', full_name: 'Jugador Bloquejat', status: 'blocked', reasons: ['match_only_appearance'], version: 1 },
    { team_id: 't1', player_id: 'p5', full_name: 'Jugador Existent', status: 'existing', reasons: [], version: 1 }
  ];

  // Cas 1: selecció bloquejada / duplicada / existent / sense posició
  const bad = new Map([
    ['t1::p1', { selected: true }],
    ['t1::p2', { selected: true, position: '', reason: '' }],
    ['t1::p3', { selected: true }],
    ['t1::p4', { selected: true }],
    ['t1::p5', { selected: true }]
  ]);
  const resBad = validateImportSelection(candidates, bad);
  assert.equal(resBad.items.length, 1);
  assert.equal(resBad.errors.length, 4);

  // Cas 2: p2 amb posició i motiu justificat sí que s'incorpora
  const good = new Map([
    ['t1::p1', { selected: true }],
    ['t1::p2', { selected: true, position: 'goalkeeper', reason: 'Validat amb fitxa federativa' }]
  ]);
  const resGood = validateImportSelection(candidates, good);
  assert.equal(resGood.errors.length, 0);
  assert.deepEqual(resGood.items, [
    { team_id: 't1', player_id: 'p1', version: 1 },
    { team_id: 't1', player_id: 'p2', version: 2, position: 'goalkeeper', reason: 'Validat amb fitxa federativa' }
  ]);
});

test('A02: mountClubRosterManager simula, previsualitza abans de confirmar, confirma i gestiona PGRST202 / 42501 / 40001', async () => {
  const { document } = parseHTML('<!doctype html><html><body><section id="rm"></section></body></html>');
  globalThis.document = document;
  const root = document.getElementById('rm');

  const teams = new Map([
    ['t-okp', { club_id: 'c1', team_name: 'Okplata', category: 'Okplata' }],
    ['t-fem15', { club_id: 'c1', team_name: 'Fem15 Or', category: 'Fem15' }],
    ['t-other', { club_id: 'c2', team_name: 'CP Extern', category: 'Sènior' }]
  ]);

  let confirmedCalls = [];
  let mode = 'normal';
  const db = {
    async rpc(name, args) {
      if (name === 'simulate_club_roster_import') {
        if (mode === 'pgrst202') return { error: { code: 'PGRST202' } };
        if (mode === 'denied') return { error: { code: '42501' } };
        return {
          data: {
            club_id: args.p_club,
            season_id: args.p_season,
            summary: { ready: 1, review: 1, existing: 1, blocked: 1 },
            candidates: [
              { team_id: 't-okp', player_id: 'p1', full_name: 'Arnau Prova', position: 'field', dorsal: '9', status: 'ready', reasons: [], version: 1, sources: [{ federation: 'RFEP', competition_id: 'okp', fetched_at: '2026-12-14' }] },
              { team_id: 't-fem15', player_id: 'p2', full_name: 'Carla Prova', position: null, dorsal: '1', status: 'review', reasons: ['unknown_position'], version: 1, sources: [] },
              { team_id: 't-fem15', player_id: 'p3', full_name: 'Laia Existent', position: 'field', dorsal: '4', status: 'existing', reasons: [], version: 1, sources: [] },
              { team_id: 't-fem15', player_id: 'p4', full_name: 'Nom Dubtós', position: 'field', dorsal: '7', status: 'blocked', reasons: ['match_only_appearance'], version: 1, sources: [] }
            ]
          }
        };
      }
      if (name === 'confirm_club_roster_import') {
        if (mode === 'conflict') return { error: { code: '40001' } };
        confirmedCalls.push(args);
        return { data: { inserted: args.p_items.length, existing: 1 } };
      }
      return { data: null };
    }
  };

  const dispose = mountClubRosterManager({ root, db, clubId: 'c1', seasonId: 's1', teams });
  await flush();

  // Ordenació jeràrquica: Okplata abans que Fem15 Or; club extern c2 exclòs
  const teamCards = [...root.querySelectorAll('.roster-team-card')].map((el) => el.dataset.teamId);
  assert.deepEqual(teamCards, ['t-okp', 't-fem15']);

  // Bloquejats i existents tenen checkbox deshabilitat
  assert.equal(root.querySelector('input[data-rm-select="t-fem15::p4"]').disabled, true);
  assert.equal(root.querySelector('input[data-rm-select="t-fem15::p3"]').disabled, true);

  // Selecciona llestos -> Previsualitza -> Confirma
  root.querySelector('[data-rm-action="select-ready"]').click();
  root.querySelector('[data-rm-action="preview"]').click();
  assert.ok(root.querySelector('[data-rm-preview-box]'), 'Ha de mostrar previsualització abans de confirmar');
  assert.match(root.querySelector('[data-rm-preview-box]').textContent, /Arnau Prova/);

  root.querySelector('[data-rm-action="confirm"]').click();
  await flush();
  await flush();
  assert.equal(confirmedCalls.length, 1);
  assert.deepEqual(confirmedCalls[0].p_items, [{ team_id: 't-okp', player_id: 'p1', version: 1 }]);
  assert.match(root.querySelector('.roster-status-banner').textContent, /1 nous a la plantilla interna/);

  // PGRST202 fallback net
  mode = 'pgrst202';
  root.querySelector('[data-rm-action="refresh"]').click();
  await flush();
  assert.match(root.textContent, /flux manual per equip/);

  // 42501 denegació neta
  mode = 'denied';
  const root2 = document.createElement('section');
  const dispose2 = mountClubRosterManager({ root: root2, db, clubId: 'c1', seasonId: 's1', teams });
  await flush();
  assert.match(root2.querySelector('.roster-status-banner').textContent, /coordinació general activa/);

  dispose();
  dispose2();
});

test('A02: callup-workflow.js exigeix posició verificada abans de demanar confirmació', () => {
  const { document, Event } = parseHTML('<!doctype html><html><body><section id="wf"></section></body></html>');
  globalThis.document = document;
  globalThis.window = { confirm: () => { throw Error('No ha de demanar confirm sense posició'); } };

  const root = document.getElementById('wf');
  let acceptCalled = false;
  mountCallupWorkflow({
    root,
    db: { async rpc(name) { if (name === 'accept_callup_proposal') acceptCalled = true; return { data: null }; } },
    canEdit: true,
    canImport: true,
    detail: {
      workflow_supported: true,
      fixture: { fixture_id: 'm1', team_id: 't1', club_id: 'c1', home_team: 'A', away_team: 'B', starts_at: '2026-12-20T10:00Z' },
      candidates: [],
      evidence: {
        scope: { entry_id: 'e1', season_id: 's1', competition_id: 'cp1', match_id: 'm1', cutoff: '2026-12-20T10:00Z' },
        appearances: [
          { entry_id: 'e1', season_id: 's1', competition_id: 'cp1', match_id: 'm0', at: '2026-12-10T10:00Z', player_id: 'p-unk', full_name: 'Jugador Sense Posició', position: null, verified: true, duplicate_warning: true }
        ]
      }
    },
    onReload: async () => {}
  });

  const btn = root.querySelector('[data-adopt="p-unk"]');
  assert.ok(btn);
  btn.click();
  assert.equal(acceptCalled, false);
  assert.match(root.querySelector('[data-workflow-status]').textContent, /Tria la posició verificada/);
  assert.match(root.querySelector('[data-proposal-summary]').textContent, /1 pendents de validar · 0 ja a la plantilla/);
});

test('A04/A03: buildClubCoordinationSummary i mountClubCoordinationOverview funcionen multiclub i sense missatgeria interna', () => {
  const teams = new Map([
    ['t1', { club_id: 'c1', team_name: 'OK Lliga', category: 'OK Lliga' }],
    ['t2', { club_id: 'c1', team_name: 'Infantil A', category: 'Infantil' }],
    ['t3', { club_id: 'c2', team_name: 'CP Manresa Sènior', category: 'Sènior' }]
  ]);
  const fixtures = [
    { fixture_id: 'f1', club_id: 'c1', team_id: 't1', team_name: 'OK Lliga', home_team: 'Club A', away_team: 'Rival 1', starts_at: '2026-12-20T12:00Z', can_edit: true, published: true },
    { fixture_id: 'f2', club_id: 'c1', team_id: 't2', team_name: 'Infantil A', home_team: 'Club A', away_team: 'Rival 2', starts_at: null, can_edit: true, published: false, pending_amendment: true },
    { fixture_id: 'f3', club_id: 'c2', team_id: 't3', team_name: 'CP Manresa Sènior', home_team: 'Manresa', away_team: 'Rival 3', starts_at: '2026-12-20T18:00Z', can_edit: true, published: false }
  ];
  const rosterSimulation = {
    club_id: 'c1',
    candidates: [
      { team_id: 't1', player_id: 'p1', full_name: 'J1', status: 'existing', reasons: [] },
      { team_id: 't2', player_id: 'p2', full_name: 'J2', status: 'blocked', reasons: ['inactive_registration'] }
    ]
  };

  const summary = buildClubCoordinationSummary({ clubId: 'c1', teams, fixtures, rosterSimulation });
  assert.equal(summary.totalTeams, 2);
  assert.equal(summary.completeRosterTeams, 1);
  assert.equal(summary.pendingRosterTeams, 1);
  assert.equal(summary.pendingCallups, 1);
  assert.equal(summary.upcomingMatches, 2);
  assert.equal(summary.incompleteMatches, 1);
  assert.equal(summary.incidents.length, 2);

  const { document } = parseHTML('<!doctype html><html><body><section id="ov"></section></body></html>');
  const root = document.getElementById('ov');
  let openedRosterFor = null;
  mountClubCoordinationOverview({
    root,
    summary,
    onOpenRosterManager: (teamId) => { openedRosterFor = teamId; }
  });
  assert.equal(root.hidden, false);
  assert.match(root.textContent, /Panell de coordinació general/);
  root.querySelector('[data-coord-kind="roster"]').click();
  assert.equal(openedRosterFor, 't2');

  const dashHtml = readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');
  const dashJs = readFileSync(new URL('../club-dashboard.js', import.meta.url), 'utf8');
  assert.match(dashHtml, /id="clubCoordinationOverview"/);
  assert.match(dashHtml, /id="clubRosterManager"/);
  assert.match(dashJs, /id="selectOwnRoster"/);
  assert.match(dashJs, /data-player-dorsal/);
});

test('A05: scripts/coord-sync.mjs detecta contractes de Sprint 02, RPCs i estat d’Antigravity', () => {
  const report = inspectCoordinationState();
  assert.match(report.contractsSha256, /^[a-f0-9]{64}$/);
  assert.ok(report.documentedRpcs.includes('read_callup_week_draft_export'));
  assert.ok(report.documentedRpcs.includes('simulate_club_roster_import'));
  assert.ok(report.documentedRpcs.includes('confirm_club_roster_import'));
  assert.equal(report.hasCodexStatus, true);
  assert.equal(report.hasAntigravityStatus, true);
  assert.deepEqual(report.overlapFiles, []);
});
