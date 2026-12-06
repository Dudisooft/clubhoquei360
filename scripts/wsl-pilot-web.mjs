import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import { root, secrets, work, mainPilot, desktopPilotOrigin } from './staging-runtime.mjs';

const webPort = mainPilot ? 56382 : Number(process.env.CH360_PILOT_WEB_PORT ?? 56380);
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

const fixturePath = path.join(work, 'fixture-public.json');
const fixture = !mainPilot && process.env.CH360_PILOT_SHOW_TEST_DATA !== '1' && fs.existsSync(fixturePath)
  ? JSON.parse(fs.readFileSync(fixturePath, 'utf8')) : null;
const files = new Map();
for (const name of fs.readdirSync(root).filter(name => /\.(html|js|css)$/.test(name))) {
  let source = fs.readFileSync(path.join(root, name), 'utf8');
  const client = 'window.supabase.createClient(window.location.origin,' + JSON.stringify(secrets.anonKey) +
    ',{auth:{storageKey:' + JSON.stringify(mainPilot ? 'ch360-ihc-main-auth' : 'ch360-wsl-pilot-auth') + ',detectSessionInUrl:false}})';
  if (name === 'pilot-test-ids.js' && fixture) source = 'export default ' + JSON.stringify({
    clubs: [fixture.club, fixture.foreign], matches: [...fixture.matches, fixture.future], competitions: fixture.comps
  });
  if (name === 'app-client.js') source = 'export const db=' + client + ';';
  if (name.endsWith('.html')) source = source.replace('<html lang="ca">', '<html lang="ca" data-pilot="igualada">');
  if (name === 'historial.js') source = source.replace(/^const db=supabase\.createClient\([^\n]+$/m, 'const db=' + client + ';');
  source = source.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js[^"'\s<]*/g, '/vendor/supabase.js');
  if (/https?:\/\/[^\s"']+\.supabase\.co\b/i.test(source)) throw Error('Hosted Supabase endpoint in ' + name);
  files.set('/' + name, source);
}
for (const name of ['igualada-crest.png', 'manresa-crest.png']) {
  files.set('/' + name, fs.readFileSync(path.join(root, name)));
}
files.set('/vendor/supabase.js', fs.readFileSync(path.join(root, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js')));
const authRoutes = new Set(['POST /auth/v1/token', 'GET /auth/v1/user', 'POST /auth/v1/logout',
  ...(mainPilot?['GET /auth/v1/health','GET /.well-known/ch360-staging','POST /auth/v1/verify','PUT /auth/v1/user','POST /pilot/invitations','POST /pilot/weekly-drive']:[])]);
const contentTypes = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png' };
let revision;
if(mainPilot){
  try{
    const options={cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']};
    const marker=path.join(root,'.git');
    const windowsGitDir=fs.statSync(marker).isFile()
      ? /^gitdir: ([A-Za-z]:[\\/].+)$/m.exec(fs.readFileSync(marker,'utf8'))?.[1].trim() : null;
    const worktreeArgs=windowsGitDir
      ? ['--git-dir='+execFileSync('wslpath',['-u',windowsGitDir],options).trim(),'--work-tree='+root,
        '-c','core.autocrlf=true','-c','core.filemode=false']
      : [];
    const git=(...args)=>execFileSync('git',[...worktreeArgs,...args],options).trim();
    const head=git('rev-parse','HEAD');
    const changes=git('status','--porcelain','--',...Array.from(files.keys(),route=>route.slice(1)).filter(name=>!name.includes('/')));
    if(/^[a-f0-9]{40}$/.test(head))revision=head+(changes?'-modified':'');
  }catch{
    // The pilot can still serve exported files outside a Git working tree.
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
  if(revision)res.setHeader('X-ClubHoquei360-Revision',revision);
  res.setHeader('Content-Type', contentTypes[extension] + (extension === '.png' ? '' : '; charset=utf-8'));
  res.end(req.method === 'HEAD' ? undefined : files.get(staticRoute));
}

http.createServer(serve).listen(webPort, '127.0.0.1');

if (mainPilot) http.createServer(serve).listen(Number(new URL(desktopPilotOrigin).port), '127.0.0.1');
