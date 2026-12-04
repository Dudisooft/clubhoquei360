/**
 * ClubHoquei360 · Centre de partit professional (Cicle 3 · Agent 1)
 * Fitxa completa de partit reutilitzable construïda sobre sport-ui-kit.js i profile-links.js.
 *
 * Garanties:
 * - Escapat XSS total i validació estricta d'URLs/escuts.
 * - Honestedat de dades: null/undefined/NaN -> «Sense dada observada» (mai zeros inventats).
 * - Separació visual i semàntica estricta entre `official_reference` i `internal_analysis`.
 * - Si !authScope.canReadInternalAnalytics, cap nota, mètrica ni event intern arriba al model ni al DOM.
 * - Zero botons decoratius: cada control té un propòsit i atributs funcionals reals.
 */

import {
  MISSING_VALUE_LABEL,
  safeAssetUrl,
  safeHref,
  renderFormStrip,
  renderKpiTile,
  renderComparisonBars,
  renderEmptyState
} from './sport-ui-kit.js';
import {escapeHtml, profileHref, profileLink} from './profile-links.js';

export {MISSING_VALUE_LABEL};

export const ORIGIN_META = Object.freeze({
  official_reference: Object.freeze({
    code: 'official_reference',
    label: 'Acta oficial (només lectura)',
    shortLabel: 'Oficial'
  }),
  internal_analysis: Object.freeze({
    code: 'internal_analysis',
    label: 'Anàlisi interna del club',
    shortLabel: 'Anàlisi interna'
  })
});

export const TIMELINE_PERIODS = Object.freeze([
  {key: 'first_half', label: '1a part'},
  {key: 'second_half', label: '2a part'},
  {key: 'overtime', label: 'Pròrroga'}
]);

const STATUS_META = Object.freeze({
  upcoming: {label: 'Programat', tone: 'brand'},
  played: {label: 'Disputat', tone: 'positive'},
  pending: {label: 'Pendent', tone: 'caution'},
  rescheduled: {label: 'Reprogramat', tone: 'caution'},
  postponed: {label: 'Ajornat', tone: 'caution'},
  cancelled: {label: 'Cancel·lat', tone: 'muted'}
});

const VENUE_STATUS_LABELS = Object.freeze({
  verified: 'Verificat',
  usual: 'Habitual',
  alternative: 'Pista alternativa',
  shared: 'Pavelló compartit',
  closed: 'Temporalment tancat',
  works: 'En obres'
});

const STAFF_ROLE_LABELS = Object.freeze({
  coach: 'Entrenador/a',
  delegate: 'Delegat/da',
  coordinator: 'Coordinador/a'
});

const CARD_META = Object.freeze({
  blue: {label: 'Targeta blava', short: 'Blava', tone: 'brand'},
  yellow: {label: 'Targeta groga', short: 'Groga', tone: 'caution'},
  red: {label: 'Targeta vermella', short: 'Vermella', tone: 'alert'}
});

const EVENT_TYPE_META = Object.freeze({
  goal: {label: 'Gol', group: 'goal', tone: 'positive'},
  card: {label: 'Targeta', group: 'card', tone: 'caution'},
  timeout: {label: 'Temps mort', group: 'other', tone: 'muted'},
  foul_cycle: {label: 'Cicle de faltes', group: 'other', tone: 'caution'},
  period_marker: {label: 'Període', group: 'other', tone: 'muted'},
  tactical_note: {label: 'Nota tàctica', group: 'other', tone: 'brand'}
});

