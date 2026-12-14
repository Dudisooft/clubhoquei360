/**
 * Jerarquia esportiva oficial de categories i filtres d'equips/convocatòries.
 * Mòdul ESM pur: zero dades sintètiques i zero clubs hardcodejats.
 */

const normalizeText = value =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

const cleanText = value => String(value ?? '').trim().replace(/\s+/g, ' ');

const CATEGORY_TIERS = [
  { rank: 10, patterns: ['ok lliga'] },
  { rank: 14, patterns: ['ok plata', 'okplata'] },
  { rank: 20, patterns: ['nacional'] },
  { rank: 30, patterns: ['1a catalana', '1ª catalana', 'primera catalana'] },
  { rank: 40, patterns: ['2a catalana', '2ª catalana', 'segona catalana'] },
  { rank: 45, patterns: ['3a catalana', '3ª catalana', 'tercera catalana'] },
  { rank: 50, patterns: ['senior'] },
  { rank: 60, patterns: ['junior'] },
  { rank: 70, patterns: ['juvenil', 'fem17', 'fem 17', 'sub-17', 'sub 17', 'u17'] },
  { rank: 80, patterns: ['infantil', 'fem15', 'fem 15', 'sub-15', 'sub 15', 'u15'] },
  { rank: 90, patterns: ['alevi', 'fem13', 'fem 13', 'sub-13', 'sub 13', 'u13'] },
  { rank: 100, patterns: ['prebenjami', 'pre-benjami', 'fem9', 'fem 9', 'sub-9', 'sub 9', 'u9'], overrideRank: 110 },
  { rank: 100, patterns: ['benjami', 'fem11', 'fem 11', 'sub-11', 'sub 11', 'u11'] },
  { rank: 120, patterns: ['escola', 'escoleta', 'iniciacio', 'minis'] },
];

function extractCategoryText(categoryOrObj) {
  if (categoryOrObj && typeof categoryOrObj === 'object') {
    return cleanText(
      categoryOrObj.categoryName ??
      categoryOrObj.category_name ??
      categoryOrObj.category ??
      categoryOrObj.level ??
      categoryOrObj.name ??
      categoryOrObj.label
    );
  }
  return cleanText(categoryOrObj);
}

function genderOffset(normalized) {
  if (/\bmixt[ae]?\b/.test(normalized)) return 1;
  if (/\bfem(?:en[ia]n?[ae]?|1[1357]|9)?\b/.test(normalized) || /\bfem\s*(?:9|11|13|15|17)\b/.test(normalized)) {
    return 2;
  }
  return 0;
}

/**
 * Retorna el rang jeràrquic esportiu d'una categoria (menor = categoria superior).
 * Respecta masculines, femenines (Fem15, Fem17, Femenina, OK Lliga Femenina) i mixtes.
 */
export function categoryHierarchyRank(categoryName) {
  const norm = normalizeText(extractCategoryText(categoryName));
  if (!norm) return Number.MAX_SAFE_INTEGER;

  // Comprovació prioritària per Prebenjamí abans de Benjamí (ja que 'prebenjami' conté 'benjami')
  if (/\bpre[-\s]?benjami\b|\bfem\s?9\b|\b(?:sub[-\s]?9|u9)\b/.test(norm)) {
    return 110 + genderOffset(norm);
  }

  for (const tier of CATEGORY_TIERS) {
    if (tier.overrideRank) continue;
    if (tier.patterns.some(pattern => norm.includes(pattern))) {
      const plataOffset = tier.rank === 10 && /\bplata\b/.test(norm) ? 4 : 0;
      return tier.rank + plataOffset + genderOffset(norm);
    }
  }

  // Categoria femenina genèrica sense nivell d'edat explícit (p. ex. "Femenina" -> nivell Sènior femení)
  if (/\bfem(?:en[ia]n?[ae]?)\b/.test(norm)) {
    return 50 + 2;
  }

  return Number.MAX_SAFE_INTEGER;
}

/**
 * Formata inequívocament un equip com `Categoria · Denominació`,
 * evitant duplicació si la denominació ja inclou la categoria.
 */
export function formatTeamLabel(team) {
  if (typeof team === 'string') {
    return cleanText(team) || '—';
  }
  if (!team || typeof team !== 'object') {
    return '—';
  }

  const category = cleanText(
    team.categoryName ?? team.category_name ?? team.category ?? team.level
  );
  const denomination = cleanText(
    team.denomination ?? team.name ?? team.label ?? team.teamName ?? team.shortName
  );

  if (!category && !denomination) return '—';
  if (!category) return denomination;
  if (!denomination) return category;

  const normCat = normalizeText(category);
  const normDenom = normalizeText(denomination);

  if (normDenom === normCat || normDenom.includes(normCat)) {
    return denomination;
  }

  return `${category} · ${denomination}`;
}
