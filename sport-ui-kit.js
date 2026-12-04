import {escapeHtml, profileHref, profileLink} from './profile-links.js';
import {safeCrest} from './basic-roster.js';

export {escapeHtml, profileHref, profileLink};

export const MISSING_VALUE_LABEL = 'Sense dada observada';

const LOCAL_ASSET_PATTERN = /^\.\/(?!.*\.\.)[a-z0-9._/-]+\.(?:png|jpe?g|webp|svg)$/i;
const SAFE_DATA_ATTR_PATTERN = /^data-[a-z0-9-]+$/i;
const SAFE_ANCHOR_PATTERN = /^#[a-zA-Z0-9_-]+$/;
const SAFE_RELATIVE_HTML_PATTERN = /^(?:\.\/)?(?!.*\.\.)[a-z0-9._-]+\.html(?:[?#][^\s"'<>]*)?$/i;

const STATUS_META = {
  upcoming: {label: 'Programat', tone: 'brand'},
  played: {label: 'Disputat', tone: 'positive'},
  pending: {label: 'Pendent', tone: 'caution'},
  rescheduled: {label: 'Reprogramat', tone: 'caution'},
  postponed: {label: 'Ajornat', tone: 'caution'},
  cancelled: {label: 'Cancel·lat', tone: 'muted'}
};

const FORM_META = {
  W: {short: 'V', label: 'Victòria', tone: 'positive'},
  V: {short: 'V', label: 'Victòria', tone: 'positive'},
  D: {short: 'E', label: 'Empat', tone: 'caution'},
  E: {short: 'E', label: 'Empat', tone: 'caution'},
  L: {short: 'D', label: 'Derrota', tone: 'muted'},
  P: {short: 'D', label: 'Derrota', tone: 'muted'}
};

/**
 * Validates image/crest URLs strictly. Rejects javascript:, data:, vbscript:,
 * protocol-relative URLs, path traversal, and control characters.
 */
export function safeAssetUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  const federationCrest = safeCrest(trimmed);
  if (federationCrest) return federationCrest;
  if (LOCAL_ASSET_PATTERN.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && parsed.hostname) return parsed.href;
  } catch {
    return null;
  }
  return null;
}

/**
 * Validates navigation href values strictly. Rejects javascript:, data:, vbscript:,
 * protocol-relative URLs, root-relative URLs, and malformed schemes.
 */
export function safeHref(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  if (SAFE_ANCHOR_PATTERN.test(trimmed)) return trimmed;
  if (SAFE_RELATIVE_HTML_PATTERN.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && parsed.hostname) return parsed.href;
  } catch {
    return null;
  }
  return null;
}

function isPresentNumber(value) {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
}

function isPresentValue(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'number') return Number.isFinite(value);
  return String(value).trim() !== '';
}

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function initialsOf(name) {
  const parts = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'CH';
  return parts
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase();
}

function renderCrest(crest, name, className = 'su-crest') {
  const safeSrc = safeAssetUrl(crest);
  if (safeSrc) {
    return `<img class="${escapeHtml(className)}" src="${escapeHtml(safeSrc)}" alt="Escut de ${escapeHtml(name || 'club')}" loading="lazy">`;
  }
  return `<span class="${escapeHtml(className)} su-crest-fallback" aria-hidden="true">${escapeHtml(initialsOf(name))}</span>`;
}

function renderMissing(label = MISSING_VALUE_LABEL) {
  return `<span class="su-missing">${escapeHtml(label)}</span>`;
}

function formatNumber(value, unit = '') {
  const num = Number(value);
  const formatted = Number.isInteger(num) ? String(num) : String(Math.round(num * 10) / 10);
  return unit ? `${formatted}${unit}` : formatted;
}

function renderDataAttributes(attrs = {}) {
  let out = '';
  for (const [key, val] of Object.entries(attrs)) {
    if (!SAFE_DATA_ATTR_PATTERN.test(key) || val === null || val === undefined || val === false) continue;
    out += ` ${key}="${escapeHtml(val === true ? 'true' : String(val))}"`;
  }
  return out;
}

function normalizeStatus(status) {
  const key = String(status ?? '').trim().toLowerCase();
  return STATUS_META[key] ? {key, ...STATUS_META[key]} : {key: 'pending', label: 'Estat pendent', tone: 'muted'};
}

function positionLabel(position) {
  const key = String(position ?? '').trim().toLowerCase();
  if (!key) return null;
  if (key === 'goalkeeper' || key === 'porter' || key === 'portera' || key === 'gk') return 'Porter/a';
  if (key === 'field' || key === 'pista' || key === 'player') return 'Jugador/a de pista';
  return String(position).trim();
}

/**
 * Renders an interconnected Football Manager / PC Futbol style breadcrumb trail
 * preserving profile-links.js contracts when profile targets are supplied.
 */
