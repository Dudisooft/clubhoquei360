import {db} from './app-client.js';
import {csvColumns,parseClubCsv} from './club-csv.js';

const $=id=>document.getElementById(id);
const labels={clubs:'Clubs',seasons:'Temporades',teams:'Equips',roster:'Plantilla interna'};
const statuses={new:'Nova',repeated:'Repetida al fitxer',existing:'Ja existeix',ambiguous:'Coincidència ambigua'};
let scopes={},prepared=null,generation=0;
let directoryGeneration=0;
let invitationTeams=[];
const roleLabels={admin:'Administració',general_coordinator:'Coordinació general',
 section_coordinator:'Coordinació de secció',coach:'Entrenador/a',delegate:'Delegat/da'};

function clearDirectory(){
 directoryGeneration++;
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
 clearDirectory();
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
 $('setupNav').hidden=!kinds.length;
 $('csvKind').replaceChildren(...kinds.map(kind=>new Option(labels[kind],kind)));
 $('csvFile').value='';
 updateScope();
}

export function openSetup(team,kind='roster'){
 if(!scopes[kind]?.length)return;
 $('csvKind').value=kind;
 updateScope(team);
 $('clubSetup').open=true;
 $('clubSetup').scrollIntoView();
 $('csvFile').focus();
}

$('csvKind').onchange=()=>updateScope();
$('accessDirectoryClub').onchange=clearDirectory;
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
