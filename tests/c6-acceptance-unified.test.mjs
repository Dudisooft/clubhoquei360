import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseHTML } from 'linkedom';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Resol l'arrel del repositori tant si el test s'executa des de
 * `<repo>/tests/c6-acceptance-unified.test.mjs` com des del directori actual.
 */
function resolveRepoRoot() {
  const candidates = [
    path.resolve(__dirname, '..'),
    process.cwd(),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'sport-ui-integration.js')) && fs.existsSync(path.join(dir, 'dashboard.html'))) {
      return dir;
    }
  }
  return path.resolve(__dirname, '..');
}

const REPO_ROOT = resolveRepoRoot();

async function importOptionalModule(relativePath) {
  const fullPath = path.join(REPO_ROOT, relativePath);
  if (!fs.existsSync(fullPath)) return null;
  return import(pathToFileURL(fullPath).href);
}

const sportUiIntegration = await importOptionalModule('sport-ui-integration.js');
const videoStatsIntegration = await importOptionalModule('video-stats-integration.js');
const importCoordIntegration = await importOptionalModule('import-coordination-integration.js');
const sportUiKit = await importOptionalModule('sport-ui-kit.js');
const uxFlowHelpers = await importOptionalModule('ux-flow-helpers.js');
const coordWeekHelpers = await importOptionalModule('coordination-week-helpers.js');
const matchdayFlowHelpers = await importOptionalModule('matchday-flow-helpers.js');

function createMockRoot() {
  const { document } = parseHTML('<details hidden><summary>Hub</summary><div id="root"></div></details>');
  const root = document.getElementById('root');
  return { document, root, details: document.querySelector('details') };
}

test('C6-U1 · Contracte de seguretat i permisos en entorn independent (sport-ui-integration)', {
  skip: !sportUiIntegration ? 'Requereix sport-ui-integration.js al repositori objectiu' : false,
}, async () => {
  const { mountAuthorizedMatchHub, searchVisibleSportsRows } = sportUiIntegration;
  assert.equal(typeof mountAuthorizedMatchHub, 'function');
  assert.equal(typeof searchVisibleSportsRows, 'function');

  // 1) Denegació estricta si manca access.read, club_id no coincideix o catalogue_id no coincideix
  const { root: deniedRoot, details: deniedDetails } = createMockRoot();
  const fixture = {
    id: 'cat-match-101',
    home_team: 'CH Club A',
    away_team: 'CH Club B',
    federation_start_at: '2026-12-12T18:00:00Z',
    venue: 'Pavelló Municipal',
    home_score: 3,
    away_score: 2,
    raw_data: { report_status: 'verified', report_data: { incidents: [] } },
  };
  const club = { club_id: 'club-a', name: 'CH Club A' };
  const dummyDb = {
    from() {
      throw new Error('No s’hauria de consultar la base de dades sense autorització prèvia.');
    },
  };

  await mountAuthorizedMatchHub(deniedRoot, {
    db: dummyDb,
    fixture,
    club,
    access: { read: false, club_id: 'club-a', catalogue_id: 'cat-match-101' },
  });
  assert.equal(deniedRoot.innerHTML, '');
  assert.equal(deniedDetails.hidden, true);

  await mountAuthorizedMatchHub(deniedRoot, {
    db: dummyDb,
    fixture,
    club,
    access: { read: true, club_id: 'club-b', catalogue_id: 'cat-match-101' },
  });
  assert.equal(deniedRoot.innerHTML, '');

  // 2) Muntatge autoritzat en mode només lectura sense analítica interna ni staff privat
  const { root: okRoot, details: okDetails } = createMockRoot();
  const okDb = {
    from(table) {
      return {
        select() { return this; },
        eq() { return this; },
        in() { return Promise.resolve({ data: [{ id: 'team-a1' }], error: null }); },
        then(resolve) {
          if (table === 'federation_match_lineups') {
            return Promise.resolve({
              data: [
                { side: 'home', display_name: 'Marc Prova', shirt_number: 7 },
                { side: 'away', display_name: 'Pau Visitant', shirt_number: 10 },
              ],
              error: null,
            }).then(resolve);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve);
        },
      };
    },
  };

  await mountAuthorizedMatchHub(okRoot, {
    db: okDb,
    fixture,
    club,
    access: { read: true, club_id: 'club-a', catalogue_id: 'cat-match-101' },
    relations: [{ side: 'home', federation_team_entries: { club_team_id: 'team-a1' } }],
  });

  assert.equal(okDetails.hidden, false);
  assert.match(okRoot.innerHTML, /CH Club A/);
  assert.match(okRoot.innerHTML, /Marc Prova/);
  assert.doesNotMatch(okRoot.innerHTML, /Anàlisi interna del club/);

  // 3) Cerca normalitzada sobre catàleg autoritzat (accents i ordre de rellevància)
  const rows = [
    { id: '1', name: 'Sènior Masculí A', category: 'Nacional Catalana' },
    { id: '2', name: 'Infantil B', category: 'Preferent' },
    { id: '3', name: 'Aleví Sènior Escola', category: 'Base' },
  ];
  const found = searchVisibleSportsRows(rows, 'senior', (r) => [r.name, r.category]);
  assert.deepEqual(found.map((r) => r.id), ['1', '3']);
});

