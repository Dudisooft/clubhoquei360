/**
 * ClubHoquei360 — Gestió integral de plantilles (Sprint 02 · A02)
 * Contracte compartit: simulate_club_roster_import / confirm_club_roster_import
 * ESM pur · CSP-strict (zero scripts inline ni onclick=) · Sense dades reals.
 */

import { categoryHierarchyRank, formatTeamLabel } from './sport-category-display.js';

const STATUS_LABELS = Object.freeze({
  ready: 'Llest',
  review: 'Per revisar',
  existing: 'A la plantilla',
  blocked: 'Bloquejat'
});

const REASON_LABELS = Object.freeze({
  unverified_roster: 'Inscripció oficial no acreditada',
  ambiguous_team: 'Equip federatiu amb diverses correspondències',
  unverified_team: 'Equip pendent de verificar',
  identity_mismatch: 'Identificadors de jugador discordants',
  inactive_internal: 'Inscripció interna inactiva',
  conflicting_position: 'Posicions federatives contradictòries',
  unknown_position: 'Posició pendent de verificar',
  duplicate_identity: 'Possible duplicat d’identitat',
  ambiguous_identity: 'Identitat dubtosa o ambigua',
  missing_category: 'Categoria absent',
  inactive_registration: 'Alta federativa no vigent',
  match_only_appearance: 'Només aparició en acta (no acredita plantilla)',
  unverified_source: 'Font federativa no verificada'
});

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cssEsc = (v) => (typeof globalThis.CSS?.escape === 'function' ? globalThis.CSS.escape(String(v)) : String(v).replace(/["\\]/g, '\\$&'));

const keyOf = (teamId, playerId) => `${teamId}::${playerId}`;

const norm = (v) =>
  String(v ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim();

export function detectCrossTeamDuplicates(candidates = [], teamsMap = new Map()) {
  const byPlayerId = new Map();
  const byName = new Map();
  for (const c of candidates) {
    if (c.player_id) {
      if (!byPlayerId.has(c.player_id)) byPlayerId.set(c.player_id, new Set());
      byPlayerId.get(c.player_id).add(c.team_id);
    }
    const n = norm(c.full_name);
    if (n) {
      if (!byName.has(n)) byName.set(n, new Set());
      byName.get(n).add(c.team_id);
    }
  }
  const duplicateByKey = new Map();
  const teamLabelOf = (id) => {
    const t = teamsMap instanceof Map ? teamsMap.get(id) : null;
    return t ? formatTeamLabel({ category: t.category, name: t.team_name || t.name }) : String(id);
  };
  for (const c of candidates) {
    const reasons = Array.isArray(c.reasons) ? c.reasons : [];
    const k = keyOf(c.team_id, c.player_id);
    const idTeams = c.player_id ? byPlayerId.get(c.player_id) : null;
    const nameTeams = byName.get(norm(c.full_name));
    if (reasons.some((r) => ['duplicate_identity', 'ambiguous_identity', 'identity_mismatch'].includes(r))) {
      duplicateByKey.set(k, 'Identitat marcada per revisió o duplicat federatiu');
    } else if (idTeams && idTeams.size > 1) {
      duplicateByKey.set(k, `Present en ${idTeams.size} equips (${[...idTeams].map(teamLabelOf).join(', ')})`);
    } else if (nameTeams && nameTeams.size > 1) {
      duplicateByKey.set(k, `Coincidència de nom en ${nameTeams.size} equips (${[...nameTeams].map(teamLabelOf).join(', ')})`);
    }
  }
  return { duplicateKeys: new Set(duplicateByKey.keys()), duplicateByKey };
}

export function summarizeClubRosterSimulation(simulation, teamsMap = new Map()) {
  const candidates = Array.isArray(simulation?.candidates) ? simulation.candidates : [];
  const byTeam = new Map();

  for (const [id, team] of teamsMap instanceof Map ? teamsMap.entries() : []) {
    if (simulation?.club_id && team.club_id && team.club_id !== simulation.club_id) continue;
    byTeam.set(id, {
      teamId: id,
      label: formatTeamLabel({ category: team.category, name: team.team_name || team.name }),
      category: team.category || '',
      ready: 0,
      review: 0,
      existing: 0,
      blocked: 0,
      candidates: []
    });
  }

  for (const c of candidates) {
    if (!byTeam.has(c.team_id)) {
      const team = teamsMap instanceof Map ? teamsMap.get(c.team_id) : null;
      byTeam.set(c.team_id, {
        teamId: c.team_id,
        label: team ? formatTeamLabel({ category: team.category, name: team.team_name || team.name }) : String(c.team_name || c.team_id),
        category: team?.category || '',
        ready: 0,
        review: 0,
        existing: 0,
        blocked: 0,
        candidates: []
      });
    }
    const bucket = byTeam.get(c.team_id);
    bucket.candidates.push(c);
    if (c.status === 'ready') bucket.ready += 1;
    else if (c.status === 'review') bucket.review += 1;
    else if (c.status === 'existing') bucket.existing += 1;
    else bucket.blocked += 1;
  }

  const teams = [...byTeam.values()]
    .map((t) => ({
      ...t,
      total: t.candidates.length,
      complete: t.existing > 0 && t.ready === 0 && t.review === 0 && t.blocked === 0,
      incomplete: t.existing === 0 || t.ready > 0 || t.review > 0 || t.blocked > 0
    }))
    .sort(
      (a, b) =>
        categoryHierarchyRank(a.category || a.label) - categoryHierarchyRank(b.category || b.label) ||
        a.label.localeCompare(b.label, 'ca', { numeric: true, sensitivity: 'base' })
    );

  const summary = simulation?.summary || {
    ready: candidates.filter((c) => c.status === 'ready').length,
    review: candidates.filter((c) => c.status === 'review').length,
    existing: candidates.filter((c) => c.status === 'existing').length,
    blocked: candidates.filter((c) => c.status === 'blocked').length
  };

  return {
    summary,
    teams,
    completeTeams: teams.filter((t) => t.complete).length,
    incompleteTeams: teams.filter((t) => t.incomplete).length
  };
}

export function validateImportSelection(candidates = [], selectionMap = new Map()) {
  const items = [];
  const errors = [];

  for (const c of candidates) {
    const sel = selectionMap.get(keyOf(c.team_id, c.player_id));
    if (!sel?.selected) continue;

    if (c.status === 'blocked') {
      errors.push(`${c.full_name}: candidat bloquejat; cal corregir la font abans d’incorporar.`);
      continue;
    }
    if (c.status === 'existing') {
      errors.push(`${c.full_name}: ja consta a la plantilla interna.`);
      continue;
    }
    if (c.status === 'ready') {
      items.push({ team_id: c.team_id, player_id: c.player_id, version: c.version });
      continue;
    }
    if (c.status === 'review') {
      const reasons = Array.isArray(c.reasons) ? c.reasons : [];
      const onlyUnknownPos = reasons.length === 1 && reasons[0] === 'unknown_position';
      if (!onlyUnknownPos) {
        errors.push(`${c.full_name}: excepció (${reasons.join(', ') || 'revisió pendent'}) no apta per a incorporació automàtica.`);
        continue;
      }
      const pos = sel.position;
      const reason = String(sel.reason || '').trim();
      if (!['field', 'goalkeeper'].includes(pos)) {
        errors.push(`${c.full_name}: cal indicar la posició verificada (Pista o Porteria).`);
        continue;
      }
      if (!reason) {
        errors.push(`${c.full_name}: cal justificar el motiu de la revisió de posició.`);
        continue;
      }
      items.push({
        team_id: c.team_id,
        player_id: c.player_id,
        version: c.version,
        position: pos,
        reason
      });
    }
  }

  return { items, errors };
}

function formatReasons(reasons) {
  if (!Array.isArray(reasons) || !reasons.length) return '';
  return reasons.map((r) => REASON_LABELS[r] || r).join(' · ');
}

function formatRpcError(error) {
  if (!error) return '';
  if (error.code === '42501') return 'Només la coordinació general activa del club pot gestionar la incorporació massiva de plantilles.';
  if (error.code === '40001') return 'Les dades federatives han canviat mentre revisaves. Torna a simular abans de confirmar.';
  if (error.code === '22023') return error.message || 'Selecció o justificació invàlida. Revisa els camps marcats.';
  return error.message || 'No s’ha pogut completar l’operació de plantilles.';
}

export function mountClubRosterManager({ root, db, clubId, seasonId, seasons = [], onSelectSeason = null, teams = new Map(), onConfirmed = null, onSimulation = null }) {
  if (!root || !clubId || !seasonId) {
    if (root) {
      root.hidden = true;
      root.replaceChildren();
    }
    return () => {};
  }

  let disposed = false;
  let requestVersion = 0;
  let simulation = null;
  let filterStatus = 'all';
  let filterCategory = '';
  let filterTeam = '';
  let searchQuery = '';
  let batchReviewReason = '';
  let previewOpen = false;
  let statusBanner = '';
  let unavailableMessage = '';
  let denied = false;
  let busy = false;
  const selectionMap = new Map();
  const openTeamCards = new Set();
  const closedTeamCards = new Set();

  function captureFocusTarget() {
    const active = root.ownerDocument?.activeElement;
    if (!active || !root.contains(active) || !active.dataset) return null;
    for (const attr of ['rmSelect', 'rmPos', 'rmFilter', 'rmSelectTeamReady', 'rmAction']) {
      if (active.dataset[attr] !== undefined) {
        const kebab = attr.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
        return `[data-${kebab}="${cssEsc(active.dataset[attr])}"]`;
      }
    }
    if (active.matches('[data-rm-category]')) return '[data-rm-category]';
    if (active.matches('[data-rm-team]')) return '[data-rm-team]';
    if (active.matches('[data-rm-season]')) return '[data-rm-season]';
    return null;
  }

  async function loadSimulation() {
    if (disposed) return;
    const version = ++requestVersion;
    previewOpen = false;
    selectionMap.clear();
    simulation = null;
    busy = true;
    render();
    try {
      const { data, error } = await db.rpc('simulate_club_roster_import', { p_club: clubId, p_season: seasonId });
      if (disposed || version !== requestVersion) return;
      if (error) {
        if (error.code === 'PGRST202') {
          unavailableMessage = 'La simulació global de plantilles encara no està disponible. Continua operatiu el flux manual per equip.';
          simulation = null;
        } else {
          statusBanner = formatRpcError(error);
          denied = error.code === '42501';
        }
      } else if (data?.club_id !== clubId || data.season_id !== seasonId || !Array.isArray(data.candidates) ||
                 data.candidates.some(c => !teams.has(c.team_id) || teams.get(c.team_id).club_id !== clubId ||
                   (teams.get(c.team_id).season_id && teams.get(c.team_id).season_id !== seasonId))) {
        statusBanner = 'La resposta no correspon al club, temporada o equips autoritzats. Torna a simular.';
      } else {
        unavailableMessage = '';
        simulation = data;
      }
    } catch (err) {
      if (!disposed && version === requestVersion) {
        statusBanner = formatRpcError(err);
      }
    } finally {
      if (!disposed && version === requestVersion) {
        busy = false;
        render();
        onSimulation?.(simulation);
      }
    }
  }

  async function confirmImport() {
    if (disposed || busy || !simulation || !previewOpen) return;
    const { items, errors } = validateImportSelection(simulation.candidates || [], selectionMap);
    if (errors.length) {
      statusBanner = errors[0];
      previewOpen = false;
      render();
      return;
    }
    if (!items.length) {
      statusBanner = 'Selecciona almenys un jugador acreditat abans de confirmar.';
      render();
      return;
    }

    const version = ++requestVersion;
    busy = true;
    render();
    try {
      const { data, error } = await db.rpc('confirm_club_roster_import', {
        p_club: clubId,
        p_season: seasonId,
        p_items: items
      });
      if (disposed || version !== requestVersion) return;
      if (error) {
        statusBanner = formatRpcError(error);
        previewOpen = false;
        if (['40001','42501'].includes(error.code)) {
          selectionMap.clear();
          simulation = null;
          onSimulation?.(null);
          denied = error.code === '42501';
          if (!denied) {
            statusBanner = 'Les dades han canviat. Revisa la nova simulació abans de tornar a seleccionar.';
            await loadSimulation();
          }
        }
      } else {
        previewOpen = false;
        selectionMap.clear();
        const inserted = Number(data?.inserted ?? 0);
        const existing = Number(data?.existing ?? 0);
        statusBanner = `Incorporació confirmada: ${inserted} nous a la plantilla interna, ${existing} ja existents.`;
        await loadSimulation();
        if (!disposed && typeof onConfirmed === 'function') await onConfirmed(data);
        return;
      }
    } catch (err) {
      if (!disposed && version === requestVersion) {
        statusBanner = formatRpcError(err);
      }
    } finally {
      if (!disposed && version === requestVersion) {
        busy = false;
        render();
      }
    }
  }

  function render() {
    if (disposed) return;
    const focusSelector = captureFocusTarget();
    root.hidden = denied;
    if (denied) {
      root.replaceChildren();
      return;
    }

    if (unavailableMessage) {
      root.innerHTML = `
        <div class="section-heading">
          <div>
            <h2>Gestió integral de plantilles</h2>
            <p class="roster-muted">${esc(unavailableMessage)}</p>
          </div>
        </div>
      `;
      return;
    }

    const model = summarizeClubRosterSimulation(simulation, teams);
    const categories = [...new Set(model.teams.map((t) => t.category).filter(Boolean))].sort(
      (a, b) => categoryHierarchyRank(a) - categoryHierarchyRank(b) || a.localeCompare(b, 'ca', { numeric: true, sensitivity: 'base' })
    );
    if (filterCategory && !categories.includes(filterCategory)) filterCategory = '';
    const teamOptions = model.teams.filter((t) => !filterCategory || t.category === filterCategory);
    if (filterTeam && !teamOptions.some((t) => t.teamId === filterTeam)) filterTeam = '';

    const { items: validItems, errors: selErrors } = validateImportSelection(simulation?.candidates || [], selectionMap);
    const selectedCount = [...selectionMap.values()].filter((s) => s.selected).length;

    root.innerHTML = `
      <div class="section-heading">
        <div>
          <h2>Gestió integral de plantilles</h2>
          <p class="roster-muted">Simulació federativa sense escriptura automàtica. Revisa identitats, excepcions i previsualitza abans de confirmar.</p>
        </div>
        <div class="actions">
          <button type="button" data-rm-action="refresh" ${busy ? 'disabled' : ''}>${busy ? 'Simulant…' : 'Actualitza simulació'}</button>
          <button type="button" data-rm-action="select-ready" ${busy || !model.summary.ready ? 'disabled' : ''}>Selecciona llestos (${model.summary.ready})</button>
          <button type="button" data-rm-action="clear" ${busy || !selectedCount ? 'disabled' : ''}>Neteja selecció</button>
          <button type="button" class="primary" data-rm-action="preview" ${busy || !selectedCount ? 'disabled' : ''}>Previsualitza incorporació (${selectedCount})</button>
        </div>
      </div>

      ${statusBanner ? `<p class="roster-status-banner" role="status">${esc(statusBanner)}</p>` : ''}

      <div class="roster-kpis">
        <span class="roster-kpi">Equips complets: <strong>${model.completeTeams}</strong></span>
        <span class="roster-kpi">Equips incomplets: <strong>${model.incompleteTeams}</strong></span>
        <span class="roster-kpi" data-kpi="ready">Llestos: <strong>${model.summary.ready}</strong></span>
        <span class="roster-kpi" data-kpi="review">Per revisar: <strong>${model.summary.review}</strong></span>
        <span class="roster-kpi" data-kpi="existing">A la plantilla: <strong>${model.summary.existing}</strong></span>
        <span class="roster-kpi" data-kpi="blocked">Bloquejats: <strong>${model.summary.blocked}</strong></span>
      </div>

      <div class="roster-toolbar">
        <div class="roster-filters" role="group" aria-label="Filtra equips per estat de plantilla">
          ${[
            ['all', 'Tots'],
            ['incomplete', 'Incomplets'],
            ['ready', 'Llestos'],
            ['review', 'Per revisar'],
            ['blocked', 'Bloquejats']
          ]
            .map(
              ([id, label]) =>
                `<button type="button" data-rm-filter="${id}" aria-pressed="${filterStatus === id}">${esc(label)}</button>`
            )
            .join('')}
        </div>
        <div class="roster-selects">
          ${
            seasons.length > 1
              ? `<label>Temporada
                  <select data-rm-season>
                    ${seasons.map((s) => `<option value="${esc(s.id)}" ${s.id === seasonId ? 'selected' : ''}>${esc(s.label || s.id)}</option>`).join('')}
                  </select>
                </label>`
              : ''
          }
          ${
            categories.length > 1
              ? `<label>Categoria
                  <select data-rm-category>
                    <option value="">Totes les categories</option>
                    ${categories.map((cat) => `<option value="${esc(cat)}" ${filterCategory === cat ? 'selected' : ''}>${esc(cat)}</option>`).join('')}
                  </select>
                </label>`
              : ''
          }
          <label>Equip
            <select data-rm-team>
              <option value="">Tots els equips (${teamOptions.length})</option>
              ${teamOptions.map((t) => `<option value="${esc(t.teamId)}" ${filterTeam === t.teamId ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}
            </select>
          </label>
          <label class="roster-search">Cerca equip o jugador
            <input type="search" data-rm-search value="${esc(searchQuery)}" placeholder="Nom o categoria…">
          </label>
          ${
            model.summary.review > 0
              ? `<label class="roster-batch-reason">Motiu compartit (revisió posició)
                  <input type="text" data-rm-batch-reason maxlength="240" value="${esc(batchReviewReason)}" placeholder="Ex. Validat amb fitxa federativa">
                </label>`
              : ''
          }
        </div>
      </div>

      ${
        previewOpen
          ? `<div class="roster-preview-box" data-rm-preview-box>
              <h3>Previsualització abans de confirmar</h3>
              ${
                selErrors.length
                  ? `<p class="warning">${esc(selErrors.join(' · '))}</p>`
                  : `<p>Es confirmaran <strong>${validItems.length}</strong> incorporacions acreditades a la plantilla interna:</p>
                     <ul>${validItems
                       .map((item) => {
                         const cand = (simulation?.candidates || []).find(
                           (c) => c.team_id === item.team_id && c.player_id === item.player_id
                         );
                         const teamObj = model.teams.find((t) => t.teamId === item.team_id);
                         return `<li><strong>${esc(cand?.full_name || item.player_id)}</strong> · ${esc(teamObj?.label || item.team_id)}${item.position ? ` · ${item.position === 'goalkeeper' ? 'Porteria' : 'Pista'} (${esc(item.reason)})` : ''}</li>`;
                       })
                       .join('')}</ul>`
              }
              <div class="actions">
                <button type="button" data-rm-action="cancel-preview" ${busy ? 'disabled' : ''}>Torna a revisar</button>
                <button type="button" class="primary" data-rm-action="confirm" ${busy || selErrors.length || !validItems.length ? 'disabled' : ''}>Confirma incorporació acreditada</button>
              </div>
            </div>`
          : ''
      }

      <div class="roster-team-grid"></div>
    `;

    renderTeamGrid(model);
    wireEvents(model);
    if (focusSelector) {
      root.querySelector(focusSelector)?.focus({ preventScroll: true });
    }
  }

  function renderTeamGrid(model = summarizeClubRosterSimulation(simulation, teams)) {
    const grid = root.querySelector('.roster-team-grid');
    if (!grid) return;
    const q = norm(searchQuery);
    const { duplicateByKey } = detectCrossTeamDuplicates(simulation?.candidates || [], teams);
    const filteredTeams = model.teams.filter((t) => {
      if (filterCategory && t.category !== filterCategory) return false;
      if (filterTeam && t.teamId !== filterTeam) return false;
      const matchesFilter =
        filterStatus === 'all' ||
        (filterStatus === 'incomplete' && t.incomplete) ||
        (filterStatus === 'ready' && t.ready > 0) ||
        (filterStatus === 'review' && t.review > 0) ||
        (filterStatus === 'blocked' && t.blocked > 0);
      if (!matchesFilter) return false;
      if (!q) return true;
      return norm(t.label).includes(q) || t.candidates.some((c) => norm(c.full_name).includes(q));
    });
    const autoExpand = filteredTeams.length <= 4 || Boolean(filterCategory || filterTeam || q);

    grid.innerHTML = filteredTeams.length
      ? filteredTeams
          .map((team) => {
            const teamCandidates = q
              ? team.candidates.filter((c) => norm(c.full_name).includes(q) || norm(team.label).includes(q))
              : team.candidates;
            const isOpen = openTeamCards.has(team.teamId) || (!closedTeamCards.has(team.teamId) && autoExpand);
            return `
              <details class="roster-team-card" data-team-id="${esc(team.teamId)}" ${isOpen ? 'open' : ''}>
                <summary class="roster-team-head">
                  <div>
                    <h3>${esc(team.label)}</h3>
                    <p class="roster-muted">${team.existing} a la plantilla · ${team.ready} llestos · ${team.review} per revisar · ${team.blocked} bloquejats</p>
                  </div>
                  <span class="badge" data-state="${team.complete ? 'published' : 'draft'}">${team.complete ? 'Completa' : 'Incompleta'}</span>
                </summary>
                ${
                  team.ready > 0
                    ? `<div class="roster-team-actions"><button type="button" data-rm-select-team-ready="${esc(team.teamId)}" ${busy ? 'disabled' : ''}>Selecciona llestos (${team.ready})</button></div>`
                    : ''
                }
                ${
                  teamCandidates.length
                    ? `<ul class="roster-cand-list">
                        ${teamCandidates
                          .map((c) => {
                            const k = keyOf(c.team_id, c.player_id);
                            const sel = selectionMap.get(k) || {};
                            const reasons = Array.isArray(c.reasons) ? c.reasons : [];
                            const onlyUnknownPos = c.status === 'review' && reasons.length === 1 && reasons[0] === 'unknown_position';
                            const selectable = c.status === 'ready' || onlyUnknownPos;
                            const sources = Array.isArray(c.sources) ? c.sources : [];
                            const dupNote = duplicateByKey.get(k);
                            return `
                              <li class="roster-cand-item" data-status="${esc(c.status)}">
                                <div class="roster-cand-main">
                                  <label>
                                    <input type="checkbox" data-rm-select="${esc(k)}" ${sel.selected ? 'checked' : ''} ${!selectable || busy ? 'disabled' : ''}>
                                    <span><strong>${c.dorsal != null ? `#${esc(c.dorsal)} ` : ''}${esc(c.full_name)}</strong></span>
                                  </label>
                                  <span class="badge" data-state="${c.status === 'ready' || c.status === 'existing' ? 'published' : c.status === 'review' ? 'review' : 'draft'}">${esc(STATUS_LABELS[c.status] || c.status)}</span>
                                </div>
                                ${reasons.length ? `<p class="roster-reason">${esc(formatReasons(reasons))}</p>` : ''}
                                ${dupNote ? `<p class="roster-dup-note">${esc(dupNote)}</p>` : ''}
                                ${
                                  onlyUnknownPos && sel.selected
                                    ? `<div class="roster-review-fields">
                                        <label>Posició verificada
                                          <select data-rm-pos="${esc(k)}">
                                            <option value="">Tria posició</option>
                                            <option value="field" ${sel.position === 'field' ? 'selected' : ''}>Pista</option>
                                            <option value="goalkeeper" ${sel.position === 'goalkeeper' ? 'selected' : ''}>Porteria</option>
                                          </select>
                                        </label>
                                        <label>Motiu justificat
                                          <input type="text" data-rm-reason="${esc(k)}" maxlength="240" value="${esc(sel.reason || '')}" placeholder="Ex. Validat amb fitxa federativa">
                                        </label>
                                      </div>`
                                    : ''
                                }
                                ${
                                  sources.length
                                    ? `<details class="roster-sources"><summary>Fonts federatives (${sources.length})</summary><ul>${sources
                                        .map(
                                          (s) =>
                                            `<li>${esc(s.federation || 'Federació')} · Comp. ${esc(s.competition_id || '—')} · ${esc(s.fetched_at || '')}</li>`
                                        )
                                        .join('')}</ul></details>`
                                    : ''
                                }
                              </li>
                            `;
                          })
                          .join('')}
                      </ul>`
                    : '<p class="roster-muted">Cap candidat federatiu detectat per a aquest equip.</p>'
                }
              </details>
            `;
          })
          .join('')
      : '<p class="roster-muted">Cap equip coincideix amb el filtre actual.</p>';

    wireTeamGridEvents();
  }

  function wireEvents(model) {
    root.querySelectorAll('[data-rm-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.rmAction;
        if (act === 'refresh') {
          statusBanner = '';
          previewOpen = false;
          void loadSimulation();
        } else if (act === 'select-ready') {
          previewOpen = false;
          for (const c of simulation?.candidates || []) {
            if (c.status === 'ready') {
              selectionMap.set(keyOf(c.team_id, c.player_id), { selected: true });
            }
          }
          statusBanner = '';
          render();
        } else if (act === 'clear') {
          selectionMap.clear();
          previewOpen = false;
          statusBanner = '';
          render();
        } else if (act === 'preview') {
          previewOpen = true;
          statusBanner = '';
          render();
        } else if (act === 'cancel-preview') {
          previewOpen = false;
          render();
        } else if (act === 'confirm') {
          void confirmImport();
        }
      });
    });

    root.querySelectorAll('[data-rm-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        filterStatus = btn.dataset.rmFilter;
        render();
      });
    });

    const seasonSelect = root.querySelector('[data-rm-season]');
    if (seasonSelect && typeof onSelectSeason === 'function') {
      seasonSelect.addEventListener('change', () => onSelectSeason(seasonSelect.value));
    }

    const catSelect = root.querySelector('[data-rm-category]');
    if (catSelect) {
      catSelect.addEventListener('change', () => {
        filterCategory = catSelect.value;
        filterTeam = '';
        render();
      });
    }

    const teamSelect = root.querySelector('[data-rm-team]');
    if (teamSelect) {
      teamSelect.addEventListener('change', () => {
        filterTeam = teamSelect.value;
        render();
      });
    }

    const searchInput = root.querySelector('[data-rm-search]');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        searchQuery = searchInput.value;
        renderTeamGrid(model);
      });
    }

    const batchInput = root.querySelector('[data-rm-batch-reason]');
    if (batchInput) {
      batchInput.addEventListener('input', () => {
        batchReviewReason = batchInput.value;
        for (const [k, sel] of selectionMap.entries()) {
          if (sel.selected && !sel.manualReason) {
            selectionMap.set(k, { ...sel, reason: batchReviewReason });
            const field = root.querySelector(`[data-rm-reason="${CSS.escape(k)}"]`);
            if (field) field.value = batchReviewReason;
          }
        }
      });
    }
  }

  function wireTeamGridEvents() {
    root.querySelectorAll('details.roster-team-card[data-team-id]').forEach((detailsEl) => {
      detailsEl.addEventListener('toggle', () => {
        const tid = detailsEl.dataset.teamId;
        if (!tid) return;
        if (detailsEl.open) {
          openTeamCards.add(tid);
          closedTeamCards.delete(tid);
        } else {
          openTeamCards.delete(tid);
          closedTeamCards.add(tid);
        }
      });
    });

    root.querySelectorAll('[data-rm-select-team-ready]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tid = btn.dataset.rmSelectTeamReady;
        previewOpen = false;
        for (const c of simulation?.candidates || []) {
          if (c.team_id === tid && c.status === 'ready') {
            selectionMap.set(keyOf(c.team_id, c.player_id), { selected: true });
          }
        }
        statusBanner = '';
        render();
      });
    });

    root.querySelectorAll('[data-rm-select]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const k = cb.dataset.rmSelect;
        const prev = selectionMap.get(k) || {};
        const reason = prev.reason || batchReviewReason;
        selectionMap.set(k, { ...prev, selected: cb.checked, reason });
        previewOpen = false;
        render();
      });
    });

    root.querySelectorAll('[data-rm-pos]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const k = sel.dataset.rmPos;
        const prev = selectionMap.get(k) || {};
        selectionMap.set(k, { ...prev, position: sel.value });
        if (previewOpen) { previewOpen = false; render(); }
      });
    });

    root.querySelectorAll('[data-rm-reason]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const k = inp.dataset.rmReason;
        const prev = selectionMap.get(k) || {};
        selectionMap.set(k, { ...prev, reason: inp.value, manualReason: true });
        if (previewOpen) {
          previewOpen = false;
          root.querySelector('[data-rm-preview-box]')?.remove();
        }
      });
    });
  }

  void loadSimulation();

  return () => {
    disposed = true;
    requestVersion += 1;
  };
}
