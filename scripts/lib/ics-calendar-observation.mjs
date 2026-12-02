import {createHash} from 'node:crypto';
import {planCalendarBatch} from './calendar-observation.mjs';
import {madridInstant} from '../../calendar-source-reader.js';

const watched=new Set(['UID','DTSTART','LOCATION','GEO','STATUS','RRULE','RDATE','EXDATE','RECURRENCE-ID']);
const datePattern=/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/;

function startValue(value,parameters){
 const match=datePattern.exec(value);
 if(!match)throw Error('L’esdeveniment necessita data i hora de partit.');
 const [,year,month,day,hour,minute,seconds,utc]=match;
 const date=year+'-'+month+'-'+day;
 if(!utc&&parameters?.toUpperCase()==='TZID=EUROPE/MADRID'&&+seconds<60){
  return new Date(Date.parse(madridInstant(date,+hour,+minute))+(+seconds)*1000).toISOString();
 }
 const iso=date+'T'+hour+':'+minute+':'+seconds+'.000Z';
 if(!utc||parameters||!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString()!==iso)
  throw Error('Data o zona horària ICS no admesa.');
 return iso;
}

function geoValue(value){
 const parts=value?.split(';');
 if(parts?.length!==2||parts.some(part=>!/^[-+]?\d+(?:\.\d+)?$/.test(part)))
  throw Error('Coordenades GEO no vàlides.');
 const [latitude,longitude]=parts.map(Number);
 if(Math.abs(latitude)>90||Math.abs(longitude)>180)throw Error('Coordenades GEO fora de rang.');
 return {latitude,longitude};
}

function parseCalendar(text,bindings,statusMap){
 if(typeof text!=='string'||Buffer.byteLength(text)>2_000_000||!(bindings instanceof Map))
  throw Error('Cal un fitxer ICS i correspondències revisades.');
 const lines=text.replace(/^\uFEFF/,'').replace(/\r?\n[ \t]/g,'').trim().split(/\r?\n/);
 if(lines.shift()!=='BEGIN:VCALENDAR'||lines.pop()!=='END:VCALENDAR')throw Error('Calendari ICS no vàlid.');
 const observations=[],issues=[],uids=new Set();
 const emit=fields=>{
  const uid=fields.get('UID')?.value;
  if(!uid||uid.length>500||uids.has(uid))throw Error('UID ICS absent o duplicat.');
  uids.add(uid);
  const reference=createHash('sha256').update(uid).digest('hex');
  const identity=bindings.get(uid);
  if(!identity){issues.push({reference,reason:'unmapped'});return;}
  if(['RRULE','RDATE','EXDATE','RECURRENCE-ID'].some(name=>fields.has(name))){
   issues.push({reference,reason:'recurrence'});return;
  }
  const observation={...identity,source_match_reference:reference,review_only:true};
  const start=fields.get('DTSTART');
  if(start)observation.starts_at=startValue(start.value,start.parameters);
  const status=fields.get('STATUS')?.value.trim().toUpperCase();
  if(status==='CANCELLED')observation.status='cancelled';
  else if(status&&Object.hasOwn(statusMap,status))observation.status=statusMap[status];
  const venue=fields.get('LOCATION')?.value.replace(/\\([\\,;nN])/g,(_,value)=>/[nN]/.test(value)?' ':value).trim();
  if(venue)observation.venue=venue;
  if(fields.has('GEO'))observation.geo=geoValue(fields.get('GEO').value);
  observations.push(observation);
 };
 let depth=0,fields=null,events=0,feedName;
 for(const line of lines){
  if(line.startsWith('BEGIN:')){
   depth++;
   if(depth===1&&line==='BEGIN:VEVENT'){fields=new Map();if(++events>5000)throw Error('Massa partits ICS.');}
   continue;
  }
  if(line.startsWith('END:')){
   if(depth===1&&fields){
    if(line!=='END:VEVENT')throw Error('Esdeveniment ICS incomplet.');
    emit(fields);fields=null;
   }
   if(--depth<0)throw Error('Component ICS inesperat.');
   continue;
  }
  if(depth===0&&/^X-WR-CALNAME:/i.test(line)){
   if(feedName!==undefined)throw Error('Nom de calendari ICS duplicat.');
   feedName=line.slice(line.indexOf(':')+1);
  }
  if(depth!==1||!fields)continue;
  const property=/^([A-Z-]+)(?:;([^:]+))?:(.*)$/i.exec(line);
  if(!property)continue;
  const [,rawName,parameters,value]=property;
  const name=rawName.toUpperCase();
  if(!watched.has(name))continue;
  if(fields.has(name))throw Error('Camp ICS duplicat: '+name);
  fields.set(name,{value,parameters});
 }
 if(depth!==0)throw Error('Calendari ICS incomplet.');
 return {issues,observations,uids,feedName};
}

