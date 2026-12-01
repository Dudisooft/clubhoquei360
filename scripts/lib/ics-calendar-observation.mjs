import {createHash} from 'node:crypto';
import {planCalendarBatch} from './calendar-observation.mjs';
import {madridInstant} from '../../calendar-source-reader.js';

const watched=new Set(['UID','DTSTART','LOCATION','STATUS','RRULE','RDATE','EXDATE','RECURRENCE-ID']);
const datePattern=/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/;

function startValue(value,parameters){
 const match=datePattern.exec(value);
 if(!match)throw Error('L’esdeveniment necessita data i hora de partit.');
 const [,year,month,day,hour,minute,seconds,utc]=match;
 const date=year+'-'+month+'-'+day;
 if(!utc&&parameters==='TZID=Europe/Madrid'&&seconds==='00')return madridInstant(date,+hour,+minute);
 const iso=date+'T'+hour+':'+minute+':'+seconds+'.000Z';
 if(!utc||parameters||!Number.isFinite(Date.parse(iso))||new Date(iso).toISOString()!==iso)
  throw Error('Data o zona horària ICS no admesa.');
 return iso;
}

export function previewIcsCalendar({text,bindings,source,observedAt,catalogue}){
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
  if(fields.get('STATUS')?.value==='CANCELLED')observation.status='cancelled';
  const venue=fields.get('LOCATION')?.value.replace(/\\([\\,;nN])/g,(_,value)=>/[nN]/.test(value)?' ':value).trim();
  if(venue)observation.venue=venue;
  observations.push(observation);
 };
 let depth=0,fields=null,events=0;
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
 return {issues,results:observations.length?planCalendarBatch({source,observedAt,observations,catalogue}):[]};
}