export function renderSportBreadcrumbs({club = null, items = []} = {}) {
  const trail = [];
  if (club && club.name) {
    trail.push({
      id: club.id ?? 'club',
      kind: 'club',
      label: club.name,
      crest: club.crest ?? null,
      href: club.href ?? null,
      target: club.target ?? null,
      interactive: club.interactive !== false,
      current: items.length === 0
    });
  }
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (!item || !isPresentValue(item.label)) continue;
    trail.push({
      ...item,
      current: item.current ?? i === items.length - 1
    });
  }

  if (!trail.length) {
    return '<nav class="su-breadcrumbs" aria-label="Ruta esportiva"><ol class="su-breadcrumbs-list"></ol></nav>';
  }

  const listItems = trail.map((crumb, index) => {
    const isCurrent = Boolean(crumb.current);
    const kindTag = crumb.kind ? `<span class="su-crumb-kind">${escapeHtml(crumb.kind)}</span>` : '';
    const safeUrl = safeHref(crumb.href);
    let content = '';

    if (isCurrent) {
      const crest = crumb.crest ? renderCrest(crumb.crest, crumb.label, 'su-crumb-crest') : '';
      content = `<span class="su-crumb-current" aria-current="page">${crest}${kindTag}<span>${escapeHtml(crumb.label)}</span></span>`;
    } else if (crumb.target) {
      content = `${kindTag}${profileLink(crumb.label, crumb.target, crumb.crest)}`;
    } else if (safeUrl) {
      const crest = crumb.crest ? renderCrest(crumb.crest, crumb.label, 'su-crumb-crest') : '';
      content = `<a class="su-crumb-link" href="${escapeHtml(safeUrl)}">${crest}${kindTag}<span>${escapeHtml(crumb.label)}</span></a>`;
    } else if (crumb.interactive !== false && isPresentValue(crumb.id)) {
      const crest = crumb.crest ? renderCrest(crumb.crest, crumb.label, 'su-crumb-crest') : '';
      const attrs = renderDataAttributes({
        'data-su-crumb-id': crumb.id,
        'data-su-crumb-kind': crumb.kind || 'section'
      });
      content = `<button type="button" class="su-crumb-btn"${attrs}>${crest}${kindTag}<span>${escapeHtml(crumb.label)}</span></button>`;
    } else {
      content = `<span class="su-crumb-text">${kindTag}<span>${escapeHtml(crumb.label)}</span></span>`;
    }

    const separator = index > 0 ? '<span class="su-crumb-sep" aria-hidden="true">/</span>' : '';
    return `<li class="su-breadcrumbs-item">${separator}${content}</li>`;
  }).join('');

  return `<nav class="su-breadcrumbs" aria-label="Ruta esportiva"><ol class="su-breadcrumbs-list">${listItems}</ol></nav>`;
}

/**
 * Renders quick interconnected sports navigation sections + pinned entity jump chips.
 */
export function renderSportQuickNav({activeId = '', items = [], entities = []} = {}) {
  const navItems = (Array.isArray(items) ? items : []).map(item => {
    if (!item || !isPresentValue(item.label)) return '';
    const isActive = String(item.id) === String(activeId);
    const countHtml = isPresentNumber(item.count)
      ? `<span class="su-nav-count">${escapeHtml(String(item.count))}</span>`
      : '';
    const safeUrl = safeHref(item.href);

    if (item.target) {
      const href = profileHref(item.target);
      return `<a class="su-quicknav-item${isActive ? ' is-active' : ''}" href="${escapeHtml(href)}"${isActive ? ' aria-current="page"' : ''}><span>${escapeHtml(item.label)}</span>${countHtml}</a>`;
    }
    if (safeUrl) {
      return `<a class="su-quicknav-item${isActive ? ' is-active' : ''}" href="${escapeHtml(safeUrl)}"${isActive ? ' aria-current="page"' : ''}><span>${escapeHtml(item.label)}</span>${countHtml}</a>`;
    }
    const attrs = renderDataAttributes({'data-su-nav-id': item.id ?? item.label});
    return `<button type="button" class="su-quicknav-item${isActive ? ' is-active' : ''}" aria-pressed="${isActive ? 'true' : 'false'}"${attrs}><span>${escapeHtml(item.label)}</span>${countHtml}</button>`;
  }).filter(Boolean).join('');

  const entityItems = (Array.isArray(entities) ? entities : []).map(entity => {
    if (!entity || !isPresentValue(entity.label)) return '';
    const kindHtml = entity.kind ? `<span class="su-entity-kind">${escapeHtml(entity.kind)}</span>` : '';
    const subHtml = entity.subtitle ? `<span class="su-entity-sub">${escapeHtml(entity.subtitle)}</span>` : '';
    const isActive = entity.active === true || (activeId && String(entity.id) === String(activeId));
    const safeUrl = safeHref(entity.href);

    if (entity.target) {
      return `<span class="su-entity-chip${isActive ? ' is-active' : ''}">${kindHtml}${profileLink(entity.label, entity.target, entity.crest)}${subHtml}</span>`;
    }
    if (safeUrl) {
      return `<a class="su-entity-chip${isActive ? ' is-active' : ''}" href="${escapeHtml(safeUrl)}">${kindHtml}<span class="su-entity-label">${escapeHtml(entity.label)}</span>${subHtml}</a>`;
    }
    const attrs = renderDataAttributes({
      'data-su-entity-kind': entity.kindKey || entity.kind || 'entity',
      'data-su-entity-id': entity.id ?? entity.label
    });
    return `<button type="button" class="su-entity-chip${isActive ? ' is-active' : ''}" aria-pressed="${isActive ? 'true' : 'false'}"${attrs}>${kindHtml}<span class="su-entity-label">${escapeHtml(entity.label)}</span>${subHtml}</button>`;
  }).filter(Boolean).join('');

  const entitiesRow = entityItems
    ? `<div class="su-quicknav-entities" role="group" aria-label="Accessos directes d'entitats">${entityItems}</div>`
    : '';

  return `<nav class="su-quicknav" aria-label="Navegació esportiva ràpida"><div class="su-quicknav-tabs" role="group" aria-label="Vistes esportives">${navItems}</div>${entitiesRow}</nav>`;
}

