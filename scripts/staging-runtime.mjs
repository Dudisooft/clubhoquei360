// Real local PostgreSQL + Supabase GoTrue + PostgREST. No PGlite, no fabricated user JWTs.
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {spawnSync} from 'node:child_process';
import {assertLocalStaging,LOCAL_PROJECT,LOCAL_API,LOCAL_DB} from './staging-safety.mjs';
export const mainPilot = process.env.CH360_IHC_MAIN === '1';
const prefix = mainPilot ? 'ch360_ihc_main' : 'ch360_3a3';
export const projectId = mainPilot ? 'clubhoquei360-ihc-main' : LOCAL_PROJECT;
export const apiPort = mainPilot ? 56327 : 56321;
export const siteUrl = 'http://127.0.0.1:' + (mainPilot ? 56382 : 56380);
export const desktopPilotOrigin = 'http://127.0.0.1:46382';
export const authName = prefix + '_auth', restName = prefix + '_rest';
const apiUrl = mainPilot ? 'http://127.0.0.1:56327' : LOCAL_API;
const dbUrl = mainPilot ? 'postgresql://127.0.0.1/postgres' : LOCAL_DB;
function assertRuntime(config) {
 if (!mainPilot) return assertLocalStaging(config);
 if (config.projectId !== projectId || config.apiUrl !== apiUrl || config.dbUrl !== dbUrl) throw Error('Invalid IHC main pilot identity.');
}
if (mainPilot && (process.platform !== 'linux' || process.env.CH360_STAGING_WORK)) throw Error('The main pilot requires Linux and its dedicated state directory.');
export const root = fileURLToPath(new URL('..', import.meta.url));
export const work = mainPilot ? path.join(process.env.HOME, '.local/state/clubhoquei360-ihc-main') : (process.env.CH360_STAGING_WORK ?? path.join(root,'work/staging-3a3'));
export const network = prefix + '_isolated', dbName = prefix + '_db';
fs.mkdirSync(work, {recursive:true, mode:0o700});
if (mainPilot) {
 const state = fs.lstatSync(work);
 if (!state.isDirectory() || state.uid !== process.getuid() || (state.mode & 0o777) !== 0o700) throw Error('IHC pilot state must be a private directory.');
}
export const env={...process.env};for(const k of ['DOCKER_HOST','DOCKER_CONTEXT','DOCKER_TLS','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH'])delete env[k];
export function docker(args,{input,allowFailure=false,extraEnv={}}={}){const r=spawnSync('docker',['--host=unix:///var/run/docker.sock',...args],{env:{...env,...extraEnv},input,encoding:'utf8',maxBuffer:8e6});if(r.status&&!allowFailure)throw Error('Local Docker command failed ('+args[0]+'); private diagnostic: '+(r.stderr||'').replace(/:\/\/[^/@\s]+:[^/@\s]+@/g,'://[redacted]@').slice(-500));return r;}
const secretFile=path.join(work,'runtime-private.json');
if(!fs.existsSync(secretFile)){const jwtSecret=crypto.randomBytes(48).toString('hex');const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');const body=enc({alg:'HS256',typ:'JWT'})+'.'+enc({role:'anon',iss:'ch360-local-infrastructure',exp:Math.floor(Date.now()/1000)+30*86400});const anonKey=body+'.'+crypto.createHmac('sha256',jwtSecret).update(body).digest('base64url');fs.writeFileSync(secretFile,JSON.stringify({projectId,apiUrl,dbUrl,jwtSecret,dbPassword:crypto.randomBytes(24).toString('hex'),authPassword:crypto.randomBytes(24).toString('hex'),restPassword:crypto.randomBytes(24).toString('hex'),anonKey}),{mode:0o600});}
export const secrets=JSON.parse(fs.readFileSync(secretFile,'utf8'));assertRuntime(secrets);
export function sql(query){assertRuntime(secrets);const inspected=JSON.parse(docker(['inspect',dbName]).stdout)[0];if(inspected.Config.Labels?.['ch360.staging']!==projectId)throw Error('Refusing SQL on an unmarked database.');return docker(['exec','-i','-e','PGPASSWORD',dbName,'psql','-h','127.0.0.1','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-At'],{input:query,extraEnv:{PGPASSWORD:secrets.dbPassword}}).stdout.trim();}
function envFile(name,values){const f=path.join(work,name+'.env');fs.writeFileSync(f,Object.entries(values).map(([k,v])=>k+'='+v).join('\n'),{mode:0o600});return f;}
function run(name,image,values,ports=[],extra=[]){const old=docker(['inspect',name],{allowFailure:true});if(!old.status){if(JSON.parse(old.stdout)[0].Config.Labels?.['ch360.staging']!==projectId)throw Error('Container name belongs to another project.');docker(['start',name]);return;}
 docker(['run','-d','--name',name,'--label','ch360.staging='+projectId,'--network',network,'--env-file',envFile(name,values),...ports.flatMap(p=>['-p',p]),...extra,image]);}
export async function start(){
 const net=docker(['network','inspect',network],{allowFailure:true});if(net.status)docker(['network','create','--internal','--label','ch360.staging='+projectId,network]);else if(!JSON.parse(net.stdout)[0].Internal || (mainPilot && JSON.parse(net.stdout)[0].Labels?.['ch360.staging']!==projectId))throw Error('Staging network must have no external egress.');
 run(dbName,'postgres@sha256:266d3c257594e195b309ae9d1805e54c788f1d7b375f56bf6c367aac6c917e7b',{POSTGRES_PASSWORD:secrets.dbPassword},mainPilot?[]:['127.0.0.1:56322:5432'],['--mount','type=volume,src='+prefix+'_pgdata,dst=/var/lib/postgresql/data']);
 for(let i=0;i<60;i++){if(!docker(['exec',dbName,'pg_isready','-h','127.0.0.1','-U','postgres'],{allowFailure:true}).status)break;await new Promise(r=>setTimeout(r,500));if(i===59)throw Error('PostgreSQL health failed.');}
 const initialized=sql("select exists(select 1 from pg_roles where rolname='supabase_auth_admin')");
 if(initialized!=='t')sql(`create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;create role authenticator login noinherit password '${secrets.restPassword}';grant anon,authenticated to authenticator;create role supabase_auth_admin login noinherit createrole password '${secrets.authPassword}';create schema auth authorization supabase_auth_admin;alter role supabase_auth_admin set search_path=auth,public;grant usage on schema public to anon,authenticated,authenticator;create schema extensions;create extension if not exists pgcrypto with schema extensions;grant usage on schema auth to anon,authenticated;create function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;grant execute on function auth.uid(),auth.jwt() to anon,authenticated;`);
 sql('alter function auth.uid() owner to supabase_auth_admin;alter function auth.jwt() owner to supabase_auth_admin;');
 if (!mainPilot) run('ch360_3a3_mail','ghcr.io/supabase/mailpit:v1.31.3',{},[]);
 run(authName,'ghcr.io/supabase/gotrue:v2.197.0',{GOTRUE_API_HOST:'0.0.0.0',GOTRUE_API_PORT:9999,API_EXTERNAL_URL:(mainPilot?siteUrl:apiUrl)+'/auth/v1',GOTRUE_DB_DRIVER:'postgres',GOTRUE_DB_DATABASE_URL:`postgresql://supabase_auth_admin:${secrets.authPassword}@${dbName}:5432/postgres`,GOTRUE_SITE_URL:siteUrl,GOTRUE_DISABLE_SIGNUP:mainPilot,GOTRUE_JWT_SECRET:secrets.jwtSecret,GOTRUE_JWT_EXP:3600,GOTRUE_JWT_DEFAULT_GROUP_NAME:'authenticated',GOTRUE_JWT_AUD:'authenticated',GOTRUE_JWT_ADMIN_ROLES:'service_role',GOTRUE_EXTERNAL_EMAIL_ENABLED:true,GOTRUE_MAILER_AUTOCONFIRM:true,...(mainPilot ? {} : {GOTRUE_SMTP_HOST:'ch360_3a3_mail',GOTRUE_SMTP_PORT:1025,GOTRUE_SMTP_ADMIN_EMAIL:'noreply@ch360.invalid'})},mainPilot?[]:['127.0.0.1:56325:9999']);
 run(restName,'ghcr.io/supabase/postgrest:v16.4',{PGRST_DB_URI:`postgresql://authenticator:${secrets.restPassword}@${dbName}:5432/postgres`,PGRST_DB_SCHEMAS:'public',PGRST_DB_EXTRA_SEARCH_PATH:'public,extensions',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:secrets.jwtSecret,PGRST_SERVER_PORT:3000},mainPilot?[]:['127.0.0.1:56326:3000']);
 console.log('Real local database, Supabase Auth and PostgREST started on an internal-only network.');
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const command=process.argv[2]||'start';if(command==='start')await start();else if(command==='stop'){
  for(const name of [restName,authName,...(mainPilot?[]:['ch360_3a3_mail']),dbName]){const r=docker(['inspect',name],{allowFailure:true});if(!r.status){if(JSON.parse(r.stdout)[0].Config.Labels?.['ch360.staging']!==secrets.projectId)throw Error('Refusing to stop an unmarked container.');docker(['stop',name]);}}
  console.log('Only marked local staging containers stopped; volumes and observations retained.');
 }else throw Error('Use start or stop; destructive or remote commands are not supported.');
}
