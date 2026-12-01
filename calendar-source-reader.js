// Calendar-only Google Sheets adapter. No ChatGPT credentials, no writes, no player rows.
const MONTHS={gen:1,feb:2,mar:3,abr:4,mai:5,jun:6,jul:7,ago:8,set:9,oct:10,nov:11,des:12};
const norm=x=>String(x??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('ca');
export function sheetWeek(title,startYear){
 const m=/^(\d{1,2})\s*-\s*(\d{1,2})\s+([a-zà-ú]+)/i.exec(title.trim());
 if(!m||!Number.isInteger(startYear))throw Error('Setmana o temporada no verificable');
 const month=MONTHS[m[3].slice(0,3).toLowerCase()];if(!month)throw Error('Mes desconegut');
 const year=month>=8?startYear:startYear+1;
 const end=new Date(Date.UTC(year,month-1,Number(m[2])));
 const start=new Date(Date.UTC(year,month-1-(Number(m[1])>Number(m[2])?1:0),Number(m[1])));
 if(end.getUTCMonth()!==month-1||end.getUTCDate()!==Number(m[2])||(end-start)/86400000<0||(end-start)/86400000>6)throw Error('Setmana ambigua');
 return {start:start.toISOString().slice(0,10),end:end.toISOString().slice(0,10)};
}
export function madridInstant(day,hour,minute){
 const [y,m,d]=day.split('-').map(Number),stamp=Date.UTC(y,m-1,d,hour,minute);
 const format=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const expected=day+' '+String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0');
 const candidates=[60,120].map(offset=>new Date(stamp-offset*60000)).filter(date=>format.format(date)===expected);
 if(candidates.length!==1)throw Error('Hora de Madrid ambigua o inexistent');
 return candidates[0].toISOString();
}
export function sheetTime(text,week,startYear){
 if(!String(text??'').trim())return null;
 const s=norm(text),time=/(\d{1,2})\s*[:,.]\s*(\d{2})\s*h?/.exec(s);
 if(!time||+time[1]>23||+time[2]>59)return null;
 let day;
 const explicit=/(\d{1,2})\/(\d{1,2})/.exec(s);
 if(explicit){
  const month=+explicit[2],year=month>=8?startYear:startYear+1;
  day=[year,String(month).padStart(2,'0'),String(+explicit[1]).padStart(2,'0')].join('-');
 }else{
  const weekdays=[['dill',1],['dts',2],['dimarts',2],['dime',3],['dij',4],['div',5],['diss',6],['diu',0]];
  const weekday=weekdays.find(([name])=>s.startsWith(name))?.[1];if(weekday===undefined)return null;
  const start=new Date(week.start+'T12:00:00Z');
  let delta=(weekday-start.getUTCDay()+7)%7;if(delta>3)delta-=7;
  start.setUTCDate(start.getUTCDate()+delta);day=start.toISOString().slice(0,10);
 }
 return madridInstant(day,+time[1],+time[2]);
}
export function calendarRows({config,tab,blocks,fixtures,compare}){
 if(!config?.clubId||!config.seasonId||!config.documentId||!Number.isInteger(config.seasonStartYear))throw Error('Configuració de club/temporada absent');
 const week=sheetWeek(tab.title,config.seasonStartYear),observations=[],issues=[];
 for(const block of blocks){
  if(norm(block.rows?.[1]?.[0])!=='partit'||norm(block.rows?.[2]?.[0])!=='hora'){issues.push({kind:'layout_changed',row:block.firstRow});continue;}
  for(let col=1;col<block.rows[0].length;col++){
   const header=block.rows[0][col],label=block.rows[1][col],time=block.rows[2][col];
   const bindings=config.teams.filter(t=>norm(t.header)===norm(header));
   if(bindings.length!==1){if(header)issues.push({kind:'team_unmapped_or_ambiguous',column:col+1});continue;}
   if(!String(label??'').trim()||norm(label)==='no partit')continue; // Neither means cancellation.
   const binding=bindings[0];
   const matches=fixtures.filter(f=>f.clubId===config.clubId&&f.seasonId===config.seasonId&&f.teamId===binding.teamId&&
    f.acceptedLabels?.some(l=>norm(l)===norm(label)));
   if(matches.length!==1){issues.push({kind:'fixture_unidentified_or_ambiguous',teamId:binding.teamId,label:String(label),time:String(time??''),row:block.firstRow,column:col+1});continue;}
   let startsAt;try{startsAt=sheetTime(time,week,config.seasonStartYear);}catch{issues.push({kind:'invalid_time',teamId:binding.teamId});continue;}
   const explicitStatus=({ajornat:'postponed','suspès':'suspended',suspes:'suspended','cancel·lat':'cancelled'})[norm(time)];
   if(!startsAt&&!explicitStatus){issues.push({kind:'time_unavailable',teamId:binding.teamId});continue;}
   const values={...(startsAt?{starts_at:startsAt}:{}),...(explicitStatus?{status:explicitStatus}:{})};
   const f=matches[0],source={kind:'club_sheet',documentId:config.documentId,tabId:tab.id,tab:tab.title,column:col+1,rows:[block.firstRow,block.firstRow+1,block.firstRow+2]};
   const observation={matchId:f.id,clubId:f.clubId,seasonId:f.seasonId,teamId:f.teamId,values,source};
   // Reuse the caller's reviewed comparator; do not silently substitute one for missing b2f3183.
   observations.push({...observation,comparison:compare?compare(f,observation):{state:'comparator_unavailable'},
    fingerprint:JSON.stringify([f.id,values,source.documentId,source.tabId,source.rows,source.column])});
  }
 }
 return {observations,issues};
}
export function planCalendarRefresh(now,{timeZone='Europe/Madrid',normalMinutes=360,intensiveMinutes=60,fromWeekday=3,fromHour=18}={}){
 if(![normalMinutes,intensiveMinutes].every(n=>Number.isInteger(n)&&n>=15))throw Error('Cadència no vàlida');
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone,weekday:'short',hour:'2-digit',hourCycle:'h23'}).formatToParts(now).map(p=>[p.type,p.value]));
 const day=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(parts.weekday);
 return day===0||day>fromWeekday||(day===fromWeekday&&Number(parts.hour)>=fromHour)?intensiveMinutes:normalMinutes;
}
export async function readSheetCalendar({config,reader,fixtures,previousTabs=[],compare}){
 const tabs=await reader.listTabs(config.documentId);
 const selected=[...tabs].sort((a,b)=>a.index-b.index)[0];
 if(!selected)return {issues:[{kind:'no_week_tab'}],observations:[]};
 try{sheetWeek(selected.title,config.seasonStartYear);}catch{return {issues:[{kind:'unrecognized_latest_tab'}],observations:[]};}
 const blocks=[];
 for(const firstRow of config.calendarBlocks){
  if(!Number.isInteger(firstRow)||firstRow<1||firstRow>100||!/^[A-Z]{1,2}$/.test(config.lastColumn))throw Error('Rang de calendari no autoritzat');
  blocks.push({firstRow,rows:await reader.readRows(config.documentId,selected.title,'A'+firstRow+':'+config.lastColumn+(firstRow+2))});
 }
 return {...calendarRows({config,tab:selected,blocks,fixtures,compare}),newTab:!previousTabs.includes(selected.id),newTabs:tabs.filter(t=>!previousTabs.includes(t.id)),tab:selected,blocks};
}
export function googleSheetsReader({fetchImpl=fetch,getAccessToken,allowedDocumentId}){
 async function request(id,suffix){
  if(id!==allowedDocumentId)throw Error('Document fora de l’abast autoritzat');
  const token=await getAccessToken();if(!token)throw Error('OAuth propi de lectura absent; utilitza importació manual autoritzada');
  const response=await fetchImpl('https://sheets.googleapis.com/v4/spreadsheets/'+encodeURIComponent(id)+suffix,{headers:{Authorization:'Bearer '+token}});
  if(!response.ok)throw Error('Lectura Sheets no disponible (HTTP '+response.status+')');
  return response.json();
 }
 return {
  async listTabs(id){const data=await request(id,'?fields=sheets.properties(sheetId,title,index)');return data.sheets.map(s=>({id:s.properties.sheetId,title:s.properties.title,index:s.properties.index}));},
  async readRows(id,title,range){
   if(!/^A\d{1,3}:[A-Z]{1,2}\d{1,3}$/.test(range))throw Error('Rang no autoritzat');
   const a1="'"+title.replaceAll("'","''")+"'!"+range;
   return (await request(id,'/values/'+encodeURIComponent(a1)+'?valueRenderOption=FORMATTED_VALUE')).values||[];
  }
 };
}