/**
 * Renders a compact form streak (W/D/L or V/E/D) without inventing missing games.
 */
export function renderFormStrip(results = [], {label = 'Ratxa recent', maxItems = 5} = {}) {
  const valid = (Array.isArray(results) ? results : [])
    .map(entry => {
      const code = typeof entry === 'string' ? entry : entry?.result;
      const key = String(code ?? '').trim().toUpperCase();
      if (!FORM_META[key]) return null;
      return {
        ...FORM_META[key],
        tooltip: typeof entry === 'object' && entry?.label ? entry.label : FORM_META[key].label
      };
    })
    .filter(Boolean)
    .slice(0, Math.max(1, Number(maxItems) || 5));

  if (!valid.length) {
    return `<div class="su-form-strip" role="group" aria-label="${escapeHtml(label)}">${renderMissing('Sense ratxa observada')}</div>`;
  }

  const badges = valid.map(item =>
    `<span class="su-form-badge is-${escapeHtml(item.tone)}" title="${escapeHtml(item.tooltip)}" aria-label="${escapeHtml(item.label)}">${escapeHtml(item.short)}</span>`
  ).join('');

  return `<div class="su-form-strip" role="group" aria-label="${escapeHtml(label)}">${badges}</div>`;
}

/**
 * Renders a single KPI metric tile. Never fabricates 0 when value is null/undefined/NaN.
 */
export function renderKpiTile({label = '', value = null, delta = null, subtitle = '', tone = 'default'} = {}) {
  const hasValue = isPresentValue(value);
  const valueHtml = hasValue
    ? `<strong class="su-kpi-value">${escapeHtml(String(value))}</strong>`
    : `<div class="su-kpi-value is-missing">${renderMissing()}</div>`;

  const deltaHtml = isPresentValue(delta)
    ? `<span class="su-kpi-delta">${escapeHtml(String(delta))}</span>`
    : '';

  const subtitleHtml = isPresentValue(subtitle)
    ? `<p class="su-kpi-sub">${escapeHtml(String(subtitle))}</p>`
    : '';

  return `<article class="su-kpi-tile is-${escapeHtml(tone)}"><div class="su-kpi-head"><span class="su-kpi-label">${escapeHtml(label)}</span>${deltaHtml}</div>${valueHtml}${subtitleHtml}</article>`;
}

/**
 * Renders a single horizontal statistic bar. Honest empty state if value is null/absent.
 */
export function renderStatBar({label = '', value = null, max = 100, unit = '', tone = 'brand', subtitle = ''} = {}) {
  const hasValue = isPresentNumber(value);
  const numericMax = isPresentNumber(max) && Number(max) > 0 ? Number(max) : 100;
  const numericVal = hasValue ? Number(value) : null;
  const pct = hasValue ? Math.max(0, Math.min(100, (numericVal / numericMax) * 100)) : 0;
  const formatted = hasValue ? formatNumber(numericVal, unit) : MISSING_VALUE_LABEL;
  const subHtml = isPresentValue(subtitle) ? `<span class="su-stat-sub">${escapeHtml(subtitle)}</span>` : '';

  const valueNode = hasValue
    ? `<strong class="su-stat-value">${escapeHtml(formatted)}</strong>`
    : renderMissing();

  const barAttrs = hasValue
    ? `role="progressbar" aria-label="${escapeHtml(label)}" aria-valuemin="0" aria-valuemax="${escapeHtml(String(numericMax))}" aria-valuenow="${escapeHtml(String(numericVal))}"`
    : `role="progressbar" aria-label="${escapeHtml(label)}" aria-valuetext="${escapeHtml(MISSING_VALUE_LABEL)}"`;

  return `<div class="su-stat-bar is-${escapeHtml(tone)}"><div class="su-stat-head"><span class="su-stat-label">${escapeHtml(label)}${subHtml}</span>${valueNode}</div><div class="su-stat-track" ${barAttrs}><span class="su-stat-fill" style="width:${hasValue ? pct.toFixed(1) : '0'}%"></span></div></div>`;
}

