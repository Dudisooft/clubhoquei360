import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_ALLOWED_PILOT_FILES = Object.freeze([
  'pilot-igualada.js',
  'pilot-test-ids.js',
  'club-skins.js',
  'pilot-visibility.js'
]);

const DEFAULT_PATTERNS = Object.freeze([
  { id: 'igualada-name', label: 'Igualada', regex: /\bigualada\b/gi },
  { id: 'igualada-crest-252', label: '252_1.png', regex: /252_1\.png/gi },
  { id: 'cerdanyola-name', label: 'Cerdanyola', regex: /\bcerdanyola\b/gi },
  {
    id: 'pilot-uuid',
    label: '80000000-0000-4000-8000',
    regex: /80000000-0000-4000-8000(?:-[0-9a-f]{12})?/gi
  }
]);

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

export function auditHardcodedClubDependencies({
  repoRoot,
  allowedPilotFiles = DEFAULT_ALLOWED_PILOT_FILES
} = {}) {
  if (!repoRoot || typeof repoRoot !== 'string') {
    throw new TypeError('auditHardcodedClubDependencies requires a valid repoRoot path.');
  }

  const resolvedRoot = path.resolve(repoRoot);
  const allowedSet = new Set(allowedPilotFiles);
  const entries = fs.readdirSync(resolvedRoot, { withFileTypes: true });

  const scannedFiles = entries
    .filter(entry => entry.isFile() && /\.(html|js|css)$/i.test(entry.name))
    .map(entry => entry.name)
    .sort((a, b) => a.localeCompare(b));

  const findings = [];
  const affectedSet = new Set();

  for (const file of scannedFiles) {
    if (allowedSet.has(file)) continue;

    const fullPath = path.join(resolvedRoot, file);
    const content = fs.readFileSync(fullPath, 'utf8');
    const lines = content.split(/\r?\n/);

    for (let index = 0; index < lines.length; index++) {
      const lineText = lines[index];
      for (const spec of DEFAULT_PATTERNS) {
        spec.regex.lastIndex = 0;
        let match;
        while ((match = spec.regex.exec(lineText)) !== null) {
          affectedSet.add(file);
          findings.push({
            file,
            line: index + 1,
            column: match.index + 1,
            patternId: spec.id,
            pattern: spec.label,
            match: match[0],
            excerpt: lineText.trim().slice(0, 140)
          });
        }
      }
    }
  }

  const affectedFiles = [...affectedSet].sort((a, b) => a.localeCompare(b));
  return {
    repoRoot: resolvedRoot,
    scannedFilesCount: scannedFiles.length,
    allowedPilotFiles: [...allowedSet],
    findings,
    affectedFiles,
    clean: findings.length === 0
  };
}

function validateTeamCollection(profile) {
  const errors = [];
  const teams = Array.isArray(profile.teams) ? profile.teams : [];

  if (typeof profile.expectedTeamCount === 'number' && teams.length !== profile.expectedTeamCount) {
    errors.push(
      `Perfil "${profile.name}": s'esperaven ${profile.expectedTeamCount} equips i se n'han rebut ${teams.length}.`
    );
  }

  for (const team of teams) {
    if (!team || typeof team !== 'object' || !String(team.name ?? '').trim()) {
      errors.push(`Perfil "${profile.name}": equip sense nom vàlid.`);
      continue;
    }
    const roster = Array.isArray(team.roster) ? team.roster : [];
    const stats = team.stats ?? null;
    if (stats !== null && typeof stats !== 'object') {
      errors.push(`Perfil "${profile.name}", equip "${team.name}": estructura d'estadístiques invàlida.`);
    }
    for (const player of roster) {
      if (!player || typeof player !== 'object') {
        errors.push(`Perfil "${profile.name}", equip "${team.name}": entrada de plantilla invàlida.`);
      }
    }
  }

  return {
    teamCount: teams.length,
    incompleteRosterCount: teams.filter(t => !Array.isArray(t.roster) || t.roster.length === 0 || t.roster.some(p => p?.dorsal == null || !p?.position)).length,
    zeroStatsCount: teams.filter(t => !t.stats || Object.keys(t.stats).length === 0).length,
    errors
  };
}

