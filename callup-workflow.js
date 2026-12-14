import {attachCalendarGuard,matchesCalendarFields,messageMatchesCalendar} from './calendar-reliability.js';
import {predictRoster,proposalLabel} from './roster-prediction.js';
import {callupMessage} from './callup-message.js';
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mountCallupWorkflow({root,db,detail,onReload,canEdit,canImport,disabled=false}){
 root.replaceChildren();
 if(!detail.workflow_supported||disabled)return;
 let busy=false;
 const f=detail.fixture,published=detail.callup?.published;
 async function mutate(name,args){
  if(busy)return;busy=true;root.inert=true;
  try{const r=await db.rpc(name,args);if(r.error)throw r.error;await onReload();}
  catch(error){root.querySelector('[data-workflow-status]').textContent=error.message||'No s’ha pogut desar.';}
  finally{busy=false;root.inert=false;}
 }
 root.innerHTML='<p data-workflow-status role="status"></p>';
 if(canEdit){
  const proposals=predictRoster({...detail.evidence,internal:detail.candidates});
  const pendingCount=proposals.filter(p=>!p.internal_id).length;
  const internalCount=proposals.filter(p=>p.internal_id).length;
  const duplicateCount=proposals.filter(p=>p.duplicate_warning).length;
  const article=document.createElement('article');
  article.innerHTML='<h2>Propostes basades en l’historial</h2><p>No són convocats confirmats ni acrediten elegibilitat. Revisa la pertinença actual abans d’incorporar-los. Les coincidències de nom no es fusionen.</p>'+
   (proposals.length?'<p class="muted" data-proposal-summary>'+pendingCount+' pendents de validar · '+internalCount+' ja a la plantilla'+(duplicateCount?' · '+duplicateCount+' avisos d’identitat':'')+'</p><ul>'+proposals.map(p=>'<li>'+esc(p.full_name)+' · '+esc(proposalLabel(p))+' · '+p.appearances+'/'+p.total_reports+' actes · '+esc(({high:'Confiança alta',medium:'Confiança mitjana',low:'Confiança baixa',current_official:'Acta actual',verified_internal:'Plantilla interna verificada'})[p.confidence])+' · '+esc(p.last_seen?new Date(p.last_seen).toLocaleDateString('ca-ES'):'Plantilla interna verificada')+
    (p.duplicate_warning?' · <strong class="warning">Possible coincidència de nom (revisió obligatòria)</strong>':'')+(p.internal_id?' · Disponible a la plantilla':canImport?(!p.position?'<label>Posició pendent de verificar<select data-position="'+esc(p.player_id)+'"><option value="">Tria la posició verificada</option><option value="field">Pista</option><option value="goalkeeper">Porteria</option></select></label>':'')+'<button type="button" data-adopt="'+esc(p.player_id)+'">Valida i incorpora a la plantilla interna</button>':' · Pendent de validació de plantilla')+
    '<details><summary>Procedència</summary><ul>'+p.sources.map(s=>'<li>'+esc(s.kind==='internal_published_callup'?'Convocatòria interna publicada':'Acta federativa')+' · '+esc(s.match_id||'Plantilla interna')+' · '+esc(s.at||'')+'</li>').join('')+'</ul></details></li>').join('')+'</ul>':'<p>Sense actes anteriors verificades accessibles per proposar jugadors.</p>');
  root.append(article);
  article.querySelectorAll('[data-adopt]').forEach(b=>b.onclick=()=>{
   const posSelect=article.querySelector('[data-position="'+b.dataset.adopt+'"]');
   if(posSelect&&!posSelect.value){
    root.querySelector('[data-workflow-status]').textContent='Tria la posició verificada (Pista o Porteria) abans d’incorporar el jugador.';
    posSelect.focus();
    return;
   }
   if(!window.confirm('Confirmes que aquest jugador pertany actualment a aquest equip del club? La proposta històrica no acredita elegibilitat.'))return;
   mutate('accept_callup_proposal',{p_fixture:f.fixture_id,p_team:f.team_id,p_player:b.dataset.adopt,p_confirmed:true,p_position:posSelect?.value||null});
  });
 }
 if(detail.can_request_reinforcement||detail.reinforcement_requests?.length){
  const article=document.createElement('article');
  const options=detail.reinforcement_options||[];
  const requests=detail.reinforcement_requests||[];
  article.innerHTML='<h2>Peticions de reforç</h2>'+
   (requests.length?'<ul>'+requests.map(r=>'<li><strong>'+esc(r.full_name)+'</strong> · '+esc(r.origin_team)+
    '<p>'+esc(r.reason)+'</p></li>').join('')+'</ul>':'')+
   (detail.can_request_reinforcement?(options.length?
    '<form><label>Reforç elegible<select name="player" required><option value="">Tria un jugador</option>'+
    options.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.full_name)+' · '+esc(p.origin_team)+'</option>').join('')+
    '</select></label><label>Motiu esportiu<textarea name="reason" required maxlength="500"></textarea></label>'+
    '<button type="submit">Demana el reforç</button></form>':'<p>Cap reforç elegible disponible.</p>'):'');
  root.append(article);
  const form=article.querySelector('form');
  if(form)form.onsubmit=event=>{
   event.preventDefault();
   const values=new FormData(form);
   const reason=values.get('reason').trim();
   if(!reason){
    root.querySelector('[data-workflow-status]').textContent='Justifica la petició de reforç.';
    return;
   }
   mutate('request_callup_reinforcement',{p_fixture:f.fixture_id,p_team:f.team_id,
    p_player:values.get('player'),p_reason:reason});
  };
  if(canEdit&&requests.length){
   const review=document.createElement('details');
   review.innerHTML='<summary>Revisa peticions i conflictes</summary><div data-review></div>';
   if(f.kind==='catalogue'){
    const link=document.createElement('a');
    link.href='./partit-consulta.html?'+new URLSearchParams({club:f.club_id,catalogue:f.fixture_id});
    link.textContent='Fitxa del partit';
    review.append(link);
   }
   article.append(review);
   review.ontoggle=async()=>{
    if(!review.open)return;
    const body=review.querySelector('[data-review]');
    body.textContent='Carregant les peticions…';
    const scope={p_fixture:f.fixture_id,p_team:f.team_id};
    try{
     const {data,error}=await db.rpc('review_callup_reinforcements',scope);
     if(error)throw error;
     body.replaceChildren(...data.map(row=>{
      const decision=document.createElement('form');
      decision.innerHTML='<p><strong>'+esc(row.name)+'</strong> · '+esc(row.reason)+
       (row.conflict?' · Conflicte horari':'')+(row.decision==='supported'?' · Amb suport':row.decision==='declined'?' · Desestimada':' · Pendent')+'</p>'+
       '<label>Motiu de revisió <input name="reason" maxlength="500" required></label>'+
       (row.conflict?'<label><input type="checkbox" name="ack"> He revisat el conflicte</label>':'')+
       '<button type="submit" value="supported">Dona suport</button> <button type="submit" value="declined">Desestima</button>';
      decision.onsubmit=event=>{
       event.preventDefault();
       const values=new FormData(decision);
       mutate('review_callup_reinforcements',{...scope,p_player:row.player_id,p_requester:row.requester,
        p_requested_at:row.requested_at,p_decision:event.submitter.value,p_reason:values.get('reason'),
        p_acknowledge_conflict:values.has('ack')});
      };
      return decision;
     }));
    }catch{body.textContent='No s’han pogut consultar les peticions.';}
   };
  }
 }
 if(published){
  const receipts=detail.receipts||[],mine=detail.can_acknowledge;
  const article=document.createElement('article');
  article.innerHTML='<h2>Lectura del delegat</h2><p>'+ (receipts.length?'Llegida pel delegat · '+esc(new Date(receipts[0].read_at).toLocaleString('ca-ES')):'Pendent de lectura')+'</p><p>Versió '+esc(detail.callup.revision)+'. La lectura no acredita que s’hagi compartit la informació.</p>'+
   (mine?'<button type="button" data-read>He llegit la convocatòria</button>':'');
  root.append(article);
  const button=article.querySelector('[data-read]');
  if(button)button.onclick=()=>mutate('acknowledge_callup',{p_fixture:f.fixture_id,p_team:f.team_id,p_revision:detail.callup.revision});
 }
 if(!published&&!canEdit)return;
 const article=document.createElement('article');
 const values={...f,...detail.message_fields,...detail.preferences};
 const controls=[['team_name','Equip'],['round','Jornada'],['competition_name','Competició'],['venue','Pavelló'],['maps_url','Google Maps'],['address','Adreça confirmada'],['kit','Equipació'],['street','Roba de carrer'],['meeting','Hora de trobada (si es vol ajustar)']];
 article.innerHTML='<h2>Missatge per WhatsApp</h2><p>Informació del partit, sense llista nominal de jugadors. Revisa els camps i el text abans de compartir.</p><details data-message-settings><summary>Revisa les dades i l’equipació</summary><div class="message-fields">'+controls.map(([key,label])=>'<label>'+label+'<input data-field="'+key+'" value="'+esc(values[key]||'')+'" maxlength="500"></label>').join('')+
  '<label>Marge habitual abans del partit (minuts)<input data-field="margin_minutes" type="number" min="0" max="240" value="'+esc(values.margin_minutes??'')+'"></label></div>'+
  '<label><input type="checkbox" data-field="maps_verified" '+(values.maps_verified?'checked':'')+'> He verificat l’enllaç exacte de Google Maps</label>'+
  '<label><input type="checkbox" data-field="address_verified" '+(values.address_verified?'checked':'')+'> He verificat l’adreça del pavelló</label>'+
  '<label><input type="checkbox" data-field="provisional" '+(values.provisional?'checked':'')+'> Data o hora provisionals</label>'+
  '<button type="button" data-regenerate>Actualitza la previsualització</button>'+
  (canEdit?'<button type="button" data-preferences>Desa les preferències d’aquest equip</button>':'')+
  '</details><p data-message-warnings class="warning" role="status" hidden></p>'+
  '<label>Previsualització editable<textarea data-message rows="18" maxlength="12000"></textarea></label>'+
  '<button type="button" class="primary" data-share>Copia el text</button><p data-copy-status role="status"></p>';
 root.append(article);
 const field=key=>article.querySelector('[data-field="'+key+'"]');
 function read(){const input={...values};for(const [key] of controls)input[key]=field(key).value;
  input.margin_minutes=field('margin_minutes').value===''?null:Number(field('margin_minutes').value);
  for(const key of ['maps_verified','address_verified','provisional'])input[key]=field(key).checked;
  if(!input.meeting)delete input.meeting;return input;
 }
 function generate(){const r=callupMessage(read());article.querySelector('[data-message]').value=r.text;const warning=article.querySelector('[data-message-warnings]');warning.textContent=r.warnings.join(' · ');warning.hidden=!r.warnings.length;if(r.warnings.some(w=>!w.includes('provisionals')))article.querySelector('[data-message-settings]').open=true;}
 generate();article.querySelector('[data-regenerate]').onclick=()=>{generate();void guard.refresh();};
 if(canEdit)article.querySelector('[data-preferences]').onclick=()=>{
  const data=read(),preferences={kit:data.kit,street:data.street};
  if(data.margin_minutes!==null)preferences.margin_minutes=data.margin_minutes;
  mutate('save_callup_preferences',{p_team:f.team_id,p_revision:detail.preferences_revision||0,p_preferences:preferences});
 };
 article.querySelector('[data-share]').onclick=async()=>{
  const text=article.querySelector('[data-message]').value,status=article.querySelector('[data-copy-status]');
  if(!text.trim())return;
  try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText(text);
   status.textContent='Text copiat.';
  }catch{const area=article.querySelector('[data-message]');area.focus();area.select();status.textContent='Copia manualment el text seleccionat.';}
 };
 const safety=document.createElement('p');safety.dataset.calendarSafety='';safety.setAttribute('role','status');article.append(safety);
 const guard=attachCalendarGuard({db,match:f.fixture_id,status:safety,buttons:[article.querySelector('[data-share]')],
  checkFields:effective=>{const fields=read();return !fields.provisional&&messageMatchesCalendar(article.querySelector('[data-message]').value,effective)&&matchesCalendarFields(effective,{starts_at:fields.starts_at,venue:fields.venue,maps:fields.maps_verified?fields.maps_url:null});}});
 for(const key of ['venue','maps_url','maps_verified','address_verified','provisional'])field(key).addEventListener('change',()=>guard.invalidate());
 void guard.refresh();
}
