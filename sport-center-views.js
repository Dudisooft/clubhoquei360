import {
  MISSING_VALUE_LABEL,
  escapeHtml,
  safeAssetUrl,
  safeHref,
  renderFormStrip,
  renderKpiTile,
  renderStatBar,
  renderComparisonBars,
  renderEmptyState
} from './sport-ui-kit.js';
import {profileShirt} from './profile-links.js';

const STATUS_BADGE_META = Object.freeze({
  upcoming: {label: 'Programat', tone: 'brand'},
  played: {label: 'Disputat', tone: 'positive'},
  pending: {label: 'Pendent', tone: 'caution'},
  rescheduled: {label: 'Reprogramat', tone: 'caution'},
  postponed: {label: 'Ajornat', tone: 'caution'},
  cancelled: {label: 'Cancel·lat', tone: 'muted'}
});

const OUTCOME_BADGE = Object.freeze({
  W: {label: 'Victòria', tone: 'positive'},
  D: {label: 'Empat', tone: 'caution'},
  L: {label: 'Derrota', tone: 'muted'}
});

function isPresent(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'number') return Number.isFinite(value);
  return String(value).trim() !== '';
}

function isFiniteNum(value) {
  return value !== null && value !== undefined && value !== '' && typeof value !== 'boolean' && Number.isFinite(Number(value));
}