/**
 * Renders side-by-side home vs away comparison bars. Never invents zeros when values are null.
 */
export function renderComparisonBars({
  label = '',
  homeValue = null,
  awayValue = null,
  homeLabel = 'Local',
  awayLabel = 'Visitant',
  unit = ''
} = {}) {
  const hasHome = isPresentNumber(homeValue);
  const hasAway = isPresentNumber(awayValue);
  const homeNum = hasHome ? Math.max(0, Number(homeValue)) : 0;
  const awayNum = hasAway ? Math.max(0, Number(awayValue)) : 0;
  const total = homeNum + awayNum;
  const homePct = hasHome && total > 0 ? (homeNum / total) * 100 : 0;
  const awayPct = hasAway && total > 0 ? (awayNum / total) * 100 : 0;

  const homeText = hasHome ? `<strong class="su-comp-val">${escapeHtml(formatNumber(homeValue, unit))}</strong>` : renderMissing();
  const awayText = hasAway ? `<strong class="su-comp-val">${escapeHtml(formatNumber(awayValue, unit))}</strong>` : renderMissing();

  return `<div class="su-comparison" role="group" aria-label="${escapeHtml(label)}"><div class="su-comp-head"><span class="su-comp-side is-home"><span class="su-sr-only">${escapeHtml(homeLabel)}: </span>${homeText}</span><span class="su-comp-label">${escapeHtml(label)}</span><span class="su-comp-side is-away"><span class="su-sr-only">${escapeHtml(awayLabel)}: </span>${awayText}</span></div><div class="su-comp-bars" aria-hidden="true"><div class="su-comp-track is-home"><span class="su-comp-fill is-home" style="width:${homePct.toFixed(1)}%"></span></div><div class="su-comp-track is-away"><span class="su-comp-fill is-away" style="width:${awayPct.toFixed(1)}%"></span></div></div></div>`;
}

/**
 * Renders a team summary card with safe crest, category, competition, standing/form,
 * next fixture, accredited players count, and real functional actions.
 */
