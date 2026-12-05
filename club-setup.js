import {db} from './app-client.js';
import {csvColumns,parseClubCsv} from './club-csv.js';

const $=id=>document.getElementById(id);
const labels={clubs:'Clubs',seasons:'Temporades',teams:'Equips',roster:'Plantilla interna'};
const statuses={new:'Nova',repeated:'Repetida al fitxer',existing:'Ja existeix',ambiguous:'Coincidència ambigua'};
let scopes={},prepared=null,generation=0;
let directoryGeneration=0;
let invitationTeams=[];
let setupSeasons=[];
let globalAdmin=false;
const roleLabels={admin:'Administració',general_coordinator:'Coordinació general',
 section_coordinator:'Coordinació de secció',coach:'Entrenador/a',delegate:'Delegat/da',registrar:'Registre de partits'};

function clearDirectory(){
 directoryGeneration++;
 $('historicalMatchGrants').inert=false;
 $('historicalMatchGrantsStatus').textContent='';
 $('historicalMatchGrantRows').replaceChildren();
 $('accessAssignments').hidden=true;
 $('accessAssignments').inert=false;
 $('accessAssignmentCreate').reset();
 $('accessAssignmentCreate').hidden=true;
 $('accessAssignmentsRows').replaceChildren();
 $('accessAssignmentsStatus').textContent='';
 $('sportStaff').hidden=true;
 $('sportStaff').inert=false;
 $('sportStaffCreate').reset();
 $('sportStaffRows').replaceChildren();
 $('sportStaffStatus').textContent='';
 $('invitationDrafts').hidden=true;
 $('invitationDrafts').inert=false;
 $('invitationDraftForm').reset();
 $('labAccessUntil').value='';
 $('invitationDraftStatus').textContent='';
 $('invitationDraftRows').replaceChildren();
 $('accessDirectoryRows').replaceChildren();
 $('accessDirectoryStatus').textContent='';
}

function clearPreview(){
 generation++;
 prepared=null;
 $('csvPreview').replaceChildren();
 $('csvCommit').disabled=true;
 $('csvStatus').textContent='';
}

function updateScope(preferred){
 clearPreview();
 const kind=$('csvKind').value;
 const targets=scopes[kind]||[];
 $('csvScope').replaceChildren(...targets.map(t=>new Option(t.label,t.id)));
 if(targets.some(t=>t.id===preferred))$('csvScope').value=preferred;
 $('csvScopeLabel').hidden=kind==='clubs';
 $('csvHelp').textContent=kind?'Capçalera CSV · '+csvColumns(kind)+(kind==='roster'
  ?' · Posició: pista o porteria. El dorsal pot quedar buit.'
  :kind==='teams'?' · Introdueix la categoria de cada equip.':''):'';
}

export function configureSetup(access){
 const clubs=access?.clubs||[];
 invitationTeams=access?.teams||[];
 setupSeasons=access?.seasons||[];
 globalAdmin=Boolean(access?.global_admin);
 clearDirectory();
 $('historicalMatchGrants').hidden=!globalAdmin;
 $('loadInvitationDrafts').hidden=!clubs.length||!['localhost','127.0.0.1'].includes(location.hostname);
 $('clubAccessDirectory').hidden=!clubs.length;
 $('accessDirectoryClub').replaceChildren(...clubs.map(club=>new Option(club.name,club.id)));
 scopes={
  clubs:access?.global_admin?[{id:'',label:'Plataforma'}]:[],
  seasons:clubs.map(c=>({id:c.id,label:c.name})),
  teams:(access?.seasons||[]).map(s=>({id:s.id,label:clubs.find(c=>c.id===s.club_id)?.name+' · '+s.label})),
  roster:(access?.teams||[]).filter(t=>t.roster_import).map(t=>({
   id:t.id,label:[t.club_name,t.team_name,t.category,t.season_name].filter(Boolean).join(' · ')
  }))
 };
 const kinds=Object.keys(scopes).filter(kind=>scopes[kind].length);
 $('clubSetup').hidden=!kinds.length;
 showSetupProgress();
 $('setupNav').hidden=!kinds.length;
 $('csvKind').replaceChildren(...kinds.map(kind=>new Option(labels[kind],kind)));
 $('csvFile').value='';
 updateScope();
}

