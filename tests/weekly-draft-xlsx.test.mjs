import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import {
  weeklyCallupRows,
  weeklyCallupWorkbook,
  weeklyDraftCallupRows,
  weeklyDraftFilename
} from '../callup-xlsx.js';
import { clubWeeklyCallupLayout, clubWeeklyDraftCallupLayout } from '../callup-xlsx-template.js';
import { calendarSources } from '../calendar-coordination-defaults.js';
import { ID, asOwner, asUser, createDatabase } from './helpers/stats-db.mjs';
import { seedCallups, callupIds } from './helpers/callup-db.mjs';

async function rpc(db, user, sql, args = []) {
  return (await asUser(db, user, 'select ' + sql + ' as data', args)).rows[0].data;
}

test('draft XLSX marks ESBORRANY in filename, sheet, banner and column without touching published export', async () => {
  const fixtures = [
    {
      team_name: 'Infantil A',
      home_team: 'Club Demo A',
      away_team: 'Rival Demo',
      starts_at: '2026-12-08T18:30:00+01:00',
      competition_name: 'Infantil Preferent (Demo)',
      round: 'Jornada 12',
      venue: 'Pavelló Fictici',
      published: false,
      draft_players: [
        { full_name: '=Jugador Prova', dorsal: '07', reinforcement: true, origin_team: 'Aleví A' }
      ]
    },
    {
      team_name: 'Júnior A',
      published: true,
      published_players: [{ full_name: 'Nom Publicat' }]
    }
  ];

  assert.equal(weeklyDraftFilename('2026-12-07'), 'convocatories-ESBORRANY-2026-12-07.xlsx');

  const draftRows = weeklyDraftCallupRows(fixtures);
  assert.match(draftRows[0][0], /^ESBORRANY/);
  assert.equal(draftRows[1][0], 'Estat');
  assert.equal(draftRows[2][0], 'ESBORRANY');
  assert.equal(draftRows[2][5], '=Jugador Prova');
  assert.equal(draftRows.length, 3, 'No ha d’incloure partits ja publicats al llibre d’esborranys');

  // L'exportació habitual de publicades resta intacta i exclou esborranys
  const pubRows = weeklyCallupRows(fixtures);
  assert.equal(pubRows.length, 2);
  assert.equal(pubRows[1][4], 'Nom Publicat');

  const workbook = weeklyCallupWorkbook(draftRows, {
    sheetName: 'ESBORRANY 2026-12-07',
    headers: [1],
    draftBannerRows: [0]
  });
  const bytes = new DataView(await workbook.arrayBuffer());
  assert.equal(bytes.getUint32(0, true), 0x04034b50);
  assert.equal(bytes.getUint32(bytes.byteLength - 22, true), 0x06054b50);

  const contents = await workbook.text();
  assert.match(contents, /sheet name="ESBORRANY 2026-12-07"/);
  assert.match(contents, /<c r="A1" s="3" t="inlineStr"><is><t xml:space="preserve">ESBORRANY/);
  assert.match(contents, /<c r="A3" t="inlineStr"><is><t xml:space="preserve">ESBORRANY<\/t>/);
  assert.match(contents, /<c r="F3" t="inlineStr"><is><t xml:space="preserve">=Jugador Prova<\/t>/);
  assert.doesNotMatch(contents, /Nom Publicat|<f>/);
});

