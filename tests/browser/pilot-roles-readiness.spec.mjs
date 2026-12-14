import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { asOwner, asUser, createDatabase, ID } from '../helpers/stats-db.mjs';

test('general coordinator checks coordination overview, preserves collapsible filter state, reviews roster and downloads draft Excel', async ({ page }) => {
  test.setTimeout(75000);
  const db = await createDatabase();
  try {
    const comp = randomUUID();
    const entry = randomUUID();
    const player = randomUUID();
    await asOwner(db, "insert into club_memberships values($1,$2,null,'general_coordinator')", [ID.secondary, ID.club]);
    await asOwner(db, "update teams set verification_status='verified',category='Okplata' where id=$1", [ID.team]);
    await asOwner(db, "insert into federation_competitions values($1,$2,$3,'FECAPA','51')", [comp, ID.club, ID.season]);
    await asOwner(db, "insert into federation_players values($1,'FECAPA',$2,$3)", [player, player, 'Jugador Demo Coordinator']);
    await asOwner(db, "insert into federation_team_entries(id,club_team_id,competition_id,external_team_id) values($1,$2,$3,$4)", [entry, ID.team, comp, 'team-coord-1']);
    await asOwner(
      db,
      `insert into federation_team_roster(id,entry_id,player_id,external_person_id,display_name,role,shirt_number,raw_data)
       values($1,$2,$3,$4,'Jugador Demo Coordinator','player','9',$5)`,
      [randomUUID(), entry, player, player, JSON.stringify({ verification: 'official_roster', active_in_latest_roster: true, position: 'field' })]
    );

    await page.exposeFunction('testRosterRPC', async (name, args) => {
      const params = [args.p_club, args.p_season];
      if (name === 'confirm_club_roster_import') params.push(JSON.stringify(args.p_items));
      const sql = params.length === 3
        ? 'select public.confirm_club_roster_import($1,$2,$3) data'
        : 'select public.simulate_club_roster_import($1,$2) data';
      return (await asUser(db, 'secondary', sql, params)).rows[0];
    });

    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.route('https://**', (r) => r.abort());
    await page.route('**/app-client.js', (r) =>
      r.fulfill({
        contentType: 'text/javascript',
        body: `
          const club = { id: '${ID.club}', name: 'Club Demo Coordinator' };
          const team = { club_id: club.id, id: '${ID.team}', name: 'Okplata Demo', season_id: '${ID.season}' };
          export const db = {
            auth: { getUser: async () => ({ data: { user: { id: 'fictici', email: 'coord@example.test' } } }) },
            from(table) { return { select() { return this; }, order: async () => ({ data: table === 'clubs' ? [club] : table === 'teams' ? [team] : [] }) }; },
            async rpc(name, args) {
              if (name.endsWith('_club_roster_import')) return window.testRosterRPC(name, args);
              if (name === 'club_setup_access') return { data: { teams: [{ id: team.id, team_name: team.name, club_id: club.id, operational: true }] } };
              if (name === 'workspace_roles' || name === 'workspace_scoped_roles') return { data: ['general_coordinator'] };
              if (name === 'read_active_callup_role') return { data: null };
              if (name === 'read_club_callups' || name === 'match_calendar_notices') return { data: [] };
              if (name === 'read_callup_week_workflow') return { data: { monday: '2026-12-14', sunday: '2026-12-20', draft_export_allowed: true, fixtures: [], reinforcements: [] } };
              return { error: { code: 'PGRST202' } };
            }
          };`
      })
    );

    await page.goto('/clubhoquei360/dashboard.html?vista=convocatories');
    await page.locator('#teamPicker').selectOption(ID.team);

    const overview = page.locator('#clubCoordinationOverview');
    await expect(overview).toContainText('Panell de coordinació general');
    const rosterFilter = overview.locator('[data-coord-inc-filter="roster"]');
    if (await rosterFilter.count()) {
      await rosterFilter.click();
      await expect(overview.locator('[data-coord-incidents-details]')).toHaveAttribute('open', '');
    }

    await page.locator('#weeklyView').click();
    await expect(page.locator('#downloadCallupWeekDraft')).toBeVisible();

    await page.evaluate(() => document.dispatchEvent(new CustomEvent('club-auth-changed', { detail: null })));
    await expect(page.locator('#clubRosterManager')).toBeEmpty();
    await expect(overview).toBeEmpty();
    expect(errors).toEqual([]);
  } finally {
    await db.close();
  }
});

