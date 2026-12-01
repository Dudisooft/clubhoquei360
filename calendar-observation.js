const identity = row => [row.federation,row.season,row.competition_id,row.group,
 row.round_label,row.home_id,row.away_id].map(x=>String(x??'').trim());
const key = parts => JSON.stringify(parts);
const comparedVenue=value=>typeof value==='string'?value.normalize('NFC').trim().replace(/\s+/g,' '):value;
const external = value => /^[1-9]\d{0,14}$/.test(String(value??'')) ? String(value) : null;
const canonicalDate = value => {
 if(typeof value !== 'string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)||
    !Number.isFinite(Date.parse(value)))throw Error('Cal una data ISO amb zona horària explícita.');
 return new Date(value).toISOString();
};

export function planCalendarBatch({source,observedAt,observations,catalogue}){
 if(!Array.isArray(observations)||!observations.length||observations.length>5000)
  throw Error('Cal un lot d’entre 1 i 5.000 observacions.');
 const byMatch=new Map();
 const results=observations.map((observation,index)=>{
  const plan=planCalendarObservation({source,observedAt,observation,catalogue});
  const entry={index,...plan};
  if(plan.match_id){
   const group=byMatch.get(plan.match_id)||[];
   group.push(entry);
   byMatch.set(plan.match_id,group);
  }
  return entry;
 });
 for(const group of byMatch.values()){
  if(group.length<2)continue;
  const [first,...rest]=group;
  const equivalent=entry=>key([entry.state,entry.changes,entry.calendar_rpc]);
  const conflict=rest.some(entry=>equivalent(entry)!==equivalent(first));
  for(const entry of conflict?group:rest){
   entry.state=conflict?'batch_conflict':'duplicate_observation';
   delete entry.calendar_rpc;
  }
 }
 return results;
}

// Reads normalized observations, irrespective of how an authorized source delivered them.
export function planCalendarObservation({source,observedAt,observation,catalogue}){
 if(!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(source))throw Error('Font no identificada.');
 const at=canonicalDate(observedAt);
 const reference=observation.source_match_reference;
 if(reference!=null&&(typeof reference!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(reference)))
  throw Error('Referència del partit a la font no vàlida.');
 if(observation.review_only!=null&&typeof observation.review_only!=='boolean')
  throw Error('El mode de revisió de l’observació no és vàlid.');
 const provenance={source,observed_at:at,...(reference?{source_match_reference:reference}:{})};
 const parts=identity(observation);
 if(!['FECAPA','RFEP'].includes(parts[0])||parts.slice(1).some(value=>!value)||parts[5]===parts[6])
  throw Error('Identitat de partit incompleta.');
 const id=external(observation.official_match_id);
 if(observation.official_match_id!=null&&!id)throw Error('Identificador federatiu no vàlid.');
 const scoped=catalogue.filter(row=>key(identity(row).slice(0,3))===key(parts.slice(0,3)));
 const byId=id?scoped.filter(row=>external(row.official_match_id)===id):[];
 const byIdentity=scoped.filter(row=>key(identity(row))===key(parts));
 if(byId.length>1||byIdentity.length>1)return {state:'ambiguous'};
 if(byId.length&&byIdentity[0]!==byId[0])return {state:'identity_conflict'};
 const target=byId[0]||byIdentity[0];
 if(!target)return {state:'unmatched'};
 const storedId=external(target.official_match_id);
 if(id&&storedId&&id!==storedId)return {state:'identity_conflict'};
 const values={};
 if(Object.hasOwn(observation,'starts_at'))values.starts_at=observation.starts_at===null?null:canonicalDate(observation.starts_at);
 if(Object.hasOwn(observation,'venue')){
  if(observation.venue!==null&&(typeof observation.venue!=='string'||observation.venue.length>250))throw Error('Pavelló no vàlid.');
  values.venue=observation.venue?.trim()||null;
 }
 if(Object.hasOwn(observation,'status')){
  if(!['unknown','scheduled','postponed','suspended','rescheduled','cancelled','played'].includes(observation.status))
   throw Error('Estat desconegut.');
  values.status=observation.status;
 }
 const changes=Object.entries(values).filter(([field,value])=>{
  const prior=field==='starts_at'&&target[field]?canonicalDate(target[field]):(target[field]??null);
  if(field==='venue'&&observation.review_only)return comparedVenue(prior)!==comparedVenue(value);
  return prior!==value;
 }).map(([field,value])=>({field,previous:target[field]??null,current:value}));
 if(observation.review_only&&observation.geo!=null){
  const {latitude,longitude}=observation.geo;
  if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180)
   throw Error('Coordenades GEO no vàlides.');
  if(target.geo?.latitude!==latitude||target.geo?.longitude!==longitude)
   changes.push({field:'geo',previous:target.geo??null,current:{latitude,longitude}});
 }
 if(observation.score!=null){
  if(!Array.isArray(observation.score)||observation.score.length!==2||
     !observation.score.every(value=>Number.isSafeInteger(value)&&value>=0))throw Error('Resultat no vàlid.');
  if(key(observation.score)!==key(target.score??null))changes.push({field:'score',previous:target.score??null,current:observation.score});
 }
 const sameOfficialId=!observation.review_only&&id&&id===storedId&&Boolean(target.competition_uuid);
 return {state:sameOfficialId?'identified':'review_required',match_id:target.match_id,...provenance,changes,
  ...(sameOfficialId&&Object.keys(values).length ? {calendar_rpc:{
   p_competition:target.competition_uuid,p_external_match:id,p_source:source,p_observed_at:at,p_values:values
  }}:{})};
}
