import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseHTML } from 'linkedom';

import {
  auditHardcodedClubDependencies,
  validateMultiClubRendering
} from '../scripts/lib/c7-replicability-auditor.mjs';
import { applyClubSkin } from '../club-skins.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const C4_INTEGRATION_MODULES = [
  'sport-ui-integration.js',
  'import-coordination-integration.js',
  'video-stats-integration.js'
];

const UNIVERSAL_UI_HELPERS = [
  'sport-center-views.js',
  'match-hub-views.js'
];

function makeSyntheticTeams(count, { incompleteRoster = false, zeroStats = false } = {}) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `team-${idx + 1}`,
    name: `Equip Sintètic ${idx + 1}`,
    roster: incompleteRoster
      ? (idx % 2 === 0 ? [] : [{ name: `Jugador ${idx + 1}`, dorsal: null, position: '' }])
      : [
          { name: `Porter ${idx + 1}`, dorsal: 1, position: 'porter' },
          { name: `Jugador ${idx + 1}`, dorsal: 7, position: 'pista' }
        ],
    stats: zeroStats ? {} : { played: 10, wins: 5 }
  }));
}

test('auditHardcodedClubDependencies: C4 integration modules and universal helpers have 0 hardcoded pilot dependencies', () => {
  const report = auditHardcodedClubDependencies({ repoRoot });

  assert.ok(report.scannedFilesCount > 0, 'Cal escanejar fitxers principals del root');

  for (const cleanFile of [...C4_INTEGRATION_MODULES, ...UNIVERSAL_UI_HELPERS]) {
    const fileFindings = report.findings.filter(item => item.file === cleanFile);
    assert.equal(
      fileFindings.length,
      0,
      `El mòdul universal/C4 ${cleanFile} ha de tenir 0 dependències hardcodejades (trobades: ${fileFindings.length})`
    );
  }

  for (const screen of ['avancat.html','dashboard.html']) {
    assert.deepEqual(report.findings.filter(f => f.file === screen), []);
  }
});

test('validateMultiClubRendering: uniform rendering for Igualada HC, CP Manresa and synthetic club (1 vs 18 teams, incomplete rosters, 0 stats)', () => {
  const { document } = parseHTML(
    '<!doctype html><html lang="ca"><body><header><div id="workspaceIdentity"></div></header><main id="teamsRoot"></main></body></html>'
  );

  const clubProfiles = [
    {
      clubId: 'ref-igualada',
      name: 'Igualada Hoquei Club',
      isPilotReference: true,
      expectedTeamCount: 36,
      skin: { primary: '#183d7d', secondary: '#871835' },
      teams: makeSyntheticTeams(36)
    },
    {
      clubId: 'manresa-demo',
      name: 'Club Patí Manresa',
      isPilotReference: false,
      expectedTeamCount: 11,
      skin: { primary: '#f60707', secondary: '#e4e2e2' },
      teams: makeSyntheticTeams(11)
    },
    {
      clubId: 'synthetic-club-1',
      name: 'Hoquei Club Sintètic Nord (1 equip)',
      isPilotReference: false,
      expectedTeamCount: 1,
      skin: { primary: '#0f766e', secondary: '#f59e0b' },
      teams: makeSyntheticTeams(1, { incompleteRoster: true, zeroStats: true })
    },
    {
      clubId: 'synthetic-club-18',
      name: 'Hoquei Club Sintètic Nord (18 equips)',
      isPilotReference: false,
      expectedTeamCount: 18,
      skin: { primary: '#0f766e', secondary: '#f59e0b' },
      teams: makeSyntheticTeams(18, { incompleteRoster: true, zeroStats: true })
    }
  ];

  const validation = validateMultiClubRendering({
    clubProfiles,
    applySkinFn: applyClubSkin,
    documentRef: document
  });

  assert.equal(validation.ok, true, `Errors multi-club: ${validation.errors.join(' | ')}`);
  assert.equal(validation.profilesChecked, 4);
});
