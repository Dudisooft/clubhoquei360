/**
 * ClubHoquei360 — Avaluador universal de cobertura funcional per club
 * Reutilitzable per a qualsevol club, categoria, temporada i rol sense equips hardcodejats.
 */

export const COVERAGE_STATUS = Object.freeze({
  OK: 'ok',
  APP_ERROR: 'app_error',
  MISSING_FEDERATION_DATA: 'missing_federation_data',
  PENDING_VALIDATION: 'pending_validation',
  NOT_APPLICABLE: 'not_applicable',
  ACCESS_RESTRICTED_OK: 'access_restricted_ok'
});

export const COVERAGE_DIMENSIONS = Object.freeze([
  'team_access',
  'category_season',
  'roster',
  'players',
  'goalkeepers',
  'reinforcements',
  'calendar',
  'competitions',
  'played_matches',
  'upcoming_matches',
  'callups',
  'lineups',
  'statistics',
  'permissions'
]);

const VALID_STATUSES = new Set(Object.values(COVERAGE_STATUS));

function evaluateDimension(dim, team, clubId, permissionsContext) {
  const override = team?.dimensions?.[dim];
  if (override && VALID_STATUSES.has(override)) {
    return override;
  }

  const crossClubLeak = Boolean(team?.club_id && clubId && team.club_id !== clubId);
  if (dim === 'permissions') {
    if (crossClubLeak || team?.permission_leak || team?.unexpected_access) {
      return COVERAGE_STATUS.APP_ERROR;
    }
    if (team?.access === 'denied') {
      return permissionsContext?.expectedDenied === false
        ? COVERAGE_STATUS.APP_ERROR
        : COVERAGE_STATUS.ACCESS_RESTRICTED_OK;
    }
    return COVERAGE_STATUS.OK;
  }

  if (crossClubLeak) {
    return COVERAGE_STATUS.APP_ERROR;
  }

  if (team?.errors?.[dim]) {
    return COVERAGE_STATUS.APP_ERROR;
  }

  switch (dim) {
    case 'team_access':
      if (team?.access === 'denied') {
        return permissionsContext?.expectedDenied === false
          ? COVERAGE_STATUS.APP_ERROR
          : COVERAGE_STATUS.ACCESS_RESTRICTED_OK;
      }
      return team?.access_error ? COVERAGE_STATUS.APP_ERROR : COVERAGE_STATUS.OK;

    case 'category_season':
      if (team?.pending_validation) return COVERAGE_STATUS.PENDING_VALIDATION;
      return team?.category && (team?.season_id || team?.season)
        ? COVERAGE_STATUS.OK
        : COVERAGE_STATUS.MISSING_FEDERATION_DATA;

    case 'roster':
      if (team?.roster_error) return COVERAGE_STATUS.APP_ERROR;
      if (team?.roster_status === 'access_denied') return COVERAGE_STATUS.ACCESS_RESTRICTED_OK;
      if (team?.roster_pending) return COVERAGE_STATUS.PENDING_VALIDATION;
      return Number(team?.roster_count ?? team?.players_count ?? 0) > 0
        ? COVERAGE_STATUS.OK
        : COVERAGE_STATUS.MISSING_FEDERATION_DATA;

    case 'players':
      if (team?.roster_pending) return COVERAGE_STATUS.PENDING_VALIDATION;
      return Number(team?.players_count ?? team?.roster_count ?? 0) > 0
        ? COVERAGE_STATUS.OK
        : COVERAGE_STATUS.MISSING_FEDERATION_DATA;

    case 'goalkeepers':
      if (Number(team?.goalkeepers_count ?? 0) > 0) return COVERAGE_STATUS.OK;
      if (Number(team?.players_count ?? team?.roster_count ?? 0) > 0) {
        return COVERAGE_STATUS.PENDING_VALIDATION;
      }
      return COVERAGE_STATUS.MISSING_FEDERATION_DATA;

    case 'reinforcements':
      if (team?.reinforcements_error) return COVERAGE_STATUS.APP_ERROR;
      if (team?.reinforcements_restricted) return COVERAGE_STATUS.ACCESS_RESTRICTED_OK;
      if (team?.reinforcements_applicable === false) return COVERAGE_STATUS.NOT_APPLICABLE;
      if (typeof team?.reinforcements_available === 'boolean') return COVERAGE_STATUS.OK;
      return COVERAGE_STATUS.NOT_APPLICABLE;

    case 'calendar':
      if (team?.calendar_error) return COVERAGE_STATUS.APP_ERROR;
      return Number(team?.calendar_count ?? 0) > 0
        ? COVERAGE_STATUS.OK
        : COVERAGE_STATUS.MISSING_FEDERATION_DATA;

    case 'competitions':
      return Number(team?.competitions_count ?? 0) > 0
        ? COVERAGE_STATUS.OK
        : COVERAGE_STATUS.MISSING_FEDERATION_DATA;

    case 'played_matches':
      if (Number(team?.played_matches_count ?? 0) > 0) return COVERAGE_STATUS.OK;
      return team?.season_started === false
        ? COVERAGE_STATUS.NOT_APPLICABLE
        : COVERAGE_STATUS.MISSING_FEDERATION_DATA;

    case 'upcoming_matches':
      if (team?.upcoming_pending_schedule) return COVERAGE_STATUS.PENDING_VALIDATION;
      return Number(team?.upcoming_matches_count ?? 0) > 0
        ? COVERAGE_STATUS.OK
        : COVERAGE_STATUS.MISSING_FEDERATION_DATA;

    case 'callups':
      if (team?.callups_error) return COVERAGE_STATUS.APP_ERROR;
      if (team?.callups_access === 'denied') return COVERAGE_STATUS.ACCESS_RESTRICTED_OK;
      if (team?.callups_ready === true || Number(team?.upcoming_matches_count ?? 0) > 0) {
        return COVERAGE_STATUS.OK;
      }
      return COVERAGE_STATUS.NOT_APPLICABLE;

    case 'lineups':
      if (Number(team?.official_lineups_count ?? 0) > 0) return COVERAGE_STATUS.OK;
      if (Number(team?.played_matches_count ?? 0) === 0) return COVERAGE_STATUS.NOT_APPLICABLE;
      return team?.lineups_pending
        ? COVERAGE_STATUS.PENDING_VALIDATION
        : COVERAGE_STATUS.MISSING_FEDERATION_DATA;

    case 'statistics':
      if (team?.stats_available === true) return COVERAGE_STATUS.OK;
      if (team?.stats_applicable === false || Number(team?.played_matches_count ?? 0) === 0) {
        return COVERAGE_STATUS.NOT_APPLICABLE;
      }
      return COVERAGE_STATUS.MISSING_FEDERATION_DATA;

    default:
      return COVERAGE_STATUS.NOT_APPLICABLE;
  }
}