test('C6-U2 · Estats sense dades i error de connexió simulat amb reintent', {
  skip: !sportUiIntegration || !sportUiKit ? 'Requereix sport-ui-integration.js i sport-ui-kit.js' : false,
}, async () => {
  const { mountAuthorizedMatchHub } = sportUiIntegration;
  const { renderEmptyState, safeHref, safeAssetUrl } = sportUiKit;

  // Empty state i sanitització XSS d'URLs
  const emptyHtml = renderEmptyState({
    title: 'Cap partit disponible',
    description: 'Encara no hi ha dades per mostrar.',
  });
  assert.match(emptyHtml, /Cap partit disponible/);
  assert.equal(safeHref('javascript:alert(1)'), null);
  assert.equal(safeAssetUrl('javascript:alert(1)'), null);
  assert.equal(safeHref('./partit-consulta.html?club=club-a'), './partit-consulta.html?club=club-a');

  // Error de connexió simulat en primer intent -> no trenca el renderitzat i permet reintent
  let attempts = 0;
  const flakyDb = {
    from(table) {
      return {
        select() { return this; },
        eq() { return this; },
        in() { return Promise.resolve({ data: [], error: { message: 'Network timeout' } }); },
        then(resolve) {
          attempts += 1;
          if (attempts === 1) {
            return Promise.resolve({ data: null, error: { message: 'Network timeout' } }).then(resolve);
          }
          if (table === 'federation_match_lineups') {
            return Promise.resolve({
              data: [{ side: 'home', display_name: 'Jugador Recuperat', shirt_number: 4 }],
              error: null,
            }).then(resolve);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve);
        },
      };
    },
  };

  const { root } = createMockRoot();
  const fixture = {
    id: 'cat-match-empty',
    home_team: 'Club Prova',
    away_team: 'Rival Prova',
    federation_start_at: '2026-12-13T11:00:00Z',
    venue: null,
    home_score: null,
    away_score: null,
    raw_data: { report_status: 'verified', report_data: { incidents: [] } },
  };
  const club = { club_id: 'club-a', name: 'Club Prova' };
  const access = { read: true, club_id: 'club-a', catalogue_id: 'cat-match-empty' };

  // Primer intent amb error de xarxa simulat
  await mountAuthorizedMatchHub(root, { db: flakyDb, fixture, club, access });
  assert.match(root.innerHTML, /Club Prova/);
  assert.doesNotMatch(root.innerHTML, /Jugador Recuperat/);

  // Reintent un cop recuperada la connexió
  await mountAuthorizedMatchHub(root, { db: flakyDb, fixture, club, access });
  assert.match(root.innerHTML, /Jugador Recuperat/);
});