export function renderTeamCard(team = {}, options = {}) {
  const name = team.name || 'Equip sense nom';
  const selected = Boolean(options.selected);
  const interactive = options.interactive !== false;
  const titleHtml = team.target
    ? profileLink(name, team.target, null)
    : safeHref(team.href)
      ? `<a class="su-card-title-link" href="${escapeHtml(safeHref(team.href))}">${escapeHtml(name)}</a>`
      : interactive && isPresentValue(team.id)
        ? `<button type="button" class="su-card-title-btn" data-su-team-select="${escapeHtml(String(team.id))}">${escapeHtml(name)}</button>`
        : `<span>${escapeHtml(name)}</span>`;

  const categoryHtml = isPresentValue(team.category)
    ? `<span class="su-pill is-brand">${escapeHtml(team.category)}</span>`
    : '';
  const competitionHtml = isPresentValue(team.competition)
    ? `<p class="su-card-sub">${escapeHtml(team.competition)}${isPresentValue(team.season) ? ' · ' + escapeHtml(team.season) : ''}</p>`
    : '';

  const positionHtml = isPresentNumber(team.position)
    ? `<strong>${escapeHtml(String(team.position))}è</strong>${isPresentNumber(team.points) ? ` <span class="su-muted">(${escapeHtml(String(team.points))} pts)</span>` : ''}`
    : renderMissing();

  const accreditedHtml = isPresentNumber(team.accreditedPlayersCount)
    ? `<strong>${escapeHtml(String(team.accreditedPlayersCount))}</strong> acreditats`
    : renderMissing();

  let nextMatchHtml = renderMissing('Sense pròxim partit programat');
  if (team.nextMatch && isPresentValue(team.nextMatch.opponent)) {
    const nm = team.nextMatch;
    const matchText = `${nm.side === 'away' ? '@' : 'vs'} ${nm.opponent}`;
    const meta = [nm.dateLabel, nm.venue].filter(isPresentValue).map(escapeHtml).join(' · ');
    const nmHref = safeHref(nm.href);
    const matchLink = nmHref
      ? `<a class="su-inline-link" href="${escapeHtml(nmHref)}">${escapeHtml(matchText)}</a>`
      : interactive && isPresentValue(nm.id)
        ? `<button type="button" class="su-inline-btn" data-su-match-id="${escapeHtml(String(nm.id))}">${escapeHtml(matchText)}</button>`
        : `<strong>${escapeHtml(matchText)}</strong>`;
    nextMatchHtml = `<div class="su-next-match">${matchLink}${meta ? `<span class="su-muted">${meta}</span>` : ''}</div>`;
  }

  const actionsList = Array.isArray(options.actions) ? options.actions : Array.isArray(team.actions) ? team.actions : null;
  let actionsHtml = '';
  if (actionsList && actionsList.length) {
    actionsHtml = actionsList.map(action => {
      if (!action || !isPresentValue(action.label)) return '';
      const safeUrl = safeHref(action.href);
      if (action.target) {
        return `<a class="su-action-link" href="${escapeHtml(profileHref(action.target))}">${escapeHtml(action.label)}</a>`;
      }
      if (safeUrl) {
        return `<a class="su-action-link" href="${escapeHtml(safeUrl)}">${escapeHtml(action.label)}</a>`;
      }
      if (interactive && isPresentValue(action.action)) {
        const attrs = renderDataAttributes({
          'data-su-team-action': action.action,
          'data-su-team-id': team.id ?? ''
        });
        return `<button type="button" class="su-action-btn"${attrs}>${escapeHtml(action.label)}</button>`;
      }
      return '';
    }).filter(Boolean).join('');
  } else if (team.links || (interactive && isPresentValue(team.id))) {
    const defaults = [
      {key: 'roster', label: 'Plantilla', href: team.links?.roster, target: team.targets?.roster},
      {key: 'calendar', label: 'Calendari', href: team.links?.calendar, target: team.targets?.calendar},
      {key: 'stats', label: 'Estadístiques', href: team.links?.stats, target: team.targets?.stats}
    ];
    actionsHtml = defaults.map(item => {
      const safeUrl = safeHref(item.href);
      if (item.target) {
        return `<a class="su-action-link" href="${escapeHtml(profileHref(item.target))}">${escapeHtml(item.label)}</a>`;
      }
      if (safeUrl) {
        return `<a class="su-action-link" href="${escapeHtml(safeUrl)}">${escapeHtml(item.label)}</a>`;
      }
      if (interactive && isPresentValue(team.id)) {
        return `<button type="button" class="su-action-btn" data-su-team-action="${escapeHtml(item.key)}" data-su-team-id="${escapeHtml(String(team.id))}">${escapeHtml(item.label)}</button>`;
      }
      return '';
    }).filter(Boolean).join('');
  }

  return `<article class="su-card su-team-card${selected ? ' is-selected' : ''}" data-selected="${selected ? 'true' : 'false'}" aria-label="Equip ${escapeHtml(name)}">
    <div class="su-card-head">
      ${renderCrest(team.crest, name, 'su-team-crest')}
      <div class="su-card-title-group">
        <div class="su-card-topline"><h3 class="su-card-title">${titleHtml}</h3>${categoryHtml}</div>
        ${competitionHtml}
      </div>
    </div>
    <dl class="su-team-meta">
      <div class="su-meta-item"><dt>Classificació</dt><dd>${positionHtml}</dd></div>
      <div class="su-meta-item"><dt>Plantilla</dt><dd>${accreditedHtml}</dd></div>
      <div class="su-meta-item su-meta-wide"><dt>Ratxa</dt><dd>${renderFormStrip(team.form, {label: 'Ratxa de ' + name})}</dd></div>
      <div class="su-meta-item su-meta-wide"><dt>Pròxim partit</dt><dd>${nextMatchHtml}</dd></div>
    </dl>
    ${actionsHtml ? `<div class="su-card-actions" role="group" aria-label="Accions de ${escapeHtml(name)}">${actionsHtml}</div>` : ''}
  </article>`;
}

/**
 * Renders a player summary card with dorsal, position/goalkeeper status, primary team,
 * unequivocal accredited match link, and honest KPIs (never fabricating null data).
 */
