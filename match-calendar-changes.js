const displayDate = new Intl.DateTimeFormat('ca-ES',{
 dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Madrid'
});

export function calendarChangeText(value){
 const at=Date.parse(value?.starts_at);
 const status={scheduled:'Programat',postponed:'Ajornat',suspended:'Suspès',rescheduled:'Reprogramat',cancelled:'Cancel·lat',
  closed:'Tancat',works:'En obres',usual:'Habitual',alternative:'Alternatiu',verified:'Verificat'};
 return [Number.isFinite(at)?displayDate.format(at):'',
  value?.venue,status[value?.status]||value?.status].filter(Boolean).join(' · ')||'Pendent de confirmació';
}

export function groupCalendarNotices(notices){
 const groups=new Map();
 for(const notice of notices){
  const label=notice.review_required?'Convocatòries per revisar':'Canvis de calendari';
  if(!groups.has(label))groups.set(label,[]);
  groups.get(label).push(notice);
 }
 return groups;
}

function child(parent,tag,text){
 const element=document.createElement(tag);
 if(text)element.textContent=text;
 parent.append(element);
 return element;
}

function localDateTime(at){
 if(!at||!Number.isFinite(Date.parse(at)))return '';
 const parts=new Intl.DateTimeFormat('sv-SE',{
  timeZone:'Europe/Madrid',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
 }).format(new Date(at));
 return parts.replace(' ','T');
}

export function renderCalendarChanges(root,state,onSave,onReview,onConfirm){
 root.replaceChildren();
 if(!state){root.hidden=true;return;}
 root.hidden=false;
 child(root,'h3','Canvis del calendari');
 const schedules=child(root,'dl');
 child(schedules,'dt','Programació federativa');
 child(schedules,'dd',calendarChangeText(state.official));
 child(schedules,'dt','Programació operativa del club');
 child(schedules,'dd',calendarChangeText(state.effective));
 const last=Date.parse(state.official_at);
 child(root,'p',Number.isFinite(last)?
  'Última sincronització oficial · '+displayDate.format(last)+(state.official_source?' · '+state.official_source:''):
  'Actualització federativa pendent de verificar.');
 if(state.discrepancies)child(root,'p','Hi ha discrepàncies entre fonts pendents de revisar.');
 if(state.review_required)child(root,'p','Convocatòria pendent de revisió. Comprova l’hora de trobada i els solapaments.');
 for(const review of state.reviews||[]){
  const row=child(root,'p',[review.team_name,review.overlap_count?review.overlap_count+' possibles solapaments':''].filter(Boolean).join(' · '));
  if((review.can_acknowledge||review.can_acknowledge_receipt)&&onReview){
   const button=child(row,'button',review.can_acknowledge_receipt?'Confirma que has llegit l’avís':'Marca la revisió del canvi');
   button.type='button';
   button.onclick=async()=>{
    button.disabled=true;
    try{await onReview(review);}catch(error){child(row,'span',error.message||'No s’ha pogut registrar la revisió.');button.disabled=false;}
   };
  }
 }
 if(state.manual)child(root,'p','Correcció provisional · '+state.manual.reason);
 if(state.changes?.length){
  const history=child(root,'details');
  child(history,'summary','Historial de canvis');
  const list=child(history,'ul');
  for(const change of state.changes){
   child(list,'li',[['federation','official'].includes(change.source)?'Federació':'Canvi verificat',change.reason,
    calendarChangeText(change.previous)+' → '+calendarChangeText(change.current)].filter(Boolean).join(' · '));
  }
 }
 if(!state.can_correct)return;
 if(onConfirm){
  const confirmation=child(root,'details');child(confirmation,'summary','Confirma les dades per coordinació');
  const label=child(confirmation,'label','Motiu i font comprovada ');
  const reason=child(label,'input');reason.type='text';reason.maxLength=300;
  const action=child(confirmation,'button','Confirma per coordinació');action.type='button';
  const feedback=child(confirmation,'p');feedback.setAttribute('role','status');
  action.onclick=async()=>{
   if(reason.value.trim().length<4){feedback.textContent='Indica la font i el motiu de la confirmació.';return;}
   action.disabled=true;
   try{await onConfirm(reason.value.trim());}catch(error){feedback.textContent=error.message||'No s’ha pogut confirmar.';action.disabled=false;}
  };
 }
 const editor=child(root,'details');
 child(editor,'summary','Corregeix provisionalment el calendari');
 const form=child(editor,'form');
 const input=(label,type,value)=>{
  const field=child(child(form,'label',label+' '),'input');
  field.type=type;
  field.value=value||'';
  return field;
 };
 const starts=input('Data i hora a Madrid','datetime-local',localDateTime(state.effective?.starts_at));
 const venue=input('Pavelló','text',state.effective?.venue);
 const status=child(child(form,'label','Estat '),'select');
 for(const [value,label] of [['','Conserva l’estat'],['scheduled','Programat'],['postponed','Ajornat'],
  ['suspended','Suspès'],['rescheduled','Reprogramat'],['cancelled','Cancel·lat']])status.add(new Option(label,value));
 const reason=input('Motiu','text','');
 reason.required=true;
 const submit=child(form,'button','Desa la correcció');
 const feedback=child(form,'p');
 feedback.setAttribute('role','status');
 form.onsubmit=async event=>{
  event.preventDefault();
  const data={};
  if(starts.value!==localDateTime(state.effective?.starts_at))data.local_starts_at=starts.value||null;
  if(venue.value.trim()!==(state.effective?.venue||''))data.venue=venue.value.trim()||null;
  if(status.value)data.status=status.value;
  if(!Object.keys(data).length){feedback.textContent='Canvia com a mínim un camp.';return;}
  submit.disabled=true;
  try{await onSave(data,reason.value.trim());}catch(error){feedback.textContent=error.message||'No s’ha pogut desar la correcció.';}
  finally{submit.disabled=false;}
 };
}