function showSetupProgress(){
 const club=$('accessDirectoryClub').value,summary=$('clubSetupProgress');
 summary.hidden=!club;
 const seasons=new Set(setupSeasons.filter(season=>season.club_id===club).map(season=>season.id)).size;
 const teams=new Set(invitationTeams.filter(team=>team.club_id===club).map(team=>team.id)).size;
 summary.textContent=club?(seasons?seasons+' temporades disponibles':'Cap temporada disponible')+
  ' · '+(teams?teams+' equips configurats':'Cap equip configurat'):'';
 void showSetupEvidence();
}

let evidenceRequest=0;
async function showSetupEvidence(){
 const request=++evidenceRequest,club=$('accessDirectoryClub').value;
 const evidence=$('clubSetupEvidence'),setup=$('clubSetup');
 evidence.hidden=!club||setup.hidden||!setup.open;
 evidence.textContent='';
 if(evidence.hidden)return;
 evidence.textContent='Consultant dades acreditades de configuració…';
 try{
  const {data,error}=await db.rpc('read_club_setup_progress',{p_club:club},{get:true});
  if(request!==evidenceRequest||setup.hidden||!setup.open)return;
  if(error||!data)throw error||Error('Sense dades');
  const metrics=[['venues','registre de pavelló verificat','registres de pavelló verificats'],
   ['staff_assignments','responsabilitat esportiva vigent','responsabilitats esportives vigents'],
   ['access_assignments','assignació d’accés vigent','assignacions d’accés vigents'],
   ['catalogue_fixtures','partit al catàleg federatiu','partits al catàleg federatiu'],
   ['verified_reports','acta federativa verificada','actes federatives verificades']];
  if(!metrics.every(([key])=>Number.isSafeInteger(data[key])&&data[key]>=0))throw Error('Resposta incompleta');
  evidence.textContent=metrics.map(([key,singular,plural])=>data[key]+' '+(data[key]===1?singular:plural)).join(' · ');
 }catch{
  if(request===evidenceRequest)evidence.textContent='Les dades acreditades de configuració no estan disponibles per a aquest àmbit.';
 }
}
$('clubSetup').addEventListener('toggle',showSetupEvidence);

export function openSetup(team,kind='roster'){
 if(!scopes[kind]?.length)return;
 $('csvKind').value=kind;
 updateScope(team);
 $('clubSetup').open=true;
 $('clubSetup').scrollIntoView();
 $('csvFile').focus();
}