export function evaluateClubCoverage(snapshot = {}) {
  const clubId = String(snapshot?.club?.id || snapshot?.clubId || 'club-sense-id');
  const clubName = String(snapshot?.club?.name || snapshot?.clubName || clubId);
  const role = String(snapshot?.role || 'general_coordinator');
  const permissionsContext = snapshot?.permissionsContext || {};
  const rawTeams = Array.isArray(snapshot?.teams) ? snapshot.teams : [];

  const statusBreakdown = {
    [COVERAGE_STATUS.OK]: 0,
    [COVERAGE_STATUS.APP_ERROR]: 0,
    [COVERAGE_STATUS.MISSING_FEDERATION_DATA]: 0,
    [COVERAGE_STATUS.PENDING_VALIDATION]: 0,
    [COVERAGE_STATUS.NOT_APPLICABLE]: 0,
    [COVERAGE_STATUS.ACCESS_RESTRICTED_OK]: 0
  };

  const availableFeaturesSet = new Set();
  const incidentsByTeam = [];
  let teamsVerified = 0;
  let incompleteDataCount = 0;
  let pendingValidationCount = 0;
  let functionalErrorsCount = 0;
  let permissionErrorsCount = 0;

  const evaluatedTeams = rawTeams.map((team, idx) => {
    const teamId = String(team?.id || team?.team_id || `team-${idx + 1}`);
    const teamName = String(team?.name || team?.team_name || teamId);
    const dimensions = {};
    const teamIncidents = [];
    let hasAppError = false;

    for (const dim of COVERAGE_DIMENSIONS) {
      const st = evaluateDimension(dim, team, clubId, permissionsContext);
      dimensions[dim] = st;
      statusBreakdown[st] += 1;

      if (st === COVERAGE_STATUS.OK) {
        availableFeaturesSet.add(dim);
      } else if (st === COVERAGE_STATUS.APP_ERROR) {
        hasAppError = true;
        functionalErrorsCount += 1;
        if (dim === 'permissions' || dim === 'team_access') {
          permissionErrorsCount += 1;
        }
        teamIncidents.push({ dimension: dim, status: st });
      } else if (st === COVERAGE_STATUS.MISSING_FEDERATION_DATA) {
        incompleteDataCount += 1;
        teamIncidents.push({ dimension: dim, status: st });
      } else if (st === COVERAGE_STATUS.PENDING_VALIDATION) {
        pendingValidationCount += 1;
        teamIncidents.push({ dimension: dim, status: st });
      }
    }

    if (!hasAppError) {
      teamsVerified += 1;
    }

    if (teamIncidents.length > 0) {
      incidentsByTeam.push({
        teamId,
        teamName,
        category: team?.category || '',
        seasonId: team?.season_id || team?.season || '',
        incidents: teamIncidents
      });
    }

    return {
      teamId,
      teamName,
      category: team?.category || '',
      seasonId: team?.season_id || team?.season || '',
      dimensions,
      incidents: teamIncidents
    };
  });

  let overallStatus = 'ok';
  if (functionalErrorsCount > 0 || permissionErrorsCount > 0) {
    overallStatus = 'failed';
  } else if (incompleteDataCount > 0 || pendingValidationCount > 0 || rawTeams.length === 0) {
    overallStatus = 'warnings';
  }

  return {
    clubId,
    clubName,
    evaluatedAt: snapshot?.evaluatedAt || new Date().toISOString(),
    role,
    teamsDetected: rawTeams.length,
    teamsVerified,
    availableFeatures: [...availableFeaturesSet],
    incidentsByTeam,
    incompleteDataCount,
    pendingValidationCount,
    functionalErrorsCount,
    permissionErrorsCount,
    statusBreakdown,
    overallStatus,
    teams: evaluatedTeams
  };
}

