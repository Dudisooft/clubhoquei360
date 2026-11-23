import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { root, secrets } from './staging-runtime.mjs';

const files = new Map();
for (const name of fs.readdirSync(root).filter(name => /\.(html|js|css)$/.test(name))) {
  let source = fs.readFileSync(path.join(root, name), 'utf8');
  const client = 'window.supabase.createClient(window.location.origin,' + JSON.stringify(secrets.anonKey) +
    ',{auth:{storageKey:"ch360-wsl-pilot-auth",detectSessionInUrl:false}})';
  if (name === 'app-client.js') source = 'export const db=' + client + ';';
  if (name === 'historial.js') source = source.replace(/^const db=supabase\.createClient\([^\n]+$/m, 'const db=' + client + ';');
  source = source.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js[^"'\s<]*/g, '/vendor/supabase.js');
  if (/https?:\/\/[^\s"']+\.supabase\.co\b/i.test(source)) throw Error('Hosted Supabase endpoint in ' + name);
  files.set('/' + name, source);
}
files.set('/vendor/supabase.js', fs.readFileSync(path.join(root, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js')));
const authRoutes = new Set(['POST /auth/v1/token', 'GET /auth/v1/user', 'POST /auth/v1/logout']);
const contentTypes = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };

function serve(req, res) {
  const request = new URL(req.url, 'http://127.0.0.1:56380');
  const route = request.pathname;
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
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
  res.setHeader('Content-Type', contentTypes[path.extname(staticRoute)] + '; charset=utf-8');
  res.end(req.method === 'HEAD' ? undefined : files.get(staticRoute));
}

http.createServer(serve).listen(56380, '127.0.0.1');