$('csvKind').onchange=()=>updateScope();
$('accessDirectoryClub').onchange=()=>{clearDirectory();showSetupProgress();};
const assignmentForm=$('accessAssignmentCreate');
const assignmentFields=assignmentForm.elements;
function updateAssignmentTeam(){
 const needsTeam=!['admin','general_coordinator'].includes(assignmentFields.role.value);
 assignmentFields.team.disabled=!needsTeam;
 assignmentFields.team.closest('label').hidden=!needsTeam;
}
assignmentFields.role.onchange=updateAssignmentTeam;
assignmentForm.onsubmit=event=>{
 event.preventDefault();
 const {account,role,team,reason,expiry}=assignmentFields;
 manageAccessAssignments({p_account:account.value,p_role:role.value,p_team:team.disabled?null:team.value,
  p_reason:reason.value,p_access_until:expiry.value?new Date(expiry.value).toISOString():null},
 'create_existing_club_access_assignment');
};
async function manageAccessAssignments(args={},operation='manage_access_assignments'){
 const version=directoryGeneration,club=$('accessDirectoryClub').value,panel=$('accessAssignments');
 if(!club||panel.inert)return;
 panel.hidden=false;
 panel.inert=true;
 const status=$('accessAssignmentsStatus');
 status.textContent='Consultant assignacions…';
 try{
  const {data,error}=await db.rpc(operation,{p_club:club,...args});
  if(version!==directoryGeneration)return;
  if(error)throw error;
  const accounts=[...new Set(data.filter(row=>row.status==='active').map(row=>row.account))];
  if(operation==='create_existing_club_access_assignment')assignmentForm.reset();
  assignmentFields.account.replaceChildren(new Option('Selecciona un compte',''),
   ...accounts.map(account=>new Option('Compte '+account.slice(0,8),account)));
  assignmentFields.role.replaceChildren(...Object.entries(roleLabels)
   .filter(([role])=>role!=='admin'||globalAdmin).map(([role,label])=>new Option(label,role)));
  assignmentFields.team.replaceChildren(new Option('Selecciona un equip',''),...invitationTeams
   .filter(team=>team.club_id===club).map(team=>new Option([team.team_name,team.season_name].join(' · '),team.id)));
  assignmentForm.hidden=!accounts.length;
  updateAssignmentTeam();
  const labels={active:'Activa',suspended:'Suspesa',revoked:'Revocada',expired:'Caducada'};
  $('accessAssignmentsRows').replaceChildren(...data.map(row=>{
   const item=document.createElement('li');
   item.textContent=['Compte '+row.account.slice(0,8),roleLabels[row.role]||row.role,row.team||'Tot el club',
    row.season,labels[row.status],row.access_until?new Date(row.access_until).toLocaleString('ca'):null].filter(Boolean).join(' · ');
   if(row.status!=='revoked'){
    const form=document.createElement('form');
    form.innerHTML='<label>Acció <select name="action"><option value="set_expiry">Canvia la caducitat</option>'+
     (row.status==='suspended'?'<option value="resume">Reactiva</option>':'<option value="suspend">Suspèn</option>')+
     '<option value="revoke">Revoca</option></select></label>'+
     '<label>Caducitat (buida: indefinida) <input name="expiry" type="datetime-local"></label>'+
     '<label>Motiu <input name="reason" maxlength="500" required></label><button>Desa el canvi</button>';
    form.onsubmit=event=>{
     event.preventDefault();
     const fields=new FormData(form),expiry=fields.get('expiry');
     manageAccessAssignments({p_assignment:row.id,p_action:fields.get('action'),p_reason:fields.get('reason'),
      p_access_until:expiry?new Date(expiry).toISOString():null});
    };
    item.append(form);
   }
   if(row.history.length){
    const history=document.createElement('details'), summary=document.createElement('summary');
    summary.textContent='Historial';
    history.append(summary);
    for(const entry of row.history){
     const note=document.createElement('p');
     note.textContent=[new Date(entry.date).toLocaleString('ca'),entry.actor.slice(0,8),entry.reason].join(' · ');
     history.append(note);
    }
    item.append(history);
   }
   return item;
  }));
  status.textContent=data.length?'Assignacions: '+data.length:'Cap assignació administrable.';
  if(args.p_action||operation==='create_existing_club_access_assignment')void showSetupEvidence();
 }catch(error){
  if(version===directoryGeneration)status.textContent=error.message||'No s’han pogut gestionar les assignacions.';
 }finally{
  if(version===directoryGeneration)panel.inert=false;
 }
}
$('loadAccessAssignments').onclick=()=>manageAccessAssignments();

const grantOriginLabels={unverified:'Origen pendent de verificar',independent:'Permís independent acreditat',
 club_assignment:'Assignació de club',reference_match:'Partit de referència',platform:'Administració global'};