export function formatClubCoverageMarkdown(report) {
  const lines = [
    `# Informe de cobertura funcional — ${report.clubName} (${report.clubId})`,
    `- **Rol avaluat:** \`${report.role}\``,
    `- **Resultat global:** \`${report.overallStatus}\``,
    `- **Equips detectats / verificats:** ${report.teamsDetected} / ${report.teamsVerified}`,
    `- **Funcionalitats disponibles:** ${report.availableFeatures.length ? report.availableFeatures.join(', ') : 'cap'}`,
    `- **Dades federatives absents:** ${report.incompleteDataCount}`,
    `- **Pendents de validació:** ${report.pendingValidationCount}`,
    `- **Errors funcionals / permisos:** ${report.functionalErrorsCount} / ${report.permissionErrorsCount}`,
    ''
  ];

  if (report.incidentsByTeam.length) {
    lines.push('## Incidències per equip');
    for (const item of report.incidentsByTeam) {
      const detail = item.incidents.map((inc) => `${inc.dimension}: ${inc.status}`).join('; ');
      lines.push(`- **${item.teamName}** (${item.category || 'sense categoria'}): ${detail}`);
    }
  } else {
    lines.push('## Incidències per equip', '- Cap incidència detectada.');
  }

  return lines.join('\n');
}