const registrationFields=['club_id','season_id','club_team_id','federation','competition_id','external_team_id'];
const nameKey=value=>String(value??'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('ca');

export function previewIcsCalendar({text,previousText,bindings,source,observedAt,catalogue,statusMap={},feedTeamId,
 registration,teamEntries=[]}){
 if(registration){
  if(registrationFields.some(field=>registration[field]==null||String(registration[field]).trim()==='')||
   !nameKey(registration.expected_cal_name))throw Error('Inscripció del calendari ICS incompleta.');
  const found=teamEntries.filter(entry=>registrationFields.every(field=>String(entry[field])===String(registration[field])));
  if(found.length!==1)throw Error('Inscripció del calendari ICS no identificada de manera única.');
  feedTeamId=registration.external_team_id;
  catalogue=catalogue.filter(row=>String(row.club_id)===String(registration.club_id)&&
   String(row.season_id)===String(registration.season_id)&&row.federation===registration.federation&&
   String(row.competition_id)===String(registration.competition_id));
 }
 if(feedTeamId!=null&&(!(bindings instanceof Map)||[...bindings.values()].some(identity=>
  ![identity.home_id,identity.away_id].some(team=>String(team)===String(feedTeamId)))))
  throw Error('Una correspondència ICS queda fora de l’equip del calendari.');
 const read=content=>{
  const parsed=parseCalendar(content,bindings,statusMap);
  if(registration&&nameKey(parsed.feedName)!==nameKey(registration.expected_cal_name))
   throw Error('El nom del calendari ICS no coincideix amb la inscripció.');
  return parsed;
 };
 const {issues,observations,uids}=read(text);
 const results=observations.length?planCalendarBatch({source,observedAt,observations,catalogue}):[];
 for(const result of results){
  if(!result.match_id)continue;
  const target=catalogue.find(row=>row.match_id===result.match_id);
  result.fixture_state=target.status==='played'||Array.isArray(target.score)?'played':'pending';
 }
 if(previousText!==undefined){
  const previous=read(previousText).observations;
  const present=new Set([...uids].map(uid=>createHash('sha256').update(uid).digest('hex')));
  const missing=previous.filter(row=>!present.has(row.source_match_reference));
  const matches=missing.length?planCalendarBatch({source,observedAt,observations:missing,catalogue}):[];
  for(const entry of matches){
   if(entry.state!=='review_required')continue;
   const target=catalogue.find(row=>row.match_id===entry.match_id);
   if(!Array.isArray(target.score)&&!['played','cancelled'].includes(target.status)&&
      Date.parse(target.starts_at)>Date.parse(observedAt))
    issues.push({reason:'missing_future_fixture',match_id:entry.match_id,reference:entry.source_match_reference});
  }
 }
 const evidence=results.filter(result=>result.state==='review_required').map(result=>{
  const {starts_at,venue,geo,status}=observations[result.index];
  return {matchId:result.match_id,source,values:{starts_at,venue,geo,status}};
 });
 return {issues,results,evidence};
}