function historicalGrantRow(row){
 const item=document.createElement('li');
 const details=document.createElement('details');
 const title=document.createElement('summary');
 title.textContent=[row.match,row.club,row.role,grantOriginLabels[row.origin],row.held?'Ús restringit':null].filter(Boolean).join(' · ');
 const context=document.createElement('p');
 context.textContent='Compte '+row.account+' · Partit '+row.match_id;
 details.append(title,context);
 if(row.review||row.source_match_id||row.source_membership_id){
  const source=document.createElement('p');
  source.textContent=row.review
   ?[row.review.evidence,row.review.reviewed_by,new Date(row.review.reviewed_at).toLocaleString('ca')].join(' · ')
   :row.source_match_id||row.source_membership_id;
  details.append(source);
 }
 const dependents=document.createElement('p');
 dependents.textContent=row.dependents.length
  ?'Partits amb permisos dependents: '+row.dependents.map(match=>match.title+' ('+match.id+')').join(', ')
  :'Cap partit amb permisos dependents.';
 details.append(dependents);
 if(row.hold_history?.length){
  const history=document.createElement('ul');
  for(const entry of row.hold_history){
   const note=document.createElement('li');
   note.textContent=[entry.held?'Restricció':'Represa',new Date(entry.date).toLocaleString('ca'),
    entry.actor,entry.reason].join(' · ');
   history.append(note);
  }
  details.append(history);
 }
 if(row.held||row.origin==='unverified'){
  const form=document.createElement('form');
  form.innerHTML='<label>Motiu de la restricció o represa <input name="reason" maxlength="500" required></label>'+
   '<label><input name="impact" type="checkbox" required> Confirmo el canvi d’accés per a aquest partit i els dependents indicats</label>'+
   '<button type="submit"></button>';
  form.querySelector('button').textContent=row.held?'Retira la restricció':'Restringeix aquest permís';
  form.onsubmit=event=>{
   event.preventDefault();
   loadHistoricalGrants({p_match:row.match_id,p_account:row.account,p_hold:!row.held,p_reason:form.elements.reason.value},
    'set_historical_match_grant_hold');
  };
  details.append(form);
 }
 if(row.origin==='unverified'){
  const form=document.createElement('form');
  form.innerHTML='<label>Origen acreditat <select name="origin" required><option value="">Tria l’origen</option>'+
   '<option value="independent">Permís independent</option><option value="club_assignment">Assignació de club</option>'+
   '</select></label><label>Assignació de coordinació general <select name="membership" required></select></label>'+
   '<label>Referència de l’evidència <input name="evidence" required maxlength="500"></label>'+
   '<label><input name="impact" type="checkbox"> Confirmo que es retiraran els permisos dependents indicats</label>'+
   '<button type="submit">Registra la revisió</button>';
  const {origin,membership,evidence,impact}=form.elements;
  origin.options[2].disabled=!row.assignments.length;
  membership.replaceChildren(new Option('Tria l’assignació',''),...row.assignments.map(a=>
   new Option(a.id+' · '+(a.active?'Activa':'Inactiva'),a.id)));
  origin.onchange=()=>{
   const derived=origin.value==='club_assignment';
   membership.disabled=!derived;
   membership.closest('label').hidden=!derived;
   impact.required=derived&&row.dependents.length>0;
   impact.closest('label').hidden=!impact.required;
   impact.checked=false;
  };
  origin.onchange();
  form.onsubmit=event=>{
   event.preventDefault();
   loadHistoricalGrants({p_match:row.match_id,p_account:row.account,p_decision:origin.value,
    p_membership:membership.disabled?null:membership.value,p_evidence:evidence.value,
    p_confirm_dependents:impact.checked});
  };
  details.append(form);
 }
 item.append(details);
 return item;
}