function renderClubPreviewDom(documentRef, profile, skinVars) {
  const header = documentRef.querySelector('header') ?? documentRef.body;
  const root = documentRef.getElementById('teamsRoot') ?? documentRef.body;

  const badge = documentRef.createElement('div');
  badge.setAttribute('data-club-id', String(profile.clubId ?? ''));
  badge.setAttribute('data-brand', skinVars.brand);
  badge.textContent = profile.name;
  header.append(badge);

  const list = documentRef.createElement('ul');
  list.setAttribute('data-club-teams', String(profile.clubId ?? ''));
  for (const team of profile.teams ?? []) {
    const item = documentRef.createElement('li');
    const rosterCount = Array.isArray(team.roster) ? team.roster.length : 0;
    const statsLabel = team.stats && Object.keys(team.stats).length > 0 ? 'amb-estadistiques' : 'sense-estadistiques';
    item.textContent = `${team.name} (${rosterCount} jugadors · ${statsLabel})`;
    list.append(item);
  }
  root.append(list);

  return {
    headerText: badge.textContent,
    renderedTeams: list.children.length
  };
}

export function validateMultiClubRendering({ clubProfiles, applySkinFn, documentRef }) {
  if (!Array.isArray(clubProfiles) || clubProfiles.length === 0) {
    throw new TypeError('validateMultiClubRendering requires a non-empty clubProfiles array.');
  }
  if (typeof applySkinFn !== 'function') {
    throw new TypeError('validateMultiClubRendering requires an applySkinFn function.');
  }
  if (!documentRef?.documentElement?.style) {
    throw new TypeError('validateMultiClubRendering requires a valid documentRef with documentElement.style.');
  }

  const results = [];
  const errors = [];

  for (const profile of clubProfiles) {
    const profileErrors = [];
    const style = documentRef.documentElement.style;
    const skin = profile?.skin ?? {};

    applySkinFn(style, skin);

    const skinVars = {
      brand: style.getPropertyValue('--brand'),
      brandInk: style.getPropertyValue('--brand-ink'),
      clubHeader: style.getPropertyValue('--club-header'),
      clubHeaderInk: style.getPropertyValue('--club-header-ink'),
      clubLink: style.getPropertyValue('--club-link')
    };

    for (const [key, value] of Object.entries(skinVars)) {
      if (!HEX_COLOR_RE.test(value)) {
        profileErrors.push(`Perfil "${profile.name}": variable CSS ${key} invàlida ("${value}").`);
      }
    }

    if (HEX_COLOR_RE.test(skin.primary) && skinVars.brand.toLowerCase() !== skin.primary.toLowerCase()) {
      profileErrors.push(`Perfil "${profile.name}": --brand (${skinVars.brand}) no coincideix amb primary (${skin.primary}).`);
    }
    if (HEX_COLOR_RE.test(skin.secondary) && skinVars.clubHeader.toLowerCase() !== skin.secondary.toLowerCase()) {
      profileErrors.push(`Perfil "${profile.name}": --club-header (${skinVars.clubHeader}) no coincideix amb secondary (${skin.secondary}).`);
    }

    const teamCheck = validateTeamCollection(profile);
    profileErrors.push(...teamCheck.errors);

    const domCheck = renderClubPreviewDom(documentRef, profile, skinVars);
    if (domCheck.renderedTeams !== teamCheck.teamCount) {
      profileErrors.push(`Perfil "${profile.name}": renderitzats ${domCheck.renderedTeams} equips de ${teamCheck.teamCount}.`);
    }

    if (!profile.isPilotReference && /igualada|cerdanyola|252_1\.png/i.test(domCheck.headerText)) {
      profileErrors.push(`Perfil "${profile.name}": s'ha filtrat una referència del club pilot a la capçalera.`);
    }

    errors.push(...profileErrors);
    results.push({
      clubId: profile.clubId,
      name: profile.name,
      skinVars,
      teamCount: teamCheck.teamCount,
      incompleteRosterCount: teamCheck.incompleteRosterCount,
      zeroStatsCount: teamCheck.zeroStatsCount,
      renderedTeams: domCheck.renderedTeams,
      ok: profileErrors.length === 0,
      errors: profileErrors
    });
  }

  return {
    ok: errors.length === 0,
    profilesChecked: results.length,
    results,
    errors
  };
}
