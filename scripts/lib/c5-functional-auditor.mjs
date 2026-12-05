import fs from 'node:fs';
import path from 'node:path';

export const PRINCIPAL_HTML_FILES = [
 'index.html',
 'dashboard.html',
 'historial.html',
 'partit-consulta.html',
 'convocatoria.html',
 'partit.html',
 'base.html',
 'avancat.html',
 'estadistiques.html',
 'en-construccio.html'
];

export const C4_INTEGRATION_FILES = [
 'sport-ui-integration.js',
 'import-coordination-integration.js',
 'video-stats-integration.js'
];

const REDIRECT_HTML_FILES = new Set([
 'index.html',
 'convocatoria.html',
 'estadistiques.html'
]);

const PLACEHOLDER_HTML_FILES = new Set([
 'en-construccio.html'
]);

const FORBIDDEN_TERM_PATTERNS = [
 { label: 'missatgeria interna', regex: /\bmissatgeria\s+interna\b/i },
 { label: 'chat intern / xat intern', regex: /\b(?:chat|xat)\s+intern\b/i },
 { label: 'internal chat / messaging', regex: /\binternal\s+(?:chat|messaging)\b/i },
 { label: 'accés o portal de famílies', regex: /\b(?:acc[eé]s|portal|vista|rol)\s+(?:de\s+)?fam[ií]lies\b/i },
 { label: 'family portal / families access', regex: /\b(?:family\s+portal|families[_\s]access)\b/i }
];