export function renderPlayerCard(player = {}, options = {}) {
  const name = player.fullName || player.name || 'Jugador/a sense nom';
  const selected = Boolean(options.selected);
  const interactive = options.interactive !== false;
  const dorsalHtml = isPresentValue(player.dorsal)
    ? `<span class="su-dorsal" aria-label="Dorsal ${escapeHtml(String(player.dorsal))}">#${escapeHtml(String(player.dorsal))}</span>`
    : '<span class="su-dorsal is-missing" aria-label="Sense dorsal observat">—</span>';

  const posText = positionLabel(player.position);
  const posTone = String(player.position ?? '').trim().toLowerCase() === 'goalkeeper' || String(player.position ?? '').trim().toLowerCase() === 'porter'
    ? 'caution'
    : 'brand';
  const posHtml = posText
    ? `<span class="su-pill is-${posTone}">${escapeHtml(posText)}</span>`
    : `<span class="su-pill is-muted">${escapeHtml(MISSING_VALUE_LABEL)}</span>`;

  const nameHtml = player.target
    ? profileLink(name, player.target, null)
    : safeHref(player.href)
      ? `<a class="su-card-title-link" href="${escapeHtml(safeHref(player.href))}">${escapeHtml(name)}</a>`
      : interactive && isPresentValue(player.id)
        ? `<button type="button" class="su-card-title-btn" data-su-player-select="${escapeHtml(String(player.id))}">${escapeHtml(name)}</button>`
        : `<span>${escapeHtml(name)}</span>`;

  let primaryTeamHtml = renderMissing();
  if (player.primaryTeam) {
    const pt = typeof player.primaryTeam === 'string' ? {name: player.primaryTeam} : player.primaryTeam;
    if (pt.target) {
      primaryTeamHtml = profileLink(pt.name, pt.target, pt.crest);
    } else if (safeHref(pt.href)) {
      primaryTeamHtml = `<a class="su-inline-link" href="${escapeHtml(safeHref(pt.href))}">${escapeHtml(pt.name)}</a>`;
    } else if (interactive && isPresentValue(pt.id)) {
      primaryTeamHtml = `<button type="button" class="su-inline-btn" data-su-team-select="${escapeHtml(String(pt.id))}">${escapeHtml(pt.name)}</button>`;
    } else if (isPresentValue(pt.name)) {
      primaryTeamHtml = `<span>${escapeHtml(pt.name)}</span>`;
    }
  }

  let accreditedHtml = renderMissing('Sense partit acreditat');
  if (player.accreditedMatch && isPresentValue(player.accreditedMatch.label)) {
    const am = player.accreditedMatch;
    const isUnequivocal = am.unequivocal !== false;
    const amHref = isUnequivocal ? safeHref(am.href) : null;
    if (amHref) {
      accreditedHtml = `<a class="su-inline-link" href="${escapeHtml(amHref)}">${escapeHtml(am.label)}</a>`;
    } else if (isUnequivocal && interactive && isPresentValue(am.matchId || am.id)) {
      accreditedHtml = `<button type="button" class="su-inline-btn" data-su-match-id="${escapeHtml(String(am.matchId || am.id))}">${escapeHtml(am.label)}</button>`;
    } else {
      accreditedHtml = `<span class="su-muted">${escapeHtml(am.label)} (sense vincle inequívoc)</span>`;
    }
    if (isPresentValue(am.dateLabel)) {
      accreditedHtml += ` <span class="su-muted">· ${escapeHtml(am.dateLabel)}</span>`;
    }
  }

  const affiliations = Array.isArray(player.affiliations) ? player.affiliations.filter(isPresentValue) : [];
  const affiliationsHtml = affiliations.length
    ? `<div class="su-affiliations">${affiliations.map(a => {
      const label = typeof a === 'string' ? a : a.teamName || a.label;
      if (!isPresentValue(label)) return '';
      if (typeof a === 'object' && a.target) {
        return `<span class="su-pill is-muted">${profileLink(label, a.target, null)}</span>`;
      }
      return `<span class="su-pill is-muted">${escapeHtml(label)}</span>`;
    }).filter(Boolean).join('')}</div>`
    : '';

  const kpis = Array.isArray(player.kpis)
    ? player.kpis
    : player.stats && typeof player.stats === 'object'
      ? [
        {label: 'Partits', value: player.stats.appearances},
        {label: 'Gols', value: player.stats.goals},
        {label: 'Targetes blaves', value: player.stats.blueCards}
      ]
      : [];

  const kpiHtml = kpis.length
    ? `<div class="su-player-kpis">${kpis.map(item => {
      const hasVal = isPresentValue(item.value);
      const valDisplay = hasVal
        ? `<strong>${escapeHtml(String(item.value))}${item.unit ? escapeHtml(item.unit) : ''}</strong>`
        : renderMissing();
      return `<div class="su-mini-kpi"><span class="su-mini-kpi-label">${escapeHtml(item.label)}</span>${valDisplay}</div>`;
    }).join('')}</div>`
    : `<div class="su-player-kpis"><div class="su-mini-kpi"><span class="su-mini-kpi-label">Indicadors</span>${renderMissing()}</div></div>`;

  const actionHtml = interactive && isPresentValue(player.id)
    ? `<div class="su-card-actions"><button type="button" class="su-action-btn" data-su-player-select="${escapeHtml(String(player.id))}">Obre fitxa completa</button></div>`
    : '';

  return `<article class="su-card su-player-card${selected ? ' is-selected' : ''}" data-selected="${selected ? 'true' : 'false'}" aria-label="Jugador ${escapeHtml(name)}">
    <div class="su-card-head">
      ${dorsalHtml}
      <div class="su-card-title-group">
        <div class="su-card-topline"><h3 class="su-card-title">${nameHtml}</h3>${posHtml}</div>
        <p class="su-card-sub">Equip principal: ${primaryTeamHtml}</p>
      </div>
    </div>
    <div class="su-player-evidence">
      <div class="su-evidence-row"><span class="su-evidence-label">Partit acreditat</span><span class="su-evidence-val">${accreditedHtml}</span></div>
      ${affiliationsHtml}
    </div>
    ${kpiHtml}
    ${actionHtml}
  </article>`;
}

/**
 * Renders the visual Competition -> Groups/Phases -> Matches hierarchy with
 * status badges, venue info, filtering, and 1-click access to each match.
 */
