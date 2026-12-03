import {createHash} from 'node:crypto';
import {parseDelimitedRows} from '../../club-csv.js';
import {madridInstant} from '../../calendar-source-reader.js';
import {planCalendarBatch} from './calendar-observation.mjs';
import {compareCalendarSources} from './calendar-source-conflicts.mjs';

const fields=['starts_at','venue','status','score'];
const statuses=['scheduled','postponed','suspended','rescheduled','cancelled','played'];

function readCapture(text,bindings){
 if(typeof text!=='string'||Buffer.byteLength(text)>2_000_000)throw Error('Fitxer de calendari no vàlid.');
 const content=text.replace(/^\uFEFF/,'');
 const header=content.split(/\r?\n/,1)[0];
 const delimiter=['\t',';',','].find(separator=>header.includes(separator))??',';
 const [columns,...rows]=parseDelimitedRows(content,delimiter);
 const allowed=['external_ref',...fields,'date','time'];
 if(!columns?.includes('external_ref')||new Set(columns).size!==columns.length||
  columns.some(column=>!allowed.includes(column))||rows.length>5000)
  throw Error('Capçalera o mida de calendari no vàlides.');

 const records=new Map();
 const issues=[];
 for(const [index,row] of rows.entries()){
  const record=Object.fromEntries(columns.map((column,i)=>[column,row[i]]));
  const key=record.external_ref;
  const reference=key&&createHash('sha256').update(key).digest('hex');
  if(!reference||key.length>500)throw Error('Referència absent o massa llarga a la fila '+(index+2)+'.');
  if(records.has(reference)){
   records.set(reference,null);
   issues.push({reference,reason:'ambiguous_reference'});
   continue;
  }
  records.set(reference,null);
  const identity=bindings.get(key);
  if(!identity){issues.push({reference,reason:'unmapped'});continue;}
  const observation={...identity,source_match_reference:reference,review_only:true};
  try{
   const {starts_at,date,time,venue,status,score}=record;
   if(row.length!==columns.length||starts_at&&(date||time)||Boolean(date)!==Boolean(time))
    throw Error('Camps incomplets o contradictoris.');
   if(starts_at){
    const day=starts_at.slice(0,10);
    const midnight=new Date(day+'T00:00:00Z');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(+midnight)||midnight.toISOString().slice(0,10)!==day)
     throw Error('Data de calendari no vàlida.');
    observation.starts_at=starts_at;
   }
   if(date){
    if(!/^\d{2}:\d{2}$/.test(time))throw Error('Hora no vàlida.');
    observation.starts_at=madridInstant(date,...time.split(':').map(Number));
   }
   if(venue){
    if(/^[=+@-]/.test(venue)||venue.length>250)throw Error('Pavelló no vàlid.');
    observation.venue=venue;
   }
   if(status){
    if(!statuses.includes(status))throw Error('Estat no vàlid.');
    observation.status=status;
   }
   if(score){
    if(!/^\d{1,3}-\d{1,3}$/.test(score)||status&&status!=='played')throw Error('Resultat contradictori.');
    observation.score=score.split('-').map(Number);
   }
   if(!fields.some(field=>Object.hasOwn(observation,field)))throw Error('Fila sense dades de calendari.');
   // Validate against the same rules as the other sources, using an exact synthetic target.
   planCalendarBatch({source:'csv-validation',observedAt:'2000-01-01T00:00:00Z',observations:[observation],
    catalogue:[{...identity,match_id:reference}]});
   records.set(reference,observation);
  }catch(error){issues.push({reference,reason:'invalid_record',message:error.message});}
 }
 return {records,issues};
}

const evidenceEntry=(observation,source,matchId)=>({
 matchId,source,values:Object.fromEntries(fields.map(field=>[field,observation[field]]))
});

export function previewCsvCalendar({text,previousText,bindings,source,observedAt,catalogue}){
 if(!(bindings instanceof Map))throw Error('Calen correspondències revisades.');
 const current=readCapture(text,bindings);
 const observations=[...current.records.values()].filter(Boolean);
 const plan=rows=>rows.length?planCalendarBatch({source,observedAt,observations:rows,catalogue}):[];
 const results=plan(observations);
 const evidence=results.filter(entry=>entry.state==='review_required')
  .map(entry=>evidenceEntry(observations[entry.index],source,entry.match_id));
 const comparable=new Map(results.filter(entry=>entry.state==='review_required')
  .map(entry=>[observations[entry.index].source_match_reference,entry.match_id]));
 const changes=[];
 if(previousText!==undefined){
  const previous=readCapture(previousText,bindings);
  current.issues.push(...previous.issues.map(issue=>({...issue,capture:'previous'})));
  const earlier=[...previous.records.values()].filter(Boolean);
  for(const entry of plan(earlier).filter(result=>result.state==='review_required')){
   const old=earlier[entry.index];
   const reference=old.source_match_reference;
   const next=current.records.get(reference);
   if(next){
    if(comparable.get(reference)===entry.match_id)changes.push(...compareCalendarSources([
     evidenceEntry(old,'previous',entry.match_id),evidenceEntry(next,'current',entry.match_id)
    ]));
   }else if(!current.records.has(reference)){
    const target=catalogue.find(row=>row.match_id===entry.match_id);
    if(!['played','cancelled'].includes(target.status)&&!target.score&&Date.parse(target.starts_at)>Date.parse(observedAt))
     current.issues.push({reference,match_id:entry.match_id,reason:'missing_future_fixture'});
   }
  }
 }
 return {results,evidence,changes,issues:current.issues};
}