function isExternalOrHash(url) {
 return !url || /^(?:https?:|mailto:|tel:|data:|blob:|\/\/|#)/i.test(url);
}

function stripQueryAndHash(url) {
 return url.split(/[?#]/)[0];
}

function extractTags(html, tagName) {
 const regex = new RegExp(`<${tagName}\\b([^>]*)>`, 'gi');
 const results = [];
 let match;
 while ((match = regex.exec(html)) !== null) {
  results.push(match[1]);
 }
 return results;
}

function extractAttr(attrs, attrName) {
 const regex = new RegExp(`\\b${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
 const match = regex.exec(attrs);
 if (!match) return null;
 return match[1] ?? match[2] ?? match[3] ?? '';
}

function extractInlineScripts(html) {
 const regex = /<script\b(?![^>]*\bsrc\b)[^>]*>([\s\S]*?)<\/script>/gi;
 const chunks = [];
 let match;
 while ((match = regex.exec(html)) !== null) {
  if (match[1].trim()) chunks.push(match[1]);
 }
 return chunks.join('\n');
}

function collectJsFiles(repoRoot) {
 const files = [];
 const stack = [repoRoot];
 while (stack.length > 0) {
  const dir = stack.pop();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
   if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'dist') continue;
   const full = path.join(dir, entry.name);
   if (entry.isDirectory()) {
    stack.push(full);
   } else if (/\.(?:mjs|js)$/i.test(entry.name)) {
    files.push(full);
   }
  }
 }
 return files;
}

function readSafe(filePath) {
 try {
  return fs.readFileSync(filePath, 'utf8');
 } catch {
  return '';
 }
}

function checkCorporateIdentity(htmlFile, html, repoRoot, cssSources, jsSources) {
 if (REDIRECT_HTML_FILES.has(htmlFile)) return null;

 const linkedCss = extractTags(html, 'link')
  .map(attrs => ({ rel: extractAttr(attrs, 'rel') || '', href: extractAttr(attrs, 'href') || '' }))
  .filter(item => item.rel.toLowerCase().includes('stylesheet') && item.href)
  .map(item => stripQueryAndHash(item.href).replace(/^\.\//, ''));

 const linkedJs = extractTags(html, 'script')
  .map(attrs => extractAttr(attrs, 'src'))
  .filter(Boolean)
  .map(src => stripQueryAndHash(src).replace(/^\.\//, ''));

 const hasClubTheme = linkedCss.includes('club-theme.css') ||
  linkedCss.some(cssFile => {
   const content = cssSources.get(cssFile) ?? readSafe(path.join(repoRoot, cssFile));
   return /@import\s+(?:url\()?["'](?:\.\/)?club-theme\.css["']\)?/i.test(content);
  });

 const hasDashboardTheme = linkedJs.includes('dashboard-theme.js');

 const hasWorkspaceSkin = linkedJs.includes('workspace-skin.js') ||
  linkedJs.some(jsFile => {
   const content = jsSources.get(jsFile) ?? readSafe(path.join(repoRoot, jsFile));
   return /from\s+["'](?:\.\/)?workspace-skin\.js["']/i.test(content);
  });

 const missing = [];
 if (!hasClubTheme) missing.push('club-theme.css');
 if (!hasDashboardTheme) missing.push('dashboard-theme.js');
 if (!hasWorkspaceSkin) missing.push('workspace-skin.js');

 if (missing.length === 0) return null;

 return {
  file: htmlFile,
  isPlaceholder: PLACEHOLDER_HTML_FILES.has(htmlFile),
  missing
 };
}

export function auditIntegratedApp({ repoRoot, htmlFiles = PRINCIPAL_HTML_FILES } = {}) {
 if (!repoRoot || !fs.existsSync(repoRoot)) {
  throw new Error(`El directori del repositori no existeix: ${repoRoot}`);
 }

 const brokenLinks = [];
 const missingAssets = [];
 const orphanButtons = [];
 const forbiddenTerms = [];
 const identityIssues = [];
 const warnings = [];

 const jsFiles = collectJsFiles(repoRoot);
 const jsCorpusParts = [];
 const jsSources = new Map();
 for (const jsPath of jsFiles) {
  const rel = path.relative(repoRoot, jsPath).replace(/\\/g, '/');
  const content = readSafe(jsPath);
  jsSources.set(rel, content);
  jsCorpusParts.push(content);
 }

 const cssSources = new Map();
 let htmlCount = 0;

 for (const htmlFile of htmlFiles) {
  const fullHtmlPath = path.join(repoRoot, htmlFile);
  if (!fs.existsSync(fullHtmlPath)) {
   brokenLinks.push({ file: htmlFile, url: htmlFile, reason: 'Fitxer HTML principal absent' });
   continue;
  }

  htmlCount++;
  const html = readSafe(fullHtmlPath);
  const inlineJs = extractInlineScripts(html);
  const combinedJsForButtons = jsCorpusParts.join('\n') + '\n' + inlineJs;

  // 1. Enllaços interns <a href="...">
  for (const attrs of extractTags(html, 'a')) {
   const href = extractAttr(attrs, 'href');
   if (href === null) continue;
   if (/^javascript:/i.test(href.trim())) {
    brokenLinks.push({ file: htmlFile, url: href, reason: 'Protocol javascript: prohibit en enllaços' });
    continue;
   }
   if (isExternalOrHash(href)) continue;
   const localTarget = stripQueryAndHash(href);
   if (!localTarget) continue;
   if (localTarget.startsWith('/')) {
    brokenLinks.push({ file: htmlFile, url: href, reason: 'URL arrel-relativa trenca allotjament en subdirectori' });
    continue;
   }
   const resolved = path.resolve(repoRoot, localTarget);
   if (!fs.existsSync(resolved)) {
    brokenLinks.push({ file: htmlFile, url: href, reason: 'Destí local inexistent' });
   }
  }

  // 2. Assets locals (<script src> i <link href>)
  for (const attrs of extractTags(html, 'script')) {
   const src = extractAttr(attrs, 'src');
   if (!src || isExternalOrHash(src)) continue;
   const localTarget = stripQueryAndHash(src);
   if (!localTarget) continue;
   if (localTarget.startsWith('/')) {
    missingAssets.push({ file: htmlFile, asset: src, kind: 'script', reason: 'URL arrel-relativa' });
    continue;
   }
   if (!fs.existsSync(path.resolve(repoRoot, localTarget))) {
    missingAssets.push({ file: htmlFile, asset: src, kind: 'script', reason: 'Script local inexistent' });
   }
  }

  for (const attrs of extractTags(html, 'link')) {
   const href = extractAttr(attrs, 'href');
   if (!href || isExternalOrHash(href)) continue;
   const localTarget = stripQueryAndHash(href);
   if (!localTarget) continue;
   if (localTarget.startsWith('/')) {
    missingAssets.push({ file: htmlFile, asset: href, kind: 'link', reason: 'URL arrel-relativa' });
    continue;
   }
   if (!fs.existsSync(path.resolve(repoRoot, localTarget))) {
    missingAssets.push({ file: htmlFile, asset: href, kind: 'link', reason: 'Recurs <link> local inexistent' });
   }
  }

  // 3. Coherència d'identitat corporativa
  const identityIssue = checkCorporateIdentity(htmlFile, html, repoRoot, cssSources, jsSources);
  if (identityIssue) {
   identityIssues.push(identityIssue);
   if (identityIssue.isPlaceholder) {
    warnings.push(`${htmlFile}: pàgina en construcció sense tema corporatiu (${identityIssue.missing.join(', ')})`);
   } else {
    warnings.push(`${htmlFile}: manca integració parcial d'identitat (${identityIssue.missing.join(', ')})`);
   }
  }

  // 4. Termes prohibits (missatgeria interna / accés de famílies)
  for (const rule of FORBIDDEN_TERM_PATTERNS) {
   if (rule.regex.test(html)) {
    forbiddenTerms.push({ file: htmlFile, term: rule.label });
   }
  }

  // 5. Botons HTML amb id que no apareixen referenciats en cap JS ni script inline
  for (const attrs of extractTags(html, 'button')) {
   const id = extractAttr(attrs, 'id');
   if (!id) continue;
   const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
   const idRefRegex = new RegExp(`['"#]${escapedId}['"\\b\\s]|\\b${escapedId}\\b`);
   if (!idRefRegex.test(combinedJsForButtons)) {
    orphanButtons.push({ file: htmlFile, id });
   }
  }
 }

 // Comprovació de termes prohibits també als JS principals de l'arrel
 for (const [relPath, content] of jsSources.entries()) {
  if (relPath.includes('/')) continue;
  for (const rule of FORBIDDEN_TERM_PATTERNS) {
   if (rule.regex.test(content)) {
    forbiddenTerms.push({ file: relPath, term: rule.label });
   }
  }
 }

 // Comprovació dels punts d'integració C4
 const integrationPoints = C4_INTEGRATION_FILES.map(file => ({
  file,
  present: fs.existsSync(path.join(repoRoot, file))
 }));
 for (const point of integrationPoints) {
  if (!point.present) {
   warnings.push(`Punt d'integració C4 absent: ${point.file}`);
  }
 }

 const ok =
  brokenLinks.length === 0 &&
  missingAssets.length === 0 &&
  forbiddenTerms.length === 0 &&
  orphanButtons.length === 0;

 const summary =
  `Auditoria funcional C5: ${htmlCount} HTML principals; ` +
  `${brokenLinks.length} enllaços trencats; ` +
  `${missingAssets.length} assets faltants; ` +
  `${orphanButtons.length} botons orfes; ` +
  `${forbiddenTerms.length} termes prohibits; ` +
  `${warnings.length} avisos.`;

 return {
  ok,
  htmlCount,
  brokenLinks,
  missingAssets,
  orphanButtons,
  forbiddenTerms,
  identityIssues,
  integrationPoints,
  warnings,
  summary
 };
}
