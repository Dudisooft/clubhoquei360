import {mountMatchWhatsApp} from './match-whatsapp.js';
import {applyWorkspaceSkin} from './workspace-skin.js';
import {profileHref,profileLink} from './profile-links.js';
import {mountOfficialPreview} from './official-source-preview.js';
import {db} from './app-client.js';
import {operativeMatchHref} from './match-navigation.js';
import {readLineupSummary} from './match-provenance.js';
import {readModeAccess,modeAllowed,activateCatalogue} from './match-mode-access.js';
import {renderCalendarChanges} from './match-calendar-changes.js';
import {mountCallupDocuments} from './callup-documents.js';
import {mountAuthorizedMatchHub} from './sport-ui-integration.js';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),catalogue=params.get('catalogue'),mode=params.get('mode');
let access,fixture;
const href=id=>operativeMatchHref(id,mode,fixture);
(async()=>{
 if(mode&&!['base','advanced'].includes(mode))throw Error('Mode de partit desconegut.');
 const auth=await db.auth.getUser();if(auth.error)throw auth.error;if(!auth.data.user)throw Error('Inicia sessió al Dashboard.');
 access=await readModeAccess(db,{catalogue});if(mode&&!modeAllowed(access,mode))throw Error(access.read?'Aquest mode no està autoritzat per a la categoria i el teu rol.':'No tens accés al partit sol·licitat.');
 const r=await db.from('federation_matches').select('*').eq('id',catalogue).maybeSingle();if(r.error)throw r.error;if(!r.data)throw Error('El partit no és accessible.');
 const f=r.data;
 const owner=await db.from('federation_groups').select('federation_competitions(club_id,name,clubs(name))').eq('id',f.group_id).maybeSingle();
 if(owner.error)throw owner.error;
 const club=owner.data?.federation_competitions;
 if(params.get('club')&&club?.club_id!==params.get('club'))throw Error('El partit no correspon al club actiu.');
 if(club?.club_id){
  $('matchClubHistory').href=profileHref({club:club.club_id});
  $('matchClubHistory').hidden=false;
 }
 let calendarState=null;
 const calendarRoot=document.createElement('section');
 calendarRoot.className='panel';
 calendarRoot.hidden=true;
 document.querySelector('main').append(calendarRoot);
 try{
  const {data}=await db.rpc('match_calendar_state',{p_match:catalogue},{get:true});
  calendarState=data;
  if(data?.effective){
   f.federation_start_at=data.effective.starts_at;
   if(f.venue!==data.effective.venue){
    f.raw_data={...f.raw_data,address:null,address_verified:false,maps_url:null,maps_verified:false};
    f.calendar_venue_override=true;
   }
   f.venue=data.effective.venue;
   renderCalendarChanges(calendarRoot,data,async(changes,reason)=>{
    const {error}=await db.rpc('match_calendar_correct',{p_match:catalogue,p_revision:data.revision,p_changes:changes,p_reason:reason});
    if(error)throw error;
    location.reload();
   },async review=>{
    const {error}=await db.rpc(review.can_acknowledge_receipt?'match_calendar_delegate_receipt':'match_calendar_acknowledge',{p_match:catalogue,p_team:review.team_id,p_revision:review.revision});
    if(error)throw error;
    location.reload();
   },async reason=>{
    const {error}=await db.rpc('confirm_calendar_reliability',{p_match:catalogue,p_revision:data.revision,p_reason:reason});
    if(error)throw error;
    location.reload();
   });
  }
 }catch{}
 applyWorkspaceSkin(club?.clubs?.name||'',{club_id:club?.club_id});
 fixture=f;mountOfficialPreview({db,root:document.querySelector('main'),getCatalogue:()=>catalogue});readLineupSummary(db,f).then(summary=>{$('lineupStatus').textContent=summary.text;});$('fixtureTitle').textContent=f.home_team+' – '+f.away_team;
 const relation=await db.from('federation_match_teams').select('side,federation_team_entries(club_team_id)').eq('match_id',catalogue);
 void mountAuthorizedMatchHub($('officialMatchHub'),{db,fixture:f,club,access,
  relations:relation.error?[]:relation.data||[]}).catch(()=>{});
 if(!relation.error){
  const titleSide=side=>{
   const team=relation.data.find(item=>item.side===side)?.federation_team_entries?.club_team_id;
   return profileLink(f[side+'_team'],team?{club:access.club_id,team}:null,f.raw_data?.[side+'_crest']);
  };
  $('fixtureTitle').innerHTML=titleSide('home')+' <span aria-hidden="true">–</span> '+titleSide('away');
  const teams=new Map(relation.data
   .filter(row=>['home','away'].includes(row.side)&&row.federation_team_entries?.club_team_id)
   .map(row=>[row.federation_team_entries.club_team_id,f[row.side+'_team']]));
  void Promise.allSettled([...teams.entries()].map(async([team,name])=>{
   const scope={p_fixture:catalogue,p_team:team};
   const {data,error}=await db.rpc('callup_federation_documents',scope);
   if(error||!Array.isArray(data)||!data.some(row=>row.available))return;
   const panel=$('matchCallupDocuments');
   mountCallupDocuments(panel,db,{fixture_id:catalogue,team_id:team},{buttonLabel:'Fitxes federatives · '+name});
   panel.hidden=false;
  }));
 }
 const startsAt=Date.parse(f.federation_start_at);
 const score=[f.home_score,f.away_score].every(value=>Number.isFinite(value)&&value>=0);
 $('fixtureDetails').textContent=[
  Number.isFinite(startsAt)?new Date(startsAt).toLocaleString('ca-ES',{timeZone:'Europe/Madrid'}):'Horari pendent',
  mode?'Mode '+(mode==='base'?'Base':'Avançat'):'',
  f.venue?.trim()||'Pavelló pendent de confirmació',
  score?'Resultat publicat '+f.home_score+'–'+f.away_score:startsAt>Date.now()?'Partit futur':'Sense resultat publicat / estat en curs no acreditat'
 ].filter(Boolean).join(' · ');
 if(calendarState?.manual)$('fixtureDetails').textContent+=' · Correcció provisional del club';
 void db.rpc('match_whatsapp_teams',{p_fixture:catalogue}).then(({data,error})=>{
  const teams=error?[]:(data||[]).filter(team=>team.club_id===club?.club_id);
  if(teams.length)mountMatchWhatsApp({db,fixture:f,competition:club.name,teams,userId:auth.data.user.id});
 }).catch(()=>{});
 $('previewStatus').textContent=access.operational?'El partit té context operatiu. La consulta no el modifica.':'Calendari federatiu disponible. Encara no hi ha context operatiu; el fet de ser futur no impedeix consultar-lo.';
 if(!mode){
  const modes=$('preparationModes');
  for(const name of ['base','advanced']){
   if(!modeAllowed(access,name))continue;
   const action=document.createElement('a');
   action.className='primary';
   action.href='./partit-consulta.html?'+new URLSearchParams({...(club?.club_id?{club:club.club_id}:{}),catalogue,mode:name});
   action.textContent='Mode '+(name==='base'?'Base':'Avançat');
   modes.append(action,' ');
  }
  modes.hidden=!modes.children.length;
  $('activationNote').textContent='Obrir la fitxa no inicia el partit ni el cronòmetre.';
  return;
 }
 if(access.operational&&access.operational_read&&(mode!=='advanced'||access.advanced_context_ready!==false)){$('openExisting').textContent=(access.finalized?'Consulta el registre · Mode ':'Obre el context existent · Mode ')+(mode==='base'?'Base':'Avançat');$('openExisting').href=href(access.operational);$('openExisting').hidden=false;}
 if(access['activate_'+mode]){if(access.finalized){$('activateMatch').textContent='Inicia una anàlisi separada del partit finalitzat';$('activationNote').textContent='Acció explícita: prepara un context separat per preservar l’acta finalitzada.';}else if(access.operational&&access.operational_read&&(mode!=='advanced'||access.advanced_context_ready!==false)){$('activateMatch').hidden=true;return;}else if(access.operational&&mode==='advanced'&&access.advanced_context_ready===false){$('activateMatch').textContent='Prepara el context del Mode Avançat';$('activationNote').textContent='Completa explícitament el context existent; les convocatòries i incidències es conserven.';}else {
  $('activateMatch').textContent='Prepara el partit · Mode '+(mode==='base'?'Base':'Avançat');
  $('activationNote').textContent='Obre un registre de preparació compartit. El partit i el cronòmetre continuen aturats.';
 }$('activateMatch').hidden=false;}
 else if(access.activation_requires_date)$('activationNote').textContent='Consulta disponible. Es podrà activar quan es publiqui la data del partit.';
 else $('activationNote').textContent='Consulta disponible. L’activació necessita una assignació operativa autoritzada; no es concedeixen permisos en obrir aquesta pantalla.';
})().catch(e=>{$('previewStatus').textContent=e.message;$('activateMatch').hidden=true;$('openExisting').hidden=true;});
$('activateMatch').onclick=async()=>{if($('activateMatch').disabled)return;$('activateMatch').disabled=true;try{const id=await activateCatalogue(db,{catalogue,mode,practice:access.finalized===true});location.href=href(id);}catch(e){$('previewStatus').textContent=e.message;$('activateMatch').disabled=false;}};
