import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { secrets, sql, work } from './staging-runtime.mjs';

const port = process.env.CH360_PILOT_WEB_PORT ?? '56380';
if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw Error('Port local invàlid');
const base = 'http://127.0.0.1:' + port;
const readState = name => JSON.parse(fs.readFileSync(path.join(work, name), 'utf8'));
const accounts = readState('accounts-private.json');
const fixture = readState('fixture-public.json');

async function request(route, { method = 'GET', body, token = secrets.anonKey } = {}) {
  const response = await fetch(base + route, {
    method,
    headers: { apikey: secrets.anonKey, authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000)
  });
  const result = await response.text();
  return { status: response.status, data: result ? JSON.parse(result) : null };
}

async function login(account) {
  const { email, password } = account;
  const { status, data } = await request('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
  assert.equal(status, 200);
  assert.equal(data.user.id, account.id);
  return data.access_token;
}

const [principal, section, coach, delegate, otherClub, admin] = await Promise.all(
  ['principal', 'section', 'coach', 'delegate', 'otherclub', 'root'].map(role => login(accounts[role]))
);
const rpc = (name, token, body) => request('/rest/v1/rpc/' + name, { method: 'POST', token, body });
const [match, starter, reinforcement] = Array.from({ length: 3 }, randomUUID);
const team = fixture.teams[5];
const params = { p_fixture: match, p_team: team };
const read = token => rpc('read_callup_workflow', token, params);
const save = (token, revision, publish) => rpc('save_club_callup_with_staff', token, {
  ...params, p_revision: revision, p_players: [starter, reinforcement], p_publish: publish,
  p_acknowledged: [], p_staff: { delegates: ['Delegat fictici'] }
});
const acknowledge = token => rpc('acknowledge_callup', token, { ...params, p_revision: 2 });
const reinforce = token => rpc('request_callup_reinforcement', token, {
  ...params, p_player: reinforcement, p_reason: 'Manca una jugadora disponible'
});
function expectStatus(result, status, label) {
  assert.equal(result.status, status, label + ' ' + (result.data?.message || ''));
  if (status === 403) assert.equal(result.data.code, '42501', label);
  return result.data;
}
assert.equal(sql('select project_id from app_private.staging_identity'), secrets.projectId);
assert.equal(sql("select to_regclass('app_private.callup_reinforcement_requests') is not null"), 't',
  'Cal arrencar el pilot amb la migració de jerarquia abans de fer la prova');
sql(`begin;
  insert into public.federation_matches(id,group_id,home_team,away_team,federation_start_at,raw_data)
    values('${match}','${fixture.groups[5]}','Equip fictici','Rival fictici',now()+interval '2 days','{}');
  insert into public.federation_match_teams values('${match}','${fixture.entries[5]}','home');
  insert into app_private.callup_roster(id,team_id,full_name,position) values
    ('${starter}','${team}','Portera fictícia','goalkeeper'),
    ('${reinforcement}','${fixture.teams[4]}','Reforç fictici','field');
  insert into app_private.callup_eligibility values('${team}','${reinforcement}');
  commit;`);
try {
  expectStatus(await reinforce(delegate), 403, 'delegat demana reforç');
  expectStatus(await reinforce(coach), 204, 'entrenador demana reforç');
  expectStatus(await save(coach, 0, false), 403, 'entrenador prepara');
  assert.equal(expectStatus(await save(section, 0, false), 200, 'secció prepara').revision, 1);
  expectStatus(await read(delegate), 403, 'delegat llegeix proposta');
  expectStatus(await read(otherClub), 403, 'altre club llegeix proposta');
  for (const [label, token] of Object.entries({ section, coach, delegate, otherClub, admin })) {
    expectStatus(await save(token, 1, true), 403, label + ' publica');
  }
  assert.equal(expectStatus(await save(principal, 1, true), 200, 'coordinació general publica').revision, 2);
  expectStatus(await acknowledge(coach), 403, 'entrenador confirma');
  expectStatus(await acknowledge(otherClub), 403, 'altre club confirma');
  expectStatus(await acknowledge(delegate), 200, 'delegat confirma');
  const published = expectStatus(await read(delegate), 200, 'delegat llegeix publicació');
  assert.equal(published.callup.revision, 2);
  assert.equal(published.receipts.length, 1);
  expectStatus(await read(otherClub), 403, 'altre club llegeix publicació');
} finally {
  sql(`begin;
    delete from app_private.callup_reinforcement_requests where fixture_id='${match}';
    delete from app_private.callup_receipts where fixture_id='${match}';
    delete from app_private.club_callup_history where fixture_id='${match}';
    delete from app_private.club_callups where fixture_id='${match}';
    delete from app_private.callup_eligibility where player_id='${reinforcement}';
    delete from app_private.callup_roster where id in ('${starter}','${reinforcement}');
    delete from public.federation_match_teams where match_id='${match}';
    delete from public.federation_matches where id='${match}';
    commit;`);
}
for (const route of ['/auth/v1/admin/users', '/pg', '/storage/v1/bucket', '/.env', '/scripts/staging-runtime.mjs']) {
  assert.equal((await fetch(base + route)).status, 404, route);
}
assert.equal((await request('/auth/v1/signup', { method: 'POST', body: {} })).status, 404);
console.log('PASS GoTrue/PostgREST · reforç, proposta, publicació i recepció per rol · aïllament entre clubs · rutes administratives bloquejades');
