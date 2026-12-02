const scheduleFields=new Set(['starts_at','venue','status','geo','score']);

function canonical(field,value){
 if(value==null)return null;
 if(field==='starts_at')return new Date(value).toISOString();
 if(field==='venue')return value.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('ca');
 if(field==='geo')return [value.latitude,value.longitude];
 return value;
}

export function compareCalendarSources(observations){
 const evidence=new Map();
 for(const {matchId,source,values} of observations){
  if(typeof matchId!=='string'||!matchId||typeof source!=='string'||!source)
   throw Error('Cal identificar el partit i la font.');
  for(const [field,value] of Object.entries(values)){
   if(!scheduleFields.has(field)||value==null)continue;
   const key=JSON.stringify([matchId,field]);
   const entry=evidence.get(key)??{matchId,field,variants:new Map()};
   const normalized=canonical(field,value);
   const id=JSON.stringify(normalized);
   const sources=entry.variants.get(id)??new Set();
   sources.add(source);
   entry.variants.set(id,sources);
   evidence.set(key,entry);
  }
 }
 return [...evidence.values()].filter(entry=>entry.variants.size>1).map(({matchId,field,variants})=>({
  match_id:matchId,field,state:'review_required',alternatives:[...variants].map(([value,sources])=>({
   value:JSON.parse(value),sources:[...sources].sort()
  }))
 }));
}