export function renderCompetitionHierarchy(competitions = [], {
  selectedId = null,
  query = '',
  statusFilter = 'all',
  interactive = true,
  emptyActionLabel = 'Neteja filtres',
  emptyActionDataAttr = 'data-su-reset-filters'
} = {}) {
  const needle = normalizeText(query);
  const statusTarget = String(statusFilter ?? 'all').trim().toLowerCase();
  const list = Array.isArray(competitions) ? competitions : [];

  const renderedCompetitions = [];

  for (const comp of list) {
    if (!comp || !isPresentValue(comp.name)) continue;
    const compMatchesQuery = !needle || normalizeText(`${comp.name} ${comp.federation || ''} ${comp.season || ''}`).includes(needle);
    const groups = Array.isArray(comp.groups) ? comp.groups : [];
    const renderedGroups = [];
    let compMatchCount = 0;

    for (const group of groups) {
      if (!group) continue;
      const groupName = group.name || 'Fase única';
      const groupMatchesQuery = compMatchesQuery || normalizeText(groupName).includes(needle);
      const matches = (Array.isArray(group.matches) ? group.matches : []).filter(match => {
        if (!match) return false;
        const st = normalizeStatus(match.status);
        if (statusTarget && statusTarget !== 'all' && st.key !== statusTarget) return false;
        if (!needle || groupMatchesQuery) return true;
        const haystack = normalizeText([
          match.homeTeam,
          match.awayTeam,
          match.venue,
          match.round,
          match.dateLabel,
          st.label
        ].join(' '));
        return haystack.includes(needle);
      });

      if (!matches.length) continue;
      compMatchCount += matches.length;

      const matchRows = matches.map(match => {
        const st = normalizeStatus(match.status);
        const isSelected = selectedId !== null && String(match.id) === String(selectedId);
        const hasScore = isPresentNumber(match.homeScore) && isPresentNumber(match.awayScore);
        const scoreHtml = hasScore
          ? `<strong class="su-match-score">${escapeHtml(String(match.homeScore))} – ${escapeHtml(String(match.awayScore))}</strong>`
          : '<span class="su-match-vs">vs</span>';
        const roundHtml = isPresentValue(match.round) ? `<span class="su-match-round">${escapeHtml(match.round)}</span>` : '';
        const dateHtml = isPresentValue(match.dateLabel) ? `<span class="su-match-date">${escapeHtml(match.dateLabel)}</span>` : renderMissing('Data pendent');
        const venueHtml = isPresentValue(match.venue) ? `<span class="su-match-venue">${escapeHtml(match.venue)}</span>` : '<span class="su-muted">Pavelló no indicat</span>';
        const safeUrl = safeHref(match.href);

        const openControl = safeUrl
          ? `<a class="su-match-open" href="${escapeHtml(safeUrl)}"${isSelected ? ' aria-current="true"' : ''}>Obre partit</a>`
          : interactive && isPresentValue(match.id)
            ? `<button type="button" class="su-match-open" data-su-match-id="${escapeHtml(String(match.id))}" aria-pressed="${isSelected ? 'true' : 'false'}">Obre partit</button>`
            : '';

        return `<li class="su-match-row${isSelected ? ' is-selected' : ''}" data-status="${escapeHtml(st.key)}">
          <div class="su-match-meta">${roundHtml}${dateHtml}<span class="su-status-badge is-${escapeHtml(st.tone)}" data-status="${escapeHtml(st.key)}">${escapeHtml(st.label)}</span></div>
          <div class="su-match-pairing"><span class="su-match-side is-home">${escapeHtml(match.homeTeam || 'Local')}</span>${scoreHtml}<span class="su-match-side is-away">${escapeHtml(match.awayTeam || 'Visitant')}</span></div>
          <div class="su-match-foot">${venueHtml}${openControl}</div>
        </li>`;
      }).join('');

      renderedGroups.push(`<details class="su-comp-group" open>
        <summary class="su-comp-group-head"><span class="su-comp-group-title">${escapeHtml(groupName)}</span><span class="su-nav-count">${matches.length}</span></summary>
        <ul class="su-match-list">${matchRows}</ul>
      </details>`);
    }

    if (!renderedGroups.length) continue;

    const metaBits = [comp.federation, comp.season, comp.category].filter(isPresentValue).map(escapeHtml).join(' · ');
    renderedCompetitions.push(`<details class="su-competition" open>
      <summary class="su-competition-head">
        <div><h3 class="su-competition-title">${escapeHtml(comp.name)}</h3>${metaBits ? `<span class="su-competition-meta">${metaBits}</span>` : ''}</div>
        <span class="su-pill is-brand">${compMatchCount} ${compMatchCount === 1 ? 'partit' : 'partits'}</span>
      </summary>
      <div class="su-competition-groups">${renderedGroups.join('')}</div>
    </details>`);
  }

  if (!renderedCompetitions.length) {
    return renderEmptyState({
      title: 'Cap partit coincideix amb el filtre',
      description: 'Ajusta la cerca o l’estat seleccionat per tornar a veure la jerarquia de competicions.',
      actionLabel: emptyActionLabel,
      actionDataAttr: emptyActionDataAttr
    });
  }

  return `<div class="su-hierarchy" role="region" aria-label="Jerarquia de competicions i partits">${renderedCompetitions.join('')}</div>`;
}