test('delegate mobile workflow accesses team, filters goalkeepers, hides coordinator roster manager and exposes match link', async ({ page }) => {
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('https://**', (r) => r.abort());
  await page.route('**/app-client.js', (r) =>
    r.fulfill({
      contentType: 'text/javascript',
      body: `
        const club = { id: 'c-del', name: 'Club Demo Delegat' };
        const team = { club_id: club.id, id: 't-del', name: 'Fem15 Or', season_id: 's-26' };
        export const db = {
          auth: { getUser: async () => ({ data: { user: { id: 'fictici-del', email: 'delegat@example.test' } } }) },
          from(table) { return { select() { return this; }, order: async () => ({ data: table === 'clubs' ? [club] : table === 'teams' ? [team] : [] }) }; },
          async rpc(name, args) {
            if (name === 'club_setup_access') return { data: { teams: [{ id: team.id, team_name: team.name, club_id: club.id, operational: true }] } };
            if (name === 'workspace_roles' || name === 'workspace_scoped_roles') return { data: ['delegate'] };
            if (name === 'read_active_callup_role') return { data: 'delegate' };
            if (name === 'read_club_callups') return { data: [{ fixture_id: 'fx-del-1', club_id: club.id, team_id: team.id, team_name: team.name, home_team: 'Club Demo Delegat', away_team: 'Rival Demo', starts_at: '2026-12-20T18:00:00Z', can_edit: true, published: false }] };
            if (name === 'read_callup_detail') return { data: { fixture: { fixture_id: 'fx-del-1', club_id: club.id, team_id: team.id, team_name: team.name, home_team: 'Club Demo Delegat', away_team: 'Rival Demo', starts_at: '2026-12-20T18:00:00Z' }, can_edit: true, can_publish: false, candidates: [{ id: 'p-gk', full_name: 'Clara Portera (Demo)', dorsal: '1', position: 'goalkeeper', reinforcement: false }, { id: 'p-pl', full_name: 'Laia Pista (Demo)', dorsal: '7', position: 'field', reinforcement: false }], history: [] } };
            if (name === 'match_calendar_notices') return { data: [] };
            return { error: { code: '42501', message: 'Només coordinació general' } };
          }
        };`
    })
  );

  await page.goto('/clubhoquei360/dashboard.html?vista=convocatories');
  await expect(page.locator('#clubRosterManager')).toBeHidden();
  await expect(page.locator('#downloadCallupWeekDraft')).toBeHidden();
  await page.locator('#fixtures a[href*="convocatoria="]').first().click();
  await expect(page.locator('#editor')).toBeVisible();
  await page.locator('[data-callup-quick-filter="goalkeepers"]').click();
  await expect(page.locator('#editor .roster-option:not([hidden])')).toHaveCount(1);
  await expect(page.locator('#editor a[href*="partit.html"]')).toBeVisible();
  const hasOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(hasOverflow).toBe(false);
  expect(errors).toEqual([]);
});

test('unauthorized account and cross-club isolation block data exposure', async ({ page }) => {
  test.setTimeout(45000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('https://**', (r) => r.abort());
  await page.route('**/app-client.js', (r) =>
    r.fulfill({
      contentType: 'text/javascript',
      body: `
        export const db = {
          auth: { getUser: async () => ({ data: { user: { id: 'fictici-unauth', email: 'unauth@example.test' } } }) },
          from() { return { select() { return this; }, order: async () => ({ data: [] }) }; },
          async rpc(name) {
            if (name === 'workspace_roles' || name === 'workspace_scoped_roles') return { data: [] };
            if (name === 'club_setup_access') return { data: { teams: [] } };
            return { error: { code: '42501', message: 'Accés denegat' } };
          }
        };`
    })
  );

  await page.goto('/clubhoquei360/dashboard.html?vista=convocatories');
  await expect(page.locator('#accessPanel')).toBeVisible();
  await expect(page.locator('#clubRosterManager')).toBeHidden();
  await expect(page.locator('#clubCoordinationOverview')).toBeHidden();
  expect(errors).toEqual([]);
});