test('C6-U3 · Validació de marcadors de vídeo i gestió de conflictes 40001 / 42501', {
  skip: !videoStatsIntegration ? 'Requereix video-stats-integration.js al repositori objectiu' : false,
}, async () => {
  const { validateVideoBookmarkContract, StatsStoreAnalyticsAdapter } = videoStatsIntegration;

  // Contracte de marcadors vàlid
  const validBookmarks = [
    { period: 1, ms: 0 },
    { period: 2, ms: 450000 },
    { period: 8, ms: 21600000 },
  ];
  assert.deepEqual(validateVideoBookmarkContract(validBookmarks), validBookmarks);

  // Casos invàlids -> codi 22023
  const invalidCases = [
    null,
    'not-an-array',
    Array.from({ length: 33 }, (_, i) => ({ period: 1, ms: i * 1000 })),
    [{ period: 0, ms: 100 }],
    [{ period: 9, ms: 100 }],
    [{ period: 1, ms: -1 }],
    [{ period: 1, ms: 21600001 }],
    [{ period: 1, ms: 100, extra: true }],
    [{ period: 1, ms: 100 }, { period: 1, ms: 100 }],
  ];
  for (const sample of invalidCases) {
    assert.throws(() => validateVideoBookmarkContract(sample), (err) => err?.code === '22023');
  }

  // StatsStoreAnalyticsAdapter: sense permisos de lectura retorna 42501 en desar i null en carregar
  const readOnlyStore = {
    match: 'm-1',
    uid: 'u-1',
    access: { read: false },
    async open() {},
    localClock() { return null; },
    session: null,
    async saveSession() { throw new Error('No s’hauria d’executar'); },
  };
  const deniedAdapter = new StatsStoreAnalyticsAdapter(readOnlyStore);
  assert.equal(await deniedAdapter.loadSession('m-1', { uid: 'u-1' }), null);
  await assert.rejects(
    () => deniedAdapter.saveVideoSessionState({ clock: { snapshot: () => ({}) } }),
    (err) => err?.code === '42501',
  );

  // Conflicte concurrent 40001 propagat en desar i preferència local vs remota
  const conflictStore = {
    match: 'm-1',
    uid: 'u-1',
    access: { read: true },
    async open() {},
    localClock() {
      return { serverRevision: 3, savedAt: '2026-12-05T10:05:00Z', state: { source: 'local' } };
    },
    session: { revision: 3, updated_at: '2026-12-05T10:00:00Z', state: { source: 'remote' } },
    async saveSession() {
      throw Object.assign(new Error('Concurrent revision conflict'), { code: '40001' });
    },
  };
  const conflictAdapter = new StatsStoreAnalyticsAdapter(conflictStore);
  const loaded = await conflictAdapter.loadSession('m-1', { uid: 'u-1' });
  assert.equal(loaded.preferLocal, true);
  assert.deepEqual(loaded.state, { source: 'local' });
  await assert.rejects(
    () => conflictAdapter.saveVideoSessionState({ clock: { snapshot: () => ({ ok: true }) } }),
    (err) => err?.code === '40001',
  );
});

test('C6-U4 · Pont de revisió manual en importació i coordinació (import-coordination-integration)', {
  skip: !importCoordIntegration ? 'Requereix import-coordination-integration.js al repositori objectiu' : false,
}, () => {
  const { coordinationReviewLinks } = importCoordIntegration;

  const fixture = { clubId: 'club-a', id: 'fix-99', teamId: 'team-1' };

  // Aïllament: retorna null si clubId, matchId o teamId no coincideixen
  assert.equal(coordinationReviewLinks('club-b', fixture, { matchId: 'fix-99', teamId: 'team-1' }), null);
  assert.equal(coordinationReviewLinks('club-a', fixture, { matchId: 'fix-other', teamId: 'team-1' }), null);
  assert.equal(coordinationReviewLinks('club-a', fixture, { matchId: 'fix-99', teamId: 'team-other' }), null);

  // Sense canvis d'impacte en convocatòria
  const noImpact = coordinationReviewLinks('club-a', fixture, {
    matchId: 'fix-99',
    teamId: 'team-1',
    comparison: { changes: [{ field: 'home_score' }] },
  });
  assert.equal(noImpact.match, './partit-consulta.html?club=club-a&catalogue=fix-99');
  assert.equal(noImpact.callup, null);

  // Amb canvi d'impacte (starts_at / venue / status) -> enllaç manual a convocatòries
  const withImpact = coordinationReviewLinks('club-a', fixture, {
    matchId: 'fix-99',
    teamId: 'team-1',
    comparison: { changes: [{ field: 'starts_at' }] },
  });
  assert.equal(
    withImpact.callup,
    './dashboard.html?vista=convocatories&club=club-a&partit=fix-99&equip=team-1',
  );
});