/**
 * Renders an accessible filter toolbar with search input, aria-pressed filter buttons,
 * optional sort selector, live result counter, and optional reset control.
 */
export function renderFilterBar({
  id = 'su-filter',
  query = '',
  placeholder = 'Cerca equip, jugador o partit…',
  filters = [],
  activeFilter = 'all',
  sortOptions = [],
  activeSort = '',
  resultCount = 0,
  totalCount = null,
  resetLabel = 'Neteja filtres'
} = {}) {
  const safeId = String(id || 'su-filter').replace(/[^a-zA-Z0-9_-]/g, '-');
  const queryId = `${safeId}-query`;
  const sortId = `${safeId}-sort`;

  const filterButtons = (Array.isArray(filters) ? filters : []).map(filter => {
    if (!filter || !isPresentValue(filter.label)) return '';
    const val = String(filter.value ?? filter.id ?? '');
    const isPressed = String(activeFilter) === val;
    const countHtml = isPresentNumber(filter.count) ? ` <span class="su-nav-count">${escapeHtml(String(filter.count))}</span>` : '';
    return `<button type="button" class="su-filter-btn${isPressed ? ' is-active' : ''}" aria-pressed="${isPressed ? 'true' : 'false'}" data-su-filter-group="${escapeHtml(safeId)}" data-su-filter-value="${escapeHtml(val)}">${escapeHtml(filter.label)}${countHtml}</button>`;
  }).filter(Boolean).join('');

  const sortHtml = Array.isArray(sortOptions) && sortOptions.length
    ? `<label class="su-filter-sort" for="${escapeHtml(sortId)}"><span>Ordena</span><select id="${escapeHtml(sortId)}" data-su-sort-group="${escapeHtml(safeId)}">${sortOptions.map(opt => {
      const selected = String(opt.value) === String(activeSort) ? ' selected' : '';
      return `<option value="${escapeHtml(String(opt.value))}"${selected}>${escapeHtml(opt.label)}</option>`;
    }).join('')}</select></label>`
    : '';

  const shown = isPresentNumber(resultCount) ? Number(resultCount) : 0;
  const countText = isPresentNumber(totalCount)
    ? `${shown} de ${Number(totalCount)} ${Number(totalCount) === 1 ? 'resultat' : 'resultats'}`
    : `${shown} ${shown === 1 ? 'resultat' : 'resultats'}`;

  const hasActiveFilters = Boolean(String(query || '').trim()) || (activeFilter !== 'all' && activeFilter !== '');
  const resetHtml = hasActiveFilters && isPresentValue(resetLabel)
    ? `<button type="button" class="su-reset-btn" data-su-reset-filters="${escapeHtml(safeId)}">${escapeHtml(resetLabel)}</button>`
    : '';

  return `<section class="su-filterbar" id="${escapeHtml(safeId)}" aria-label="Cerca i filtres">
    <div class="su-filterbar-top">
      <label class="su-filter-search" for="${escapeHtml(queryId)}"><span class="su-sr-only">Cerca</span><input id="${escapeHtml(queryId)}" type="search" value="${escapeHtml(query)}" placeholder="${escapeHtml(placeholder)}" data-su-search-group="${escapeHtml(safeId)}"></label>
      ${sortHtml}
      <p class="su-filter-count" role="status" aria-live="polite">${escapeHtml(countText)}</p>
      ${resetHtml}
    </div>
    ${filterButtons ? `<div class="su-filter-pills" role="group" aria-label="Filtres ràpids">${filterButtons}</div>` : ''}
  </section>`;
}

/**
 * Renders an actionable empty state with optional safe button or link.
 */
export function renderEmptyState({
  title = 'Sense resultats',
  description = 'No s’han trobat elements per mostrar.',
  actionLabel = '',
  actionDataAttr = 'data-su-reset-filters',
  actionValue = 'true',
  actionHref = ''
} = {}) {
  let actionHtml = '';
  if (isPresentValue(actionLabel)) {
    const safeUrl = safeHref(actionHref);
    if (safeUrl) {
      actionHtml = `<a class="su-empty-action" href="${escapeHtml(safeUrl)}">${escapeHtml(actionLabel)}</a>`;
    } else {
      const attrName = SAFE_DATA_ATTR_PATTERN.test(String(actionDataAttr || ''))
        ? String(actionDataAttr)
        : 'data-su-empty-action';
      actionHtml = `<button type="button" class="su-empty-action" ${attrName}="${escapeHtml(String(actionValue ?? 'true'))}">${escapeHtml(actionLabel)}</button>`;
    }
  }

  return `<div class="su-empty-state" role="status" aria-live="polite">
    <h3 class="su-empty-title">${escapeHtml(title)}</h3>
    <p class="su-empty-desc">${escapeHtml(description)}</p>
    ${actionHtml}
  </div>`;
}
