import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { root, secrets, sql, work } from './staging-runtime.mjs';

import { clubDemos } from '../club-skins.js';

const webPort = Number(process.env.CH360_PILOT_WEB_PORT ?? 56380);
const inventory = JSON.parse(fs.readFileSync(path.join(root, 'docs/ihc-inventory-2026-27.json'), 'utf8'));
const calendar = fs.readFileSync(path.join(root, 'docs/ihc-rfep-calendar-2026-11-10.json'), 'utf8');
const publicSources = new Map([
  ['/pilot/igualada-inventory', JSON.stringify({
    verifiedAt: inventory.verified_at,
    entries: inventory.entries.map(entry =>
      [entry.competition_name, entry.team_name, entry.federation, entry.competition_id, entry.team_id])
  })],
  ['/pilot/igualada-calendar', calendar]
]);

const files = new Map();
for (const name of fs.readdirSync(root).filter(name => /\.(html|js|css)$/.test(name))) {
  let source = fs.readFileSync(path.join(root, name), 'utf8');
  const client = 'window.supabase.createClient(window.location.origin,' + JSON.stringify(secrets.anonKey) +
    ',{auth:{storageKey:"ch360-wsl-pilot-auth",detectSessionInUrl:false}})';
  if (name === 'app-client.js') source = 'export const db=' + client + ';';
  if (name === 'dashboard.html') source = source.replace('<html lang="ca">', '<html lang="ca" data-pilot="igualada">');
  if (name === 'historial.js') source = source.replace(/^const db=supabase\.createClient\([^\n]+$/m, 'const db=' + client + ';');
  source = source.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js[^"'\s<]*/g, '/vendor/supabase.js');
  if (/https?:\/\/[^\s"']+\.supabase\.co\b/i.test(source)) throw Error('Hosted Supabase endpoint in ' + name);
  files.set('/' + name, source);
}
for (const name of ['igualada-crest.png', 'manresa-crest.png']) {
  files.set('/' + name, fs.readFileSync(path.join(root, name)));
}
files.set('/vendor/supabase.js', fs.readFileSync(path.join(root, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js')));
const authRoutes = new Set(['POST /auth/v1/token', 'GET /auth/v1/user', 'POST /auth/v1/logout']);
const contentTypes = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png' };

// The preview includes only the original synthetic fixture IDs and safe display fields.
const seed = JSON.parse(fs.readFileSync(path.join(work, 'fixture-public.json'), 'utf8'));
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const uuidList = ids => ids.map(id => {
  if (!uuid.test(id)) throw Error('Invalid synthetic fixture identifier');
  return "'" + id + "'::uuid";
}).join(',');
const demoFixtures = JSON.parse(sql(`
  select coalesce(json_agg(f order by f.starts_at,f.fixture_id),'[]') from (
    select fixture_id, team_id, club_id, team_name, home_team, away_team, starts_at
    from app_private.callup_fixtures
    where fixture_id in (${uuidList([...seed.matches, seed.future])})
      and team_id in (${uuidList(seed.teams)})
      and club_id in (${uuidList([seed.club, seed.foreign])})
  ) f`));

async function serveDemoFixtures(req, res, demoId) {
  const authorization = req.headers.authorization;
  if (!authorization) return res.writeHead(401).end();
  try {
    const role = await fetch(secrets.apiUrl + '/rest/v1/rpc/club_setup_access', {
      method: 'POST',
      headers: { authorization, apikey: secrets.anonKey, 'content-type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(10000)
    });
    if (!role.ok || (await role.json())?.global_admin !== true) return res.writeHead(403).end();
    const clubId = demoId === 'igualada' && clubDemos.igualada.pilotClubId;
    if (!clubId) return res.writeHead(404).end();
    const fixtures = demoFixtures.filter(fixture => fixture.club_id === clubId);
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(fixtures));
  } catch {
    res.writeHead(502).end();
  }
}

function serve(req, res) {
  const request = new URL(req.url, 'http://127.0.0.1:' + webPort);
  const route = request.pathname;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (publicSources.has(route) && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(publicSources.get(route));
    return;
  }
  if (route === '/pilot/demo-fixtures' && req.method === 'GET') {
    void serveDemoFixtures(req, res, request.searchParams.get('club'));
    return;
  }
  if (authRoutes.has(req.method + ' ' + route) ||
      (/^\/rest\/v1\/(?:rpc\/)?[a-z][a-z0-9_]*$/.test(route) && ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE'].includes(req.method))) {
    // Forward only client headers. Supabase authorizes each request with the user's JWT and RLS.
    const headers = {};
    for (const name of ['apikey', 'authorization', 'content-type', 'prefer', 'range', 'range-unit', 'accept', 'x-supabase-api-version']) {
      if (req.headers[name]) headers[name] = req.headers[name];
    }
    const proxy = http.request(secrets.apiUrl + route + request.search, { method: req.method, headers }, upstream => {
      res.writeHead(upstream.statusCode, upstream.headers);
      upstream.pipe(res);
    });
    proxy.setTimeout(30000, () => proxy.destroy());
    proxy.on('error', () => {
      if (!res.headersSent) res.statusCode = 502;
      res.end();
    });
    res.on('close', () => proxy.destroy());
    req.pipe(proxy);
    return;
  }
  const staticRoute = route === '/' ? '/dashboard.html' : route;
  if (!['GET', 'HEAD'].includes(req.method) || !files.has(staticRoute)) {
    res.writeHead(404).end();
    return;
  }
  const extension = path.extname(staticRoute);
  res.setHeader('Content-Type', contentTypes[extension] + (extension === '.png' ? '' : '; charset=utf-8'));
  res.end(req.method === 'HEAD' ? undefined : files.get(staticRoute));
}

http.createServer(serve).listen(webPort, '127.0.0.1');
