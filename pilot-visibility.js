import fixture from './pilot-test-ids.js';

export const excludedClubs = new Set(fixture.clubs);
export const excludedMatches = new Set(fixture.matches);
export const excludedCompetitions = new Set(fixture.competitions);
export const excludePilotClub = row => !excludedClubs.has(row.club_id);
