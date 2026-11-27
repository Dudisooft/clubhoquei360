import {meetingTime, verifiedMaps, whatsappFixtureMessage} from './callup-message.js';

export function mountMatchWhatsApp({fixture,competition,teams,userId}){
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
  if(fields.maps&&!verifiedMaps({maps_url:fields.maps,maps_verified:fields.mapsVerified})){
   status.textContent='Verifica l’enllaç de Google Maps o deixa’l buit.';
   return;
  }
  fields.team=picker.selectedOptions[0].textContent;
  field('message').value=whatsappFixtureMessage(fields);
  status.textContent='Text generat. El pots editar abans de copiar-lo o obrir WhatsApp.';
 }
 const start=Date.parse(fixture.federation_start_at);
 if(Number.isFinite(start))field('day').value=new Intl.DateTimeFormat('ca-ES',{
  weekday:'long',day:'2-digit',month:'2-digit',timeZone:'Europe/Madrid'
 }).format(new Date(start)).replace(',','').replace(/^./,char=>char.toLocaleUpperCase('ca'));
 field('hour').value=meetingTime(fixture.federation_start_at,0);
 for(const [name,value] of Object.entries({home:fixture.home_team,away:fixture.away_team,
  venue:fixture.venue,round:fixture.round_label,competition}))field(name).value=value||'';
 const maps=verifiedMaps(fixture.raw_data);
 if(maps){field('maps').value=maps;field('mapsVerified').checked=true;}
 field('hour').onchange=field('margin').onchange=updateMeeting;
 picker.onchange=()=>{preferences();generate();};
 dialog.querySelector('form').onsubmit=event=>{event.preventDefault();generate();};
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
 button.onclick=()=>{if(!field('message').value)generate();dialog.showModal();};
 button.hidden=false;
}
