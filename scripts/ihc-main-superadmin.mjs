import { createHmac } from 'node:crypto';
import { text } from 'node:stream/consumers';
import { mainPilot, secrets, sql } from './staging-runtime.mjs';

const web = 'http://127.0.0.1:56382';
const role = 'platform_superadmin';
const tokenRoute = '/auth/v1/token?grant_type=password';
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
let userId;
let grantAttempted = false;
let session;
let step = 'validació del pilot i de les dades';

async function request(base, route, token, body, method = 'POST') {
  const response = await fetch(base + route, {
    method,
    headers: {
      apikey: secrets.anonKey,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error('HTTP ' + response.status);
  return response.status === 204 ? null : response.json();
}

function setupAccess() {
  return request(web, '/rest/v1/rpc/club_setup_access', session, {});
}

try {
  if (!mainPilot || secrets.projectId !== 'clubhoquei360-ihc-main') throw Error();
  const [inputEmail, password] = (await text(process.stdin)).split(/\r?\n/);
  const email = inputEmail.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith('@ch360.invalid') ||
      email.length > 254 || !password || password.length < 16 || Buffer.byteLength(password) > 72) {
    throw Error('Dades no vàlides.');
  }
  const emailHex = Buffer.from(email).toString('hex');
  const emailSql = `convert_from(decode('${emailHex}','hex'),'UTF8')`;
  if (sql(`select exists(select 1 from auth.users where lower(email)=${emailSql})`) !== 'f') {
    console.error('Aquest correu ja té un compte local. L’alta s’ha aturat abans de modificar-lo.');
    process.exit(1);
  }

  step = 'creació a GoTrue';
  const now = Math.floor(Date.now() / 1000);
  const claims = encode({ alg: 'HS256', typ: 'JWT' }) + '.' +
    encode({ role: 'service_role', exp: now + 60 });
  const adminToken = claims + '.' + createHmac('sha256', secrets.jwtSecret).update(claims).digest('base64url');
  const account = await request(secrets.apiUrl, '/auth/v1/admin/users', adminToken,
    { email, password, email_confirm: true });
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(account.id)) throw Error();
  userId = account.id;

  step = 'inici de sessió i comprovació dels permisos inicials';
  const login = await request(web, tokenRoute, secrets.anonKey, { email, password });
  session = login.access_token;
  const initialAccess = await setupAccess();
  if (login.user.id !== userId || initialAccess?.global_admin !== false ||
      initialAccess?.teams?.length !== 0) throw Error();
  if (sql(`select exists(select 1 from public.club_memberships where user_id='${userId}')`) !== 'f') throw Error();

  step = 'assignació del rol global i verificació del tauler';
  grantAttempted = true;
  sql(`insert into public.platform_admins (user_id, role, enabled) values ('${userId}', '${role}', true);`);
  const [setup, callups] = await Promise.all([
    setupAccess(),
    request(web, '/rest/v1/rpc/read_club_callups', session, {}),
  ]);
  if (setup?.global_admin !== true || !Array.isArray(callups)) throw Error();
  await request(web, '/auth/v1/logout', session);
  console.log('Alta verificada. Entra al pilot i obre «Superadministració global» al selector del tauler.');
} catch {
  console.error('Alta interrompuda durant la fase de ' + step + '.');
  if (grantAttempted) {
    try {
      sql(`delete from public.platform_admins where user_id='${userId}' and role='${role}';`);
    } catch {
      console.error('No s’ha pogut retirar el rol global. Cal revisar l’alta local abans de reintentar.');
      process.exit(1);
    }
  }
  if (session) {
    try {
      await request(web, '/auth/v1/logout', session);
    } catch {
      // The verification token was never persisted or displayed.
    }
  }
  if (userId || step === 'creació a GoTrue') {
    console.error('Pot haver quedat un compte local sense el rol global. Cal revisar-lo abans de reintentar.');
  }
  process.exitCode = 1;
}
