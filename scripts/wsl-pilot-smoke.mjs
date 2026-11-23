import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { secrets, work } from './staging-runtime.mjs';

const base = 'http://127.0.0.1:56380';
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

const [principal, otherClub] = await Promise.all([login(accounts.principal), login(accounts.otherclub)]);
const rpc = (name, token, body) => request('/rest/v1/rpc/' + name, { method: 'POST', token, body });
const params = { p_fixture: fixture.matches[0], p_team: fixture.teams[0] };
const read = token => rpc('read_club_callups', token, params);
const before = await read(principal);
assert.equal(before.status, 200, before.data?.message);
const revision = before.data.callup?.revision ?? 0;
const draft = { ...params, p_revision: revision, p_players: [], p_publish: false,
  p_acknowledged: [], p_staff: { coaches: ['Tècnic fictici de la prova ' + revision] } };
const saved = await rpc('save_club_callup_with_staff', principal, draft);
assert.equal(saved.status, 200, saved.data?.message);
const after = await read(principal);
assert.equal(after.status, 200);
assert.ok(after.data.callup);
assert.equal(after.data.callup.revision, revision + 1);
assert.equal(after.data.callup.revision, saved.data.revision);
assert.equal(after.data.callup.published, false);
for (const result of [await read(otherClub), await rpc('save_club_callup_with_staff', otherClub, draft)]) {
  assert.equal(result.status, 403);
  assert.equal(result.data.code, '42501');
}
for (const route of ['/auth/v1/admin/users', '/pg', '/storage/v1/bucket', '/.env', '/scripts/staging-runtime.mjs']) {
  assert.equal((await fetch(base + route)).status, 404, route);
}
assert.equal((await request('/auth/v1/signup', { method: 'POST', body: {} })).status, 404);
console.log('PASS Auth GoTrue · lectura i escriptura de convocatòria · aïllament entre clubs · rutes administratives bloquejades');