async function loadHistoricalGrants(review,operation='review_historical_match_grant'){
 const panel=$('historicalMatchGrants'),status=$('historicalMatchGrantsStatus');
 const version=directoryGeneration;
 if(!globalAdmin||panel.inert)return;
 panel.inert=true;
 status.textContent=review?'Registrant la revisió…':'Consultant permisos…';
 try{
  if(review){
   const {error}=await db.rpc(operation,review);
   if(error)throw error;
   if(!globalAdmin||version!==directoryGeneration)return;
  }
  const {data,error}=await db.rpc('historical_match_grant_directory',{});
  if(!globalAdmin||version!==directoryGeneration)return;
  if(error)throw error;
  $('historicalMatchGrantRows').replaceChildren(...data.map(historicalGrantRow));
  status.textContent=(review?'Revisió registrada. ':'')+(data.length?'Permisos: '+data.length:'Cap permís de partit.');
 }catch(error){
  if(globalAdmin&&version===directoryGeneration)status.textContent=error.message||'No s’han pogut consultar els permisos.';
 }finally{
  if(globalAdmin&&version===directoryGeneration)panel.inert=false;
 }
}
$('loadHistoricalMatchGrants').onclick=()=>loadHistoricalGrants();
async function manageSportStaff(action,args={}){
 const version=directoryGeneration,club=$('accessDirectoryClub').value,panel=$('sportStaff');
 if(!club)return;
 panel.hidden=false;
 panel.inert=true;
 const status=$('sportStaffStatus');
 status.textContent='Carregant responsabilitats…';
 try{
  const {data,error}=await db.rpc('manage_sport_staff',{p_club:club,p_action:action,...args});
  if(version!==directoryGeneration)return;
  if(error)throw error;
  const person=$('sportStaffPerson'),previous=person.value;
  person.replaceChildren(...data.map(row=>new Option(row.name+' · '+row.id.slice(0,8),row.id)));
  if(data.some(row=>row.id===previous))person.value=previous;
  const seasonTeams=invitationTeams.filter(team=>team.club_id===club);
  $('sportStaffTeam').replaceChildren(...seasonTeams.map(team=>new Option([team.team_name,team.season_name].join(' · '),team.id)));
  $('sportStaffAssign').hidden=!(data.length&&seasonTeams.length);
  $('sportStaffRows').replaceChildren(...data.map(row=>{
   const entry=document.createElement('li');
   entry.textContent=row.name+' · '+row.id.slice(0,8);
   const assignments=document.createElement('ul');
   for(const assigned of row.assignments){
    const item=document.createElement('li');
    item.textContent=[roleLabels[assigned.role]||'Coordinació',assigned.team,assigned.season,
     assigned.ended_at?'Finalitzada':null].filter(Boolean).join(' · ');
    if(!assigned.ended_at){
     const end=document.createElement('button');
     end.type='button';
     end.textContent='Finalitza';
     end.onclick=()=>manageSportStaff('end',{p_assignment:assigned.id});
     item.append(' ',end);
    }
    assignments.append(item);
   }
   entry.append(assignments);
   return entry;
  }));
  if(action==='create')$('sportStaffCreate').reset();
  status.textContent=data.length?'Persones: '+data.length:'El club encara no té tècnics al registre.';
  if(action!=='list')void showSetupEvidence();
 }catch{
  if(version===directoryGeneration)status.textContent='No s’ha pogut completar l’acció esportiva.';
 }finally{
  if(version===directoryGeneration)panel.inert=false;
 }
}
$('loadSportStaff').onclick=()=>manageSportStaff('list');
$('sportStaffCreate').onsubmit=event=>{
 event.preventDefault();
 manageSportStaff('create',{p_name:$('sportStaffName').value});
};
$('sportStaffAssign').onsubmit=event=>{
 event.preventDefault();
 manageSportStaff('assign',{p_person:$('sportStaffPerson').value,p_team:$('sportStaffTeam').value,p_role:$('sportStaffRole').value});
};
function updateInvitationTeam(){
 const needsTeam=!['admin','general_coordinator'].includes($('invitationDraftRole').value);
 $('invitationDraftTeamLabel').hidden=!needsTeam;
 $('invitationDraftTeam').required=needsTeam;
}

