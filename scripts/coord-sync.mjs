/**
 * ClubHoquei360 — Protocol automatitzat de sincronització de coordinació (Sprint 02 · A05)
 * Llegeix docs/coord/ en mode segur (zero credencials) per detectar canvis de contractes,
 * tasques pendents, incidències i conflictes potencials amb Codex.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function readText(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return '';
  return fs.readFileSync(full, 'utf8');
}

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function parseTaskBoard(markdown) {
  const tasks = [];
  for (const line of markdown.split(/\r?\n/)) {
    const m = /^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|$/.exec(line);
    if (!m) continue;
    if (m[1] === 'Tasca' || /^-+$/.test(m[1])) continue;
    tasks.push({ id: m[1], owner: m[2], deliverable: m[3], status: m[4] });
  }
  return tasks;
}

function parseKnownIssues(markdown) {
  return markdown
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- '))
    .map((l) => l.slice(2).trim());
}

function extractContracts(markdown) {
  const headings = [];
  for (const line of markdown.split(/\r?\n/)) {
    if (line.startsWith('## ')) headings.push(line.slice(3).trim());
  }
  const rpcs = [...new Set([...markdown.matchAll(/\b([a-z][a-z0-9_]+)\s*\(/g)].map((m) => m[1]))];
  return { headings, rpcs };
}

function gitFilesChanged(args) {
  try {
    const out = execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function inspectCoordinationState() {
  const taskBoardMd = readText('docs/coord/TASK_BOARD.md');
  const contractsMd = readText('docs/coord/INTERFACE_CONTRACTS.md');
  const codexStatusMd = readText('docs/coord/CODEX_STATUS.md');
  const antigravityStatusMd = readText('docs/coord/ANTIGRAVITY_STATUS.md');
  const knownIssuesMd = readText('docs/coord/KNOWN_ISSUES.md');

  const contractsSha256 = sha256(contractsMd);
  const { headings: contractSections, rpcs: documentedRpcs } = extractContracts(contractsMd);
  const tasks = parseTaskBoard(taskBoardMd);
  const knownIssues = parseKnownIssues(knownIssuesMd);

  const localBranch = gitFilesChanged(['rev-parse', '--abbrev-ref', 'HEAD'])[0] || 'unknown';
  const localHead = gitFilesChanged(['rev-parse', '--short', 'HEAD'])[0] || 'unknown';
  const codexHead = gitFilesChanged(['rev-parse', '--short', 'origin/codex/sprint02-backend'])[0] ||
    gitFilesChanged(['rev-parse', '--short', 'origin/integration/sprint02-candidate'])[0] ||
    null;

  const antigravityTouched = gitFilesChanged(['diff', '--name-only', 'origin/integration/sprint02-candidate...HEAD']);
  const codexTouched = gitFilesChanged(['diff', '--name-only', 'HEAD...origin/integration/sprint02-candidate']);
  const overlapFiles = antigravityTouched.filter((f) => codexTouched.includes(f));

  return {
    branch: localBranch,
    head: localHead,
    codexRef: codexHead,
    contractsSha256,
    contractSections,
    documentedRpcs,
    tasks,
    knownIssuesCount: knownIssues.length,
    knownIssues,
    hasCodexStatus: Boolean(codexStatusMd.trim()),
    hasAntigravityStatus: Boolean(antigravityStatusMd.trim()),
    antigravityTouched,
    overlapFiles
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const report = inspectCoordinationState();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`# Coord Sync (${report.branch} @ ${report.head})`);
    console.log(`- INTERFACE_CONTRACTS.md SHA-256: ${report.contractsSha256}`);
    console.log(`- Seccions de contracte: ${report.contractSections.join(' | ')}`);
    console.log(`- RPCs documentades: ${report.documentedRpcs.join(', ')}`);
    console.log(`- Tasques al tauler: ${report.tasks.length}`);
    console.log(`- Incidències conegudes: ${report.knownIssuesCount}`);
    console.log(`- Solapaments amb Codex: ${report.overlapFiles.length ? report.overlapFiles.join(', ') : 'Cap'}`);
  }
}
