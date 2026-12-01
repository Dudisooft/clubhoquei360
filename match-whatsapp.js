import {attachCalendarGuard,matchesCalendarFields,messageMatchesCalendar} from './calendar-reliability.js';
import {meetingTime, verifiedMaps, whatsappFixtureMessage} from './callup-message.js';

export function mountMatchWhatsApp({db,fixture,competition,teams,userId}){
 const button=document.getElementById('matchWhatsApp');
 const dialog=document.getElementById('matchWhatsAppDialog');
 const field=name=>dialog.querySelector('[name="'+name+'"]');
 const status=dialog.querySelector('[role=status]');
 const picker=field('team');
 for(const team of teams){
  picker.add(new Option([team.name,team.category].filter(Boolean).join(' · '),team.id));
 }
 const defaults={margin:'60',kit:'',street:'',cheer:''};
 const key=()=>{
  const team=teams.find(item=>item.id===picker.value);
  return 'ch360-whatsapp:'+userId+':'+team.club_id+':'+team.id;
 };
 const venuePicker=field('venueChoice');
 const saveVenue=dialog.querySelector('[data-save-maps]');
 let venueData=null;
 let venueRead=0;
 let messageEdited=false;
 const statusLabels={usual:'Habitual',alternative:'Alternatiu',closed:'Tancat',works:'En obres',verified:'Verificat'};
 const active=venue=>!['closed','works'].includes(venue.status);
 const locationFields=['venue','address','maps'];
 function matchLocation(saved){
  const selectable=venueData?.options||[];
  const options=selectable.filter(active);
  const normalize=text=>(text||'').trim().toLocaleLowerCase('ca');
  const matching=options.filter(venue=>normalize(venue.name)===normalize(fixture.venue));
  if(saved===undefined)saved=selectable.find(venue=>venue.selected&&(!fixture.calendar_venue_override||normalize(venue.name)===normalize(fixture.venue)))||
   (fixture.venue ? matching.length===1&&matching[0] : selectable.length===1&&options[0]?.status==='usual'&&options[0]);
  venuePicker.value=saved?.id||'';
  field('venue').value=saved?.name??fixture.venue??'';
  field('address').value=saved?.address??fixture.raw_data?.address??'';
  field('venueStatus').value=saved?.status||'verified';
  field('assignVenue').checked=!saved||active(saved);
  const blocked=selectable.some(venue=>!active(venue)&&normalize(venue.name)===normalize(fixture.venue));
  const maps=saved?active(saved)&&verifiedMaps({maps_url:saved.maps_url,maps_verified:true}):!blocked&&verifiedMaps(fixture.raw_data);
  field('maps').value=maps||'';
  field('mapsVerified').checked=Boolean(maps);
 }
 function showVenues(data){
  venueData=data;
  venuePicker.replaceChildren(new Option('Ubicació del partit',''),...data.options.map(venue=>
   new Option(venue.name+' · '+statusLabels[venue.status],venue.id)));
  saveVenue.disabled=false;
  matchLocation();
 }
 function updateMeeting(){
  const hour=field('hour').value, margin=Number(field('margin').value);
  if(!hour||!field('margin').checkValidity()){field('meeting').value='';return;}
  if(hour===meetingTime(fixture.federation_start_at,0)){
   field('meeting').value=meetingTime(fixture.federation_start_at,margin);
   return;
  }
  const [h,m]=hour.split(':').map(Number), minutes=(h*60+m-margin+1440)%1440;
  field('meeting').value=[Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,'0')).join(':');
 }
 function preferences(){
  let saved;
  try{saved=JSON.parse(localStorage.getItem(key()));}catch{}
  for(const name of Object.keys(defaults))field(name).value=saved?.[name]??defaults[name];
  updateMeeting();
 }
 function generate(){
  const fields=Object.fromEntries(new FormData(dialog.querySelector('form')));
  const open=active({status:fields.venueStatus});
  const maps=open?verifiedLocation():null;
  if(open&&fields.mapsVerified&&!maps){
   status.textContent='Verifica l’enllaç de Google Maps o deixa’l buit.';
   return;
  }
  fields.maps=maps;
  if(!open){fields.venue='';fields.mapsVerified=false;}
  fields.team=picker.selectedOptions[0].textContent;
  field('message').value=whatsappFixtureMessage(fields);
  messageEdited=false;
  status.textContent='Text generat. El pots editar abans de copiar-lo o obrir WhatsApp.';
 }
 function verifiedLocation(){
  const checked=field('mapsVerified').checked,link=field('maps').value.trim();
  return verifiedMaps({maps_url:link,maps_verified:checked,address:field('address').value,address_verified:checked&&!link});
 }
 let calendarGuard=null;
 const start=Date.parse(fixture.federation_start_at);
 if(Number.isFinite(start))field('day').value=new Intl.DateTimeFormat('ca-ES',{
  weekday:'long',day:'2-digit',month:'2-digit',timeZone:'Europe/Madrid'
 }).format(new Date(start)).replace(',','').replace(/^./,char=>char.toLocaleUpperCase('ca'));
 field('hour').value=meetingTime(fixture.federation_start_at,0);
 for(const [name,value] of Object.entries({home:fixture.home_team,away:fixture.away_team,
  venue:fixture.venue,round:fixture.round_label,competition}))field(name).value=value||'';
 for(const name of locationFields)field(name).oninput=()=>{field('mapsVerified').checked=false;};
 dialog.querySelector('[data-search-maps]').onclick=()=>{
  const query=[field('venue').value.trim(),field('address').value.trim(),
   venueData?.host_name||fixture.raw_data?.home_club_name||fixture.home_team,
   fixture.raw_data?.venue_municipality||fixture.raw_data?.municipality].filter(Boolean).join(', ');
  if(!query){status.textContent='Introdueix el pavelló o l’adreça.';return;}
  window.open('https://www.google.com/maps/search/?'+new URLSearchParams({api:'1',query}),'_blank','noopener,noreferrer');
 };
 venuePicker.onchange=()=>{
  const venue=venueData?.options.find(item=>item.id===venuePicker.value);
  matchLocation(venue||null);
  if(venue&&!active(venue)){field('maps').value=venue.maps_url;field('mapsVerified').checked=true;}
  else if(venue)field('mapsVerified').checked=false;
 };
 field('venueStatus').onchange=()=>{
  if(!active({status:field('venueStatus').value}))field('assignVenue').checked=false;
 };
 field('message').oninput=()=>{messageEdited=true;};
 saveVenue.onclick=async()=>{
  ++venueRead; // A late read must not overwrite this explicit save.
  const maps=verifiedLocation();
  if(!maps){status.textContent='Confirma l’adreça o un enllaç vàlid de Google Maps.';return;}
  if(!field('venue').value.trim()){status.textContent='Introdueix el nom del pavelló.';return;}
  saveVenue.disabled=true;
  try{
   const {data,error}=await db.rpc('save_match_venue',{p_fixture:fixture.id,p_venue:venuePicker.value||null,
    p_name:field('venue').value.trim(),p_address:field('address').value.trim(),p_maps_url:maps,
    p_status:field('venueStatus').value,p_assign:field('assignVenue').checked});
   if(error)throw error;
   showVenues(data);
   if(!messageEdited)generate();
   void calendarGuard?.refresh();
   status.textContent=messageEdited?'Ubicació desada. Prem «Generar text» per actualitzar el missatge.':'Ubicació verificada desada al catàleg compartit.';
  }catch(error){status.textContent=error.code==='22023'?error.message:'No s’ha pogut desar la ubicació compartida.';}
  finally{saveVenue.disabled=false;}
 };
 field('hour').onchange=field('margin').onchange=updateMeeting;
 picker.onchange=()=>{preferences();generate();};
 dialog.querySelector('form').onsubmit=event=>{event.preventDefault();generate();void calendarGuard?.refresh();};
 dialog.querySelector('[data-save]').onclick=()=>{
  if(!field('margin').reportValidity())return;
  try{
   localStorage.setItem(key(),JSON.stringify(Object.fromEntries(Object.keys(defaults).map(name=>[name,field(name).value]))));
   status.textContent='Preferències desades per a aquest equip en aquest navegador.';
  }catch{status.textContent='No s’han pogut desar les preferències.';}
 };
 dialog.querySelector('[data-copy]').onclick=async()=>{
  if(!field('message').value.trim())return;
  try{await navigator.clipboard.writeText(field('message').value);status.textContent='Text copiat al porta-retalls.';}
  catch{field('message').select();status.textContent='Còpia automàtica no disponible. El text està seleccionat.';}
 };
 dialog.querySelector('[data-whatsapp]').onclick=()=>{
  const message=field('message').value;
  if(message.trim())window.open('https://wa.me/?'+new URLSearchParams({text:message}),'_blank','noopener,noreferrer');
 };
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();
 preferences();
 matchLocation();
 saveVenue.disabled=true;
 button.onclick=async()=>{
  void calendarGuard?.refresh();
  if(!field('message').value)generate();
  dialog.showModal();
  if(!db)return;
  const request=++venueRead;
  saveVenue.disabled=true;
  try{
   const {data,error}=await db.rpc('read_match_venues',{p_fixture:fixture.id},{get:true});
   if(request!==venueRead)return;
   if(error||!data){status.textContent='No s’ha pogut actualitzar la ubicació compartida. Torna a obrir el diàleg per reintentar-ho.';return;}
   showVenues(data);
   if(!messageEdited&&!field('message').matches(':focus'))generate();
   void calendarGuard?.refresh();
  }catch{if(request===venueRead)status.textContent='No s’ha pogut actualitzar la ubicació compartida. Torna a obrir el diàleg per reintentar-ho.';}
 };
 const gateStatus=document.createElement('p');gateStatus.setAttribute('role','status');gateStatus.dataset.calendarSafety='';
 dialog.querySelector('form').append(gateStatus);
 calendarGuard=attachCalendarGuard({db,match:fixture.id,status:gateStatus,
  buttons:[dialog.querySelector('[data-copy]'),dialog.querySelector('[data-whatsapp]')],
  checkFields:effective=>messageMatchesCalendar(field('message').value,effective)&&matchesCalendarFields(effective,{starts_at:fixture.federation_start_at,day:field('day').value,
   hour:field('hour').value,venue:field('venue').value,maps:verifiedLocation()})});
 for(const name of ['day','hour','venue','maps','mapsVerified','address','venueChoice'])field(name).addEventListener('change',()=>calendarGuard.invalidate());
 button.hidden=false;
}