function cleanString(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function normalizeTextKey(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function initialsOf(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'CH';
  return parts.slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

function renderMissing(label = MISSING_VALUE_LABEL) {
  return `<span class="su-missing">${escapeHtml(label)}</span>`;
}

function formatNumericCell(value, {unit = '', signed = false} = {}) {
  const num = toFiniteNumber(value);
  if (num === null) return renderMissing();
  const formatted = Number.isInteger(num) ? String(num) : String(Math.round(num * 10) / 10);
  const prefix = signed && num > 0 ? '+' : '';
  return `<span class="mh-num">${escapeHtml(prefix + formatted + unit)}</span>`;
}

function renderCrest(crest, name, className = 'mh-team-crest') {
  const safeSrc = safeAssetUrl(crest);
  if (safeSrc) {
    return `<img class="${escapeHtml(className)}" src="${escapeHtml(safeSrc)}" alt="Escut de ${escapeHtml(name || 'equip')}" loading="lazy">`;
  }
  return `<span class="${escapeHtml(className)} mh-crest-fallback" aria-hidden="true">${escapeHtml(initialsOf(name))}</span>`;
}

function normalizeStatus(status) {
  const key = String(status ?? '').trim().toLowerCase();
  if (STATUS_META[key]) return {key, ...STATUS_META[key]};
  if (key === 'finished' || key === 'finalitzat' || key === 'disputat') return {key: 'played', ...STATUS_META.played};
  if (key === 'scheduled' || key === 'programat') return {key: 'upcoming', ...STATUS_META.upcoming};
  return {key: 'pending', ...STATUS_META.pending};
}

function normalizePeriod(period) {
  const key = normalizeTextKey(period);
  if (!key || key === '1' || key === '1a' || key === '1a part' || key === 'first_half' || key === 'p1') {
    return {key: 'first_half', label: '1a part', order: 1};
  }
  if (key === '2' || key === '2a' || key === '2a part' || key === 'second_half' || key === 'p2') {
    return {key: 'second_half', label: '2a part', order: 2};
  }
  if (key === '3' || key === 'ot' || key === 'overtime' || key === 'prorroga' || key === 'extra') {
    return {key: 'overtime', label: 'Pròrroga', order: 3};
  }
  return {key: 'first_half', label: '1a part', order: 1};
}

function normalizePosition(position, isGoalkeeper) {
  if (isGoalkeeper === true) return {code: 'goalkeeper', label: 'Porter/a', isGoalkeeper: true};
  const key = normalizeTextKey(position);
  if (!key) return {code: null, label: null, isGoalkeeper: false};
  if (key === 'goalkeeper' || key === 'porter' || key === 'portera' || key === 'gk') {
    return {code: 'goalkeeper', label: 'Porter/a', isGoalkeeper: true};
  }
  if (key === 'field' || key === 'pista' || key === 'player') {
    return {code: 'field', label: 'Pista', isGoalkeeper: false};
  }
  return {code: key, label: cleanString(position), isGoalkeeper: false};
}

function normalizeStanding(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const position = toFiniteNumber(raw.position ?? raw.rank ?? raw.pos);
  const points = toFiniteNumber(raw.points ?? raw.pts);
  const played = toFiniteNumber(raw.played ?? raw.pj);
  const won = toFiniteNumber(raw.won ?? raw.pg);
  const drawn = toFiniteNumber(raw.drawn ?? raw.pe);
  const lost = toFiniteNumber(raw.lost ?? raw.pp);
  const goalsFor = toFiniteNumber(raw.goalsFor ?? raw.gf ?? raw.goals_for);
  const goalsAgainst = toFiniteNumber(raw.goalsAgainst ?? raw.gc ?? raw.goals_against);
  const rawDiff = toFiniteNumber(raw.goalDiff ?? raw.dg ?? raw.goal_diff);
  const goalDiff = rawDiff !== null
    ? rawDiff
    : (goalsFor !== null && goalsAgainst !== null ? goalsFor - goalsAgainst : null);
  const form = Array.isArray(raw.form) ? raw.form.filter(Boolean) : [];
  if (position === null && points === null && played === null && !form.length) return null;
  return {position, points, played, won, drawn, lost, goalsFor, goalsAgainst, goalDiff, form};
}

function normalizeTeamSide(rawTeam, fallbackName, clubId) {
  const obj = rawTeam && typeof rawTeam === 'object' ? rawTeam : {};
  const id = cleanString(obj.id ?? obj.teamId ?? obj.team_id);
  const name = cleanString(obj.name ?? obj.display_name) || fallbackName;
  const teamClubId = cleanString(obj.clubId ?? obj.club_id);
  const isOwnClub = obj.isOwnClub === true || Boolean(clubId && teamClubId && teamClubId === clubId);
  return {
    id,
    name,
    shortName: cleanString(obj.shortName ?? obj.short_name),
    clubId: teamClubId,
    isOwnClub,
    crest: safeAssetUrl(obj.crest ?? obj.logo_url),
    category: cleanString(obj.category),
    standing: normalizeStanding(obj.standing),
    target: obj.target || (isOwnClub && clubId && id ? {club: clubId, team: id} : null)
  };
}

function normalizeVenue(raw) {
  if (!raw) return null;
  if (typeof raw === 'string') {
    const name = cleanString(raw);
    return name ? {name, address: null, municipality: null, addressVerified: false, status: null, statusLabel: null, mapsUrl: null, sharedNote: null, changeReason: null} : null;
  }
  if (typeof raw !== 'object') return null;
  const name = cleanString(raw.name ?? raw.venue ?? raw.pavilion);
  const address = cleanString(raw.address);
  const municipality = cleanString(raw.municipality ?? raw.city);
  const statusKey = cleanString(raw.status)?.toLowerCase() || null;
  const statusLabel = (statusKey && VENUE_STATUS_LABELS[statusKey]) || cleanString(raw.statusLabel);
  const rawMaps = safeHref(raw.mapsUrl ?? raw.maps_url);
  const mapsUrl = rawMaps && rawMaps.startsWith('https://') ? rawMaps : null;
  if (!name && !address) return null;
  return {
    name,
    address,
    municipality,
    addressVerified: raw.addressVerified === true || raw.address_verified === true,
    status: statusKey,
    statusLabel,
    mapsUrl,
    sharedNote: cleanString(raw.sharedNote ?? raw.shared_note),
    changeReason: cleanString(raw.changeReason ?? raw.change_reason)
  };
}

function buildVenueComparison(raw) {
  const usualVenue = normalizeVenue(raw.usualVenue ?? raw.usual_venue ?? raw.homeTeam?.usualVenue);
  const assignedRaw = raw.assignedVenue ?? raw.assigned_venue ?? (raw.venue ? {name: raw.venue, address: raw.address, addressVerified: raw.address_verified, status: raw.venueStatus, mapsUrl: raw.maps_url, changeReason: raw.venueChangeReason} : null);
  const assignedVenue = normalizeVenue(assignedRaw);
  const calendarOverride = raw.calendarVenueOverride === true || raw.calendar_venue_override === true;

  const usualKey = normalizeTextKey(usualVenue?.name);
  const assignedKey = normalizeTextKey(assignedVenue?.name);
  const nameDiffers = Boolean(usualKey && assignedKey && usualKey !== assignedKey);
  const isAlternativeStatus = ['alternative', 'shared', 'closed', 'works'].includes(assignedVenue?.status || '');
  const isSharedVenue = assignedVenue?.status === 'shared' || Boolean(assignedVenue?.sharedNote);
  const isVenueChanged = nameDiffers || isAlternativeStatus || calendarOverride;

  let alertTone = 'muted';
  let alertCode = 'pending';
  let alertTitle = 'Ubicació del partit pendent de confirmació';
  let alertDescription = 'No consten prou dades verificades per comparar el pavelló habitual amb el pavelló assignat.';

  if (isVenueChanged) {
    alertTone = 'caution';
    alertCode = 'changed';
    alertTitle = isSharedVenue && !nameDiffers
      ? 'Atenció: pavelló compartit o pista alternativa assignada'
      : 'Atenció: canvi de pavelló respecte la pista habitual del local';
    const parts = [];
    if (nameDiffers && usualVenue?.name && assignedVenue?.name) {
      parts.push(`Habitual: ${usualVenue.name} → Assignat: ${assignedVenue.name}.`);
    }
    if (assignedVenue?.sharedNote) parts.push(assignedVenue.sharedNote);
    if (assignedVenue?.changeReason) parts.push(`Motiu: ${assignedVenue.changeReason}.`);
    if (!parts.length) {
      parts.push('Verifica l’adreça i l’accés abans de compartir la convocatòria o el desplaçament.');
    }
    alertDescription = parts.join(' ');
  } else if (assignedVenue?.name) {
    alertTone = assignedVenue.addressVerified ? 'positive' : 'brand';
    alertCode = assignedVenue.addressVerified ? 'verified' : 'usual';
    alertTitle = assignedVenue.addressVerified
      ? 'Pavelló habitual confirmat i adreça verificada'
      : 'Pavelló habitual assignat (adreça pendent de verificació)';
    alertDescription = assignedVenue.addressVerified
      ? 'El partit es disputa a la pista habitual de l’equip local amb ubicació verificada.'
      : 'El pavelló coincideix amb la pista habitual, però l’adreça encara no consta com a verificada.';
  }

  return {
    usualVenue,
    assignedVenue,
    calendarOverride,
    isVenueChanged,
    isSharedVenue,
    alertTone,
    alertCode,
    alertTitle,
    alertDescription
  };
}

function normalizeLineupSide(rawPlayers, {side, team, clubId, canReadInternalAnalytics}) {
  if (!Array.isArray(rawPlayers)) return [];
  return rawPlayers
    .filter(row => row && typeof row === 'object' && row.accredited !== false)
    .map(row => {
      const id = cleanString(row.id ?? row.player_id);
      const fullName = cleanString(row.fullName ?? row.full_name ?? row.name) || 'Jugador/a sense nom';
      const dorsal = toFiniteNumber(row.dorsal ?? row.shirt_number ?? row.number);
      const pos = normalizePosition(row.position, row.isGoalkeeper ?? row.is_goalkeeper);
      const isStarter = row.isStarter === true || row.starter === true
        ? true
        : row.isStarter === false || row.starter === false
          ? false
          : null;
      const s = row.stats && typeof row.stats === 'object' ? row.stats : {};
      const internalS = canReadInternalAnalytics && row.internalStats && typeof row.internalStats === 'object'
        ? row.internalStats
        : {};

      return {
        id,
        fullName,
        dorsal,
        side,
        teamId: team.id,
        teamName: team.name,
        position: pos.code,
        positionLabel: pos.label,
        isGoalkeeper: pos.isGoalkeeper,
        isStarter,
        accredited: true,
        target: row.target || (team.isOwnClub && clubId && id ? {club: clubId, team: team.id || undefined, person: id} : null),
        stats: {
          goals: toFiniteNumber(s.goals ?? row.goals),
          blueCards: toFiniteNumber(s.blueCards ?? s.blue_cards ?? row.blue),
          yellowCards: toFiniteNumber(s.yellowCards ?? s.yellow_cards ?? row.yellow),
          redCards: toFiniteNumber(s.redCards ?? s.red_cards ?? row.red),
          directFreeKicks: toFiniteNumber(s.directFreeKicks ?? s.direct_free_kicks),
          penalties: toFiniteNumber(s.penalties),
          // Internal-only individual observations stripped when !canReadInternalAnalytics
          minutes: canReadInternalAnalytics ? toFiniteNumber(internalS.minutes ?? s.minutes) : null,
          assists: canReadInternalAnalytics ? toFiniteNumber(internalS.assists ?? s.assists) : null,
          saves: canReadInternalAnalytics ? toFiniteNumber(internalS.saves ?? s.saves) : null,
          savesPct: canReadInternalAnalytics ? toFiniteNumber(internalS.savesPct ?? s.savesPct ?? s.saves_pct) : null
        }
      };
    })
    .sort((a, b) => {
      if (a.isGoalkeeper !== b.isGoalkeeper) return a.isGoalkeeper ? -1 : 1;
      if (a.isStarter !== b.isStarter) return a.isStarter === true ? -1 : 1;
      if (a.dorsal !== null && b.dorsal !== null && a.dorsal !== b.dorsal) return a.dorsal - b.dorsal;
      return a.fullName.localeCompare(b.fullName, 'ca');
    });
}

function normalizeStaffList(rawStaff, {team, side, canReadStaff, clubId}) {
  if (!canReadStaff || !Array.isArray(rawStaff)) return [];
  const list = [];
  for (const member of rawStaff) {
    if (!member || typeof member !== 'object') continue;
    const id = cleanString(member.id ?? member.person_id);
    const name = cleanString(member.name ?? member.fullName ?? member.display_name);
    if (!name) continue;
    const assignments = Array.isArray(member.assignments) ? member.assignments : [];
    const activeAssignment = assignments.find(a => a && !a.ended_at && !a.endedAt) || assignments[0] || null;
    const roleRaw = cleanString(member.role ?? activeAssignment?.role);
    const roleKey = String(roleRaw ?? '').toLowerCase();
    const roleLabel = STAFF_ROLE_LABELS[roleKey] || cleanString(member.roleLabel) || roleRaw || 'Cos tècnic';
    const season = cleanString(member.season ?? activeAssignment?.season);
    list.push({
      id,
      name,
      side,
      role: roleKey || 'staff',
      roleLabel,
      teamId: cleanString(member.teamId ?? member.team_id ?? activeAssignment?.team_id ?? activeAssignment?.teamId) || team.id,
      teamName: cleanString(member.teamName ?? activeAssignment?.team) || team.name,
      season,
      isActive: activeAssignment ? !(activeAssignment.ended_at || activeAssignment.endedAt) : true,
      target: member.target || (team.isOwnClub && clubId && id ? {club: clubId, person: id} : null)
    });
  }
  return list.sort((a, b) => a.roleLabel.localeCompare(b.roleLabel, 'ca') || a.name.localeCompare(b.name, 'ca'));
}

function normalizeGoals(rawGoals, homeTeam, awayTeam) {
  if (!Array.isArray(rawGoals)) return [];
  return rawGoals
    .filter(item => item && typeof item === 'object')
    .map((item, idx) => {
      const side = item.side === 'away' ? 'away' : 'home';
      const period = normalizePeriod(item.period);
      return {
        id: cleanString(item.id) || `goal-${idx + 1}`,
        minute: toFiniteNumber(item.minute),
        period: period.key,
        periodLabel: period.label,
        periodOrder: period.order,
        side,
        teamId: side === 'home' ? homeTeam.id : awayTeam.id,
        teamName: side === 'home' ? homeTeam.name : awayTeam.name,
        playerId: cleanString(item.playerId ?? item.player_id),
        playerName: cleanString(item.playerName ?? item.player_name) || 'Autor no acreditat',
        dorsal: toFiniteNumber(item.dorsal),
        goalType: cleanString(item.goalType ?? item.goal_type) || 'Jugada',
        scoreAfter: cleanString(item.scoreAfter ?? item.score_after),
        origin: 'official_reference'
      };
    })
    .sort((a, b) => a.periodOrder - b.periodOrder || (a.minute ?? 999) - (b.minute ?? 999));
}

function normalizeCards(rawCards, homeTeam, awayTeam) {
  if (!Array.isArray(rawCards)) return [];
  return rawCards
    .filter(item => item && typeof item === 'object')
    .map((item, idx) => {
      const side = item.side === 'away' ? 'away' : 'home';
      const period = normalizePeriod(item.period);
      const rawType = normalizeTextKey(item.cardType ?? item.card_type ?? item.type);
      const cardType = rawType.includes('red') || rawType.includes('verm')
        ? 'red'
        : rawType.includes('yel') || rawType.includes('grog')
          ? 'yellow'
          : 'blue';
      const meta = CARD_META[cardType];
      return {
        id: cleanString(item.id) || `card-${idx + 1}`,
        minute: toFiniteNumber(item.minute),
        period: period.key,
        periodLabel: period.label,
        periodOrder: period.order,
        side,
        teamId: side === 'home' ? homeTeam.id : awayTeam.id,
        teamName: side === 'home' ? homeTeam.name : awayTeam.name,
        playerId: cleanString(item.playerId ?? item.player_id),
        playerName: cleanString(item.playerName ?? item.player_name) || 'Persona no acreditada',
        dorsal: toFiniteNumber(item.dorsal),
        cardType,
        cardLabel: meta.label,
        cardShort: meta.short,
        cardTone: meta.tone,
        reason: cleanString(item.reason),
        origin: 'official_reference'
      };
    })
    .sort((a, b) => a.periodOrder - b.periodOrder || (a.minute ?? 999) - (b.minute ?? 999));
}

function normalizeComparisonMetricList(rawMetrics) {
  if (!Array.isArray(rawMetrics)) return [];
  return rawMetrics
    .filter(m => m && typeof m === 'object' && cleanString(m.label))
    .map(m => ({
      key: cleanString(m.key) || normalizeTextKey(m.label),
      label: cleanString(m.label),
      homeValue: toFiniteNumber(m.homeValue ?? m.home_value),
      awayValue: toFiniteNumber(m.awayValue ?? m.away_value),
      unit: cleanString(m.unit) || ''
    }));
}

function normalizeTimeline(rawTimeline, {canReadInternalAnalytics, homeTeam, awayTeam}) {
  if (!Array.isArray(rawTimeline)) return [];
  const items = [];
  for (let i = 0; i < rawTimeline.length; i++) {
    const ev = rawTimeline[i];
    if (!ev || typeof ev !== 'object') continue;
    const origin = ev.origin === 'internal_analysis' ? 'internal_analysis' : 'official_reference';
    if (origin === 'internal_analysis' && !canReadInternalAnalytics) continue;

    const period = normalizePeriod(ev.period);
    const rawType = cleanString(ev.eventType ?? ev.event_type ?? ev.type)?.toLowerCase() || 'tactical_note';
    const typeMeta = EVENT_TYPE_META[rawType] || {label: 'Incidència', group: 'other', tone: 'muted'};
    const side = ev.side === 'home' || ev.side === 'away' ? ev.side : 'neutral';

    items.push({
      id: cleanString(ev.id) || `ev-${i + 1}`,
      period: period.key,
      periodLabel: period.label,
      periodOrder: period.order,
      minute: toFiniteNumber(ev.minute),
      side,
      teamName: side === 'home' ? homeTeam.name : side === 'away' ? awayTeam.name : null,
      eventType: rawType,
      eventGroup: typeMeta.group,
      eventLabel: cleanString(ev.eventLabel) || typeMeta.label,
      tone: typeMeta.tone,
      title: cleanString(ev.title) || typeMeta.label,
      detail: cleanString(ev.detail ?? ev.description),
      playerId: cleanString(ev.playerId ?? ev.player_id),
      playerName: cleanString(ev.playerName ?? ev.player_name),
      scoreAfter: cleanString(ev.scoreAfter ?? ev.score_after),
      origin
    });
  }
  return items.sort((a, b) => a.periodOrder - b.periodOrder || (a.minute ?? 999) - (b.minute ?? 999));
}

function checkMatchAuthorization(raw, authScope) {
  if (!authScope || typeof authScope !== 'object') return {authorized: true, denialReason: null};
  const scopeClubId = cleanString(authScope.clubId ?? authScope.club_id);
  const matchClubId = cleanString(raw?.clubId ?? raw?.club_id ?? raw?.club?.id);
  if (scopeClubId && matchClubId && scopeClubId !== matchClubId) {
    return {
      authorized: false,
      denialReason: 'Aquest partit pertany a un altre club i queda fora de l’àmbit autoritzat actiu.'
    };
  }

  if (Array.isArray(authScope.canReadMatchIds) || authScope.canReadMatchIds instanceof Set) {
    const allowedMatches = new Set([...authScope.canReadMatchIds].map(cleanString).filter(Boolean));
    const matchId = cleanString(raw?.id ?? raw?.match_id);
    if (!matchId || !allowedMatches.has(matchId)) {
      return {
        authorized: false,
        denialReason: 'Aquest partit no està inclòs en la llista de partits autoritzats per al teu rol.'
      };
    }
  }

  if (Array.isArray(authScope.allowedTeamIds) || authScope.allowedTeamIds instanceof Set) {
    const allowedTeams = new Set([...authScope.allowedTeamIds].map(cleanString).filter(Boolean));
    const homeId = cleanString(raw?.homeTeam?.id ?? raw?.homeTeamId ?? raw?.home_team_id);
    const awayId = cleanString(raw?.awayTeam?.id ?? raw?.awayTeamId ?? raw?.away_team_id);
    if ((!homeId || !allowedTeams.has(homeId)) && (!awayId || !allowedTeams.has(awayId))) {
      return {
        authorized: false,
        denialReason: 'Cap dels equips d’aquest partit pertany als equips autoritzats per al teu rol.'
      };
    }
  }

  return {authorized: true, denialReason: null};
}

/**
 * Adapts raw match data + authorization scope into a clean, null-honest Match Hub view model.
 */
export function adaptMatchHubData(raw = {}, authScope = {}) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const scope = authScope && typeof authScope === 'object' ? authScope : {};
  const canReadInternalAnalytics = scope.canReadInternalAnalytics !== false;
  const canReadStaff = scope.canReadStaff !== false;

  const authCheck = checkMatchAuthorization(input, scope);
  if (!authCheck.authorized) {
    return {
      authorized: false,
      denialReason: authCheck.denialReason,
      canReadInternalAnalytics: false,
      canReadStaff: false,
      match: null,
      competition: null,
      homeTeam: null,
      awayTeam: null,
      venueComparison: null,
      lineups: {home: [], away: []},
      staff: {visible: false, home: [], away: []},
      goals: [],
      cards: [],
      collectiveStats: {official: [], internal: null},
      individualStats: [],
      timeline: [],
      internalAnalysis: null
    };
  }

  const clubId = cleanString(input.clubId ?? input.club_id ?? input.club?.id ?? scope.clubId);
  const status = normalizeStatus(input.status);
  const homeTeam = normalizeTeamSide(input.homeTeam ?? {id: input.homeTeamId, name: input.home_team}, 'Equip local', clubId);
  const awayTeam = normalizeTeamSide(input.awayTeam ?? {id: input.awayTeamId, name: input.away_team}, 'Equip visitant', clubId);

  const homeScore = toFiniteNumber(input.homeScore ?? input.home_score ?? input.official?.homeScore);
  const awayScore = toFiniteNumber(input.awayScore ?? input.away_score ?? input.official?.awayScore);
  const hasOfficialScore = homeScore !== null && awayScore !== null;
  const officialUrlRaw = safeHref(input.officialSourceUrl ?? input.official_source_url);
  const officialSourceUrl = officialUrlRaw && officialUrlRaw.startsWith('https://') ? officialUrlRaw : null;

  const compRaw = input.competition && typeof input.competition === 'object'
    ? input.competition
    : {id: input.competitionId, name: input.competitionName ?? input.competition};
  const competition = {
    id: cleanString(compRaw?.id ?? compRaw?.competition_id),
    name: cleanString(compRaw?.name ?? compRaw?.title) || 'Competició no especificada',
    federation: cleanString(compRaw?.federation),
    season: cleanString(compRaw?.season ?? input.season),
    category: cleanString(compRaw?.category ?? input.category),
    groupName: cleanString(compRaw?.groupName ?? compRaw?.group ?? input.groupName),
    phase: cleanString(compRaw?.phase),
    href: safeHref(compRaw?.href)
  };

  const venueComparison = buildVenueComparison(input);

  const rawLineups = input.lineups && typeof input.lineups === 'object' ? input.lineups : {};
  const homeLineup = normalizeLineupSide(rawLineups.home, {side: 'home', team: homeTeam, clubId, canReadInternalAnalytics});
  const awayLineup = normalizeLineupSide(rawLineups.away, {side: 'away', team: awayTeam, clubId, canReadInternalAnalytics});

  const rawStaff = input.staff && typeof input.staff === 'object' ? input.staff : {};
  const homeStaff = normalizeStaffList(rawStaff.home, {team: homeTeam, side: 'home', canReadStaff, clubId});
  const awayStaff = normalizeStaffList(rawStaff.away, {team: awayTeam, side: 'away', canReadStaff, clubId});

  const goals = normalizeGoals(input.goals, homeTeam, awayTeam);
  const cards = normalizeCards(input.cards, homeTeam, awayTeam);
  const timeline = normalizeTimeline(input.timeline, {canReadInternalAnalytics, homeTeam, awayTeam});
  const hasOvertimeEvents = timeline.some(ev => ev.period === 'overtime')
    || goals.some(g => g.period === 'overtime')
    || cards.some(c => c.period === 'overtime');
  const wentToOvertime = input.wentToOvertime === true || input.went_to_overtime === true || hasOvertimeEvents;

  const officialCollective = normalizeComparisonMetricList(
    input.collectiveStats?.official ?? input.officialCollectiveStats
  );
  const internalCollective = canReadInternalAnalytics
    ? normalizeComparisonMetricList(
        input.collectiveStats?.internal
          ?? input.internalAnalysis?.collectiveMetrics
          ?? input.internal_analysis?.collectiveMetrics
      )
    : null;

  const rawInternal = canReadInternalAnalytics
    ? (input.internalAnalysis ?? input.internal_analysis ?? null)
    : null;

  const internalAnalysis = rawInternal && typeof rawInternal === 'object'
    ? {
        origin: 'internal_analysis',
        summary: cleanString(rawInternal.summary),
        tacticalKeys: Array.isArray(rawInternal.tacticalKeys)
          ? rawInternal.tacticalKeys.map(cleanString).filter(Boolean)
          : [],
        coachNotes: cleanString(rawInternal.coachNotes ?? rawInternal.notes),
        updatedAt: cleanString(rawInternal.updatedAt ?? rawInternal.updated_at),
        updatedByRole: cleanString(rawInternal.updatedByRole ?? rawInternal.updated_by_role),
        kpis: Array.isArray(rawInternal.kpis)
          ? rawInternal.kpis
              .filter(k => k && typeof k === 'object' && cleanString(k.label))
              .map(k => ({
                label: cleanString(k.label),
                value: k.value !== undefined ? k.value : null,
                delta: cleanString(k.delta),
                subtitle: cleanString(k.subtitle),
                tone: cleanString(k.tone) || 'default'
              }))
          : []
      }
    : null;

  const individualStats = [...homeLineup, ...awayLineup];

  return {
    authorized: true,
    denialReason: null,
    clubId,
    canReadInternalAnalytics,
    canReadStaff,
    match: {
      id: cleanString(input.id ?? input.match_id),
      status: status.key,
      statusLabel: status.label,
      statusTone: status.tone,
      round: cleanString(input.round ?? input.roundLabel),
      isoDate: cleanString(input.isoDate ?? input.starts_at ?? input.federation_start_at),
      dateLabel: cleanString(input.dateLabel ?? input.date_label),
      timeLabel: cleanString(input.timeLabel ?? input.time_label),
      homeScore,
      awayScore,
      hasOfficialScore,
      wentToOvertime,
      regulationScoreLabel: cleanString(input.regulationScoreLabel),
      officialVerifiedAt: cleanString(input.officialVerifiedAt ?? input.official_verified_at),
      officialSourceUrl,
      origin: 'official_reference'
    },
    competition,
    homeTeam,
    awayTeam,
    venueComparison,
    lineups: {
      home: homeLineup,
      away: awayLineup
    },
    staff: {
      visible: canReadStaff,
      home: homeStaff,
      away: awayStaff
    },
    goals,
    cards,
    collectiveStats: {
      official: officialCollective,
      internal: internalCollective
    },
    individualStats,
    timeline,
    internalAnalysis
  };
}

function renderOriginBadge(originCode) {
  const meta = ORIGIN_META[originCode] || ORIGIN_META.official_reference;
  const cls = originCode === 'internal_analysis' ? 'is-internal' : 'is-official';
  return `<span class="mh-origin-badge ${cls}" data-origin="${escapeHtml(meta.code)}">${escapeHtml(meta.shortLabel)}</span>`;
}

function renderEntityTrigger(kind, id, label, {className = 'mh-entity-btn', target = null} = {}) {
  if (!cleanString(label)) return renderMissing();
  if (target) {
    return `<a class="${escapeHtml(className)}" href="${escapeHtml(profileHref(target))}">${escapeHtml(label)}</a>`;
  }
  return `<span>${escapeHtml(label)}</span>`;
}

function renderTeamStandingBox(team) {
  const st = team.standing;
  if (!st) {
    return `<div class="mh-standing-mini"><span class="mh-standing-label">Classificació</span>${renderMissing()}</div>`;
  }
  const posHtml = st.position !== null ? `<strong>${escapeHtml(String(st.position))}è</strong>` : renderMissing();
  const ptsHtml = st.points !== null ? `<span>${escapeHtml(String(st.points))} pts</span>` : renderMissing();
  const recordParts = [st.played !== null ? `${st.played} PJ` : null, st.goalDiff !== null ? `DG ${st.goalDiff > 0 ? '+' : ''}${st.goalDiff}` : null]
    .filter(Boolean)
    .map(escapeHtml)
    .join(' · ');

  return `<div class="mh-standing-mini">
    <div class="mh-standing-top"><span class="mh-standing-label">Classificació</span><span class="mh-standing-pos">${posHtml} · ${ptsHtml}</span></div>
    ${recordParts ? `<div class="mh-standing-sub">${recordParts}</div>` : ''}
    ${renderFormStrip(st.form, {label: 'Ratxa de ' + team.name})}
  </div>`;
}

function renderVenueSection(venueComparison, homeTeamName) {
  const {usualVenue, assignedVenue, isVenueChanged, alertTone, alertCode, alertTitle, alertDescription} = venueComparison;

  const renderVenueCard = (title, venue, badgeText, badgeTone) => {
    if (!venue) {
      return `<article class="mh-venue-card">
        <div class="mh-venue-card-head"><h4>${escapeHtml(title)}</h4><span class="su-pill is-muted">Pendent</span></div>
        <p class="mh-venue-name">${renderMissing('Pavelló no informat')}</p>
        <p class="mh-venue-addr">${renderMissing('Adreça no disponible')}</p>
      </article>`;
    }
    const addrText = [venue.address, venue.municipality].filter(Boolean).join(' · ');
    const verifiedBadge = venue.address
      ? venue.addressVerified
        ? '<span class="su-pill is-positive">Adreça verificada</span>'
        : '<span class="su-pill is-caution">Adreça pendent de verificar</span>'
      : '';
    const mapsLink = venue.mapsUrl
      ? `<a class="mh-ext-link" href="${escapeHtml(venue.mapsUrl)}" target="_blank" rel="noopener noreferrer">Obre ubicació al mapa</a>`
      : '';
    return `<article class="mh-venue-card${isVenueChanged && title.includes('assignat') ? ' is-highlighted' : ''}">
      <div class="mh-venue-card-head">
        <h4>${escapeHtml(title)}</h4>
        <span class="su-pill is-${escapeHtml(badgeTone)}">${escapeHtml(badgeText)}</span>
      </div>
      <p class="mh-venue-name"><strong>${escapeHtml(venue.name || MISSING_VALUE_LABEL)}</strong></p>
      <p class="mh-venue-addr">${addrText ? escapeHtml(addrText) : renderMissing('Adreça no informada')}</p>
      <div class="mh-venue-foot">${verifiedBadge}${mapsLink}</div>
    </article>`;
  };

  return `<section class="mh-panel mh-venue-panel" aria-labelledby="mhVenueHeading">
    <div class="mh-section-head">
      <div>
        <h3 id="mhVenueHeading">Pavelló habitual vs pavelló assignat</h3>
        <p class="mh-section-sub">Comparació directa entre la pista habitual de ${escapeHtml(homeTeamName)} i la pista assignada a aquest partit.</p>
      </div>
      ${renderOriginBadge('official_reference')}
    </div>
    <div class="mh-venue-alert is-${escapeHtml(alertTone)}" role="status" data-venue-alert="${escapeHtml(alertCode)}">
      <strong>${escapeHtml(alertTitle)}</strong>
      <p>${escapeHtml(alertDescription)}</p>
    </div>
    <div class="mh-venue-grid">
      ${renderVenueCard('Pavelló habitual del local', usualVenue, usualVenue?.statusLabel || 'Habitual', 'muted')}
      ${renderVenueCard('Pavelló assignat al partit', assignedVenue, assignedVenue?.statusLabel || (isVenueChanged ? 'Alternatiu' : 'Assignat'), isVenueChanged ? 'caution' : 'positive')}
    </div>
  </section>`;
}

function renderLineupColumn(team, players, staffList, staffVisible) {
  const playersHtml = players.length
    ? `<ul class="mh-lineup-list">${players.map(p => {
        const dorsalHtml = p.dorsal !== null
          ? `<span class="mh-dorsal">#${escapeHtml(String(p.dorsal))}</span>`
          : '<span class="mh-dorsal is-missing">—</span>';
        const starterBadge = p.isStarter === true
          ? '<span class="su-pill is-positive">Cinc inicial</span>'
          : '';
        const roleBadge = p.isGoalkeeper
          ? '<span class="su-pill is-caution">Porter/a</span>'
          : p.positionLabel
            ? `<span class="su-pill is-muted">${escapeHtml(p.positionLabel)}</span>`
            : '';
        const events = [];
        if (p.stats.goals !== null && p.stats.goals > 0) events.push(`${p.stats.goals} ${p.stats.goals === 1 ? 'gol' : 'gols'}`);
        if (p.stats.blueCards !== null && p.stats.blueCards > 0) events.push(`${p.stats.blueCards} blava`);
        if (p.stats.redCards !== null && p.stats.redCards > 0) events.push(`${p.stats.redCards} vermella`);
        const eventsHtml = events.length ? `<span class="mh-lineup-events">${escapeHtml(events.join(' · '))}</span>` : '';

        return `<li class="mh-lineup-item">
          <div class="mh-lineup-main">
            ${dorsalHtml}
            <div class="mh-lineup-copy">
              <div class="mh-lineup-name">${renderEntityTrigger('player', p.id, p.fullName, {target: p.target})}</div>
              <div class="mh-lineup-badges">${roleBadge}${starterBadge}${eventsHtml}</div>
            </div>
          </div>
        </li>`;
      }).join('')}</ul>`
    : `<p class="mh-empty-inline">${renderMissing('Sense alineació acreditada publicada')}</p>`;

  let staffHtml = '';
  if (!staffVisible) {
    staffHtml = '<p class="mh-scope-muted">Cos tècnic no inclòs en l’àmbit autoritzat actiu.</p>';
  } else if (staffList.length) {
    staffHtml = `<ul class="mh-staff-list">${staffList.map(member => `<li class="mh-staff-item">
      ${renderEntityTrigger('staff', member.id, member.name, {className: 'mh-entity-btn', target: member.target})}
      <span class="su-pill is-brand">${escapeHtml(member.roleLabel)}</span>
      ${member.season ? `<span class="mh-muted">${escapeHtml(member.season)}</span>` : ''}
    </li>`).join('')}</ul>`;
  } else {
    staffHtml = `<p class="mh-empty-inline">${renderMissing('Sense cos tècnic acreditat')}</p>`;
  }

  return `<article class="mh-lineup-col">
    <div class="mh-lineup-col-head">
      ${renderCrest(team.crest, team.name, 'mh-mini-crest')}
      <div>
        <h4>${renderEntityTrigger('team', team.id, team.name, {className: 'mh-heading-btn', target: team.target})}</h4>
        <p class="mh-muted">${players.length ? `${players.length} jugadors acreditats` : 'Alineació pendent d’acreditar'}</p>
      </div>
    </div>
    ${playersHtml}
    <div class="mh-staff-block">
      <h5>Cos tècnic</h5>
      ${staffHtml}
    </div>
  </article>`;
}

function renderScoringAndCards(goals, cards) {
  const goalsHtml = goals.length
    ? `<ul class="mh-inc-list">${goals.map(g => `<li class="mh-inc-item">
        <span class="mh-min-badge">${g.minute !== null ? `${escapeHtml(String(g.minute))}’` : '—'}</span>
        <div class="mh-inc-body">
          <div class="mh-inc-top">
            <strong>${renderEntityTrigger('player', g.playerId, g.playerName, {className: 'mh-entity-btn'})}</strong>
            ${g.dorsal !== null ? `<span class="mh-muted">#${escapeHtml(String(g.dorsal))}</span>` : ''}
            <span class="su-pill is-positive">${escapeHtml(g.goalType)}</span>
          </div>
          <p class="mh-inc-sub">${escapeHtml(g.teamName)} · ${escapeHtml(g.periodLabel)}${g.scoreAfter ? ` · Marcador ${escapeHtml(g.scoreAfter)}` : ''}</p>
        </div>
      </li>`).join('')}</ul>`
    : `<p class="mh-empty-inline">${renderMissing('Sense gols oficials acreditats')}</p>`;

  const cardsHtml = cards.length
    ? `<ul class="mh-inc-list">${cards.map(c => `<li class="mh-inc-item">
        <span class="mh-min-badge">${c.minute !== null ? `${escapeHtml(String(c.minute))}’` : '—'}</span>
        <div class="mh-inc-body">
          <div class="mh-inc-top">
            <strong>${renderEntityTrigger('player', c.playerId, c.playerName, {className: 'mh-entity-btn'})}</strong>
            <span class="su-pill is-${escapeHtml(c.cardTone)}">${escapeHtml(c.cardLabel)}</span>
          </div>
          <p class="mh-inc-sub">${escapeHtml(c.teamName)} · ${escapeHtml(c.periodLabel)}${c.reason ? ` · ${escapeHtml(c.reason)}` : ''}</p>
        </div>
      </li>`).join('')}</ul>`
    : `<p class="mh-empty-inline">${renderMissing('Sense targetes oficials acreditades')}</p>`;

  return `<div class="mh-two-col">
    <div class="mh-subcard">
      <div class="mh-subcard-head"><h4>Gols oficials</h4><span class="su-nav-count">${goals.length}</span></div>
      ${goalsHtml}
    </div>
    <div class="mh-subcard">
      <div class="mh-subcard-head"><h4>Targetes oficials</h4><span class="su-nav-count">${cards.length}</span></div>
      ${cardsHtml}
    </div>
  </div>`;
}

function renderIndividualStatsTable(players, canReadInternalAnalytics) {
  if (!players.length) {
    return `<p class="mh-empty-inline">${renderMissing('Sense estadístiques individuals acreditades')}</p>`;
  }

  const rowsHtml = players.map(p => `<tr>
    <td>${p.dorsal !== null ? `#${escapeHtml(String(p.dorsal))}` : renderMissing('—')}</td>
    <td>${renderEntityTrigger('player', p.id, p.fullName, {target: p.target})}</td>
    <td>${renderEntityTrigger('team', p.teamId, p.teamName, {className: 'mh-entity-btn is-subtle'})}</td>
    <td>${p.positionLabel ? escapeHtml(p.positionLabel) : renderMissing()}</td>
    <td>${formatNumericCell(p.stats.goals)}</td>
    <td>${formatNumericCell(p.stats.blueCards)}</td>
    <td>${formatNumericCell(p.stats.redCards)}</td>
    ${canReadInternalAnalytics ? `<td>${formatNumericCell(p.stats.minutes, {unit: '’'})}</td><td>${formatNumericCell(p.stats.assists)}</td><td>${formatNumericCell(p.stats.savesPct, {unit: '%'})}</td>` : ''}
  </tr>`).join('');

  return `<div class="mh-table-wrap">
    <table class="mh-table">
      <thead>
        <tr>
          <th scope="col">Dorsal</th>
          <th scope="col">Jugador/a</th>
          <th scope="col">Equip</th>
          <th scope="col">Posició</th>
          <th scope="col">Gols</th>
          <th scope="col">Blaves</th>
          <th scope="col">Vermelles</th>
          ${canReadInternalAnalytics ? '<th scope="col">Minuts (int.)</th><th scope="col">Assist. (int.)</th><th scope="col">% Aturades (int.)</th>' : ''}
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </div>`;
}

function renderTimelineSection(model, {timelineFilter = 'all', originFilter = 'all', periodFilter = 'all'}) {
  const activeType = String(timelineFilter || 'all').toLowerCase();
  const activeOrigin = model.canReadInternalAnalytics ? String(originFilter || 'all').toLowerCase() : 'official_reference';
  const activePeriod = String(periodFilter || 'all').toLowerCase();

  const filtered = model.timeline.filter(ev => {
    if (activeType !== 'all' && ev.eventGroup !== activeType) return false;
    if (activeOrigin !== 'all' && ev.origin !== activeOrigin) return false;
    if (activePeriod !== 'all' && ev.period !== activePeriod) return false;
    return true;
  });

  const typeButtons = [
    {value: 'all', label: 'Tots els fets'},
    {value: 'goal', label: 'Gols'},
    {value: 'card', label: 'Targetes'},
    {value: 'other', label: 'Altres'}
  ].map(btn => `<button type="button" class="mh-filter-btn${activeType === btn.value ? ' is-active' : ''}" aria-pressed="${activeType === btn.value ? 'true' : 'false'}" data-mh-timeline-filter="${escapeHtml(btn.value)}">${escapeHtml(btn.label)}</button>`).join('');

  const periodButtons = [
    {value: 'all', label: 'Tots els períodes'},
    ...TIMELINE_PERIODS.map(p => ({value: p.key, label: p.label}))
  ].map(btn => `<button type="button" class="mh-filter-btn${activePeriod === btn.value ? ' is-active' : ''}" aria-pressed="${activePeriod === btn.value ? 'true' : 'false'}" data-mh-period-filter="${escapeHtml(btn.value)}">${escapeHtml(btn.label)}</button>`).join('');

  const originButtons = model.canReadInternalAnalytics
    ? [
        {value: 'all', label: 'Tots els orígens'},
        {value: 'official_reference', label: 'Només oficial'},
        {value: 'internal_analysis', label: 'Només anàlisi interna'}
      ].map(btn => `<button type="button" class="mh-filter-btn${activeOrigin === btn.value ? ' is-active' : ''}" aria-pressed="${activeOrigin === btn.value ? 'true' : 'false'}" data-mh-origin-filter="${escapeHtml(btn.value)}">${escapeHtml(btn.label)}</button>`).join('')
    : '<span class="mh-scope-muted">Cronologia limitada a esdeveniments oficials segons l’àmbit actiu.</span>';

  let contentHtml = '';
  if (!filtered.length) {
    contentHtml = renderEmptyState({
      title: 'Cap esdeveniment coincideix amb els filtres',
      description: 'Restableix els filtres de període, tipus o origen per revisar la cronologia disponible del partit.',
      actionLabel: 'Mostra tota la cronologia',
      actionDataAttr: 'data-mh-reset-timeline'
    });
  } else {
    const blocks = [];
    for (const period of TIMELINE_PERIODS) {
      const periodEvents = filtered.filter(ev => ev.period === period.key);
      if (!periodEvents.length) continue;
      const rows = periodEvents.map(ev => `<li class="mh-tl-item is-${escapeHtml(ev.side)}" data-origin="${escapeHtml(ev.origin)}">
        <div class="mh-tl-time">${ev.minute !== null ? `${escapeHtml(String(ev.minute))}’` : '—'}</div>
        <div class="mh-tl-body">
          <div class="mh-tl-head">
            <strong>${escapeHtml(ev.title)}</strong>
            <span class="su-pill is-${escapeHtml(ev.tone)}">${escapeHtml(ev.eventLabel)}</span>
            ${renderOriginBadge(ev.origin)}
            ${ev.scoreAfter ? `<span class="mh-tl-score">${escapeHtml(ev.scoreAfter)}</span>` : ''}
          </div>
          <p class="mh-tl-meta">
            ${ev.teamName ? `<span>${escapeHtml(ev.teamName)}</span>` : '<span>Partit</span>'}
            ${ev.playerName ? ` · ${renderEntityTrigger('player', ev.playerId, ev.playerName, {className: 'mh-entity-btn'})}` : ''}
          </p>
          ${ev.detail ? `<p class="mh-tl-detail">${escapeHtml(ev.detail)}</p>` : ''}
        </div>
      </li>`).join('');

      blocks.push(`<section class="mh-tl-period" aria-label="${escapeHtml(period.label)}">
        <h4 class="mh-tl-period-title">${escapeHtml(period.label)} <span class="su-nav-count">${periodEvents.length}</span></h4>
        <ol class="mh-tl-list">${rows}</ol>
      </section>`);
    }
    contentHtml = `<div class="mh-tl-groups">${blocks.join('')}</div>`;
  }

  return `<section class="mh-panel mh-timeline-panel" aria-labelledby="mhTimelineHeading">
    <div class="mh-section-head">
      <div>
        <h3 id="mhTimelineHeading">Cronologia del partit</h3>
        <p class="mh-section-sub">Seqüència cronològica per períodes (1a part, 2a part i pròrroga) amb origen explícit a cada esdeveniment.</p>
      </div>
      <span class="su-pill is-brand">${filtered.length} ${filtered.length === 1 ? 'fet' : 'fets'}</span>
    </div>
    <div class="mh-tl-toolbar">
      <div class="mh-filter-row" role="group" aria-label="Filtra per període">${periodButtons}</div>
      <div class="mh-filter-row" role="group" aria-label="Filtra per tipus d’esdeveniment">${typeButtons}</div>
      <div class="mh-filter-row" role="group" aria-label="Filtra per origen">${originButtons}</div>
    </div>
    ${contentHtml}
  </section>`;
}

function renderInternalAnalysisLayer(model) {
  if (!model.canReadInternalAnalytics) {
    return `<section class="mh-panel mh-internal-hidden" aria-label="Anàlisi interna restringida">
      <p class="mh-scope-muted">Capa d’anàlisi interna del club oculta per a l’àmbit autoritzat actiu. Només es mostren dades oficials de lectura.</p>
    </section>`;
  }

  const analysis = model.internalAnalysis;
  const metrics = Array.isArray(model.collectiveStats.internal) ? model.collectiveStats.internal : [];
  const hasContent = Boolean(analysis || metrics.length);

  if (!hasContent) {
    return `<section class="mh-layer mh-layer-internal" data-origin="internal_analysis" aria-labelledby="mhInternalHeading">
      <div class="mh-layer-banner is-internal">
        <div>
          <h3 id="mhInternalHeading">Anàlisi interna del club</h3>
          <p>Dades operatives internes del cos tècnic · Mai substitueixen ni modifiquen l’acta oficial.</p>
        </div>
        ${renderOriginBadge('internal_analysis')}
      </div>
      <p class="mh-empty-inline">${renderMissing('Sense anàlisi interna registrada per a aquest partit')}</p>
    </section>`;
  }

  const kpisHtml = analysis?.kpis?.length
    ? `<div class="mh-kpi-grid">${analysis.kpis.map(k => renderKpiTile(k)).join('')}</div>`
    : '';

  const barsHtml = metrics.length
    ? `<div class="mh-bars-stack">${metrics.map(m => renderComparisonBars({
        label: m.label,
        homeValue: m.homeValue,
        awayValue: m.awayValue,
        homeLabel: model.homeTeam.name,
        awayLabel: model.awayTeam.name,
        unit: m.unit
      })).join('')}</div>`
    : '';

  const keysHtml = analysis?.tacticalKeys?.length
    ? `<div class="mh-subcard">
        <h4>Claus tàctiques observades</h4>
        <ul class="mh-keys-list">${analysis.tacticalKeys.map(key => `<li>${escapeHtml(key)}</li>`).join('')}</ul>
      </div>`
    : '';

  const notesHtml = analysis?.coachNotes || analysis?.summary
    ? `<div class="mh-subcard">
        <h4>Valoració del cos tècnic</h4>
        ${analysis.summary ? `<p class="mh-internal-summary"><strong>${escapeHtml(analysis.summary)}</strong></p>` : ''}
        ${analysis.coachNotes ? `<p class="mh-internal-notes">${escapeHtml(analysis.coachNotes)}</p>` : ''}
        ${analysis.updatedAt || analysis.updatedByRole
          ? `<p class="mh-muted">Actualitzat: ${escapeHtml([analysis.updatedByRole, analysis.updatedAt].filter(Boolean).join(' · '))}</p>`
          : ''}
      </div>`
    : '';

  return `<section class="mh-layer mh-layer-internal" data-origin="internal_analysis" aria-labelledby="mhInternalHeading">
    <div class="mh-layer-banner is-internal">
      <div>
        <h3 id="mhInternalHeading">Anàlisi interna del club</h3>
        <p>Capa operativa pròpia del club · Separada de l’acta oficial (només lectura).</p>
      </div>
      ${renderOriginBadge('internal_analysis')}
    </div>
    ${kpisHtml}
    ${barsHtml ? `<div class="mh-subcard"><h4>Indicadors col·lectius interns</h4>${barsHtml}</div>` : ''}
    ${keysHtml || notesHtml ? `<div class="mh-two-col">${keysHtml}${notesHtml}</div>` : ''}
  </section>`;
}

/**
 * Renders the complete professional Match Hub view.
 */
export function renderMatchHubView(model, {
  timelineFilter = 'all',
  sideFilter = 'all',
  originFilter = 'all',
  periodFilter = 'all'
} = {}) {
  if (!model || model.authorized === false) {
    return `<div class="mh-view" data-authorized="false">
      ${renderEmptyState({
        title: 'Accés restringit al partit',
        description: model?.denialReason || 'Aquest partit no està disponible per a l’àmbit autoritzat actiu.'
      })}
    </div>`;
  }

  const {match, competition, homeTeam, awayTeam, venueComparison, lineups, staff, goals, cards, collectiveStats, individualStats} = model;
  const activeSide = ['home', 'away'].includes(String(sideFilter).toLowerCase()) ? String(sideFilter).toLowerCase() : 'all';

  const scoreHtml = match.hasOfficialScore
    ? `<div class="mh-score-box">
        <strong class="mh-score-value">${escapeHtml(String(match.homeScore))} <span aria-hidden="true">–</span> ${escapeHtml(String(match.awayScore))}</strong>
        <span class="mh-score-caption">Marcador oficial publicat${match.wentToOvertime ? ' · Pròrroga' : ''}</span>
        ${match.regulationScoreLabel ? `<span class="mh-muted">Temps reglamentari: ${escapeHtml(match.regulationScoreLabel)}</span>` : ''}
      </div>`
    : `<div class="mh-score-box is-pending">
        <strong class="mh-score-vs">vs</strong>
        <span class="mh-score-caption">Sense resultat oficial publicat</span>
      </div>`;

  const compMeta = [competition.federation, competition.category, competition.groupName, competition.season]
    .filter(Boolean)
    .map(escapeHtml)
    .join(' · ');

  const dateLine = [match.round, match.dateLabel, match.timeLabel].filter(Boolean).map(escapeHtml).join(' · ');

  const officialKpis = [
    renderKpiTile({
      label: 'Gols oficials',
      value: match.hasOfficialScore ? match.homeScore + match.awayScore : (goals.length ? goals.length : null),
      subtitle: match.hasOfficialScore ? `${homeTeam.shortName || homeTeam.name} ${match.homeScore} – ${match.awayScore} ${awayTeam.shortName || awayTeam.name}` : 'Resultat pendent'
    }),
    renderKpiTile({
      label: 'Targetes oficials',
      value: cards.length || (match.status === 'played' ? 0 : null),
      subtitle: cards.length ? `${cards.filter(c => c.cardType === 'blue').length} blaves · ${cards.filter(c => c.cardType === 'red').length} vermelles` : 'Sense incidències disciplinàries'
    }),
    renderKpiTile({
      label: 'Alineacions acreditades',
      value: (lineups.home.length + lineups.away.length) || null,
      subtitle: `${lineups.home.length} local · ${lineups.away.length} visitant`
    }),
    renderKpiTile({
      label: 'Pavelló del partit',
      value: venueComparison.assignedVenue?.name || null,
      subtitle: venueComparison.isVenueChanged ? 'Canvi / pista alternativa' : 'Pista habitual del local',
      tone: venueComparison.isVenueChanged ? 'caution' : 'default'
    })
  ].join('');

  const officialBarsHtml = collectiveStats.official.length
    ? `<div class="mh-bars-stack">${collectiveStats.official.map(m => renderComparisonBars({
        label: m.label,
        homeValue: m.homeValue,
        awayValue: m.awayValue,
        homeLabel: homeTeam.name,
        awayLabel: awayTeam.name,
        unit: m.unit
      })).join('')}</div>`
    : `<p class="mh-empty-inline">${renderMissing('Sense estadístiques col·lectives oficials detallades')}</p>`;

  const sideButtons = [
    {value: 'all', label: 'Tots dos equips'},
    {value: 'home', label: `Local · ${homeTeam.shortName || homeTeam.name}`},
    {value: 'away', label: `Visitant · ${awayTeam.shortName || awayTeam.name}`}
  ].map(btn => `<button type="button" class="mh-filter-btn${activeSide === btn.value ? ' is-active' : ''}" aria-pressed="${activeSide === btn.value ? 'true' : 'false'}" data-mh-side="${escapeHtml(btn.value)}">${escapeHtml(btn.label)}</button>`).join('');

  const showHome = activeSide === 'all' || activeSide === 'home';
  const showAway = activeSide === 'all' || activeSide === 'away';
  const lineupsGridHtml = `<div class="mh-lineups-grid${activeSide !== 'all' ? ' is-single' : ''}">
    ${showHome ? renderLineupColumn(homeTeam, lineups.home, staff.home, staff.visible) : ''}
    ${showAway ? renderLineupColumn(awayTeam, lineups.away, staff.away, staff.visible) : ''}
  </div>`;

  const quickJumpLinks = [
    competition.id
      ? renderEntityTrigger('competition', competition.id, `Competició: ${competition.name}`, {className: 'mh-jump-btn'})
      : '',
    homeTeam.id
      ? renderEntityTrigger('team', homeTeam.id, `Equip local: ${homeTeam.name}`, {className: 'mh-jump-btn', target: homeTeam.target})
      : '',
    awayTeam.id
      ? renderEntityTrigger('team', awayTeam.id, `Equip visitant: ${awayTeam.name}`, {className: 'mh-jump-btn', target: awayTeam.target})
      : '',
    match.officialSourceUrl
      ? `<a class="mh-jump-link" href="${escapeHtml(match.officialSourceUrl)}" target="_blank" rel="noopener noreferrer">Font federativa oficial</a>`
      : ''
  ].filter(Boolean).join('');

  return `<div class="mh-view" data-authorized="true" data-match-id="${escapeHtml(match.id || '')}">
    <section class="mh-hero" aria-labelledby="mhMatchHeading">
      <div class="mh-hero-top">
        <div class="mh-hero-comp">
          ${renderEntityTrigger('competition', competition.id, competition.name, {className: 'mh-comp-btn'})}
          ${compMeta ? `<span class="mh-muted">${compMeta}</span>` : ''}
        </div>
        <div class="mh-hero-badges">
          <span class="su-status-badge is-${escapeHtml(match.statusTone)}" data-status="${escapeHtml(match.status)}">${escapeHtml(match.statusLabel)}</span>
          ${renderOriginBadge('official_reference')}
        </div>
      </div>

      <p class="mh-hero-date">${dateLine || renderMissing('Data i jornada pendents')}</p>

      <div class="mh-scoreboard">
        <div class="mh-side-card is-home">
          <div class="mh-side-head">
            ${renderCrest(homeTeam.crest, homeTeam.name, 'mh-team-crest')}
            <div class="mh-side-title">
              <span class="mh-side-tag">Local</span>
              <h2 id="mhMatchHeading">${renderEntityTrigger('team', homeTeam.id, homeTeam.name, {className: 'mh-team-btn', target: homeTeam.target})}</h2>
            </div>
          </div>
          ${renderTeamStandingBox(homeTeam)}
        </div>

        ${scoreHtml}

        <div class="mh-side-card is-away">
          <div class="mh-side-head">
            ${renderCrest(awayTeam.crest, awayTeam.name, 'mh-team-crest')}
            <div class="mh-side-title">
              <span class="mh-side-tag">Visitant</span>
              <p class="mh-away-heading">${renderEntityTrigger('team', awayTeam.id, awayTeam.name, {className: 'mh-team-btn', target: awayTeam.target})}</p>
            </div>
          </div>
          ${renderTeamStandingBox(awayTeam)}
        </div>
      </div>

      ${quickJumpLinks ? `<nav class="mh-quick-jumps" aria-label="Navegació directa del partit">${quickJumpLinks}</nav>` : ''}
    </section>

    ${renderVenueSection(venueComparison, homeTeam.name)}

    <section class="mh-layer mh-layer-official" data-origin="official_reference" aria-labelledby="mhOfficialHeading">
      <div class="mh-layer-banner is-official">
        <div>
          <h3 id="mhOfficialHeading">Acta oficial (només lectura)</h3>
          <p>Dades federatives acreditades${match.officialVerifiedAt ? ` · Verificació: ${escapeHtml(match.officialVerifiedAt)}` : ''} · Obrir o consultar aquesta fitxa mai modifica convocatòries ni estadístiques.</p>
        </div>
        ${renderOriginBadge('official_reference')}
      </div>

      <div class="mh-kpi-grid">${officialKpis}</div>

      ${renderScoringAndCards(goals, cards)}

      <div class="mh-subcard">
        <div class="mh-section-head">
          <div>
            <h4>Alineacions acreditades i cos tècnic</h4>
            <p class="mh-section-sub">Només es mostren jugadors i tècnics verificats. Clica qualsevol nom per obrir la seva fitxa.</p>
          </div>
          <div class="mh-filter-row" role="group" aria-label="Filtra alineacions per equip">${sideButtons}</div>
        </div>
        ${lineupsGridHtml}
      </div>

      <div class="mh-subcard">
        <h4>Estadístiques col·lectives oficials</h4>
        ${officialBarsHtml}
      </div>

      <div class="mh-subcard">
        <h4>Estadístiques individuals disponibles</h4>
        ${renderIndividualStatsTable(individualStats, model.canReadInternalAnalytics)}
      </div>
    </section>

    ${renderTimelineSection(model, {timelineFilter, originFilter, periodFilter})}

    ${renderInternalAnalysisLayer(model)}
  </div>`;
}
