import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
 auditIntegratedApp,
 C4_INTEGRATION_FILES,
 PRINCIPAL_HTML_FILES
} from '../scripts/lib/c5-functional-auditor.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const candidateRoot = path.resolve(__dirname, '..');
const repoRoot = fs.existsSync(path.join(candidateRoot, 'dashboard.html'))
 ? candidateRoot
 : path.resolve(__dirname, '../..');

test('Auditoria funcional C5 sobre el repositori integrat: 0 enllaços trencats, 0 assets faltants i 0 termes prohibits', () => {
 const report = auditIntegratedApp({ repoRoot });

 assert.equal(report.htmlCount, PRINCIPAL_HTML_FILES.length);
 assert.deepEqual(report.brokenLinks, []);
 assert.deepEqual(report.missingAssets, []);
 assert.deepEqual(report.forbiddenTerms, []);
 assert.equal(
  report.integrationPoints.length,
  C4_INTEGRATION_FILES.length,
  'Han de quedar verificats tots els punts d’integració C4'
 );
 for (const point of report.integrationPoints) {
  assert.equal(point.present, true, `Ha d'existir ${point.file}`);
 }
});

test('auditIntegratedApp detecta enllaços trencats, assets faltants, botons orfes i termes prohibits', () => {
 const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ch360-c5-audit-'));
 try {
  fs.writeFileSync(
   path.join(tmpDir, 'index.html'),
   `<!doctype html>
<html lang="ca">
<head>
 <link rel="stylesheet" href="./missing-theme.css">
 <script src="./app.js"></script>
</head>
<body>
 <a href="./no-existeix.html">Trencat</a>
 <button id="wiredBtn" type="button">Connectat</button>
 <button id="orphanBtn" type="button">Orfe</button>
 <p>Aquest bloc menciona chat intern i portal de famílies.</p>
</body>
</html>`,
   'utf8'
  );
  fs.writeFileSync(
   path.join(tmpDir, 'app.js'),
   `document.getElementById('wiredBtn')?.addEventListener('click', () => {});`,
   'utf8'
  );

  const report = auditIntegratedApp({
   repoRoot: tmpDir,
   htmlFiles: ['index.html']
  });

  assert.equal(report.ok, false);
  assert.equal(report.brokenLinks.length, 1);
  assert.equal(report.brokenLinks[0].url, './no-existeix.html');

  assert.equal(report.missingAssets.length, 1);
  assert.equal(report.missingAssets[0].asset, './missing-theme.css');

  assert.equal(report.orphanButtons.length, 1);
  assert.equal(report.orphanButtons[0].id, 'orphanBtn');

  assert.ok(report.forbiddenTerms.length >= 2);
 } finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
 }
});
