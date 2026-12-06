import assert from 'node:assert/strict';
import test from 'node:test';

// Read-only part of the Antigravity C6 acceptance plan. The exact pilot
// origin prevents a linked or production configuration from being used.
const configured = process.env.CH360_PILOT_URL?.replace(/\/$/, '');
const pilot = configured;
const skip = !configured && 'Requereix CH360_PILOT_URL';
if (configured && !['http://127.0.0.1:56382','http://127.0.0.1:46382'].includes(configured)) throw Error('Aquesta prova requereix el pilot principal en loopback.');

async function request(path) {
  return fetch(pilot + path, {redirect:'error', signal:AbortSignal.timeout(10000)});
}

test('C6-B1 · les pantalles reals serveixen la mateixa revisió', {skip}, async () => {
  const revisions = new Set();
  for (const entry of ['dashboard.html','historial.html','partit-consulta.html','avancat.html','base.html']) {
    const response = await request('/' + entry);
    assert.equal(response.status, 200);
    revisions.add(response.headers.get('x-clubhoquei360-revision'));
    await response.body?.cancel();
  }
  assert.equal(revisions.size, 1);
  assert.match([...revisions][0] || '', /^[a-f0-9]{40}$/);
});

test('C6-B2 · el catàleg i les estadístiques requereixen autenticació', {skip}, async () => {
  for (const [table,column] of [['teams','id'],['stats_matches','match_id']]) {
    const response = await request('/rest/v1/' + table + '?select=' + column + '&limit=1');
    assert.equal(response.status, 401);
    await response.body?.cancel();
  }
});
