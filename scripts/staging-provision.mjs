import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';
import {root,work,secrets,sql,docker} from './staging-runtime.mjs';import {assertLocalStaging,LOCAL_PROJECT} from './staging-safety.mjs';
assertLocalStaging(secrets);
export async function api(endpoint,{method='GET',body,token}={}){const r=await fetch(secrets.apiUrl+endpoint,{method,headers:{apikey:secrets.anonKey,Authorization:'Bearer '+(token||secrets.anonKey),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});let data;try{data=await r.json();}catch{data=null;}return {status:r.status,data};}
export const roles=['root','principal','section','coach','delegate','external','ordinary','otherclub'];
const file=path.join(work,'accounts-private.json');let accounts=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
for(const name of roles){if(!accounts[name]){accounts[name]={email:name+'@ch360.invalid',password:crypto.randomBytes(24).toString('base64url')};fs.writeFileSync(file,JSON.stringify(accounts),{mode:0o600});}
 const a=accounts[name];const login=await api('/auth/v1/token?grant_type=password',{method:'POST',body:{email:a.email,password:a.password}});
 if(login.status===200)a.id=login.data.user.id;else{const r=await api('/auth/v1/signup',{method:'POST',body:{email:a.email,password:a.password}});if(r.status!==200)throw Error('Local Auth signup failed for fictional role '+name+' HTTP '+r.status);a.id=r.data.user.id;}
 fs.writeFileSync(file,JSON.stringify(accounts),{mode:0o600});
}
// The standard helper reads only verified PostgREST JWT claims. Never SET these claims in tests.
sql(`create or replace function auth.uid() returns uuid language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid$$;`);
const exists=sql("select to_regclass('app_private.staging_identity') is not null");
const hierarchy='20261123130356_callup_club_hierarchy.sql';
const synthetic=process.env.CH360_PILOT_SYNTHETIC==='1';
if(exists!=='t'){
 const baseline=fs.readFileSync(path.join(root,'tests/staging/baseline.sql'),'utf8'),policies=fs.readFileSync(path.join(root,'tests/staging/policies.sql'),'utf8');
 const files=fs.readdirSync(path.join(root,'supabase/migrations')).filter(f=>f.endsWith('.sql') && (!synthetic || (f!==hierarchy && !/^(20261028191801|20261030142034|20261030142117|20261030142337)_/.test(f)))).sort();
 sql(`begin;set ch360.staging_project='${LOCAL_PROJECT}';`+baseline+(process.env.CH360_PILOT_SYNTHETIC ? 'create table public.federation_match_lineups(id uuid primary key default gen_random_uuid(),match_id uuid,side text,player_id uuid,display_name text,shirt_number text);' : '')+policies+files.map(f=>fs.readFileSync(path.join(root,'supabase/migrations',f),'utf8')).join('\n')+`\ncreate table app_private.staging_identity(project_id text primary key);insert into app_private.staging_identity values('${LOCAL_PROJECT}');commit;`);
 fs.writeFileSync(path.join(work,'migrations-applied.json'),JSON.stringify(files.map(f=>({name:f,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'supabase/migrations',f))).digest('hex')})),null,2));
}
if(sql('select project_id from app_private.staging_identity')!==LOCAL_PROJECT)throw Error('Database staging identity mismatch.');
if(synthetic){
 const source=fs.readFileSync(path.join(root,'supabase/migrations',hierarchy),'utf8');
 const hash=crypto.createHash('sha256').update(source).digest('hex');
 sql('create table if not exists app_private.wsl_pilot_migrations(name text primary key, sha256 text not null)');
 const recorded=sql(`select sha256 from app_private.wsl_pilot_migrations where name='${hierarchy}'`);
 if(recorded && recorded!==hash)throw Error('Applied pilot hierarchy migration has changed.');
 if(!recorded)sql(`begin;\n${source}\ninsert into app_private.wsl_pilot_migrations values('${hierarchy}','${hash}');commit;`);
}
const uid=(n,i)=>n+'0000000-0000-4000-8000-'+String(i).padStart(12,'0');const club=uid(8,1),foreign=uid(8,2),season=uid(8,3),foreignSeason=uid(8,4);const teams=Array.from({length:7},(_,i)=>uid(9,i+1)),matches=Array.from({length:8},(_,i)=>uid(7,i+1)),comps=teams.map((_,i)=>uid(6,i+1)),groups=teams.map((_,i)=>uid(5,i+1)),entries=teams.map((_,i)=>uid(4,i+1)),future=uid(7,90);
const names=['Sènior OK Lliga FICTICI','Sènior Tercera Catalana FICTICI','Júnior Or FICTICI','Juvenil FICTICI','Infantil FICTICI','FEM15 FICTICI','Altre club FICTICI'];const ages=['senior','senior','junior','youth','youth','youth','youth'];
const quote=s=>"'"+String(s).replaceAll("'","''")+"'",j=s=>quote(JSON.stringify(s))+'::jsonb';let statements=[];
if(sql('select count(*) from public.clubs')==='0'){
 statements.push(`insert into clubs values('${club}','Club A FICTICI'),('${foreign}','Club B FICTICI');insert into seasons values('${season}','${club}','2026/27'),('${foreignSeason}','${foreign}','2026/27');`);
 teams.forEach((t,i)=>{const cid=i===6?foreign:club,sid=i===6?foreignSeason:season;statements.push(`insert into teams(id,club_id,season_id,name,category,age_group,age_group_source) values('${t}','${cid}','${sid}',${quote(names[i])},${quote(names[i])},'${ages[i]}','Explicit synthetic sporting age, not real federation data');insert into federation_competitions(id,club_id,season_id,federation,external_competition_id) values('${comps[i]}','${cid}','${sid}','${i===0?'RFEP':'FECAPA'}','FICTICI-${i}');insert into federation_groups values('${groups[i]}','${comps[i]}');insert into federation_team_entries(id,club_team_id,competition_id,external_team_id) values('${entries[i]}','${t}','${comps[i]}','LOCAL-${i}');`);});
 statements.push(`insert into platform_admins values('${accounts.root.id}','platform_superadmin',true);insert into club_memberships values('${accounts.principal.id}','${club}',null,'general_coordinator'),('${accounts.section.id}','${club}','${teams[5]}','section_coordinator'),('${accounts.otherclub.id}','${foreign}','${teams[6]}','delegate');`);
 for(const role of ['coach','delegate'])for(let i=0;i<6;i++)statements.push(`insert into club_memberships values('${accounts[role].id}','${club}','${teams[i]}','${role}');`);
 matches.forEach((m,i)=>{const ti=i===7?5:i,cid=ti===6?foreign:club,sid=ti===6?foreignSeason:season;const fingerprint=`${ti===0?'RFEP':'FECAPA'}:STAGE:FICTICI-${ti}:round:LOCAL-${ti}:RIVAL`;
 statements.push(`insert into pilot_matches values('${m}',${quote(names[ti]+' – Rival · FICTICI')},${quote(names[ti])},'Rival FICTICI','2026-10-20T12:00Z','${i===5?'finished':'scheduled'}');insert into federation_matches(id,group_id,external_match_id,home_team,away_team,federation_start_at,match_fingerprint,raw_data) values('${m}','${groups[ti]}','LOCAL-MATCH-${i}',${quote(names[ti])},'Rival FICTICI','2026-10-20T12:00Z',${quote(fingerprint)},${j({data_layer:'public_federation',home_team_id:'LOCAL-'+ti,away_team_id:'RIVAL',source_url:'http://127.0.0.1:56380/fictitious-source'})});insert into federation_match_teams values('${m}','${entries[ti]}','home');insert into stats_matches(match_id,club_id,season_id,home_team_id,home_external_team_id,away_external_team_id) values('${m}','${cid}','${sid}','${teams[ti]}','LOCAL-${ti}','RIVAL');insert into federation_match_sources(match_id,federation,competition_id,season_id,federation_match_id,import_status,home_name,away_name,official_data) values('${m}','${ti===0?'RFEP':'FECAPA'}','FICTICI-${ti}','STAGE','LOCAL-MATCH-${i}','verified',${quote(names[ti])},'Rival FICTICI',${j({calendar_match_id:m,home_team_id:'LOCAL-'+ti,away_team_id:'RIVAL',home_score:1,away_score:0,staff:[]})});`);
 const user=ti===6?accounts.otherclub.id:accounts.delegate.id;statements.push(`insert into pilot_members values('${m}','${user}','operator');`);
 for(let k=0;k<2;k++)statements.push(`insert into pilot_players(id,match_id,team,dorsal,full_name,position,federation_player_id) values('${uid(3,100*i+k+1)}','${m}','${k?'away':'home'}','${k?7:3}',${quote('Jugador FICTICI '+i+'-'+k)},'field','LOCAL-P-${i}-${k}');`);
 if(i===5)statements.push(`insert into pilot_operator_state(match_id,revision,state) values('${m}',1,${j({sec:250,half:1,finished:true,players:[]})});insert into pilot_events(id,match_id,user_id,event_type,team,delta,payload) values('${uid(2,1)}','${m}','${user}','goal','home',1,${j({kind:'gol',actor:uid(3,501),half:1,details:{}})});`);
 });
 statements.push(`insert into federation_matches(id,group_id,home_team,away_team,federation_start_at,match_fingerprint,raw_data) values('${future}','${groups[0]}',${quote(names[0])},'Rival FUTUR FICTICI','2027-01-01T12:00Z','RFEP:STAGE:FICTICI-0:future:LOCAL-0:RIVAL',${j({data_layer:'public_federation',home_team_id:'LOCAL-0',away_team_id:'RIVAL',source_url:'http://127.0.0.1:56380/fictitious-source'})});insert into federation_match_teams values('${future}','${entries[0]}','home');`);
 // Calendar cache is optional and empty; avoid falling through to any external importer.
 statements.push(`create table federation_calendar_cache(federation text,competition_id text,season_id text,data jsonb);alter table federation_calendar_cache enable row level security;grant select on federation_calendar_cache to authenticated;create policy cache_empty on federation_calendar_cache for select to authenticated using(false);`);
 sql('begin;'+statements.join('\n')+'commit;');
}
sql("notify pgrst,'reload schema'");
fs.writeFileSync(path.join(work,'fixture-public.json'),JSON.stringify({projectId:LOCAL_PROJECT,apiUrl:secrets.apiUrl,club,foreign,season,teams,matches,comps,groups,entries,future,player:uid(3,501),accounts:Object.fromEntries(roles.map(r=>[r,{id:accounts[r].id,role:r}]))},null,2));
console.log('Provisioned eight real local Auth accounts and synthetic sports fixtures; no credentials printed.');