test('C6-U5 · Fluxos de rols i feedback sense argot tècnic (ux-flow-helpers, si integrat)', {
  skip: !uxFlowHelpers ? 'ux-flow-helpers.js encara no integrat en aquest worktree' : false,
}, () => {
  const { buildContextualQuickActions, formatOperationalFeedback } = uxFlowHelpers;

  const roles = [
    'platform_superadmin',
    'admin',
    'general_coordinator',
    'section_coordinator',
    'coach',
    'delegate',
  ];

  for (const role of roles) {
    const actions = buildContextualQuickActions({
      role,
      scope: {
        global_admin: role === 'platform_superadmin',
        clubId: 'club-a',
        teamId: 'team-1',
        matchId: 'match-1',
        canManageClub: role === 'admin',
      },
      activeClubId: 'club-a',
      activeTeamId: 'team-1',
      activeMatchId: 'match-1',
    });
    assert.ok(actions.length > 0 && actions.length <= 4, `Accions vàlides per a ${role}`);
    if (role !== 'platform_superadmin') {
      assert.equal(actions.some((a) => a.id === 'global-club-selector'), false);
    }
    if (role === 'delegate') {
      assert.equal(actions[0].id, 'whatsapp-external');
      assert.equal(actions[0].external, true);
    }
  }

  const conflictMsg = formatOperationalFeedback({ code: '40001' });
  assert.equal(conflictMsg.tone, 'warning');
  assert.doesNotMatch(conflictMsg.message, /40001/);

  const netMsg = formatOperationalFeedback({ kind: 'network_error', context: { entityLabel: '<b>Partits</b>' } });
  assert.equal(netMsg.tone, 'error');
});

test('C6-U6 · Helpers de setmana de coordinació i jornada (si integrats)', {
  skip: !coordWeekHelpers || !matchdayFlowHelpers
    ? 'coordination-week-helpers.js o matchday-flow-helpers.js encara no integrats en aquest worktree'
    : false,
}, () => {
  const { buildMatchdayPhaseSummary } = matchdayFlowHelpers;
  const summary = buildMatchdayPhaseSummary({
    fixture: { id: 'm-55' },
    modeAccess: { base: true, advanced: true },
  });
  assert.ok(summary);
});

test('C6-U7 · Integritat HTML de la candidata, absència de missatgeria interna i portal de famílies', () => {
  const requiredHtml = [
    'dashboard.html',
    'historial.html',
    'partit-consulta.html',
    'avancat.html',
    'base.html',
    'partit.html',
    'convocatoria.html',
  ];

  for (const file of requiredHtml) {
    const fullPath = path.join(REPO_ROOT, file);
    assert.equal(fs.existsSync(fullPath), true, `Falta el fitxer HTML requerit: ${file}`);
    const html = fs.readFileSync(fullPath, 'utf8');
    const { document } = parseHTML(html);

    // Sense IDs duplicats
    const ids = new Set();
    for (const el of document.querySelectorAll('[id]')) {
      assert.equal(ids.has(el.id), false, `${file}: ID duplicat "${el.id}"`);
      ids.add(el.id);
    }

    // Sense missatgeria interna ni accés de famílies
    assert.doesNotMatch(html, /missatgeria interna|xat intern|chat intern/i, `${file} no pot contenir missatgeria interna`);
    assert.doesNotMatch(html, /portal de famílies|accés de famílies|family portal/i, `${file} no pot contenir portal de famílies`);
  }

  // Tokens de tema fosc/clar a club-theme.css si existeix
  const themeCssPath = path.join(REPO_ROOT, 'club-theme.css');
  if (fs.existsSync(themeCssPath)) {
    const css = fs.readFileSync(themeCssPath, 'utf8');
    assert.match(css, /:root|body\.dark/, 'club-theme.css ha de definir tokens de tema');
  }
});
