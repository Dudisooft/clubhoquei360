#!/usr/bin/env node
/**
 * ClubHoquei360 — CLI per generar informes de cobertura funcional per a qualsevol club.
 * Ús:
 *   node scripts/club-coverage-report.mjs --input club-snapshot.json [--out-json out.json] [--out-md out.md] [--fail-on-error]
 *   node scripts/club-coverage-report.mjs --demo-multiclub [--fail-on-error]
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { evaluateClubCoverage, formatClubCoverageMarkdown } from './lib/club-coverage-audit.mjs';

function parseArgs(argv) {
  const args = { input: '', demoMulticlub: false, outJson: '', outMd: '', failOnError: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--input' && argv[i + 1]) {
      args.input = argv[++i];
    } else if (a === '--demo-multiclub') {
      args.demoMulticlub = true;
    } else if (a === '--out-json' && argv[i + 1]) {
      args.outJson = argv[++i];
    } else if (a === '--out-md' && argv[i + 1]) {
      args.outMd = argv[++i];
    } else if (a === '--fail-on-error') {
      args.failOnError = true;
    }
  }
  return args;
}

function buildDemoSnapshots() {
  const largeClubTeams = Array.from({ length: 24 }, (_, i) => ({
    id: `demo-large-t${i + 1}`,
    club_id: 'demo-large-club',
    name: `Equip Demo ${i + 1}`,
    category: i < 4 ? 'Senior' : i < 10 ? 'Juvenil' : 'Base',
    season_id: '2026-2027',
    roster_count: 10,
    players_count: 10,
    goalkeepers_count: i % 5 === 0 ? 0 : 2,
    reinforcements_available: true,
    calendar_count: 14,
    competitions_count: 1,
    played_matches_count: i === 23 ? 0 : 6,
    upcoming_matches_count: i === 22 ? 0 : 2,
    upcoming_pending_schedule: i === 22,
    official_lineups_count: i === 23 ? 0 : 5,
    stats_available: i !== 23
  }));

  return [
    {
      club: { id: 'demo-small-club', name: 'Club Petit Demo' },
      role: 'general_coordinator',
      teams: [
        {
          id: 'ds-1',
          club_id: 'demo-small-club',
          name: 'Primer Equip Demo',
          category: 'Nacional Catalana',
          season_id: '2026-2027',
          roster_count: 11,
          players_count: 11,
          goalkeepers_count: 2,
          reinforcements_available: true,
          calendar_count: 20,
          competitions_count: 1,
          played_matches_count: 8,
          upcoming_matches_count: 2,
          official_lineups_count: 8,
          stats_available: true
        },
        {
          id: 'ds-2',
          club_id: 'demo-small-club',
          name: 'Aleví Demo',
          category: 'Aleví',
          season_id: '2026-2027',
          roster_count: 0,
          players_count: 0,
          goalkeepers_count: 0,
          reinforcements_applicable: false,
          calendar_count: 10,
          competitions_count: 1,
          played_matches_count: 0,
          season_started: false,
          upcoming_matches_count: 1
        }
      ]
    },
    {
      club: { id: 'demo-large-club', name: 'Club Gran Demo (24 equips)' },
      role: 'general_coordinator',
      teams: largeClubTeams
    },
    {
      club: { id: 'demo-empty-club', name: 'Club Sense Equips Demo' },
      role: 'delegate',
      teams: []
    }
  ];
}

const args = parseArgs(process.argv.slice(2));
let reports;

if (args.input) {
  const raw = JSON.parse(readFileSync(args.input, 'utf8'));
  const snapshots = Array.isArray(raw) ? raw : [raw];
  reports = snapshots.map((snap) => evaluateClubCoverage(snap));
} else if (args.demoMulticlub) {
  reports = buildDemoSnapshots().map((snap) => evaluateClubCoverage(snap));
} else {
  console.error('Cal indicar --input <fitxer.json> o --demo-multiclub');
  process.exit(1);
}

const payload = reports.length === 1 ? reports[0] : { reports };
const markdown = reports.map((r) => formatClubCoverageMarkdown(r)).join('\n\n---\n\n');

if (args.outJson) writeFileSync(args.outJson, JSON.stringify(payload, null, 2), 'utf8');
if (args.outMd) writeFileSync(args.outMd, markdown, 'utf8');

console.log(JSON.stringify(payload, null, 2));

const totalErrors = reports.reduce(
  (acc, r) => acc + r.functionalErrorsCount + r.permissionErrorsCount,
  0
);
if (args.failOnError && totalErrors > 0) {
  process.exit(2);
}
