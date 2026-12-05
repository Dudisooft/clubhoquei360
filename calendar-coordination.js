import {planCalendarObservation} from './calendar-observation.js';
import {coordinationReviewLinks} from './import-coordination-integration.js';
import {loadMatchCatalogue} from './match-catalogue.js';
import {calendarSources} from './calendar-coordination-defaults.js';
import {calendarRows,readSheetCalendar,googleSheetsReader,manualSheetReader,planCalendarRefresh} from './calendar-source-reader.js';

const norm=value=>String(value??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('ca');
export function coordinationFixtures(catalogue,config){
 const competitions=new Map(catalogue.competitions.filter(c=>c.club_id===config.clubId&&c.season_id===config.seasonId).map(c=>[c.id,c]));
 const groups=new Map(catalogue.groups.map(g=>[g.id,g])),entries=new Map(catalogue.entries.map(e=>[e.id,e]));
 const owned=new Set(catalogue.teams.filter(t=>t.club_id===config.clubId&&t.season_id===config.seasonId).map(t=>t.id));
 const rows=[];
 for(const fixture of catalogue.fixtures){
  if(!competitions.has(groups.get(fixture.group_id)?.competition_id))continue;
  for(const link of catalogue.links.filter(l=>l.match_id===fixture.id)){
   const entry=entries.get(link.entry_id);
   if(!entry||!owned.has(entry.club_team_id)||entry.competition_id!==groups.get(fixture.group_id)?.competition_id||!config.teams.some(t=>t.teamId===entry.club_team_id))continue;
   const own=link.side==='home'?fixture.home_team:fixture.away_team;
   const other=link.side==='home'?fixture.away_team:fixture.home_team;
   const labels=[fixture.home_team+' - '+fixture.away_team,...(config.ownLabels||[]).map(label=>link.side==='home'?label+' - '+other:other+' - '+label)];
   labels.push(...(config.aliases||[]).filter(a=>a.matchId===fixture.id&&a.teamId===entry.club_team_id).map(a=>a.label));
   const competition=competitions.get(groups.get(fixture.group_id).competition_id);
   rows.push({...fixture,match_id:fixture.id,federation:competition.federation,season:config.seasonId,
    competition_id:competition.external_competition_id,competition_uuid:competition.id,group:groups.get(fixture.group_id).external_group_id,
    home_id:fixture.home_id,away_id:fixture.away_id,official_match_id:fixture.external_match_id,clubId:config.clubId,seasonId:config.seasonId,teamId:entry.club_team_id,
    starts_at:fixture.federation_start_at,acceptedLabels:[...new Set(labels)],ownName:own});
  }
 }
 return rows;
}
export function calendarSourceReference(observation){
 const column=n=>{let out='';for(;n;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;};
 const source=observation.source,c=column(source.column);
 return {kind:'club_sheet',document_id:source.documentId,tab_id:String(source.tabId),
  range:c+source.rows[0]+':'+c+source.rows[2],source_url:'https://docs.google.com/spreadsheets/d/'+source.documentId+'/edit#gid='+source.tabId};
}
export function compareCoordinationObservation(fixture,observation){
 try{
  return planCalendarObservation({source:'club_sheet',observedAt:new Date().toISOString(),catalogue:[fixture],
   observation:{federation:fixture.federation,season:fixture.season,competition_id:fixture.competition_id,
    group:fixture.group,round_label:fixture.round_label,home_id:fixture.home_id,away_id:fixture.away_id,
    ...observation.values,review_only:true}});
 }catch{return {state:'identity_incomplete'};}
}
let googleLibrary;
async function googleIdentity(){
 if(window.google?.accounts?.oauth2)return window.google.accounts.oauth2;
 if(!googleLibrary)googleLibrary=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;
  script.onload=()=>{if(window.google?.accounts?.oauth2)resolve(window.google.accounts.oauth2);else{googleLibrary=null;reject(Error('Google OAuth no disponible'));}};
  script.onerror=()=>{googleLibrary=null;reject(Error('No s’ha pogut connectar amb Google'));};document.head.append(script);
 });
 return googleLibrary;
}
export function mountCoordinationCalendar(root,{db,clubId,storage=localStorage,compare=compareCoordinationObservation}){
 let active=true,request=0,timer=null,token=null,expires=0,snapshot=null,catalogue=null,fixtures=[];
 const key='ch360-coordination-calendar:'+clubId;
 let config=calendarSources.find(c=>c.clubId===clubId)||null;
 try{const saved=JSON.parse(storage.getItem(key)||'null');if(saved?.clubId===clubId)config=saved;}catch{/* malformed local settings are not authority */}
 root.hidden=false;root.replaceChildren();
 const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Revisa el calendari de coordinació';
 const intakeSection=document.createElement('section');intakeSection.className='coord-intake';
 const intakeTitle=document.createElement('h3');intakeTitle.textContent='Què vols incorporar?';
 const intakeLead=document.createElement('p');intakeLead.textContent='Incorpora horaris o canvis des del full del club (Excel XLSX o fitxer de calendari) per detectar diferències respecte al calendari oficial abans de confirmar-les.';
 const summarySection=document.createElement('section');summarySection.className='coord-summary';summarySection.setAttribute('aria-live','polite');
 const summaryTitle=document.createElement('h4');summaryTitle.textContent='Resum de coordinació';
 const summaryStats=document.createElement('p');summaryStats.className='coord-summary-stats';
 const techConfig=document.createElement('details');techConfig.className='coord-tech-config';
 const techSummary=document.createElement('summary');techSummary.textContent='Configuració tècnica de fonts i connexions';
 const settings=document.createElement('textarea');settings.setAttribute('aria-label','Configuració del calendari de coordinació');settings.rows=5;
 settings.value=JSON.stringify(config||{clubId,seasonId:'',documentId:'',seasonStartYear:2026,calendarBlocks:[3],lastColumn:'T',teams:[],ownLabels:[],aliases:[]},null,2);
 const client=document.createElement('input');client.setAttribute('aria-label','Client ID OAuth de Google');client.placeholder='Client ID OAuth de Google (públic)';client.value=config?.googleClientId||'';
 const status=document.createElement('p');status.setAttribute('role','status');
 const results=document.createElement('div'),periodic=document.createElement('input');periodic.type='checkbox';
 const periodicLabel=document.createElement('label');periodicLabel.append(periodic,' Revisa periòdicament mentre aquesta pantalla sigui oberta');
 const manual=document.createElement('input');manual.type='file';manual.accept='application/json,.json';manual.setAttribute('aria-label','Importa només les files de calendari');
 const manualLabel=document.createElement('label');manualLabel.append('Fitxer de files de calendari (JSON) ',manual);
 const xlsx=document.createElement('input');xlsx.type='file';xlsx.accept='.xlsx';xlsx.setAttribute('aria-label','Full XLSX de calendari');
 const xlsxLabel=document.createElement('label');xlsxLabel.append('Full de calendari del club (Excel XLSX) ',xlsx);
 const sheets=document.createElement('select');sheets.setAttribute('aria-label','Pestanya del calendari XLSX');
 const xlsxReview=document.createElement('div');xlsxReview.hidden=true;
 let workbook=null,xlsxVersion=0;
 const button=(label,action)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>Promise.resolve().then(action).catch(e=>{if(active)status.textContent=e.message;});return b;};
 function updateSummary(){
  const matchesCount=fixtures.length;
  const changesCount=snapshot?snapshot.observations.length:0;
  const conflictsCount=snapshot?snapshot.observations.filter(o=>o.comparison?.state==='review_required'||o.comparison?.state==='identity_incomplete').length:0;
  const pendingCount=snapshot?snapshot.issues.length:0;
  summaryStats.textContent=`Partits: ${matchesCount} · Canvis: ${changesCount} · Conflictes: ${conflictsCount} · Accions pendents: ${pendingCount}`;
 }
 updateSummary();
 function currentConfig(){
  const next=JSON.parse(settings.value);
  if(next.clubId!==clubId||!next.seasonId||!/^[A-Za-z0-9_-]{10,150}$/.test(next.documentId)||!Array.isArray(next.teams))throw Error('Revisa el club, temporada, document i equips de la configuració');
  next.googleClientId=client.value.trim();return next;
 }
 function saveConfig(){config=currentConfig();storage.setItem(key,JSON.stringify(config));}
 async function models(){
  if(!catalogue)catalogue=await loadMatchCatalogue(db,{calendarOnly:true});
  if(!active)return;
  const season=catalogue.seasons.find(s=>s.id===config.seasonId);
  const year=/^(\d{4})[/-]/.exec(String(season?.label||''));
  if(!season||(year&&Number(year[1])!==config.seasonStartYear))throw Error('La temporada o l’any del full no concorden amb el catàleg autoritzat');
  const allowed=new Set(catalogue.teams.filter(t=>t.club_id===clubId&&t.season_id===config.seasonId).map(t=>t.id));
  if(config.teams.some(t=>!allowed.has(t.teamId)))throw Error('La configuració conté equips no disponibles del club i temporada seleccionats');
  fixtures=coordinationFixtures(catalogue,config);
  updateSummary();
 }
 function schedule(){
  clearTimeout(timer);
  if(active&&periodic.checked&&token&&Date.now()<expires)timer=setTimeout(()=>void refresh().catch(e=>{if(active)status.textContent=e.message;}),planCalendarRefresh(new Date(),config.cadence)*60000);
 }
 function render(){
  if(!active||!snapshot)return;
  results.replaceChildren();
  updateSummary();
  status.textContent='Font interna del club · '+(snapshot.tab?.title||'Pestanya pendent de revisió')+' · Revisat '+new Date(snapshot.at).toLocaleString('ca-ES')+
   (compare?'':' · Comparació automàtica pendent; revisa les correspondències abans de desar.');
  for(const issue of snapshot.issues){
   const p=document.createElement('p');p.textContent=issue.label?'Correspondència pendent: '+issue.label:'Dada pendent de revisió: '+issue.kind;
   results.append(p);
   if(issue.kind==='fixture_unidentified_or_ambiguous'){
    const select=document.createElement('select');select.setAttribute('aria-label','Identifica el partit '+issue.label);select.add(new Option('Selecciona el partit exacte',''));
    const matches=fixtures.filter(f=>f.teamId===issue.teamId);
    for(const f of matches)select.add(new Option([f.home_team+' - '+f.away_team,f.round_label||'',f.starts_at?new Date(f.starts_at).toLocaleString('ca-ES'):'Horari pendent'].join(' · '),f.id));
    select.onchange=()=>{
     const chosen=matches.filter(f=>f.id===select.value);if(chosen.length!==1)return;
     config.aliases=(config.aliases||[]).filter(a=>a.teamId!==issue.teamId||norm(a.label)!==norm(issue.label));
     config.aliases.push({teamId:issue.teamId,matchId:chosen[0].id,label:issue.label,source:'Explicit responsible selection'});
     settings.value=JSON.stringify(config,null,2);saveConfig();fixtures=coordinationFixtures(catalogue,config);
     snapshot={...snapshot,...calendarRows({config,tab:snapshot.tab,blocks:snapshot.blocks,fixtures,compare})};render();
    };
    results.append(select);
   }
  }
  for(const observation of snapshot.observations){
   const fixture=fixtures.find(f=>f.id===observation.matchId&&f.teamId===observation.teamId);
   const links=coordinationReviewLinks(clubId,fixture,observation);
   if(!links)continue;
   const item=document.createElement('section'),label=document.createElement('p');
   label.textContent=fixture.home_team+' - '+fixture.away_team+' · '+(observation.values.starts_at?new Date(observation.values.starts_at).toLocaleString('ca-ES',{timeZone:'Europe/Madrid'}):observation.values.status)+' · Font del club, no federativa · '+(observation.comparison?.state==='identity_incomplete'?'Identitat federativa incompleta: revisió manual':'Correspondència pendent de confirmació operativa');
   const link=document.createElement('a');link.textContent='Revisa i confirma a la fitxa del partit';link.href=links.match;
   const save=button('Desa l’evidència revisada',async()=>{
    if(!active||Date.now()-snapshot.at>600000)throw Error('La lectura ha caducat. Torna a revisar el full abans de desar');
    save.disabled=true;
    try{
     const state=await db.rpc('match_calendar_state',{p_match:fixture.id},{get:true});
     if(state.error||!state.data?.can_correct)throw Error('No tens permís per confirmar dades d’aquest partit');
     if(!active)return;
     const result=await db.rpc('record_club_calendar_evidence',{p_match:fixture.id,p_revision:state.data.revision,p_values:observation.values,p_source_ref:calendarSourceReference(observation)});
     if(result.error)throw Error('No s’ha desat l’evidència. Comprova els permisos i la migració P0');
     if(active)status.textContent='Evidència interna desada. Revisa la discrepància i confirma els valors operatius a la fitxa; no s’ha canviat automàticament la data.';
    }finally{if(active)save.disabled=false;}
   });
   item.append(label,save,' ',link);
   if(links.callup){
    const callup=document.createElement('a');
    callup.textContent='Revisa la convocatòria potencialment afectada';
    callup.href=links.callup;
    item.append(' · ',callup);
   }
   results.append(item);
  }
  if(!snapshot.observations.length&&!snapshot.issues.length)status.textContent+=' · Sense dades de calendari per incorporar; no es cancel·la cap partit.';
 }
 async function refresh(reader){
  saveConfig();const mine=++request;
  await models();if(!active||mine!==request)return;
  const transport=reader||googleSheetsReader({allowedDocumentId:config.documentId,getAccessToken:async()=>Date.now()<expires?token:null});
  let data;
  try{data=await readSheetCalendar({config,reader:transport,fixtures,previousTabs:snapshot?.tabs||[],compare});}
  catch(error){snapshot=null;updateSummary();for(const b of results.querySelectorAll('button'))b.disabled=true;throw error;}
  if(!active||mine!==request)return;
  snapshot={...data,at:Date.now(),tabs:[...(snapshot?.tabs||[]),...(data.newTabs||[]).map(t=>t.id)]};
  render();if(!reader)schedule();
 }
 const connect=button('Connecta Google en mode lectura',async()=>{
  saveConfig();
  if(!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(config.googleClientId||''))throw Error('Configura el Client ID OAuth públic de Google abans de connectar');
  const oauth=await googleIdentity();
  await new Promise((resolve,reject)=>oauth.initTokenClient({client_id:config.googleClientId,scope:'https://www.googleapis.com/auth/spreadsheets.readonly',
   callback:response=>{if(response.error||!oauth.hasGrantedAllScopes(response,'https://www.googleapis.com/auth/spreadsheets.readonly'))return reject(Error('Google no ha autoritzat la lectura'));if(active){token=response.access_token;expires=Date.now()+Number(response.expires_in||3600)*1000;}resolve();},
   error_callback:()=>reject(Error('No s’ha completat la connexió amb Google'))
  }).requestAccessToken({prompt:''}));
  if(active)await refresh();
 });
 const verify=button('Actualitza el calendari del club',()=>refresh());
 const previewXlsx=button('Previsualitza el calendari XLSX',async()=>{
  const index=Number(sheets.value),sheet=workbook?.sheets?.[index];
  if(!sheet)throw Error('Tria una pestanya del calendari.');
  saveConfig();
  const {readXlsxRange}=await import('./coordination-xlsx.js');
  if(!active||workbook?.sheets?.[index]!==sheet)return;
  const pack={clubId,seasonId:config.seasonId,documentId:config.documentId,
   tab:{id:index,title:sheet.name,index},
   blocks:config.calendarBlocks.map(firstRow=>({
    firstRow,rows:readXlsxRange(sheet,firstRow,firstRow+2,config.lastColumn)
   }))};
  await refresh(manualSheetReader(pack,config));
 });
 xlsx.onchange=async()=>{
  const version=++xlsxVersion,file=xlsx.files?.[0];
  workbook=null;xlsxReview.hidden=true;sheets.replaceChildren();
  if(!file)return;
  try{
   if(file.size>5*1024*1024)throw Error('El fitxer XLSX supera el límit de 5 MB.');
   const {readBrowserXlsxFile}=await import('./coordination-xlsx.js');
   const read=await readBrowserXlsxFile(await file.arrayBuffer());
   if(!active||version!==xlsxVersion)return;
   workbook=read;
   sheets.replaceChildren(...read.sheets.map((sheet,index)=>new Option(sheet.name,index)));
   xlsxReview.hidden=false;
  }catch(error){if(active&&version===xlsxVersion)status.textContent=error.message;}
 };
 xlsxReview.append(sheets,previewXlsx);
 manual.onchange=async()=>{
  const file=manual.files?.[0];if(!file)return;
  try{if(file.size>50000)throw Error('Importació massa gran; només s’admeten les files de calendari');saveConfig();await refresh(manualSheetReader(JSON.parse(await file.text()),config));}
  catch(e){if(active)status.textContent=e.message;}finally{manual.value='';}
 };
 periodic.onchange=()=>schedule();
 const note=document.createElement('p');note.textContent='Només calendari. No adjuntis llistes de jugadors. La configuració es conserva en aquest navegador; el token Google només en memòria. No s’activa cap servei quan tanques aquesta pantalla.';
 intakeSection.append(intakeTitle,intakeLead,xlsxLabel,xlsxReview,manualLabel,verify,periodicLabel);
 summarySection.append(summaryTitle,summaryStats);
 techConfig.append(techSummary,settings,client,connect,note);
 details.append(summary,intakeSection,summarySection,status,results,techConfig);root.append(details);
 return ()=>{active=false;request++;clearTimeout(timer);token=null;snapshot=null;root.replaceChildren();root.hidden=true;};
}