export function manualSheetReader(pack,config){
 if(Object.keys(pack).some(k=>!['clubId','seasonId','documentId','tab','blocks'].includes(k))||
  Object.keys(pack.tab||{}).some(k=>!['id','title','index'].includes(k))||
  pack.blocks?.some(b=>Object.keys(b).some(k=>!['firstRow','rows'].includes(k))))
  throw Error('Només calendari: elimina qualsevol dada o camp addicional');

 if(pack.documentId!==config.documentId||pack.clubId!==config.clubId||pack.seasonId!==config.seasonId)throw Error('Importació fora de club, temporada o document');
 if(!pack.tab||!Array.isArray(pack.blocks))throw Error('Exportació de calendari incompleta');
 for(const block of pack.blocks)if(!config.calendarBlocks.includes(block.firstRow)||!Array.isArray(block.rows)||block.rows.length!==3||
  block.rows.some(row=>!Array.isArray(row)||row.length>27||row.some(v=>v!==null&&(!['string','number'].includes(typeof v)||String(v).length>300))))
  throw Error('Només es permeten les tres files configurades de calendari');
 return {listTabs:async id=>{if(id!==config.documentId)throw Error('Document no autoritzat');return [pack.tab];},
  readRows:async(id,title,range)=>{
   if(id!==config.documentId||title!==pack.tab.title)throw Error('Pestanya no autoritzada');
   const block=pack.blocks.find(b=>range==='A'+b.firstRow+':'+config.lastColumn+(b.firstRow+2));
   if(!block)throw Error('Rang absent a l’exportació autoritzada');return block.rows;
  }};
}
