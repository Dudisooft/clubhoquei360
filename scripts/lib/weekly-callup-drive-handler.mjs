import {lstat,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {googleWeeklyDrive} from './weekly-callup-google-drive.mjs';
import {weeklyDriveJournal} from './weekly-callup-drive-journal.mjs';
import {callupDriveScope,exportWeeklyToDrive,planWeeklyDriveExport} from './weekly-callup-drive-export.mjs';
import {weeklyCallupRows,weeklyCallupWorkbook} from '../../callup-xlsx.js';
import {clubWeeklyCallupLayout} from '../../callup-xlsx-template.js';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const allowedActions=new Set(['destinations','plan','export','history']);
function endpoint(target,path){return 'http://'+target.hostname+':'+target.port+path;}

export function weeklyDriveHandler({target,secrets,authName,restName,work}){
 const journal=weeklyDriveJournal(join(work,'weekly-drive-journal'));
 const configPath=join(work,'weekly-drive-private.json');
 return async(req,res)=>{
  const reply=(status,data)=>res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(data));
  try{
   if(req.headers.apikey!==secrets.anonKey||!/^Bearer [\w.-]+$/.test(req.headers.authorization||''))return reply(401,{});
   let length=0;
   const chunks=[];
   for await(const chunk of req){
    length+=chunk.length;
    if(length>8192)return reply(413,{});
    chunks.push(chunk);
   }
   let input;
   try{input=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
   catch{return reply(400,{});}
   const {action,club,season,week,folder,expected,confirmedReplacement}=input||{};
   if(!allowedActions.has(action)||!uuid.test(club||'')||!uuid.test(season||''))return reply(400,{});
   const headers={authorization:req.headers.authorization,'content-type':'application/json'};
   const auth=await fetch(endpoint(target(authName,9999),'/user'),{headers,signal:AbortSignal.timeout(6000)});
   if(!auth.ok)return reply(401,{});
   const {id:actor}=await auth.json();
   if(!uuid.test(actor||''))return reply(401,{});
   async function rpc(name,args){
    const response=await fetch(endpoint(target(restName,3000),'/rpc/'+name),{
     method:'POST',headers,body:JSON.stringify(args),signal:AbortSignal.timeout(10000)
    });
    if(!response.ok)throw Object.assign(Error('El servidor no ha pogut verificar l’exportació.'),{status:response.status});
    return response.json();
   }
   const permitted=()=>rpc('may_export_weekly_callup',{p_club:club,p_season:season});
   if(await permitted()!==true)return reply(403,{});
   const info=await lstat(configPath).catch(error=>error.code==='ENOENT'?null:Promise.reject(error));
   if(!info)return reply(503,{message:'Drive està pendent d’autorització.'});
   if(!info.isFile()||info.uid!==process.getuid()||(info.mode&0o077)!==0)return reply(503,{message:'Configuració privada de Drive no disponible.'});
   const config=JSON.parse(await readFile(configPath,'utf8'));
   const connection=config.connections?.find(item=>item.club===club&&item.season===season&&item.actor===actor);
   if(config.enabled!==true||connection?.scope!==callupDriveScope||!(Date.parse(connection.expiresAt)>Date.now()))
    return reply(503,{message:'Drive està pendent d’autorització o el token ha caducat.'});
   const drive=googleWeeklyDrive({accessToken:connection.accessToken});
   if(action==='destinations'){
    const folders=[];
    for(const id of new Set(connection.folders||[]))folders.push(await drive.validateFolder(id));
    return reply(200,{folders});
   }
   if(!connection.folders?.includes(folder))return reply(403,{});
   if(!/^\d{4}-\d{2}-\d{2}$/.test(week||'')||!Number.isFinite(Date.parse(week))||
      new Date(week).getUTCDay()!==1||new Date(week).toISOString().slice(0,10)!==week)return reply(400,{});
   const weekly=await rpc('read_callup_week_workflow',{p_monday:week,p_club:club});
   if(!Array.isArray(weekly))return reply(503,{});
   const fixtures=weekly.filter(f=>f.club_id===club&&f.season_id===season&&f.published===true&&f.published_players?.length);
   if(!fixtures.length)return reply(409,{message:'La setmana no té convocatòries publicades en aquesta temporada.'});
   for(const fixture of fixtures){
    if(fixture.venue)continue;
    const calendar=await rpc('read_calendar_reliability',{p_match:fixture.fixture_id}).catch(()=>null);
    if(calendar?.supported&&!calendar.operational_blocked&&!calendar.review_required&&
       Date.parse(calendar.effective?.starts_at)===Date.parse(fixture.starts_at))fixture.venue=calendar.effective.venue;
   }
   const options=clubWeeklyCallupLayout(club,week,fixtures,[...new Set(weekly.filter(f=>f.club_id===club&&f.season_id===season).map(f=>f.team_id))]);
   const workbook=weeklyCallupWorkbook(options?.rows||weeklyCallupRows(fixtures),options||{});
   const plan=await planWeeklyDriveExport({drive,club,season,week,folder,workbook});
   if(action==='plan')return reply(200,plan);
   if(action==='history'){
    const events=await journal.events(plan.key);
    return reply(200,{events:events.slice(-40).map(({at,status})=>({at,status}))});
   }
   if(expected?.key!==plan.key)return reply(409,{message:'Torna a generar la previsualització.'});
   const guarded={...drive,async writeWeeklyFile(args){
    if(await permitted()!==true)throw Object.assign(Error('L’autorització ha canviat.'),{status:403});
    return drive.writeWeeklyFile(args);
   }};
   const output=await exportWeeklyToDrive({drive:guarded,journal,actor,
    expected:{...expected,club,season,folder,week},workbook,confirmedReplacement:confirmedReplacement===true});
   return reply(200,output);
  }catch(error){
   const status=[401,403,404,409,412].includes(error.status)?error.status:409;
   return reply(status,{message:'No s’ha completat l’exportació. Revisa la destinació i torna a previsualitzar-la.'});
  }
 };
}