function initialsOf(name) {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'CH';
  return parts.slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

function renderMissing(label = MISSING_VALUE_LABEL) {
  return `<span class="su-missing">${escapeHtml(label)}</span>`;
}

function renderNumberCell(value, {unit = '', signed = false} = {}) {
  if (!isFiniteNum(value)) return renderMissing();
  const num = Number(value);
  const formatted = Number.isInteger(num) ? String(num) : String(Math.round(num * 10) / 10);
  const prefix = signed && num > 0 ? '+' : '';
  return `<span class="sc-num">${escapeHtml(prefix + formatted + unit)}</span>`;
}

function renderCrest(crest, name, className = 'sc-hero-crest') {
  const safeSrc = safeAssetUrl(crest);
  if (safeSrc) {
    return `<img class="${escapeHtml(className)}" src="${escapeHtml(safeSrc)}" alt="Escut de ${escapeHtml(name || 'club')}" loading="lazy">`;
  }
  return `<span class="${escapeHtml(className)} sc-crest-fallback" aria-hidden="true">${escapeHtml(initialsOf(name))}</span>`;
}

function renderStatusBadge(status) {
  const key = String(status ?? 'pending').trim().toLowerCase();
  const meta = STATUS_BADGE_META[key] || {label: 'Pendent', tone: 'muted'};
  return `<span class="su-status-badge is-${escapeHtml(meta.tone)}" data-status="${escapeHtml(key)}">${escapeHtml(meta.label)}</span>`;
}

function renderEntityTrigger(kind, id, label, {className = 'sc-link-btn', ariaLabel = '', dorsal = null, kit = 'first'} = {}) {
  if (!isPresent(label)) return renderMissing();
  const isPlayer=kind==='player';
  const contents=(isPlayer?profileShirt(dorsal,kit):'')+'<span>'+escapeHtml(String(label))+'</span>';
  if (isPresent(id)) {
    const aria = ariaLabel ? ` aria-label="${escapeHtml(ariaLabel)}"` : '';
    return `<button type="button" class="${escapeHtml(className)}${isPlayer?' profile-link':''}" data-sc-open="${escapeHtml(kind)}" data-sc-id="${escapeHtml(String(id))}"${aria}>${contents}</button>`;
  }
  return `<span${isPlayer?' class="profile-link"':''}>${contents}</span>`;
}

function renderAccreditedMatchCell(match) {
  if (!match || !isPresent(match.label)) {
    return renderMissing('Sense partit acreditat');
  }
  const dateSuffix = isPresent(match.dateLabel)
    ? ` <span class="su-muted">· ${escapeHtml(match.dateLabel)}</span>`
    : '';
  if (match.unequivocal === true) {
    const href = safeHref(match.href);
    if (href) {
      return `<a class="sc-inline-link" href="${escapeHtml(href)}">${escapeHtml(match.label)}</a>${dateSuffix}`;
    }
    if (isPresent(match.matchId)) {
      return `${renderEntityTrigger('match', match.matchId, match.label, {className: 'sc-inline-btn'})}${dateSuffix}`;
    }
  }
  return `<span class="su-muted">${escapeHtml(match.label)} (sense vincle inequívoc)</span>${dateSuffix}`;
}

function renderFixtureRow(fixture, {showCompetition = false} = {}) {
  const hasScore = isFiniteNum(fixture.homeScore) && isFiniteNum(fixture.awayScore);
  const scoreHtml = hasScore
    ? `<strong class="sc-score-pill">${escapeHtml(String(fixture.homeScore))} – ${escapeHtml(String(fixture.awayScore))}</strong>`
    : '<span class="sc-vs-pill">vs</span>';

  const homeHtml = renderEntityTrigger('team', fixture.homeTeamId, fixture.homeTeam, {
    className: `sc-inline-btn sc-team-link${fixture.side === 'home' ? ' is-focus' : ''}`
  });
  const awayHtml = renderEntityTrigger('team', fixture.awayTeamId, fixture.awayTeam, {
    className: `sc-inline-btn sc-team-link${fixture.side === 'away' ? ' is-focus' : ''}`
  });

  const roundHtml = isPresent(fixture.round) ? `<span class="sc-fixture-round">${escapeHtml(fixture.round)}</span>` : '';
  const dateHtml = isPresent(fixture.dateLabel)
    ? `<span class="sc-fixture-date">${escapeHtml(fixture.dateLabel)}</span>`
    : renderMissing('Data pendent');
  const venueHtml = isPresent(fixture.venue)
    ? `<span class="sc-fixture-venue">${escapeHtml(fixture.venue)}</span>`
    : '<span class="su-muted">Pavelló no indicat</span>';
  const compHtml = showCompetition && isPresent(fixture.competitionName)
    ? `<span class="su-pill is-muted">${escapeHtml(fixture.competitionName)}</span>`
    : '';

  const openHtml = isPresent(fixture.id)
    ? `<button type="button" class="sc-action-btn" data-sc-open="match" data-sc-id="${escapeHtml(String(fixture.id))}">Obre partit</button>`
    : '';

  return `<li class="sc-fixture-item${fixture.isClubMatch ? ' is-club' : ''}" data-status="${escapeHtml(fixture.status)}">
    <div class="sc-fixture-meta">
      <div class="sc-fixture-meta-left">${roundHtml}${dateHtml}${compHtml}</div>
      ${renderStatusBadge(fixture.status)}
    </div>
    <div class="sc-fixture-pairing">
      <span class="sc-side is-home">${homeHtml}</span>
      ${scoreHtml}
      <span class="sc-side is-away">${awayHtml}</span>
    </div>
    <div class="sc-fixture-foot">
      ${venueHtml}
      ${openHtml}
    </div>
  </li>`;
}

function normalizeSearch(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * 1. Team Profile View (Fitxa d'equip)
 * Interconnected hub: identity, competitions, collective KPIs & stats, clickable roster,
 * clickable staff, standings snapshot, results & upcoming calendar.
 */
export function renderTeamProfileView(model = {}) {
  const club = model.club || {};
  const team = model.team || {name: 'Equip sense nom'};
  const competitions = Array.isArray(model.competitions) ? model.competitions : [];
  const roster = Array.isArray(model.roster) ? model.roster : [];
  const activeStaff = Array.isArray(model.staff?.active) ? model.staff.active : [];
  const historicalStaff = Array.isArray(model.staff?.historical) ? model.staff.historical : [];
  const standings = Array.isArray(model.standings) ? model.standings : [];
  const results = Array.isArray(model.results) ? model.results : [];
  const upcoming = Array.isArray(model.upcoming) ? model.upcoming : [];
  const stats = model.teamStats || {};
  const form = Array.isArray(model.form) ? model.form : [];

  const compChips = competitions.length
    ? competitions.map(c => {
        const label = c.groupName ? `${c.name} · ${c.groupName}` : c.name;
        return isPresent(c.id)
          ? `<button type="button" class="sc-chip-btn" data-sc-open="competition" data-sc-id="${escapeHtml(c.id)}">${escapeHtml(label)}</button>`
          : `<span class="su-pill is-brand">${escapeHtml(label)}</span>`;
      }).join('')
    : renderMissing('Sense competició assignada');

  const kpisHtml = `<div class="su-kpi-grid" aria-label="Indicadors col·lectius de l'equip">
    ${renderKpiTile({
      label: 'Classificació',
      value: isFiniteNum(stats.position) ? `${stats.position}è` : null,
      delta: isFiniteNum(stats.points) ? `${stats.points} pts` : null,
      subtitle: isFiniteNum(stats.played) ? `${stats.played} partits jugats` : 'Sense jornada disputada',
      tone: 'brand'
    })}
    ${renderKpiTile({
      label: 'Balanç (G-E-P)',
      value: isFiniteNum(stats.won) && isFiniteNum(stats.drawn) && isFiniteNum(stats.lost)
        ? `${stats.won}-${stats.drawn}-${stats.lost}`
        : null,
      delta: isFiniteNum(stats.winRatePct) ? `${stats.winRatePct}%` : null,
      subtitle: 'Percentatge de victòries',
      tone: 'positive'
    })}
    ${renderKpiTile({
      label: 'Gols (GF / GC)',
      value: isFiniteNum(stats.goalsFor) && isFiniteNum(stats.goalsAgainst)
        ? `${stats.goalsFor} / ${stats.goalsAgainst}`
        : null,
      delta: isFiniteNum(stats.goalDiff) ? `${stats.goalDiff > 0 ? '+' : ''}${stats.goalDiff}` : null,
      subtitle: 'Diferència de gols',
      tone: 'default'
    })}
    ${renderKpiTile({
      label: 'Plantilla',
      value: isFiniteNum(stats.rosterCount) ? String(stats.rosterCount) : null,
      delta: isFiniteNum(stats.accreditedPlayersCount) ? `${stats.accreditedPlayersCount} acreditats` : null,
      subtitle: `${activeStaff.length} membres de cos tècnic actius`,
      tone: 'caution'
    })}
  </div>`;

  const collectiveBarsHtml = `<div class="su-stat-stack">
    ${renderStatBar({
      label: 'Percentatge de victòries',
      value: stats.winRatePct,
      max: 100,
      unit: '%',
      tone: 'positive'
    })}
    ${renderStatBar({
      label: 'Control i possessió estimada',
      value: stats.possessionPct,
      max: 100,
      unit: '%',
      tone: 'brand'
    })}
    ${renderStatBar({
      label: 'Efectivitat en bola aturada',
      value: stats.penaltyConversionPct,
      max: 100,
      unit: '%',
      tone: 'brand'
    })}
    ${renderStatBar({
      label: 'Mitjana de faltes d’equip per partit',
      value: stats.avgFouls,
      max: 15,
      tone: 'caution'
    })}
  </div>`;

  const rosterHtml = roster.length
    ? `<div class="sc-table-wrap">
        <table class="sc-table" aria-label="Plantilla de ${escapeHtml(team.name)}">
          <thead>
            <tr>
              <th scope="col">Jugador/a</th>
              <th scope="col">Posició</th>
              <th scope="col">PJ</th>
              <th scope="col">Gols</th>
              <th scope="col">Blaves</th>
              <th scope="col">Partit acreditat</th>
            </tr>
          </thead>
          <tbody>
            ${roster.map(p => `<tr>
              <td>
                <div class="sc-cell-primary">
                  ${renderEntityTrigger('player', p.id, p.fullName, {className: 'sc-inline-btn',dorsal:p.dorsal,kit:p.position==='goalkeeper'?'goalkeeper':'first'})}
                  ${p.otherTeams.length ? `<span class="sc-cell-sub">Multi-equip: ${escapeHtml(p.otherTeams.join(', '))}</span>` : ''}
                </div>
              </td>
              <td>${p.positionLabel ? `<span class="su-pill is-${p.isGoalkeeper ? 'caution' : 'brand'}">${escapeHtml(p.positionLabel)}</span>` : renderMissing()}</td>
              <td>${renderNumberCell(p.appearances)}</td>
              <td>${renderNumberCell(p.goals)}</td>
              <td>${renderNumberCell(p.blueCards)}</td>
              <td>${renderAccreditedMatchCell(p.accreditedMatch)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`
    : renderEmptyState({
        title: 'Sense plantilla registrada',
        description: 'Aquest equip encara no disposa de jugadors observats o vinculats en aquesta temporada.'
      });

  const staffRows = [...activeStaff, ...historicalStaff];
  const staffHtml = staffRows.length
    ? `<ul class="sc-staff-list">
        ${staffRows.map(member => `<li class="sc-staff-item${member.isActive ? ' is-active' : ' is-historical'}">
          <div class="sc-staff-main">
            ${renderEntityTrigger('staff', member.id, member.name, {className: 'sc-inline-btn'})}
            <span class="su-pill is-${member.isActive ? 'brand' : 'muted'}">${escapeHtml(member.roleLabel)}</span>
          </div>
          <div class="sc-staff-meta">
            <span>${member.isActive ? 'Responsabilitat activa' : 'Històric'}</span>
            ${isPresent(member.season) ? `<span>· ${escapeHtml(member.season)}</span>` : ''}
            ${isPresent(member.assignedAtLabel) ? `<span>· Alta ${escapeHtml(member.assignedAtLabel)}</span>` : ''}
            ${isPresent(member.endedAtLabel) ? `<span>· Fi ${escapeHtml(member.endedAtLabel)}</span>` : ''}
          </div>
        </li>`).join('')}
      </ul>`
    : renderEmptyState({
        title: 'Sense cos tècnic assignat',
        description: 'No consten entrenadors, delegats o coordinadors esportius assignats a aquest equip.'
      });

  const primaryCompId = competitions[0]?.id || null;
  const standingsHtml = standings.length
    ? `<div class="sc-table-wrap">
        <table class="sc-table sc-table-compact" aria-label="Classificació de la competició">
          <thead>
            <tr>
              <th scope="col">Pos</th>
              <th scope="col">Equip</th>
              <th scope="col">PJ</th>
              <th scope="col">DG</th>
              <th scope="col">PTS</th>
            </tr>
          </thead>
          <tbody>
            ${standings.map(row => `<tr class="${row.isCurrentTeam ? 'is-highlight' : ''}">
              <td>${renderNumberCell(row.position)}</td>
              <td>${renderEntityTrigger('team', row.teamId, row.teamName, {className: 'sc-inline-btn'})}</td>
              <td>${renderNumberCell(row.played)}</td>
              <td>${renderNumberCell(row.goalDiff, {signed: true})}</td>
              <td><strong>${renderNumberCell(row.points)}</strong></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>
      ${primaryCompId ? `<div class="sc-panel-foot"><button type="button" class="sc-action-btn" data-sc-open="competition" data-sc-id="${escapeHtml(primaryCompId)}">Obre classificació completa</button></div>` : ''}`
    : renderEmptyState({
        title: 'Classificació no disponible',
        description: 'Encara no s’han publicat dades de classificació per a la competició d’aquest equip.'
      });

  const upcomingHtml = upcoming.length
    ? `<ul class="sc-fixture-list">${upcoming.map(f => renderFixtureRow(f)).join('')}</ul>`
    : renderEmptyState({
        title: 'Sense pròxims partits',
        description: 'No hi ha partits programats pendents per a aquest equip.'
      });

  const resultsHtml = results.length
    ? `<ul class="sc-fixture-list">${results.map(f => renderFixtureRow(f)).join('')}</ul>`
    : renderEmptyState({
        title: 'Sense resultats disputats',
        description: 'Quan es disputin els partits apareixeran els marcadors i l’accés directe al detall.'
      });

  return `<article class="sc-view sc-team-view" aria-label="Fitxa d'equip ${escapeHtml(team.name)}">
    <header class="sc-hero">
      <div class="sc-hero-identity">
        ${renderCrest(team.crest || club.crest, team.name)}
        <div class="sc-hero-copy">
          <div class="sc-hero-tags">
            ${isPresent(team.category) ? `<span class="su-pill is-brand">${escapeHtml(team.category)}</span>` : ''}
            ${isPresent(team.season) ? `<span class="su-pill is-muted">${escapeHtml(team.season)}</span>` : ''}
            ${isPresent(club.name) ? `<span class="sc-club-label">${escapeHtml(club.name)}</span>` : ''}
          </div>
          <h2 class="sc-hero-title">${escapeHtml(team.name)}</h2>
          <div class="sc-chip-row">${compChips}</div>
        </div>
      </div>
      <div class="sc-hero-side">
        <span class="sc-side-label">Evolució recent</span>
        ${renderFormStrip(form, {label: 'Ratxa de ' + team.name})}
      </div>
    </header>

    ${kpisHtml}

    <div class="sc-layout-two">
      <section class="sc-panel" aria-label="Plantilla de l'equip">
        <div class="sc-panel-head">
          <h3>Plantilla esportiva</h3>
          <span class="su-nav-count">${roster.length}</span>
        </div>
        ${rosterHtml}
      </section>

      <div class="sc-stack">
        ${model.staff===null?'':`<section class="sc-panel" aria-label="Cos tècnic de l'equip">
          <div class="sc-panel-head">
            <h3>Cos tècnic</h3>
            <span class="su-nav-count">${activeStaff.length}</span>
          </div>
          ${staffHtml}
        </section>`}

        <section class="sc-panel" aria-label="Estadístiques col·lectives">
          <div class="sc-panel-head">
            <h3>Estadístiques col·lectives</h3>
          </div>
          ${collectiveBarsHtml}
        </section>

        <section class="sc-panel" aria-label="Resum de classificació">
          <div class="sc-panel-head">
            <h3>Classificació</h3>
          </div>
          ${standingsHtml}
        </section>
      </div>
    </div>

    <div class="sc-layout-equal">
      <section class="sc-panel" aria-label="Pròxims partits">
        <div class="sc-panel-head">
          <h3>Calendari · Pròxims partits</h3>
          <span class="su-nav-count">${upcoming.length}</span>
        </div>
        ${upcomingHtml}
      </section>

      <section class="sc-panel" aria-label="Resultats recents">
        <div class="sc-panel-head">
          <h3>Resultats disputats</h3>
          <span class="su-nav-count">${results.length}</span>
        </div>
        ${resultsHtml}
      </section>
    </div>
  </article>`;
}

/**
 * 2. Player Profile View (Fitxa de jugador)
 * Interconnected view: identity, dorsal/position, multi-team affiliations, competitions,
 * statistical evolution, peer comparison, match history with strict unequivocal accredited links.
 */
export function renderPlayerProfileView(model = {}) {
  const club = model.club || {};
  const player = model.player || {fullName: 'Jugador/a sense nom'};
  const affiliations = Array.isArray(model.affiliations) ? model.affiliations : [];
  const competitions = Array.isArray(model.competitions) ? model.competitions : [];
  const fixtures = Array.isArray(model.fixtures) ? model.fixtures : [];
  const statsSeries = Array.isArray(model.statsSeries) ? model.statsSeries : [];
  const peerComparison = Array.isArray(model.peerComparison) ? model.peerComparison : [];
  const stats = model.summaryStats || {};

  const dorsalHtml = isFiniteNum(player.dorsal)
    ? `<span class="sc-hero-dorsal" aria-label="Dorsal ${escapeHtml(String(player.dorsal))}">#${escapeHtml(String(player.dorsal))}</span>`
    : '<span class="sc-hero-dorsal is-missing" aria-label="Sense dorsal observat">—</span>';

  const primaryTeamHtml = player.primaryTeam?.name
    ? renderEntityTrigger('team', player.primaryTeam.id, player.primaryTeam.name, {className: 'sc-inline-btn'})
    : renderMissing('Sense equip principal');

  const compChips = competitions.length
    ? competitions.map(c =>
        isPresent(c.id)
          ? `<button type="button" class="sc-chip-btn" data-sc-open="competition" data-sc-id="${escapeHtml(c.id)}">${escapeHtml(c.name)}</button>`
          : `<span class="su-pill is-brand">${escapeHtml(c.name)}</span>`
      ).join('')
    : renderMissing('Sense competicions observades');

  const fourthMetric = player.isGoalkeeper
    ? {label: 'Aturades %', value: isFiniteNum(stats.savesPct) ? `${stats.savesPct}%` : null, subtitle: 'Efectivitat sota pals', tone: 'positive'}
    : {label: 'Assistències', value: isFiniteNum(stats.assists) ? String(stats.assists) : null, subtitle: 'Passades de gol observades', tone: 'positive'};

  const kpisHtml = `<div class="su-kpi-grid" aria-label="Indicadors esportius del jugador">
    ${renderKpiTile({
      label: 'Partits observats',
      value: isFiniteNum(stats.appearances) ? String(stats.appearances) : null,
      delta: isFiniteNum(stats.affiliationsCount) ? `${stats.affiliationsCount} ${stats.affiliationsCount === 1 ? 'equip' : 'equips'}` : null,
      subtitle: 'En partits acreditats',
      tone: 'brand'
    })}
    ${renderKpiTile({
      label: 'Gols',
      value: isFiniteNum(stats.goals) ? String(stats.goals) : null,
      subtitle: 'Gols oficials/observats',
      tone: 'default'
    })}
    ${renderKpiTile(fourthMetric)}
    ${renderKpiTile({
      label: 'Minuts · Blaves',
      value: isFiniteNum(stats.minutes) ? `${stats.minutes} min` : null,
      delta: isFiniteNum(stats.blueCards) ? `${stats.blueCards} blaves` : null,
      subtitle: 'Temps de joc observat',
      tone: 'caution'
    })}
  </div>`;

  const affiliationsHtml = affiliations.length
    ? `<div class="sc-table-wrap">
        <table class="sc-table" aria-label="Afiliacions esportives de ${escapeHtml(player.fullName)}">
          <thead>
            <tr>
              <th scope="col">Equip</th>
              <th scope="col">Categoria</th>
              <th scope="col">Competició</th>
              <th scope="col">Vincle</th>
              <th scope="col">Partit acreditat</th>
            </tr>
          </thead>
          <tbody>
            ${affiliations.map(aff => `<tr>
              <td>${renderEntityTrigger('team', aff.teamId, aff.teamName, {className: 'sc-inline-btn'})}</td>
              <td>${isPresent(aff.category) ? `<span class="su-pill is-muted">${escapeHtml(aff.category)}</span>` : renderMissing()}</td>
              <td>${isPresent(aff.competitionName) ? renderEntityTrigger('competition', aff.competitionId, aff.competitionName, {className: 'sc-inline-btn'}) : renderMissing()}</td>
              <td><span class="su-pill is-${aff.isPrimary ? 'brand' : 'muted'}">${aff.isPrimary === true ? 'Equip principal' : aff.isPrimary === false ? 'Multi-equip / Reforç' : 'Afiliació documentada'}</span></td>
              <td>${renderAccreditedMatchCell(aff.accreditedMatch)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`
    : renderEmptyState({
        title: 'Sense afiliacions enregistrades',
        description: 'No consten afiliacions esportives observades per a aquest perfil.'
      });

  const evolutionHtml = statsSeries.length
    ? `<div class="sc-evolution-block">
        <div class="su-stat-stack">
          ${statsSeries.map(pt => renderStatBar({
            label: pt.label + (pt.dateLabel ? ` · ${pt.dateLabel}` : ''),
            value: player.isGoalkeeper ? (pt.savesPct ?? pt.minutes) : (pt.minutes ?? pt.goals),
            max: player.isGoalkeeper && pt.savesPct !== null ? 100 : (pt.minutes !== null ? 50 : 5),
            unit: player.isGoalkeeper && pt.savesPct !== null ? '%' : (pt.minutes !== null ? ' min' : ' gols'),
            subtitle: pt.goals !== null ? `${pt.goals} gols` : '',
            tone: 'brand'
          })).join('')}
        </div>
        <div class="sc-table-wrap">
          <table class="sc-table sc-table-compact" aria-label="Evolució estadística per partit">
            <thead>
              <tr>
                <th scope="col">Jornada</th>
                <th scope="col">Minuts</th>
                <th scope="col">Gols</th>
                <th scope="col">${player.isGoalkeeper ? 'Aturades %' : 'Assistències'}</th>
                <th scope="col">Blaves</th>
              </tr>
            </thead>
            <tbody>
              ${statsSeries.map(pt => `<tr>
                <td>${pt.unequivocal && isPresent(pt.matchId) ? renderEntityTrigger('match', pt.matchId, pt.label, {className: 'sc-inline-btn'}) : escapeHtml(pt.label)}</td>
                <td>${renderNumberCell(pt.minutes)}</td>
                <td>${renderNumberCell(pt.goals)}</td>
                <td>${player.isGoalkeeper ? renderNumberCell(pt.savesPct, {unit: '%'}) : renderNumberCell(pt.assists)}</td>
                <td>${renderNumberCell(pt.blueCards)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>`
    : renderEmptyState({
        title: 'Sense sèrie d’evolució observada',
        description: 'Les mètriques partit a partit es mostraran quan existeixin actes o registres acreditats.'
      });

  const comparisonHtml = peerComparison.length
    ? `<div class="su-stat-stack">
        ${peerComparison.map(item => renderComparisonBars({
          label: item.label,
          homeValue: item.playerValue,
          awayValue: item.peerValue,
          homeLabel: item.playerLabel,
          awayLabel: item.peerLabel,
          unit: item.unit
        })).join('')}
        <p class="sc-legend">Esquerra: <strong>${escapeHtml(player.fullName)}</strong> · Dreta: <strong>${escapeHtml(peerComparison[0]?.peerLabel || 'Mitjana equip')}</strong></p>
      </div>`
    : renderEmptyState({
        title: 'Sense comparativa disponible',
        description: 'No hi ha dades suficients per comparar el rendiment amb la mitjana de la categoria.'
      });

  const historyHtml = fixtures.length
    ? `<div class="sc-table-wrap">
        <table class="sc-table" aria-label="Historial de partits de ${escapeHtml(player.fullName)}">
          <thead>
            <tr>
              <th scope="col">Data</th>
              <th scope="col">Equip</th>
              <th scope="col">Partit</th>
              <th scope="col">Marcador</th>
              <th scope="col">Min</th>
              <th scope="col">Gols</th>
              <th scope="col">Accés acreditat</th>
            </tr>
          </thead>
          <tbody>
            ${fixtures.map(f => {
              const scoreText = isFiniteNum(f.homeScore) && isFiniteNum(f.awayScore)
                ? `${f.homeScore} – ${f.awayScore}`
                : null;
              const matchTitle = `${f.homeTeam} vs ${f.awayTeam}`;
              const accessHtml = f.unequivocal && isPresent(f.id)
                ? `<button type="button" class="sc-action-btn" data-sc-open="match" data-sc-id="${escapeHtml(f.id)}">Obre partit</button>`
                : '<span class="su-muted">Sense vincle inequívoc</span>';
              const outcomeMeta = f.outcome ? OUTCOME_BADGE[f.outcome] : null;
              return `<tr>
                <td>${isPresent(f.dateLabel) ? escapeHtml(f.dateLabel) : renderMissing()}</td>
                <td>${renderEntityTrigger('team', f.teamId, f.teamName || 'Equip', {className: 'sc-inline-btn'})}</td>
                <td>
                  <div class="sc-cell-primary">
                    <span>${escapeHtml(matchTitle)}</span>
                    ${isPresent(f.competitionName) ? `<span class="sc-cell-sub">${escapeHtml(f.competitionName)}</span>` : ''}
                  </div>
                </td>
                <td>${scoreText ? `<strong>${escapeHtml(scoreText)}</strong>${outcomeMeta ? ` <span class="su-pill is-${escapeHtml(outcomeMeta.tone)}">${escapeHtml(outcomeMeta.label)}</span>` : ''}` : renderStatusBadge(f.status)}</td>
                <td>${renderNumberCell(f.playerStats?.minutes)}</td>
                <td>${renderNumberCell(f.playerStats?.goals)}</td>
                <td>${accessHtml}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`
    : renderEmptyState({
        title: 'Sense historial de partits',
        description: 'No consten participacions observades en partits del club per a aquest perfil.'
      });

  return `<article class="sc-view sc-player-view" aria-label="Fitxa de jugador ${escapeHtml(player.fullName)}">
    <header class="sc-hero">
      <div class="sc-hero-identity">
        ${dorsalHtml}
        <div class="sc-hero-copy">
          <div class="sc-hero-tags">
            ${player.positionLabel ? `<span class="su-pill is-${player.isGoalkeeper ? 'caution' : 'brand'}">${escapeHtml(player.positionLabel)}</span>` : `<span class="su-pill is-muted">${escapeHtml(MISSING_VALUE_LABEL)}</span>`}
            ${isPresent(player.season) ? `<span class="su-pill is-muted">${escapeHtml(player.season)}</span>` : ''}
            ${isPresent(club.name) ? `<span class="sc-club-label">${escapeHtml(club.name)}</span>` : ''}
          </div>
          <h2 class="sc-hero-title">${escapeHtml(player.fullName)}</h2>
          <p class="sc-hero-sub">Equip principal: ${primaryTeamHtml}</p>
          <div class="sc-chip-row">${compChips}</div>
        </div>
      </div>
      <div class="sc-hero-side">
        <span class="sc-side-label">Partit acreditat principal</span>
        <div class="sc-accredited-box">${renderAccreditedMatchCell(player.accreditedMatch)}</div>
      </div>
    </header>

    ${kpisHtml}

    <section class="sc-panel" aria-label="Afiliacions esportives">
      <div class="sc-panel-head">
        <h3>Afiliacions esportives (multi-equip)</h3>
        <span class="su-nav-count">${affiliations.length}</span>
      </div>
      ${affiliationsHtml}
    </section>

    <div class="sc-layout-equal">
      <section class="sc-panel" aria-label="Evolució estadística">
        <div class="sc-panel-head">
          <h3>Evolució estadística</h3>
        </div>
        ${evolutionHtml}
      </section>

      <section class="sc-panel" aria-label="Comparativa de rendiment">
        <div class="sc-panel-head">
          <h3>Comparativa de rendiment</h3>
        </div>
        ${comparisonHtml}
      </section>
    </div>

    <section class="sc-panel" aria-label="Historial de partits">
      <div class="sc-panel-head">
        <h3>Historial de partits acreditats</h3>
        <span class="su-nav-count">${fixtures.length}</span>
      </div>
      ${historyHtml}
    </section>
  </article>`;
}

/**
 * 3. Technical Staff Profile View (Fitxa de tècnic)
 * Strictly sports responsibilities (coach / delegate / coordinator) from `manage_sport_staff`:
 * active vs historical responsibilities, assigned teams with direct navigation, seasons & timeline.
 * Zero user-access or permission administration UI.
 */
export function renderStaffProfileView(model = {}) {
  const club = model.club || {};
  const staff = model.staff || {name: 'Tècnic/a sense nom'};
  const activeAssignments = Array.isArray(model.activeAssignments) ? model.activeAssignments : [];
  const historicalAssignments = Array.isArray(model.historicalAssignments) ? model.historicalAssignments : [];
  const timeline = Array.isArray(model.timeline) ? model.timeline : [];
  const assignedTeams = Array.isArray(model.assignedTeams) ? model.assignedTeams : [];
  const seasons = Array.isArray(model.seasons) ? model.seasons : [];
  const summary = model.summary || {};

  const kpisHtml = `<div class="su-kpi-grid" aria-label="Resum esportiu del cos tècnic">
    ${renderKpiTile({
      label: 'Responsabilitats actives',
      value: isFiniteNum(summary.activeCount) ? String(summary.activeCount) : null,
      subtitle: model.evidenceOnly ? 'Vigència no acreditada' : staff.hasActiveScope ? 'En curs aquesta temporada' : 'Sense assignació vigent',
      tone: 'brand'
    })}
    ${renderKpiTile({
      label: 'Equips assignats',
      value: isFiniteNum(summary.teamsCount) ? String(summary.teamsCount) : null,
      subtitle: 'Accés directe a cada equip',
      tone: 'positive'
    })}
    ${renderKpiTile({
      label: 'Temporades',
      value: isFiniteNum(summary.seasonsCount) ? String(summary.seasonsCount) : null,
      delta: seasons[0] || null,
      subtitle: seasons.length ? seasons.join(', ') : 'Sense temporades observades',
      tone: 'default'
    })}
    ${renderKpiTile({
      label: 'Historial registrat',
      value: isFiniteNum(summary.totalAssignments) ? String(summary.totalAssignments) : null,
      delta: isFiniteNum(summary.historicalCount) ? `${summary.historicalCount} finalitzades` : null,
      subtitle: 'Responsabilitats esportives',
      tone: 'caution'
    })}
  </div>`;

  const activeHtml = activeAssignments.length
    ? `<ul class="sc-assignment-list">
        ${activeAssignments.map(a => `<li class="sc-assignment-card is-active">
          <div class="sc-assignment-top">
            <span class="su-pill is-brand">${escapeHtml(a.roleLabel)}</span>
            ${isPresent(a.season) ? `<span class="su-pill is-muted">${escapeHtml(a.season)}</span>` : ''}
          </div>
          <h4 class="sc-assignment-team">${renderEntityTrigger('team', a.teamId, a.teamName, {className: 'sc-inline-btn'})}</h4>
          <p class="sc-assignment-meta">
            ${isPresent(a.category) ? `${escapeHtml(a.category)} · ` : ''}Alta: ${isPresent(a.assignedAtLabel) ? escapeHtml(a.assignedAtLabel) : escapeHtml(MISSING_VALUE_LABEL)} · Estat: <strong>Activa</strong>
          </p>
        </li>`).join('')}
      </ul>`
    : renderEmptyState({
        title: 'Sense responsabilitats esportives actives',
        description: 'Aquest membre no té cap assignació esportiva vigent en aquest moment.'
      });

  const teamsHtml = assignedTeams.length
    ? `<ul class="sc-assigned-teams">
        ${assignedTeams.map(t => `<li class="sc-assigned-team-card">
          <div class="sc-assigned-team-head">
            ${renderCrest(t.crest || club.crest, t.teamName, 'sc-mini-crest')}
            <div class="sc-assigned-team-copy">
              <strong>${renderEntityTrigger('team', t.teamId, t.teamName, {className: 'sc-inline-btn'})}</strong>
              <span class="sc-cell-sub">${[t.category, t.season].filter(isPresent).map(escapeHtml).join(' · ') || escapeHtml(MISSING_VALUE_LABEL)}</span>
            </div>
          </div>
          <div class="sc-chip-row">
            ${t.activeRoles.map(r => `<span class="su-pill is-positive">${escapeHtml(r)} · Actiu</span>`).join('')}
            ${t.historicalRoles.map(r => `<span class="su-pill is-muted">${escapeHtml(r)} · Històric</span>`).join('')}
          </div>
          ${isPresent(t.teamId) ? `<button type="button" class="sc-action-btn" data-sc-open="team" data-sc-id="${escapeHtml(t.teamId)}">Obre fitxa d’equip</button>` : ''}
        </li>`).join('')}
      </ul>`
    : renderEmptyState({
        title: 'Sense equips vinculats',
        description: 'Quan s’assigni un equip al cos tècnic es mostrarà aquí amb accés directe.'
      });

  const historyHtml = timeline.length
    ? `<div class="sc-table-wrap">
        <table class="sc-table" aria-label="Historial de responsabilitats de ${escapeHtml(staff.name)}">
          <thead>
            <tr>
              <th scope="col">Temporada</th>
              <th scope="col">Equip</th>
              <th scope="col">Responsabilitat</th>
              <th scope="col">Inici</th>
              <th scope="col">Fi</th>
              <th scope="col">Estat</th>
            </tr>
          </thead>
          <tbody>
            ${timeline.map(item => `<tr>
              <td>${isPresent(item.season) ? escapeHtml(item.season) : renderMissing()}</td>
              <td>${renderEntityTrigger('team', item.teamId, item.teamName, {className: 'sc-inline-btn'})}</td>
              <td><span class="su-pill is-${item.isActive ? 'brand' : 'muted'}">${escapeHtml(item.roleLabel)}</span></td>
              <td>${isPresent(item.assignedAtLabel) ? escapeHtml(item.assignedAtLabel) : renderMissing()}</td>
              <td>${item.isActive ? '<span class="su-muted">Vigent</span>' : (isPresent(item.endedAtLabel) ? escapeHtml(item.endedAtLabel) : renderMissing())}</td>
              <td><span class="su-status-badge is-${item.isActive ? 'positive' : 'muted'}">${item.isActive ? 'Activa' : 'Històrica'}</span></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`
    : renderEmptyState({
        title: 'Sense historial registrat',
        description: 'No consten responsabilitats esportives enregistrades per a aquesta persona.'
      });

  return `<article class="sc-view sc-staff-view" aria-label="Fitxa de tècnic ${escapeHtml(staff.name)}">
    <header class="sc-hero">
      <div class="sc-hero-identity">
        <span class="sc-hero-avatar" aria-hidden="true">${escapeHtml(initialsOf(staff.name))}</span>
        <div class="sc-hero-copy">
          <div class="sc-hero-tags">
            ${isPresent(staff.primaryRoleLabel) ? `<span class="su-pill is-brand">${escapeHtml(staff.primaryRoleLabel)}</span>` : ''}
            <span class="su-status-badge is-${staff.hasActiveScope ? 'positive' : 'muted'}">${model.evidenceOnly ? 'Vigència no acreditada' : staff.hasActiveScope ? 'Actiu al club' : 'Històric'}</span>
            ${isPresent(club.name) ? `<span class="sc-club-label">${escapeHtml(club.name)}</span>` : ''}
          </div>
          <h2 class="sc-hero-title">${escapeHtml(staff.name)}</h2>
          <p class="sc-hero-sub">Fitxa estrictament esportiva del cos tècnic (entrenador/a, delegat/da, coordinador/a).</p>
        </div>
      </div>
      <div class="sc-hero-side">
        <span class="sc-side-label">Temporades al club</span>
        <div class="sc-chip-row">
          ${seasons.length ? seasons.map(s => `<span class="su-pill is-muted">${escapeHtml(s)}</span>`).join('') : renderMissing()}
        </div>
      </div>
    </header>

    ${kpisHtml}

    <div class="sc-layout-equal">
      <section class="sc-panel" aria-label="Responsabilitats esportives actives">
        <div class="sc-panel-head">
          <h3>Responsabilitats actives</h3>
          <span class="su-nav-count">${activeAssignments.length}</span>
        </div>
        ${activeHtml}
      </section>

      <section class="sc-panel" aria-label="Equips assignats">
        <div class="sc-panel-head">
          <h3>${model.evidenceOnly?'Equips documentats':'Equips assignats'}</h3>
          <span class="su-nav-count">${assignedTeams.length}</span>
        </div>
        ${teamsHtml}
      </section>
    </div>

    <section class="sc-panel" aria-label="Historial complet de responsabilitats">
      <div class="sc-panel-head">
        <h3>Historial de responsabilitats esportives</h3>
        <span class="su-nav-count">${historicalAssignments.length} històriques · ${timeline.length} totals</span>
      </div>
      ${historyHtml}
    </section>
  </article>`;
}

/**
 * 4. Competition Center View (Centre de competició)
 * Complete standings, interactive round selector, results, upcoming matches,
 * team evolution, and full interconnected navigation.
 */
export function renderCompetitionCenterView(model = {}, {selectedRound = 'all', query = ''} = {}) {
  const club = model.club || {};
  const comp = model.competition || {name: 'Competició sense nom'};
  const standings = Array.isArray(model.standings) ? model.standings : [];
  const rounds = Array.isArray(model.rounds) ? model.rounds : [];
  const allFixtures = Array.isArray(model.fixtures) ? model.fixtures : [];
  const evolution = Array.isArray(model.teamEvolution) ? model.teamEvolution : [];
  const summary = model.summary || {};

  const activeRound = selectedRound ? String(selectedRound) : 'all';
  const needle = normalizeSearch(query);

  const filteredFixtures = allFixtures.filter(f => {
    if (activeRound !== 'all' && f.roundId !== activeRound && f.round !== activeRound) {
      return false;
    }
    if (!needle) return true;
    const hay = normalizeSearch([f.homeTeam, f.awayTeam, f.venue, f.round, f.dateLabel].join(' '));
    return hay.includes(needle);
  });

  const filteredResults = filteredFixtures.filter(f => f.status === 'played');
  const filteredUpcoming = filteredFixtures.filter(f => f.status !== 'played');

  const kpisHtml = `<div class="su-kpi-grid" aria-label="Indicadors de la competició">
    ${renderKpiTile({
      label: 'Equips participants',
      value: isFiniteNum(summary.teamsCount) ? String(summary.teamsCount) : null,
      subtitle: comp.category || 'Categoria federada',
      tone: 'brand'
    })}
    ${renderKpiTile({
      label: 'Partits disputats',
      value: isFiniteNum(summary.playedMatches) ? String(summary.playedMatches) : null,
      delta: isFiniteNum(summary.totalMatches) ? `de ${summary.totalMatches}` : null,
      subtitle: isFiniteNum(summary.upcomingMatches) ? `${summary.upcomingMatches} pendents o programats` : 'Calendari complet',
      tone: 'positive'
    })}
    ${renderKpiTile({
      label: 'Gols enregistrats',
      value: isFiniteNum(summary.totalGoals) ? String(summary.totalGoals) : null,
      subtitle: 'Només marcadors observats',
      tone: 'default'
    })}
    ${renderKpiTile({
      label: 'Mitjana gols / partit',
      value: isFiniteNum(summary.avgGoalsPerMatch) ? String(summary.avgGoalsPerMatch) : null,
      subtitle: 'Sobre partits finalitzats',
      tone: 'caution'
    })}
  </div>`;

  const standingsHtml = standings.length
    ? `<div class="sc-table-wrap">
        <table class="sc-table" aria-label="Classificació completa de ${escapeHtml(comp.name)}">
          <thead>
            <tr>
              <th scope="col">Pos</th>
              <th scope="col">Equip</th>
              <th scope="col">PJ</th>
              <th scope="col">PG</th>
              <th scope="col">PE</th>
              <th scope="col">PP</th>
              <th scope="col">GF</th>
              <th scope="col">GC</th>
              <th scope="col">DG</th>
              <th scope="col">PTS</th>
              <th scope="col">Ratxa</th>
            </tr>
          </thead>
          <tbody>
            ${standings.map(row => `<tr class="${row.isClubTeam ? 'is-highlight' : ''}">
              <td><strong>${renderNumberCell(row.position)}</strong></td>
              <td>
                <div class="sc-team-cell">
                  ${renderEntityTrigger('team', row.teamId, row.teamName, {className: 'sc-inline-btn'})}
                  ${row.isClubTeam ? '<span class="su-pill is-brand">Club</span>' : ''}
                </div>
              </td>
              <td>${renderNumberCell(row.played)}</td>
              <td>${renderNumberCell(row.won)}</td>
              <td>${renderNumberCell(row.drawn)}</td>
              <td>${renderNumberCell(row.lost)}</td>
              <td>${renderNumberCell(row.goalsFor)}</td>
              <td>${renderNumberCell(row.goalsAgainst)}</td>
              <td>${renderNumberCell(row.goalDiff, {signed: true})}</td>
              <td><strong>${renderNumberCell(row.points)}</strong></td>
              <td>${renderFormStrip(row.form, {label: 'Ratxa de ' + row.teamName})}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`
    : renderEmptyState({
        title: 'Classificació no observada',
        description: 'Encara no consten dades oficials de classificació per a aquesta competició.'
      });

  const roundButtons = [
    `<button type="button" class="su-filter-btn${activeRound === 'all' ? ' is-active' : ''}" aria-pressed="${activeRound === 'all' ? 'true' : 'false'}" data-sc-round="all">Totes les jornades <span class="su-nav-count">${allFixtures.length}</span></button>`,
    ...rounds.map(r => {
      const pressed = activeRound === r.id;
      return `<button type="button" class="su-filter-btn${pressed ? ' is-active' : ''}" aria-pressed="${pressed ? 'true' : 'false'}" data-sc-round="${escapeHtml(r.id)}">${escapeHtml(r.label)} <span class="su-nav-count">${r.totalCount}</span></button>`;
    })
  ].join('');

  const roundSelectOptions = [
    `<option value="all"${activeRound === 'all' ? ' selected' : ''}>Totes les jornades (${allFixtures.length})</option>`,
    ...rounds.map(r =>
      `<option value="${escapeHtml(r.id)}"${activeRound === r.id ? ' selected' : ''}>${escapeHtml(r.label)} (${r.totalCount})</option>`
    )
  ].join('');

  const resultsSectionHtml = filteredResults.length
    ? `<ul class="sc-fixture-list">${filteredResults.map(f => renderFixtureRow(f)).join('')}</ul>`
    : renderEmptyState({
        title: 'Cap resultat en aquesta selecció',
        description: 'Selecciona una altra jornada o mostra totes les jornades per consultar resultats.',
        actionLabel: activeRound !== 'all' || needle ? 'Mostra totes les jornades' : '',
        actionDataAttr: 'data-sc-round',
        actionValue: 'all'
      });

  const upcomingSectionHtml = filteredUpcoming.length
    ? `<ul class="sc-fixture-list">${filteredUpcoming.map(f => renderFixtureRow(f)).join('')}</ul>`
    : renderEmptyState({
        title: 'Sense pròxims partits en aquesta jornada',
        description: 'Tots els partits d’aquesta selecció ja s’han disputat o no coincideixen amb el filtre.',
        actionLabel: activeRound !== 'all' || needle ? 'Mostra totes les jornades' : '',
        actionDataAttr: 'data-sc-round',
        actionValue: 'all'
      });

  const evolutionHtml = evolution.length
    ? `<div class="sc-evolution-grid">
        ${evolution.map(item => `<div class="sc-evolution-card${item.isClubTeam ? ' is-club' : ''}">
          <div class="sc-evolution-head">
            <span class="sc-rank-badge">${isFiniteNum(item.position) ? `${item.position}è` : '—'}</span>
            ${renderEntityTrigger('team', item.teamId, item.teamName, {className: 'sc-inline-btn'})}
          </div>
          ${renderStatBar({
            label: 'Punts acumulats',
            value: item.points,
            max: item.maxPoints || 30,
            unit: ' pts',
            tone: item.isClubTeam ? 'brand' : 'positive'
          })}
          ${renderStatBar({
            label: 'Capacitat golejadora (GF)',
            value: item.goalsFor,
            max: item.maxGoalsFor || 40,
            unit: ' gols',
            tone: 'caution'
          })}
          <div class="sc-evolution-foot">
            <span class="su-muted">Ratxa</span>
            ${renderFormStrip(item.form, {label: 'Ratxa de ' + item.teamName})}
          </div>
        </div>`).join('')}
      </div>`
    : renderEmptyState({
        title: 'Sense evolució d’equips disponible',
        description: 'Les gràfiques d’evolució s’alimenten de les dades de classificació observades.'
      });

  return `<article class="sc-view sc-competition-view" aria-label="Centre de competició ${escapeHtml(comp.name)}">
    <header class="sc-hero">
      <div class="sc-hero-identity">
        ${renderCrest(club.crest, club.name)}
        <div class="sc-hero-copy">
          <div class="sc-hero-tags">
            ${isPresent(comp.federation) ? `<span class="su-pill is-brand">${escapeHtml(comp.federation)}</span>` : ''}
            ${isPresent(comp.category) ? `<span class="su-pill is-muted">${escapeHtml(comp.category)}</span>` : ''}
            ${isPresent(comp.season) ? `<span class="su-pill is-muted">${escapeHtml(comp.season)}</span>` : ''}
            ${isPresent(comp.groupName) ? `<span class="su-pill is-caution">${escapeHtml(comp.groupName)}</span>` : ''}
          </div>
          <h2 class="sc-hero-title">${escapeHtml(comp.name)}</h2>
          <p class="sc-hero-sub">${isPresent(comp.phase) ? `${escapeHtml(comp.phase)} · ` : ''}Seguiment esportiu de classificació, jornades, resultats i evolució d’equips.</p>
        </div>
      </div>
    </header>

    ${kpisHtml}

    <section class="sc-panel" aria-label="Classificació completa">
      <div class="sc-panel-head">
        <h3>Classificació completa</h3>
        <span class="su-nav-count">${standings.length} equips</span>
      </div>
      ${standingsHtml}
    </section>

    <section class="sc-panel" aria-label="Selector de jornades">
      <div class="sc-panel-head">
        <h3>Jornades i calendari</h3>
        <label class="sc-round-select-wrap" for="scRoundSelect">
          <span>Jornada</span>
          <select id="scRoundSelect" class="sc-round-select" data-sc-round-select="true">
            ${roundSelectOptions}
          </select>
        </label>
      </div>
      <div class="sc-round-pills" role="group" aria-label="Filtra per jornada">
        ${roundButtons}
      </div>
      <div class="sc-layout-equal">
        <div class="sc-subpanel">
          <h4 class="sc-subpanel-title">Resultats <span class="su-nav-count">${filteredResults.length}</span></h4>
          ${resultsSectionHtml}
        </div>
        <div class="sc-subpanel">
          <h4 class="sc-subpanel-title">Pròxims partits <span class="su-nav-count">${filteredUpcoming.length}</span></h4>
          ${upcomingSectionHtml}
        </div>
      </div>
    </section>

    <section class="sc-panel" aria-label="Evolució dels equips">
      <div class="sc-panel-head">
        <h3>Evolució dels equips</h3>
      </div>
      ${evolutionHtml}
    </section>
  </article>`;
}

/**
 * 5. Interconnected Match Detail View (Detall de partit)
 * Allows seamless 5-way navigation: Competition <-> Team <-> Player <-> Staff <-> Match.
 */
export function renderMatchDetailView(match = {}, {accreditedPlayers = [], staff = []} = {}) {
  const hasScore = isFiniteNum(match.homeScore) && isFiniteNum(match.awayScore);
  const scoreHtml = hasScore
    ? `<strong class="sc-match-bigscore">${escapeHtml(String(match.homeScore))} – ${escapeHtml(String(match.awayScore))}</strong>`
    : '<span class="sc-match-bigscore is-pending">Pendent</span>';

  const stats = match.stats || {};
  const compBarsHtml = `<div class="su-stat-stack">
    ${renderComparisonBars({
      label: 'Tirs a porteria',
      homeValue: stats.homeShots ?? null,
      awayValue: stats.awayShots ?? null,
      homeLabel: match.homeTeam || 'Local',
      awayLabel: match.awayTeam || 'Visitant'
    })}
    ${renderComparisonBars({
      label: 'Faltes d’equip',
      homeValue: stats.homeFouls ?? null,
      awayValue: stats.awayFouls ?? null,
      homeLabel: match.homeTeam || 'Local',
      awayLabel: match.awayTeam || 'Visitant'
    })}
    ${renderComparisonBars({
      label: 'Targetes blaves',
      homeValue: stats.homeBlueCards ?? null,
      awayValue: stats.awayBlueCards ?? null,
      homeLabel: match.homeTeam || 'Local',
      awayLabel: match.awayTeam || 'Visitant'
    })}
    ${renderComparisonBars({
      label: 'Possessió estimada',
      homeValue: stats.homePossessionPct ?? null,
      awayValue: stats.awayPossessionPct ?? null,
      homeLabel: match.homeTeam || 'Local',
      awayLabel: match.awayTeam || 'Visitant',
      unit: '%'
    })}
  </div>`;

  const playersHtml = accreditedPlayers.length
    ? `<div class="sc-table-wrap">
        <table class="sc-table sc-table-compact" aria-label="Jugadors acreditats al partit">
          <thead>
            <tr>
              <th scope="col">Jugador/a</th>
              <th scope="col">Posició</th>
              <th scope="col">Min</th>
              <th scope="col">Gols</th>
            </tr>
          </thead>
          <tbody>
            ${accreditedPlayers.map(p => `<tr>
              <td>${renderEntityTrigger('player', p.id, p.fullName, {className: 'sc-inline-btn',dorsal:p.dorsal,kit:p.position==='goalkeeper'?'goalkeeper':'first'})}</td>
              <td>${isPresent(p.positionLabel) ? escapeHtml(p.positionLabel) : renderMissing()}</td>
              <td>${renderNumberCell(p.minutes)}</td>
              <td>${renderNumberCell(p.goals)}</td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`
    : renderEmptyState({
        title: 'Sense alineació acreditada',
        description: 'Els jugadors participants es mostraran un cop es publiqui o verifiqui l’acta.'
      });

  const staffHtml = staff.length
    ? `<div class="sc-chip-row">${staff.map(s =>
        renderEntityTrigger('staff', s.id, `${s.name} · ${s.roleLabel}`, {className: 'sc-chip-btn'})
      ).join('')}</div>`
    : renderMissing('Sense cos tècnic associat');

  return `<article class="sc-view sc-match-view" aria-label="Detall de partit ${escapeHtml(match.homeTeam || 'Local')} contra ${escapeHtml(match.awayTeam || 'Visitant')}">
    <header class="sc-hero sc-match-hero">
      <div class="sc-match-hero-top">
        <div class="sc-hero-tags">
          ${isPresent(match.competitionName) ? renderEntityTrigger('competition', match.competitionId, match.competitionName, {className: 'sc-chip-btn'}) : ''}
          ${isPresent(match.round) ? `<span class="su-pill is-muted">${escapeHtml(match.round)}</span>` : ''}
          ${renderStatusBadge(match.status)}
        </div>
        <span class="sc-hero-sub">${[match.dateLabel, match.venue].filter(isPresent).map(escapeHtml).join(' · ') || escapeHtml(MISSING_VALUE_LABEL)}</span>
      </div>
      <div class="sc-match-scoreboard">
        <div class="sc-scoreboard-side is-home">
          <span class="sc-side-label">Local</span>
          <h2 class="sc-scoreboard-team">${renderEntityTrigger('team', match.homeTeamId, match.homeTeam || 'Local', {className: 'sc-title-btn'})}</h2>
        </div>
        ${scoreHtml}
        <div class="sc-scoreboard-side is-away">
          <span class="sc-side-label">Visitant</span>
          <h2 class="sc-scoreboard-team">${renderEntityTrigger('team', match.awayTeamId, match.awayTeam || 'Visitant', {className: 'sc-title-btn'})}</h2>
        </div>
      </div>
    </header>

    <div class="sc-layout-equal">
      <section class="sc-panel" aria-label="Comparativa estadística del partit">
        <div class="sc-panel-head">
          <h3>Comparativa del partit</h3>
        </div>
        ${compBarsHtml}
      </section>

      <section class="sc-panel" aria-label="Jugadors acreditats">
        <div class="sc-panel-head">
          <h3>Jugadors acreditats</h3>
          <span class="su-nav-count">${accreditedPlayers.length}</span>
        </div>
        ${playersHtml}
        <div class="sc-panel-foot-staff">
          <span class="sc-side-label">Cos tècnic vinculat</span>
          ${staffHtml}
        </div>
      </section>
    </div>
  </article>`;
}