async function manageInvitationDrafts(action,args={}){
 const version=directoryGeneration, club=$('accessDirectoryClub').value;
 if(!club)return;
 const panel=$('invitationDrafts');
 panel.hidden=false;
 panel.inert=true;
 $('invitationDraftStatus').textContent='Consultant esborranys…';
 try{
  const {data,error}=await db.rpc('manage_club_invitation_drafts',{p_club:club,p_action:action,...args});
  if(version!==directoryGeneration)return;
  if(error)throw error;
  const role=$('invitationDraftRole'), previousRole=role.value;
  role.replaceChildren(...Object.entries(roleLabels).filter(([id])=>id!=='admin'||data.canAssignAdmin)
   .map(([id,label])=>new Option(label,id)));
  if([...role.options].some(option=>option.value===previousRole))role.value=previousRole;
  $('invitationDraftTeam').replaceChildren(new Option('Selecciona un equip',''),...invitationTeams
   .filter(team=>team.club_id===club).map(team=>new Option([team.team_name,team.season_name].join(' · '),team.id)));
  updateInvitationTeam();
  const states={pending:'Pendent',expired:'Caducat',revoked:'Revocat',accepted:'Actiu',suspended:'Suspès'};
  $('invitationDraftRows').replaceChildren(...data.drafts.map(draft=>{
   const row=document.createElement('li');
   row.textContent=[draft.email,roleLabels[draft.role],draft.team||'Tot el club',states[draft.status]].join(' · ');
   const addAction=(label,action)=>{
    const button=document.createElement('button');
    button.type='button';
    button.textContent=label;
    button.onclick=action;
    row.append(' ',button);
   };
   if(draft.status==='pending'){
    addAction('Revoca',()=>manageInvitationDrafts('revoke',{p_id:draft.id}));
    if(draft.email.endsWith('@example.invalid'))
     addAction('Prepara el correu de prova',()=>runLabAction(draft.id,'issue'));
   }
   if(['accepted','suspended'].includes(draft.status)){
    const active=draft.status==='accepted';
    addAction(active?'Suspèn':'Reactiva',()=>runLabAction(draft.id,active?'suspend':'resume'));
    addAction('Revoca l’accés',()=>runLabAction(draft.id,'revoke'));
   }
   addAction('Historial',async()=>{
    const {data:history,error}=await db.rpc('lab_invitation_history',{p_club:club,p_invitation:draft.id});
    if(version!==directoryGeneration||!row.isConnected)return;
    const messages={issued:'Enllaç preparat',accepted:'Afiliació activada',suspended:'Suspesa',
     resumed:'Reactivada',revoked:'Revocada',renewed:'Renovada'};
    let detail=row.querySelector('p');
    if(!detail){detail=document.createElement('p');row.append(detail);}
    detail.textContent=error?'Historial no disponible.':history.map(item=>
     messages[item.action]+' · '+new Date(item.at).toLocaleString('ca')).join(' / ')||'Sense canvis registrats.';
   });
   return row;
  }));
  if(action==='create')$('invitationDraftEmail').value='';
  $('invitationDraftStatus').textContent={create:'Esborrany desat.',revoke:'Esborrany revocat.',
   list:data.drafts.length?'Esborranys: '+data.drafts.length:'El club encara no té esborranys.'}[action];
 }catch{
  if(version===directoryGeneration)$('invitationDraftStatus').textContent='No s’ha pogut completar l’acció amb el club, el rol o l’equip seleccionats.';
 }finally{
  if(version===directoryGeneration)panel.inert=false;
 }
}

async function runLabAction(id,action){
 const version=directoryGeneration,panel=$('invitationDrafts');
 panel.inert=true;
 try{
  if(action==='issue'){
   const {data}=await db.auth.getSession();
   const date=$('labAccessUntil').value;
   const response=await fetch('/pilot/invitations',{method:'POST',
    headers:{apikey:db.supabaseKey,authorization:'Bearer '+data.session?.access_token,'content-type':'application/json'},
    body:JSON.stringify({id,accessUntil:date?new Date(date).toISOString():null})});
   if(!response.ok)throw Error();
   if(version===directoryGeneration)$('invitationDraftStatus').textContent='Invitació desada a la bústia local de proves.';
  }else{
   const {error}=await db.rpc('manage_lab_invitation',{p_id:id,p_action:action});
   if(error)throw error;
   if(version===directoryGeneration)await manageInvitationDrafts('list');
  }
 }catch{
  if(version===directoryGeneration)$('invitationDraftStatus').textContent='No s’ha pogut completar l’acció d’invitació.';
 }finally{
  if(version===directoryGeneration)panel.inert=false;
 }
}