test('clubWeeklyDraftCallupLayout builds matrix with ESBORRANY banner and keeps published template untouched', async () => {
  const { clubId, teams } = calendarSources[0];
  const draftFixture = {
    club_id: clubId,
    team_id: teams[17].teamId,
    team_name: teams[17].teamName,
    published: false,
    home_team: 'Local Fictici',
    away_team: 'Visitant Fictici',
    starts_at: '2026-12-09T19:30Z',
    venue: 'Pista Fictícia',
    draft_players: [{ full_name: 'Jugador Esborrany', dorsal: '14', reinforcement: false }],
    draft_staff: { coaches: ['Tècnic Demo'], delegates: ['Delegat Demo'] }
  };
  const publishedFixture = {
    ...draftFixture,
    published: true,
    published_players: [{ full_name: 'Jugador Publicat', dorsal: '09' }],
    draft_players: undefined
  };

  const draftLayout = clubWeeklyDraftCallupLayout(
    clubId,
    '2026-12-07',
    [draftFixture, publishedFixture, { ...draftFixture, club_id: 'foreign-club' }],
    teams.map((t) => t.teamId)
  );
  assert.ok(draftLayout);
  assert.equal(draftLayout.sheetName, 'ESBORRANY 2026-12-07');
  assert.deepEqual(draftLayout.draftBannerRows, [0, 1]);
  assert.match(draftLayout.rows[0][0], /ESBORRANY/);

  const xml = await weeklyCallupWorkbook(draftLayout.rows, draftLayout).text();
  assert.match(xml, /ESBORRANY/);
  assert.match(xml, /#14 Jugador Esborrany/);
  assert.doesNotMatch(xml, /Jugador Publicat|foreign-club/);

  const pubLayout = clubWeeklyCallupLayout(
    clubId,
    '2026-12-07',
    [draftFixture, publishedFixture],
    teams.map((t) => t.teamId)
  );
  const pubXml = await weeklyCallupWorkbook(pubLayout.rows, pubLayout).text();
  assert.match(pubXml, /#09 Jugador Publicat/);
  assert.doesNotMatch(pubXml, /Jugador Esborrany/);
});

test('dashboard.html and club-dashboard.js wire coordinator draft Excel button cleanly', () => {
  const html = readFileSync(new URL('../dashboard.html', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../club-dashboard.js', import.meta.url), 'utf8');
  assert.match(html, /id="downloadCallupWeek"[^>]*>Descarrega les convocatòries XLSX</);
  assert.match(html, /id="downloadCallupWeekDraft"[^>]*>Descarrega Excel de l’esborrany</);
  assert.match(js, /read_callup_week_draft_export/);
  assert.match(js, /weeklyDraftFilename/);
});

test('server-side draft export enforces club coordinator permission, preserves draft state and blocks delegates and other clubs', async (t) => {
  const db = await createDatabase();
  t.after(() => db.close());
  await seedCallups(db);

  await asOwner(
    db,
    'insert into public.club_memberships values ($1,$2,$3,\'delegate\'),($4,$2,$3,\'coach\')',
    [ID.delegate, ID.club, ID.team, ID.coach]
  );

  // Create a second isolated club where ID.alien is general_coordinator
  const otherClub = randomUUID();
  const otherSeason = randomUUID();
  await asOwner(db, 'insert into clubs(id,name) values($1,$2)', [otherClub, 'Club Extern Fictici']);
  await asOwner(db, "insert into seasons(id,club_id,label) values($1,$2,'2026/27')", [otherSeason, otherClub]);
  await asOwner(db, "insert into club_memberships values($1,$2,null,'general_coordinator')", [ID.alien, otherClub]);

  // Save a draft callup (published = false) as general coordinator (ID.secondary)
  const saved = await rpc(db, 'secondary', 'public.save_club_callup_with_staff($1,$2,$3,$4,$5,$6)', [
    ID.match,
    ID.team,
    0,
    [callupIds.starter],
    false,
    JSON.stringify({ delegates: ['Delegat Fictici'] })
  ]);
  assert.equal(saved.revision, 1);

  const monday = (
    await asOwner(
      db,
      "select date_trunc('week', starts_at at time zone 'Europe/Madrid')::date as monday from public.pilot_matches where id=$1",
      [ID.match]
    )
  ).rows[0].monday;

  // 1. Authorized coordinator of the same club can export the draft
  const exported = await rpc(db, 'secondary', 'public.read_callup_week_draft_export($1,$2)', [monday, ID.club]);
  assert.equal(Array.isArray(exported), true);
  assert.equal(exported.length, 1);
  assert.equal(exported[0].published, false);
  assert.equal(exported[0].revision, 1);
  assert.equal(exported[0].draft_players[0].id, callupIds.starter);

  // 2. Exporting draft must NOT publish, bump revision, create receipts, or create history/notices
  const rowAfter = (
    await asOwner(
      db,
      'select published, revision from app_private.club_callups where fixture_id=$1 and team_id=$2',
      [ID.match, ID.team]
    )
  ).rows[0];
  assert.equal(rowAfter.published, false);
  assert.equal(rowAfter.revision, 1);
  const receiptsAfter = (
    await asOwner(
      db,
      'select count(*)::int as c from app_private.callup_receipts where fixture_id=$1 and team_id=$2',
      [ID.match, ID.team]
    )
  ).rows[0].c;
  assert.equal(receiptsAfter, 0);

  // 3. Delegate of the same club MUST be denied (42501)
  await assert.rejects(
    rpc(db, 'delegate', 'public.read_callup_week_draft_export($1,$2)', [monday, ID.club]),
    { code: '42501' }
  );

  // 4. Coach of the same club MUST be denied (42501)
  await assert.rejects(
    rpc(db, 'coach', 'public.read_callup_week_draft_export($1,$2)', [monday, ID.club]),
    { code: '42501' }
  );

  // Editing a section's callups does not grant weekly draft export.
  await assert.rejects(
    rpc(db, 'external', 'public.read_callup_week_draft_export($1,$2)', [monday, ID.club]),
    { code: '42501' }
  );

  // 5. Coordinator account from another club MUST be denied (42501)
  await assert.rejects(
    rpc(db, 'alien', 'public.read_callup_week_draft_export($1,$2)', [monday, ID.club]),
    { code: '42501' }
  );
});
