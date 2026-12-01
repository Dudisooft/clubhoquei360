export const CALENDAR_LABELS=Object.freeze({
 pending:'Pendent de verificar',coordination_confirmed:'Confirmat per coordinació',
 federation_confirmed:'Confirmat federativament',discrepancy:'Discrepància pendent de revisió',
 changed_after_confirmation:'Canvi posterior a la confirmació'
});
export function calendarGate(data){
 if(!data||data.supported!==true)return {allowed:false,status:'pending',label:CALENDAR_LABELS.pending};
 const status=data.status in CALENDAR_LABELS?data.status:'pending';
 const allowed=['coordination_confirmed','federation_confirmed'].includes(status)&&
  data.stale!==true&&data.operational_blocked!==true&&!['postponed','suspended','cancelled','unknown'].includes(data.effective?.status)&&data.review_required!==true&&Number.isFinite(Date.parse(data.effective?.starts_at))&&Boolean(data.effective?.venue?.trim())&&Boolean(data.effective?.maps_url);
 return {allowed,status,label:CALENDAR_LABELS[status]};
}
export async function readCalendarGate(db,match){
 try{
  const {data,error}=await db.rpc('read_calendar_reliability',{p_match:match},{get:true});
  if(error)return {...calendarGate(null),unavailable:true};
  return {...calendarGate(data),data};
 }catch{return {...calendarGate(null),unavailable:true};}
}
export function attachCalendarGuard({db,match,buttons,status,checkFields=()=>true}){
 let sequence=0;
 const set=value=>{for(const b of buttons)b.disabled=!value;};
 set(false);
 async function refresh(){
  const mine=++sequence;set(false);
  const gate=await readCalendarGate(db,match);
  if(mine!==sequence)return false;
  const allowed=gate.allowed&&checkFields(gate.data?.effective||{});
  status.textContent=gate.label+(allowed?' · Dades validades.':' · Només esborrany. No comparteixis una convocatòria definitiva.');
  set(allowed);return allowed;
 }
 for(const button of buttons){
  const handler=button.onclick;
  button.onclick=async event=>{
   event?.preventDefault();
   // Always recheck the authenticated server state immediately before copying/opening.
   if(await refresh())return handler?.(event);
  };
 }
 return {refresh,invalidate(){++sequence;set(false);status.textContent='Dades editades · Només esborrany pendent de verificar.';}};
}

export function matchesCalendarFields(effective,fields){
 const norm=x=>String(x??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('ca');
 if(!Number.isFinite(Date.parse(effective.starts_at)))return false;
 if(fields.starts_at&&Date.parse(fields.starts_at)!==Date.parse(effective.starts_at))return false;
 const day=new Intl.DateTimeFormat('ca-ES',{weekday:'long',day:'2-digit',month:'2-digit',timeZone:'Europe/Madrid'}).format(new Date(effective.starts_at)).replace(',','');
 const hour=new Intl.DateTimeFormat('ca-ES',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'}).format(new Date(effective.starts_at));
 if(fields.day!==undefined&&norm(fields.day)!==norm(day))return false;
 if(fields.hour!==undefined&&fields.hour!==hour)return false;
 return norm(fields.venue)===norm(effective.venue)&&fields.maps===effective.maps_url;
}

export function messageMatchesCalendar(text,effective){
 if(!Number.isFinite(Date.parse(effective?.starts_at)))return false;
 const norm=x=>String(x??'').trim().replace(/\s+/g,' ').toLocaleLowerCase('ca');
 const lines=String(text).split('\n');
 const dayLines=lines.filter(l=>/^\s*📅/.test(l)),hourLines=lines.filter(l=>/^\s*⏰\s*Hora Partit:/.test(l));
 const placeIndexes=lines.map((l,i)=>/^\s*📍\s*Pista:/.test(l)?i:-1).filter(i=>i>=0);
 if(dayLines.length!==1||hourLines.length!==1||placeIndexes.length!==1)return false;
 const day=lines.find(l=>l.trim().startsWith('📅'))?.replace(/^\s*📅\s*/,'').trim();
 const hour=/^\s*⏰\s*Hora Partit:\s*(\d{1,2}:\d{2})h\s*$/m.exec(text)?.[1];
 const place=lines.find(l=>/^\s*📍\s*Pista:/.test(l))?.replace(/^\s*📍\s*Pista:\s*/,'').split(/\s+https:\/\//)[0].trim();
 const expectedDay=new Intl.DateTimeFormat('ca-ES',{weekday:'long',day:'2-digit',month:'2-digit',timeZone:'Europe/Madrid'}).format(new Date(effective.starts_at)).replace(',','');
 const expectedHour=new Intl.DateTimeFormat('ca-ES',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Madrid'}).format(new Date(effective.starts_at));
 // Both approved generators place Maps inline or on the immediately following line.
 const placeLine=lines[placeIndexes[0]];
 const locationLine=placeLine.includes('https://')?placeLine:lines[placeIndexes[0]+1]||'';
 const links=locationLine.match(/https:\/\/[^\s]+/g)||[];
 return norm(day)===norm(expectedDay)&&hour===expectedHour&&norm(place)===norm(effective.venue)&&links.length===1&&links[0]===effective.maps_url;
}