$('loadInvitationDrafts').onclick=()=>manageInvitationDrafts('list');
$('invitationDraftRole').onchange=updateInvitationTeam;
$('invitationDraftForm').onsubmit=event=>{
 event.preventDefault();
 manageInvitationDrafts('create',{p_email:$('invitationDraftEmail').value,p_role:$('invitationDraftRole').value,
  p_team:$('invitationDraftTeamLabel').hidden?null:$('invitationDraftTeam').value});
};
$('loadAccessDirectory').onclick=async()=>{
 clearDirectory();
 const version=directoryGeneration, club=$('accessDirectoryClub').value;
 if(!club)return;
 $('accessDirectoryStatus').textContent='Consultant afiliacions…';
 try{
  const {data,error}=await db.rpc('club_access_directory',{p_club:club},{get:true});
  if(version!==directoryGeneration)return;
  if(error)throw error;
  const accounts=new Map();
  for(const row of data){
   if(!accounts.has(row.account)){
    const item=document.createElement('li');
    item.textContent='Compte '+row.account.slice(0,8);
    const assignments=document.createElement('ul');
    item.append(assignments);
    $('accessDirectoryRows').append(item);
    accounts.set(row.account,assignments);
   }
   const assignment=document.createElement('li');
   assignment.textContent=[roleLabels[row.role]||row.role,row.team||'Tot el club',row.season].filter(Boolean).join(' · ');
   accounts.get(row.account).append(assignment);
  }
  $('accessDirectoryStatus').textContent=data.length?'Afiliacions: '+data.length:'El club encara no té afiliacions ordinàries.';
 }catch{if(version===directoryGeneration)$('accessDirectoryStatus').textContent='La consulta no està disponible per a aquest compte.';}
};
$('csvScope').onchange=clearPreview;
$('csvFile').onchange=clearPreview;
$('csvForm').onsubmit=async event=>{
 event.preventDefault();
 clearPreview();
 const version=generation;
 const kind=$('csvKind').value;
 const scope=$('csvScope').value||null;
 const file=$('csvFile').files[0];
 try{
  if(!file||file.size>250000)throw new Error('Tria un CSV de fins a 250 kB.');
  const rows=parseClubCsv(await file.text(),kind);
  if(version!==generation)return;
  const args={p_kind:kind,p_scope:scope,p_rows:rows};
  const {data,error}=await db.rpc('import_club_csv',args);
  if(version!==generation)return;
  if(error)throw error;
  const count=data.filter(row=>row.status==='new').length;
  const items=data.map(row=>{
   const li=document.createElement('li');
   li.textContent=[row.name,row.category,row.dorsal,row.position,row.starts_on,row.ends_on,statuses[row.status]].filter(Boolean).join(' · ');
   return li;
  });
  $('csvPreview').replaceChildren(...items);
  $('csvStatus').textContent=count+' files noves de '+data.length+'. Es conservaran els registres existents.';
  prepared={...args,p_preview:data};
  $('csvCommit').disabled=!count;
 }catch(error){
  if(version===generation)$('csvStatus').textContent=error.message;
 }
};

$('csvCommit').onclick=async()=>{
 if(!prepared)return;
 const version=generation;
 const form=$('csvForm');
 form.inert=true;
 $('csvCommit').disabled=true;
 try{
  const {data,error}=await db.rpc('import_club_csv',prepared);
  if(version!==generation)return;
  if(error)throw error;
  const count=data.filter(row=>row.status==='new').length;
  const {data:access}=await db.rpc('club_setup_access',{});
  if(version!==generation)return;
  if(access)document.dispatchEvent(new CustomEvent('club-setup-updated',{detail:access}));
  else clearPreview();
  $('csvStatus').textContent='Files importades: '+count+'.';
 }catch(error){
  if(version===generation){
   clearPreview();
   $('csvStatus').textContent=error.message+' Torna a previsualitzar el CSV.';
  }
 }finally{
  form.inert=false;
 }
};
