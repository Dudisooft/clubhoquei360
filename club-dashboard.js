import {mountWeeklyDrive} from './weekly-callup-drive-ui.js';
import {mountCallupDocuments} from './callup-documents.js';
import {mountCoordinationCalendar} from './calendar-coordination.js';
import {CALENDAR_LABELS} from './calendar-reliability.js';
import {playerProfileLink,profileHref,profileLink} from './profile-links.js';
import {catalogueCard,handleMatchCardScope,handleMatchCards,matchCards,newMatchCardState} from './match-cards.js';
import {loadMatchCatalogue} from './match-catalogue.js';
import {navigationRows} from './match-navigation.js';
import {db} from './app-client.js';
import {safeCrest} from './basic-roster.js';
import {configureSetup,openSetup} from './club-setup.js';
import {filterCallupWeekByStatus,groupWeek,mondayOf,offsetDay,summarizeCallupWeek,weekRange} from './callup-week.js';
import {weeklyCallupRows,weeklyCallupWorkbook,weeklyDraftCallupRows,weeklyDraftFilename} from './callup-xlsx.js';
import {clubWeeklyCallupLayout,clubWeeklyDraftCallupLayout} from './callup-xlsx-template.js';
import {calendarChangeText,groupCalendarNotices} from './match-calendar-changes.js';
import {mountCallupWorkflow} from './callup-workflow.js';
import {scopeCallupFixtures} from './callup-scope.js';
import {categoryHierarchyRank,formatTeamLabel} from './sport-category-display.js';
import {callupSaveError,compareCallup,selectedDorsalConflicts} from './callup-review.js';
import {excludedClubs, excludedMatches, excludePilotClub} from './pilot-visibility.js';
import {applyWorkspaceSkin} from './workspace-skin.js';
import {isIgualadaPilot, isIgualadaName, showPilotInventory, showPilotCalendar} from './pilot-igualada.js';
import {mountClubRosterManager} from './club-roster-manager.js';
import {buildClubCoordinationSummary,mountClubCoordinationOverview} from './club-coordination-overview.js';
import './auth-ui.js';

const $=id=>document.getElementById(id);
const params=new URLSearchParams(location.search);
const callupPage=params.get('vista')==='convocatories';
const overviewTitle=callupPage?'Convocatòries':'Pròxims partits';
$('pageTitle').textContent=overviewTitle;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=value=>value?new Date(value).toLocaleString('ca-ES',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Madrid'}):'Horari pendent';
const title=f=>f.home_team+' – '+f.away_team;
const status=f=>f.pending_amendment?'Modificació pendent d’aprovació':f.published?(f.modified?'Publicada · modificada':'Publicada'):f.revision?'Esborrany':f.can_edit?'Pendent de preparar':'Pendent de publicació';
const description=p=>[p.dorsal==null?'Sense dorsal':'#'+p.dorsal,p.full_name,p.position==='goalkeeper'?'Porteria':'Jugador/a de pista',p.reinforcement?p.origin_team:null].filter(Boolean).join(' · ');
const callupPlayerLine=(p,club=detail?.fixture?.club_id)=>playerProfileLink(p.full_name,
 p.catalogue_player_id?{club,person:'player:'+p.catalogue_player_id}:null,p.dorsal,p.position==='goalkeeper'?'goalkeeper':'first');
const callupPlayerDetails=p=>'<small>'+esc([p.position==='goalkeeper'?'Porteria':'Jugador/a de pista',
 p.reinforcement?p.origin_team:null].filter(Boolean).join(' · '))+'</small>';
let detailRequest=0;
let fixtures=[],detail=null,selection=new Set(),sessionVersion=0,working=false,acknowledged=[];
let access=null;
let ordinaryClub=null;
let teams=new Map();
const assignedRoles = new Map([
 ['platform_superadmin','Superadministració global'], ['general_coordinator','Coordinació general'],
 ['section_coordinator','Coordinació de secció'], ['coach','Entrenador/a'], ['delegate','Delegat/da'],
 ['admin','Administració del club']
]);
let allowedRoles=[];
let roleScopeKey='';
let serverRole=null;
const selectedRole=()=>allowedRoles.includes($('previewRole').value)?$('previewRole').value:'';
const showRoleSelection=()=>allowedRoles.length>1||
 Boolean(isIgualadaPilot&&allowedRoles.length&&serverRole&&!allowedRoles.includes(serverRole));
const previewRole=()=>isIgualadaPilot&&(callupPage||['general_coordinator','admin'].includes(selectedRole()))?'':selectedRole();
let publicationRoleBusy=false;
const canPreviewEdit=()=>!previewRole();
const previewKey='ch360-role-preview';
const initialWeek=params.get('setmana');
let weekly=callupPage&&params.has('setmana');
let weekRequest=0;
let weekStatusFilter='all';
let monday=/^\d{4}-\d{2}-\d{2}$/.test(initialWeek||'')&&
 Number.isFinite(Date.parse(initialWeek+'T12:00:00Z'))?mondayOf(initialWeek+'T12:00:00Z'):mondayOf(new Date());

function link(f){
 const query=new URLSearchParams({vista:'convocatories',club:f.club_id,partit:f.fixture_id,equip:f.team_id});
 if(weekly)query.set('setmana',monday);
 return './dashboard.html?'+query;
}
function baseLink(f){
 if(f.base_match_id)return './base.html?'+new URLSearchParams({match:f.base_match_id});
 if(f.kind!=='catalogue')return './base.html?'+new URLSearchParams({match:f.fixture_id});
 return ['FECAPA','RFEP'].includes(f.federation)?'./partit-consulta.html?'+new URLSearchParams({catalogue:f.fixture_id,mode:'base'}):null;
}
let matchCatalogue=null,calendarRows=[],catalogueTeams=[],catalogueClubs=[];
const dashboardCards=newMatchCardState();
const coordinationRoot=document.createElement('section');coordinationRoot.className='panel';coordinationRoot.hidden=true;document.querySelector('main').append(coordinationRoot);
let coordinationKey='',disposeCoordination=null,disposeRosterManager=null,rosterManagerKey='';
let rosterSimulation=null,roleClub=null,selectedRosterSeason=null;
const calendarReliabilityCache=new Map();
function clearRosters(){
 disposeRosterManager?.();
 disposeRosterManager=null;rosterManagerKey='';rosterSimulation=null;
 for(const id of ['clubCoordinationOverview','clubRosterManager']){
  const el=$(id);
  if(el){el.hidden=true;el.replaceChildren();}
 }
}
async function resolveMissingVenues(list,isStillCurrent){
 const matches=new Map();
 const pending=list.filter(f=>!f.venue&&!matches.has(f.fixture_id));
 for(let offset=0;offset<pending.length;offset+=6){
  if(!isStillCurrent())return matches;
  await Promise.allSettled(pending.slice(offset,offset+6).map(async fixture=>{
   if(calendarReliabilityCache.has(fixture.fixture_id)){
    const cached=calendarReliabilityCache.get(fixture.fixture_id);
    if(cached&&Date.parse(cached.starts_at)===Date.parse(fixture.starts_at))matches.set(fixture.fixture_id,cached.venue);
    return;
   }
   const {data,error}=await db.rpc('read_calendar_reliability',{p_match:fixture.fixture_id},{get:true});
   if(!error&&data?.supported&&!data.operational_blocked&&!data.review_required&&data.effective?.venue){
    calendarReliabilityCache.set(fixture.fixture_id,{starts_at:data.effective.starts_at,venue:data.effective.venue});
    if(Date.parse(data.effective.starts_at)===Date.parse(fixture.starts_at)){
     matches.set(fixture.fixture_id,data.effective.venue);
    }
   }
  }));
 }
 return matches;
}
function coordinationContext(){
 const club=$('clubPicker').value;
 const permitted=Boolean(club&&(access?.global_admin||access?.teams.some(t=>t.club_id===club&&(t.roster_import||t.can_edit))));
 const key=JSON.stringify([club,sessionVersion,permitted]);
 if(key!==coordinationKey){
  coordinationKey=key;disposeCoordination?.();disposeCoordination=null;coordinationRoot.hidden=true;
  if(permitted)disposeCoordination=mountCoordinationCalendar(coordinationRoot,{db,clubId:club});
 }
 const overviewEl=$('clubCoordinationOverview'),rosterEl=$('clubRosterManager');
 const effective=serverRole||(allowedRoles.length===1?allowedRoles[0]:null);
 const canManageClub=Boolean(club&&club===roleClub&&!previewRole()&&!detail&&!publicationRoleBusy&&
  effective==='general_coordinator'&&allowedRoles.includes(effective));
 const allTeams=[...teams.values()].filter(t=>t.club_id===club);
 const seasonList=[...new Map(allTeams.filter(t=>t.season_id).map(t=>[t.season_id,{id:t.season_id,label:t.season_name||t.season_id}])).values()];
 const chosen=teams.get($('teamPicker').value);
 if(selectedRosterSeason&&!seasonList.some(s=>s.id===selectedRosterSeason))selectedRosterSeason=null;
 const seasonId=selectedRosterSeason||(seasonList.length===1?seasonList[0].id:chosen?.club_id===club&&chosen.season_id?chosen.season_id:seasonList.at(-1)?.id||null);
 const clubTeams=allTeams.filter(t=>t.season_id===seasonId);
 const scopedTeams=new Map(clubTeams.map(t=>[t.id,t]));
 const rKey=JSON.stringify([club,seasonId,sessionVersion,canManageClub,serverRole,[...scopedTeams.keys()]]);
 if(rKey!==rosterManagerKey){
  clearRosters();
  rosterManagerKey=rKey;
  if(canManageClub&&seasonId&&rosterEl){
   disposeRosterManager=mountClubRosterManager({
    root:rosterEl,db,clubId:club,seasonId,seasons:seasonList,
    onSelectSeason:next=>{selectedRosterSeason=next;coordinationContext();},
    teams:scopedTeams,
    onSimulation:data=>{
     if(rosterManagerKey!==rKey)return;
     rosterSimulation=data;
     coordinationContext();
    }
   });
  }
 }
 if(overviewEl){
  if(canManageClub&&clubTeams.length&&rosterSimulation){
   const summary=buildClubCoordinationSummary({clubId:club,teams:scopedTeams,rosterSimulation,
    fixtures:fixtures.filter(f=>scopedTeams.has(f.team_id)&&(!f.season_id||f.season_id===seasonId))});
   mountClubCoordinationOverview({
    root:overviewEl,
    summary,
    onOpenWeekly:()=>{
     const url=new URL(location.href);
     url.searchParams.set('vista','convocatories');
     url.searchParams.set('setmana',monday);
     if(callupPage){changeWeek(true,monday);}
     else location.href=url.href;
    },
    onOpenRosterManager:(teamId)=>{
     if(rosterEl){rosterEl.hidden=false;rosterEl.scrollIntoView({behavior:'smooth',block:'nearest'});}
     if(teamId&&$('teamPicker').querySelector(`option[value="${CSS.escape(teamId)}"]`)){
      const search=rosterEl?.querySelector('[data-rm-search]');
      const label=teams.get(teamId)?.team_name||'';
      if(search&&label){search.value=label;search.dispatchEvent(new Event('input'));}
     }
    },
    onSelectTeam:(teamId)=>{
     if(teamId&&$('teamPicker').querySelector(`option[value="${CSS.escape(teamId)}"]`)){
      $('teamPicker').value=teamId;
      $('teamPicker').dispatchEvent(new Event('change'));
     }
    }
   });
  }else{
   overviewEl.hidden=true;
   overviewEl.replaceChildren();
  }
 }
}
let calendarNoticeRequest=0;
let calendarNoticeKey='';
let calendarNotices=new Map();
let calendarNoticesPending=false;
function showCalendarNotices(rows,club,team){
 const target=$('calendarNotices');
 const byId=new Map(rows.map(row=>[row.id,row]));
 const key=JSON.stringify([club,team,sessionVersion,[...byId.keys()]]);
 if(key===calendarNoticeKey)return;
 calendarNoticeKey=key;
 const request=++calendarNoticeRequest;
 calendarNotices=new Map();
 target.replaceChildren();
 target.hidden=true;
 calendarNoticesPending=Boolean(rows.length);
 if(!rows.length)return;
 const showError=()=>{
  if(request!==calendarNoticeRequest)return;
  calendarNoticesPending=false;
  target.textContent='No s’han pogut comprovar els canvis del calendari. Les dates de les targetes poden estar pendents d’actualitzar.';
  target.hidden=false;
  renderWorkspaceCalendar();
 };
 void (async()=>{
  const ids=[...byId.keys()];
  const batches=[];
  for(let i=0;i<ids.length;i+=100)batches.push(ids.slice(i,i+100));
  const responses=await Promise.all(batches.map(p_matches=>db.rpc('match_calendar_notices',{p_matches})));
  if(request!==calendarNoticeRequest)return;
  if(responses.some(response=>response.error)){showError();return;}
  calendarNoticesPending=false;
  const notices=responses.flatMap(response=>response.data||[]);
  calendarNotices=new Map(notices.map(notice=>[notice.match_id||notice.id,notice]));
  const changed=notices.filter(notice=>byId.has(notice.match_id||notice.id));
  const heading=document.createElement('h2');
  heading.textContent='Avisos del calendari';
  const renderNotice=notice=>{
   const row=byId.get(notice.match_id||notice.id);
   const fixture=document.createElement('a');
   fixture.href='./partit-consulta.html?'+new URLSearchParams({club,catalogue:row.id});
   fixture.textContent=[row.home_team,row.away_team].filter(Boolean).join(' – ');
   const item=document.createElement('li');
   item.append(fixture,notice.calendar_reliability_status?' · '+(CALENDAR_LABELS[notice.calendar_reliability_status]||'Pendent de verificar'):notice.review_required?' · Convocatòria pendent de revisió':'');
   const change=notice.changes?.[0];
   if(change){
    const diff=document.createElement('p');
    diff.textContent=calendarChangeText(change.previous)+' → '+calendarChangeText(change.current);
    item.append(diff);
   }
   return item;
  };
  target.append(heading);
  for(const [label,group] of groupCalendarNotices(changed)){
   const groupHeading=document.createElement('h3');
   groupHeading.textContent=label+' ('+group.length+')';
   const list=document.createElement('ul');
   list.append(...group.map(renderNotice));
   target.append(groupHeading,list);
  }
  target.hidden=!changed.length;
  renderWorkspaceCalendar();
 })().catch(showError);
}
function renderWorkspaceCalendar(){
 const root=$('workspaceCalendar');
 root.hidden=callupPage||!matchCatalogue||!!detail||!$('clubPicker').value;
 if(root.hidden){showCalendarNotices([], '', '');return;}
 const club=$('clubPicker').value,team=$('teamPicker').value;
 const competitions=new Map(matchCatalogue.competitions.map(c=>[c.id,c]));
 const rows=calendarRows.filter(f=>competitions.get(f.competition)?.club_id===club&&(!team||f.teams.includes(team)));
 showCalendarNotices(rows,club,team);
 if(calendarNoticesPending){
  const loading=document.createElement('p');
  loading.setAttribute('role','status');
  loading.textContent='Comprovant els canvis del calendari…';
  root.replaceChildren(loading);
  return;
 }
 root.innerHTML=matchCards(rows.map(original=>{
 const notice=calendarNotices.get(original.id);
 const fixture=notice?.effective?{...original,federation_start_at:notice.effective.starts_at,schedule_status:notice.effective.status}:original;
 return catalogueCard({fixture,competition:competitions.get(fixture.competition),
  homeTeam:fixture.homeTeam,awayTeam:fixture.awayTeam},matchCatalogue.entries,
  './partit-consulta.html?'+new URLSearchParams({club,catalogue:fixture.id}));
 }),{id:'home',scope:true,state:dashboardCards});
}
$('workspaceCalendar').onchange=event=>handleMatchCardScope(event.target,'home',dashboardCards,renderWorkspaceCalendar);
$('workspaceCalendar').onclick=event=>{
 if(handleMatchCards(event.target,'home',dashboardCards))renderWorkspaceCalendar();
};
function setNavigation(collapsed){
 $('layout').classList.toggle('collapsed',collapsed);
 $('toggleNavigation').setAttribute('aria-expanded',String(!collapsed));
 $('toggleNavigation').setAttribute('aria-label',collapsed?'Desplega el menú':'Plega el menú');
}
setNavigation(matchMedia('(max-width: 720px)').matches);
$('toggleNavigation').onclick=()=>setNavigation(!$('layout').classList.contains('collapsed'));
$('sideNav').onkeydown=event=>{
 if(event.key!=='Escape'||$('layout').classList.contains('collapsed'))return;
 event.preventDefault();
 setNavigation(true);
 $('toggleNavigation').focus();
};
$(callupPage?'callupLink':'homeLink').setAttribute('aria-current','page');

function showGuide(){
 const enabled=$('toggleGuide').getAttribute('aria-pressed')==='true';
 $('guide').hidden=!enabled;
 if(!enabled)return;
 const role=serverRole||(allowedRoles.length===1?allowedRoles[0]:null);
 const firstUse={
  platform_superadmin:'Tria el club que vols gestionar i revisa la configuració disponible.',
  admin:'Consulta la configuració del club i les assignacions d’accés.',
  general_coordinator:'Revisa els avisos del calendari i les propostes de convocatòria.',
  section_coordinator:'Revisa les propostes i els reforços dels equips de la teva secció.',
  coach:'Obre un partit del teu equip per preparar la proposta o demanar reforços.',
  delegate:'Obre un partit del teu equip per consultar la convocatòria publicada.'
 };
 $('guide').textContent=!$('teamPicker').options.length?'Tria un club amb equips disponibles o revisa’n la configuració.'
  :!detail?(firstUse[role]||(weekly?'Tria una setmana i obre la convocatòria del partit.':'Tria un equip a la capçalera i obre la convocatòria del partit.'))
  :!detail.can_edit?(detail.can_request_reinforcement?'Consulta la plantilla i justifica els reforços que necessites.':'Consulta els convocats i confirma la recepció.')
  :!selection.size?'Pas 2. Marca els jugadors de la plantilla i els reforços que vols convocar.'
  :detail.can_publish?'Revisa el resum abans d’aprovar i publicar.':'Desa la proposta perquè la coordinació general la revisi.';
}
$('toggleGuide').setAttribute('aria-pressed',String(sessionStorage.getItem('ch360-callup-guide')==='true'));
$('toggleGuide').onclick=()=>{
 const enabled=String($('toggleGuide').getAttribute('aria-pressed')!=='true');
 $('toggleGuide').setAttribute('aria-pressed',enabled);
 sessionStorage.setItem('ch360-callup-guide',enabled);
 showGuide();
};

function brand(f){
 const name=f?.club_name||'';
 const skin=applyWorkspaceSkin(name,{...f, side_crest:safeCrest(f?.[f.side+'_crest'])});
 $('clubName').textContent=name;
 const image=$('clubCrest');
 const identity=$('clubProfile');
 if(identity)identity.href=profileHref({club:f?.club_id});
 image.hidden=!skin.crest;
 if(skin.crest)image.src=skin.crest;
 else image.removeAttribute('src');
}
$('clubCrest').addEventListener('error',()=>{$('clubCrest').hidden=true;});
function visibleFixture(f){
 return canPreviewEdit()?f:{...f,can_edit:false,pending_amendment:false,can_request_reinforcement:false,revision:f.published?f.revision:null};
}
function fixtureCard(f,showTeam=false){
 const team=teams.get(f.team_id);
 const teamName=[f.team_name,team?.category&&!f.team_name.toLocaleLowerCase('ca').includes(team.category.toLocaleLowerCase('ca'))?team.category:''].filter(Boolean).join(' · ');
 const competition=f.competition_name||team?.category;
 return `
 <article class="fixture-card">
  <div class="fixture-meta"><p class="match-date">${esc(date(f.starts_at))}${f.provisional?' · Provisional':''}</p>
   <span class="badge" data-state="${f.pending_amendment?'review':f.published?'published':f.revision?'draft':'pending'}">${status(f)}</span></div>
  ${showTeam?'<p class="fixture-team">'+esc(teamName)+'</p>':''}
  <div class="club-side">${profileLink(f.home_team,f.side==='home'?{club:f.club_id,team:f.team_id}:null,f.home_crest)}</div>
  <div class="club-side">${profileLink(f.away_team,f.side==='away'?{club:f.club_id,team:f.team_id}:null,f.away_crest)}</div>
  ${competition&&competition!==teamName?'<p>'+esc(competition)+'</p>':''}
  ${f.round?'<p>Jornada '+esc(String(f.round).replace(/^JORNADA\s*/i,''))+'</p>':''}
  ${f.receipt_state?'<p>'+(f.receipt_state==='read'?'Llegida pel delegat':'Pendent de lectura')+'</p>':''}
  ${showTeam&&f.published_players?.length?'<details><summary>Convocats ('+f.published_players.length+')</summary>'+
   playerList(f.published_players,f.club_id)+staffList(f.published_staff)+'</details>':''}
  <a class="action" href="${esc(link(f))}">${f.can_edit?'Preparar convocatòria':f.can_request_reinforcement?'Plantilla i reforços':'Consultar convocatòria'} <span aria-hidden="true">→</span></a>
 </article>`;
}

function renderWeek(matches){
 const days=groupWeek(matches,monday);
 const pendingTime=matches.filter(f=>!f.starts_at);
 $('fixtures').innerHTML=(days.length?days.map(day=>`<section><h2>${esc(day.label)}</h2>
  <div class="cards weekly-fixtures">${day.matches.map(f=>fixtureCard(f,true)).join('')}</div></section>`).join('')
  :'<p>Cap partit disponible en aquesta setmana.</p>')+
  (pendingTime.length?`<details class="panel"><summary>Horaris pendents (${pendingTime.length})</summary>
   <div class="cards">${pendingTime.map(f=>fixtureCard(f,true)).join('')}</div></details>`:'');
}

async function loadWeeklyReinforcements(visible,request){
 const panel=$('weeklyReinforcements'),status=$('weeklyReinforcementStatus'),list=$('weeklyReinforcementRows');
 const candidates=visible.filter(f=>f.can_edit===true);
 panel.hidden=!candidates.length;
 list.replaceChildren();
 if(!candidates.length)return;
 status.textContent='Consultant peticions i conflictes…';
 let unavailable=0;
 for(let offset=0;offset<candidates.length;offset+=6){
  if(request!==weekRequest)return;
  const results=await Promise.allSettled(candidates.slice(offset,offset+6).map(async fixture=>{
   const {data,error}=await db.rpc('review_callup_reinforcements',{p_fixture:fixture.fixture_id,p_team:fixture.team_id});
   if(error||!Array.isArray(data))throw error||Error('Resposta no disponible');
   return {fixture,requests:data};
  }));
  if(request!==weekRequest)return;
  for(const result of results){
   if(result.status==='rejected'){unavailable++;continue;}
   const {fixture,requests}=result.value;
   if(!requests.length)continue;
   const item=document.createElement('li'),action=document.createElement('a');
   const pending=requests.filter(row=>row.decision==null).length;
   const conflicts=requests.filter(row=>row.conflict===true).length;
   action.href=link(fixture);
   action.textContent=title(fixture);
   item.append(action,` · Peticions: ${requests.length} · Pendents: ${pending} · Conflictes: ${conflicts}`);
   list.append(item);
  }
 }
 status.textContent=unavailable?`Consulta parcial. Partits sense resposta autoritzada: ${unavailable}.`
  :list.childElementCount?'Conflictes segons les comprovacions del servidor.':'Cap petició de reforç als partits consultats.';
}

function renderWeekSummary(allMatches,onSelect){
 const bar=$('weekSummaryBar');
 if(!bar)return;
 if(!allMatches.length){
  bar.hidden=true;
  bar.replaceChildren();
  return;
 }
 const counts=summarizeCallupWeek(allMatches);
 bar.hidden=false;
 bar.replaceChildren();
 const stats=document.createElement('div');
 stats.className='week-summary-stats';
 const pills=[
  ['Total',counts.total],
  ['Publicades',counts.published],
  ['Esborranys',counts.drafts],
  ['Pendents',counts.pending]
 ];
 if(counts.amendments)pills.push(['Modificacions',counts.amendments]);
 for(const [label,value] of pills){
  const span=document.createElement('span');
  span.className='week-summary-pill';
  span.textContent=`${label}: ${value}`;
  stats.append(span);
 }
 const filters=document.createElement('div');
 filters.className='week-summary-filters';
 filters.setAttribute('role','group');
 filters.setAttribute('aria-label','Filtra la setmana per estat');
 for(const [id,label] of [['all','Tots'],['pending','Pendents'],['draft','Esborranys'],['published','Publicades']]){
  const btn=document.createElement('button');
  btn.type='button';
  btn.dataset.weekFilter=id;
  btn.setAttribute('aria-pressed',String(weekStatusFilter===id));
  btn.textContent=label;
  btn.addEventListener('click',()=>{
   weekStatusFilter=id;
   onSelect();
  });
  filters.append(btn);
 }
 bar.append(stats,filters);
}

async function loadWeek(scoped,club){
 const request=++weekRequest;
 const pickedWeek=monday;
 let response=await db.rpc('read_callup_week_workflow',{p_monday:pickedWeek,p_club:club||null},{get:true});
 if(response.error?.code==='PGRST202')response=await db.rpc('read_club_callup_week',{p_monday:pickedWeek,p_club:club||null},{get:true});
 const {data,error}=response;
 if(request!==weekRequest||!weekly||detail||previewRole())return;
 if(error||!Array.isArray(data)){
  $('workspaceStatus').textContent=error?.code==='PGRST202'
   ?'La vista setmanal completa necessita l’actualització del servidor. Mostrem els partits disponibles.'
   :'No s’ha pogut actualitzar la setmana. Mostrem els partits disponibles.';
  return;
 }
 const visible=scopeCallupFixtures(data,teams,club,$('teamPicker').value);
 const inWeek=groupWeek(visible,pickedWeek).flatMap(day=>day.matches);
 const mergedWeek=scopeCallupFixtures([...data,...scoped.filter(f=>!f.starts_at)],teams,club,$('teamPicker').value);
 const applyWeekView=()=>{
  renderWeek(filterCallupWeekByStatus(mergedWeek,weekStatusFilter));
  renderWeekSummary(inWeek,applyWeekView);
 };
 applyWeekView();
 void loadWeeklyReinforcements(inWeek,request);
 const published=inWeek.filter(f=>f.published!==false&&f.published_players?.length);
 const seasons=[...new Set(published.map(f=>f.season_id).filter(Boolean))];
 if(isIgualadaPilot&&seasons.length===1&&published.some(f=>f.can_edit)&&!$('teamPicker').value){
  mountWeeklyDrive($('weeklyDriveExport'),{db,club,season:seasons[0],week:pickedWeek});
 }
 const download=$('downloadCallupWeek');
 download.disabled=!published.length;
 download.onclick=async()=>{
  if(request!==weekRequest||!weekly||detail||previewRole()||download.disabled)return;
  download.disabled=true;
  let matches=new Map();
  try{
   matches=await resolveMissingVenues(published,()=>request===weekRequest&&weekly&&!detail&&!previewRole());
   if(request!==weekRequest||!weekly||detail||previewRole())return;
  }finally{
   if(request===weekRequest&&weekly&&!detail&&!previewRole())download.disabled=false;
  }
  const fixtures=published.map(f=>({...f,venue:f.venue||matches.get(f.fixture_id)}));
  const teamIds=[...teams].filter(([id,team])=>team.club_id===club&&(!$('teamPicker').value||$('teamPicker').value===id)).map(([id])=>id);
  const layout=clubWeeklyCallupLayout(club,pickedWeek,fixtures,teamIds);
  const url=URL.createObjectURL(weeklyCallupWorkbook(layout?.rows||weeklyCallupRows(fixtures),layout||{}));
  const link=document.createElement('a');
  link.href=url;
  link.download='convocatories-'+pickedWeek+'.xlsx';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 };
 const draftDownload=$('downloadCallupWeekDraft');
 const draftArgs={p_monday:pickedWeek,p_club:club};
 const pickedTeam=$('teamPicker').value;
 const isCurrent=()=>request===weekRequest&&weekly&&!detail&&!previewRole()&&
  $('clubPicker').value===club&&$('teamPicker').value===pickedTeam;
 const scopeDrafts=rows=>rows.filter(f=>f.club_id===club&&f.published===false&&f.draft_players?.length&&(!pickedTeam||f.team_id===pickedTeam));
 if(!isCurrent())return;
 const initial=await db.rpc('read_callup_week_draft_export',draftArgs,{get:true});
 if(!isCurrent()||initial.error||!Array.isArray(initial.data))return;
 const drafts=scopeDrafts(initial.data);
 draftDownload.hidden=!drafts.length;
 draftDownload.disabled=!drafts.length;
 draftDownload.onclick=async()=>{
  if(!isCurrent()||draftDownload.disabled)return;
  draftDownload.disabled=true;
  try{
   const {data:serverDrafts,error:draftError}=await db.rpc('read_callup_week_draft_export',draftArgs,{get:true});
   if(!isCurrent())return;
   if(draftError||!Array.isArray(serverDrafts)){
    draftDownload.hidden=true;
    $('workspaceStatus').textContent=draftError?.message||'Només el coordinador autoritzat del mateix club pot exportar l’esborrany.';
    return;
   }
   const scopedDrafts=scopeDrafts(serverDrafts);
   if(!scopedDrafts.length){
    $('workspaceStatus').textContent='No hi ha cap esborrany desat amb jugadors seleccionats per a aquesta setmana.';
    return;
   }
   const matches=await resolveMissingVenues(scopedDrafts,isCurrent);
   if(!isCurrent())return;
   const fixtures=scopedDrafts.map(f=>({...f,venue:f.venue||matches.get(f.fixture_id)}));
   const teamIds=[...teams].filter(([id,team])=>team.club_id===club&&(!pickedTeam||pickedTeam===id)).map(([id])=>id);
   const layout=clubWeeklyDraftCallupLayout(club,pickedWeek,fixtures,teamIds);
   const url=URL.createObjectURL(weeklyCallupWorkbook(
    layout?.rows||weeklyDraftCallupRows(fixtures),
    layout||{sheetName:'ESBORRANY '+pickedWeek,headers:[1],draftBannerRows:[0]}
   ));
   const link=document.createElement('a');
   link.href=url;
   link.download=weeklyDraftFilename(pickedWeek);
   document.body.append(link);
   link.click();
   link.remove();
   setTimeout(()=>URL.revokeObjectURL(url),30000);
   $('workspaceStatus').textContent='Esborrany Excel descarregat ('+scopedDrafts.length+' '+(scopedDrafts.length===1?'partit':'partits')+') — l’estat continua sent esborrany i no s’han enviat avisos.';
  }finally{
   if(isCurrent())draftDownload.disabled=draftDownload.hidden;
  }
 };
}

let syncTeam='';
async function showFederationSync(){
 const team=$('teamPicker').value;
 const button=$('requestFederationSync'),status=$('federationSyncStatus');
 const active=callupPage&&team&&teams.get(team)?.roster_import&&!previewRole();
 button.hidden=!active;status.hidden=!active;
 if(!active){syncTeam='';return;}
 if(team===syncTeam)return;
 syncTeam=team;status.textContent='';
 try{
  const {data,error}=await db.rpc('federation_team_sync_status',{p_team:team},{get:true});
  if(syncTeam!==team)return;
  status.textContent=error?'Estat de sincronització no disponible.':data?.length?data.map(item=>{
   const label={success:'Actualitzat',partial:'Dades pendents',failed:'Error de la font',unchanged:'Sense canvis'}[item.status]||'Pendent';
   const next=item.next_due?' · Propera: '+new Date(item.next_due).toLocaleString('ca-ES'):'';
   return item.federation+' · '+label+next;
  }).join(' / '):'Connexió federativa pendent de configurar.';
 }catch{if(syncTeam===team)status.textContent='Estat de sincronització no disponible.';}
}
$('requestFederationSync').onclick=async()=>{
 const team=syncTeam;
 if(!team)return;
 const button=$('requestFederationSync'),status=$('federationSyncStatus');
 button.disabled=true;
 try{
  const {data,error}=await db.rpc('federation_request_team_sync',{p_team:team});
  if(error)throw error;
  if(syncTeam===team)status.textContent=data.queued?'Actualització sol·licitada.':data.configured?'Actualització ja planificada o en espera de la font.':'Connexió federativa pendent de configurar.';
 }catch{if(syncTeam===team)status.textContent='No s’ha pogut sol·licitar l’actualització.';}
 finally{button.disabled=false;}
};

function showTeamRoster(team){
 const panel=$('teamRoster');
 panel.hidden=!callupPage||!!previewRole()||!teams.get(team)?.can_read_roster;
 panel.open=false;
 $('teamRosterContent').replaceChildren();
}
$('teamRoster').ontoggle=async()=>{
 const panel=$('teamRoster'),content=$('teamRosterContent');
 if(!panel.open||panel.hidden)return;
 const team=$('teamPicker').value,version=sessionVersion;
 content.textContent='Carregant la plantilla…';
 try{
  const [players,otherCallups]=await Promise.all([
   rpc('read_callup_team_roster',{p_team:team}),
   db.rpc('read_own_players_called_elsewhere',{p_team:team},{get:true})
  ]);
  if(version===sessionVersion&&team===$('teamPicker').value&&panel.open){
   content.innerHTML=players.length?playerList(players,teams.get(team)?.club_id):'<p>Encara no hi ha jugadors a la plantilla.</p>';
   if(Array.isArray(otherCallups.data)&&otherCallups.data.length){
    const heading=document.createElement('h3');
    heading.textContent='Jugadors propis convocats per altres equips';
    const list=document.createElement('ul');
    for(const row of otherCallups.data){
     const item=document.createElement('li');
     item.textContent=[row.player,row.team_name,calendarChangeText({starts_at:row.starts_at})].join(' · ');
     list.append(item);
    }
    content.append(heading,list);
   }
  }
 }catch{
  if(version===sessionVersion&&team===$('teamPicker').value&&panel.open)content.textContent='No s’ha pogut carregar la plantilla.';
 }
};
function renderList(){
 showTeamRoster($('teamPicker').value);
 void showFederationSync();
 weekRequest++;
 $('weeklyReinforcements').hidden=true;
 $('downloadCallupWeek').disabled=true;
 $('downloadCallupWeek').onclick=null;
 const draftDownload=$('downloadCallupWeekDraft');
 draftDownload.hidden=draftDownload.disabled=true;
 draftDownload.onclick=null;
 const summaryBar=$('weekSummaryBar');
 if(summaryBar){summaryBar.hidden=true;summaryBar.replaceChildren();}
 $('weeklyDriveExport').replaceChildren();
 const club=$('clubPicker').value;
 const selected=scopeCallupFixtures(fixtures,teams,club,$('teamPicker').value).map(visibleFixture);
 const visible=selected.filter(f=>!f.past||callupPage&&$('showPast').checked);
 brand(selected[0]||teams.get($('teamPicker').value)||[...teams.values()].find(t=>!club||t.club_id===club));
 $('pageTitle').textContent=overviewTitle;
 $('tasksPanel').hidden=callupPage;
 $('callupViews').hidden=!callupPage||!!previewRole();
 $('weeklyView').setAttribute('aria-pressed',String(weekly));
 $('teamView').setAttribute('aria-pressed',String(!weekly));
 $('weekControls').hidden=!weekly;
 $('pastControl').hidden=weekly||!callupPage||!selected.some(f=>f.past);
 const pending=selected.filter(f=>!f.past&&(f.can_edit?(!f.published||f.pending_amendment):f.published));
 $('tasks').innerHTML=pending.length?pending.map(f=>'<li><a href="'+esc(link(f))+'">'+
  (f.can_edit?(f.pending_amendment?'Revisa la proposta de modificació':f.revision?'Revisa l’esborrany':'Prepara la convocatòria'):'Consulta la convocatòria')+
  ' · '+esc(title(f))+'</a></li>').join(''):'<li>Cap tasca de convocatòries per a aquest equip.</li>';
 if(weekly){
  const scoped=selected;
  $('weekRange').textContent=weekRange(monday);
  $('fixtures').classList.remove('cards');
  renderWeek(scoped);
  loadWeek(scoped,club).catch(()=>{});
 }else{
  $('fixtures').classList.add('cards');
  $('fixtures').innerHTML=visible.length?visible.map(f=>fixtureCard(f,!$('teamPicker').value)).join(''):'<p>Aquest equip encara no té partits visibles amb el filtre actual.</p>';
 }
 renderWorkspaceCalendar();
 showGuide();
}
function changeWeek(enabled,day=monday){
 weekly=enabled;
 monday=day;
 weekStatusFilter='all';
 const url=new URL(location.href);
 if(weekly)url.searchParams.set('setmana',monday);
 else url.searchParams.delete('setmana');
 history.replaceState(null,'',url);
 renderList();
}
$('weeklyView').onclick=()=>changeWeek(true);
$('teamView').onclick=()=>changeWeek(false);
$('previousWeek').onclick=()=>changeWeek(true,offsetDay(monday,-7));
$('nextWeek').onclick=()=>changeWeek(true,offsetDay(monday,7));
$('currentWeek').onclick=()=>changeWeek(true,mondayOf(new Date()));
$('showPast').onchange=renderList;
$('teamPicker').onchange=()=>{
 weekStatusFilter='all';
 const url=new URL(location.href);
 if($('teamPicker').value)url.searchParams.set('equip',$('teamPicker').value);
 else url.searchParams.delete('equip');
 if(params.has('partit')){
  url.searchParams.delete('partit');
  location.href=url.href;
  return;
 }
 history.replaceState(null,'',url);
 renderList();
 refreshScopedRoles();
 coordinationContext();
};

function updateSelection(){
 const conflicts=detail.overlaps.filter(id=>selection.has(id));
 const selected=detail.candidates.filter(p=>selection.has(p.id));
 const ownCount=selected.filter(p=>!p.reinforcement).length;
 const refCount=selected.filter(p=>p.reinforcement).length;
 const gkCount=selected.filter(p=>p.position==='goalkeeper').length;
 $('selectedCount').textContent=selection.size+' seleccionats';
 $('selectedBreakdown').textContent=ownCount+' propis · '+refCount+' reforços · '+gkCount+' porters'+(selection.size>0&&gkCount===0?' · Sense porter seleccionat':'');
 $('selectAll').disabled=working||selection.size===detail.candidates.length;
 if($('selectOwnRoster'))$('selectOwnRoster').disabled=working||!detail.candidates.some(p=>!p.reinforcement);
 $('clearSelection').disabled=working||!selection.size;
 $('overlapWarning').hidden=!conflicts.length;
 $('overlapWarning').textContent=conflicts.length?'Coincidència d’horari amb una altra convocatòria publicada · '+detail.candidates.filter(p=>conflicts.includes(p.id)).map(p=>p.full_name).join(', '):'';
 if($('reviewPublication'))$('reviewPublication').disabled=!selection.size||working||!!previewRole();
 const available=detail.candidates.filter(p=>!selection.has(p.id));
 const dorsalConflicts=selectedDorsalConflicts(selected);
 if(detail.dorsals&&dorsalConflicts.length&&$('reviewPublication'))$('reviewPublication').disabled=true;
 $('dorsalWarning').hidden=!dorsalConflicts.length;
 $('dorsalWarning').textContent=dorsalConflicts.map(([dorsal,players])=>
  'Dorsal repetit '+dorsal+' · '+players.map(p=>p.full_name).join(', ')).join(' | ');
 $('selectionSummary').innerHTML=selected.map(p=>'<li>'+callupPlayerLine(p)+callupPlayerDetails(p)+
  ' <button type="button" data-remove="'+esc(p.id)+'" aria-label="'+esc('Retira '+p.full_name)+'">Retira</button></li>').join('');
 $('replacePlayer').hidden=!selected.length||!available.length;
 for(const [id,players] of [['outgoingPlayer',selected],['incomingPlayer',available]]){
  $(id).replaceChildren(...players.map(p=>new Option(description(p),p.id)));
 }
 if($('officialDifferences'))$('officialDifferences').textContent=officialDifferences(selected);
 showGuide();
}
function officialDifferences(players){
 const {uncertain,onlyOfficial,onlyInternal,differentShirts}=compareCallup(detail.official_lineup,players);
 const messages=[];
 if(uncertain)messages.push('Comparació parcial. Hi ha registres sense una correspondència federativa inequívoca.');
 else{
  if(onlyOfficial.length)messages.push('Només a l’acta: '+onlyOfficial.map(p=>p.name).join(', ')+'.');
  if(onlyInternal.length)messages.push('Només a la convocatòria: '+onlyInternal.map(p=>p.full_name).join(', ')+'.');
 }
 if(differentShirts.length)messages.push('Dorsal diferent: '+differentShirts.map(p=>p.full_name).join(', ')+'.');
 return messages.join(' ')||'La selecció coincideix amb l’acta en les identitats i dorsals comparables.';
}
function playerList(players,club){
 return players.length?'<ul>'+players.map(p=>'<li>'+callupPlayerLine(p,club)+callupPlayerDetails(p)+'</li>').join('')+'</ul>':'<p>Cap jugador seleccionat.</p>';
}
function staffList(staff){
 const lines=[['Entrenadors',staff?.coaches],['Delegats',staff?.delegates]]
  .filter(([,names])=>names?.length);
 return lines.map(([label,names])=>'<p><strong>'+label+'</strong> · '+esc(names.join(', '))+'</p>').join('');
}
function staffInputs(staff){
 return '<fieldset><legend>Responsables del partit</legend><p>Escriu un nom per línia.</p>'+
  [['staffCoaches','Entrenadors assignats',staff?.coaches],['staffDelegates','Delegats assignats',staff?.delegates]]
   .map(([id,label,names])=>'<label>'+label+'<textarea id="'+id+'" rows="2" maxlength="1000">'+
    esc((names||[]).join('\n'))+'</textarea></label>').join('')+'</fieldset>';
}
function selectedStaff(){
 if(!detail.staff_supported)return null;
 const names=id=>$(id).value.split(/\r?\n/).map(name=>name.trim()).filter(Boolean);
 return {coaches:names('staffCoaches'),delegates:names('staffDelegates')};
}
function group(label,players){
 return '<fieldset data-callup-group><legend>'+esc(label)+'</legend>'+players.map(p=>`
 <div class="roster-option" data-player-name="${esc(p.full_name)}" data-player-dorsal="${esc(p.dorsal??'')}" data-player-role="${esc(p.position||'field')}" data-player-reinforcement="${p.reinforcement?'true':'false'}"><input type="checkbox" aria-label="Convoca ${esc(p.full_name)}" value="${esc(p.id)}" ${selection.has(p.id)?'checked':''}>
 <div>${callupPlayerLine(p)}
 <small>${p.position==='goalkeeper'?'Porteria':'Jugador/a de pista'} · <span data-callup-choice>${selection.has(p.id)?'Convocat':'No convocat'}</span></small></div></div>`).join('')+'</fieldset>';
}
function renderDetail(){
 const {fixture:f,candidates,history:versions}=detail;
 const callup=canPreviewEdit()||detail.callup?.published?detail.callup:null;
 const canEdit=detail.can_edit&&typeof detail.can_publish==='boolean'&&canPreviewEdit();
 const canPublish=canEdit&&detail.can_publish===true;
 const proposal=detail.amendment||callup;
 $('overview').hidden=true;
 $('detail').hidden=false;
 $('pageTitle').textContent='Convocatòria';
 const groups=new Map();
 for(const player of candidates.filter(p=>p.reinforcement)){
  if(!groups.has(player.origin_team_id))groups.set(player.origin_team_id,[]);
  groups.get(player.origin_team_id).push(player);
 }
 const missing=proposal?.players.filter(p=>!candidates.some(c=>c.id===p.id))||[];
 const original=group(f.team_name,candidates.filter(p=>!p.reinforcement));
 $('detail').innerHTML=`
 <p><a href="${esc('./dashboard.html?'+new URLSearchParams({vista:'convocatories',equip:f.team_id,...(weekly?{setmana:monday}:{})}))}">← Torna a les convocatòries</a></p>
 <article><h2>${esc(title(f))}</h2><p>${esc(f.team_name)} · ${esc(date(f.starts_at))}</p>
 <span class="badge">${status({...callup,pending_amendment:canEdit&&!!detail.amendment,can_edit:canEdit,modified:versions.length>1})}</span>
 ${f.kind==='catalogue'?'<p><a href="'+esc('./partit-consulta.html?'+new URLSearchParams({club:f.club_id,catalogue:f.fixture_id}))+'">Consulta la programació i els avisos del partit</a></p>':''}
 ${previewRole()||!canEdit&&!callup?.published?'':baseLink(f)?'<p><a class="action" href="'+esc(baseLink(f))+'">🏑 Obre el Mode Base</a></p>':'<p>El Mode Base necessita un context operatiu per a aquest partit.</p>'}
 ${callup?.published?'<h3>Convocatòria publicada</h3>'+playerList(callup.players)+staffList(callup.staff):''}</article>
 ${detail.can_edit&&typeof detail.can_publish!=='boolean'?'<p>La preparació necessita l’actualització dels permisos al servidor.</p>':''}
 ${canEdit?`<article id="editor">
  <h2>${detail.amendment?'Proposta de modificació':callup?.published?'Modifica la convocatòria':'Prepara la convocatòria'}</h2>
  <div class="actions"><button type="button" id="selectAll">✓ Selecciona tots</button><button type="button" id="selectOwnRoster">Plantilla pròpia</button><button type="button" id="clearSelection">↺ Neteja la selecció</button><output id="selectedCount" tabindex="-1" aria-live="polite" aria-describedby="selectedBreakdown"></output><span id="selectedBreakdown"></span></div>
  <ul id="selectionSummary" aria-label="Jugadors seleccionats"></ul>
  <fieldset id="replacePlayer" hidden>
   <legend>Substitueix un jugador</legend>
   <label for="outgoingPlayer">Surt</label><select id="outgoingPlayer"></select>
   <label for="incomingPlayer">Entra</label><select id="incomingPlayer"></select>
   <button type="button" id="applyReplacement">Substitueix</button>
  </fieldset>
  <p id="overlapWarning" class="warning" role="status" hidden></p>
  <p id="dorsalWarning" class="warning" role="status" hidden></p>
  ${missing.length?'<p class="warning">Jugadors de l’última versió que han deixat de ser elegibles: '+esc(missing.map(p=>p.full_name).join(', '))+'.</p>':''}
  ${candidates.length?'<label>Cerca a la plantilla i els reforços <input type="search" id="callupPlayerSearch" placeholder="Nom o dorsal…"></label><div class="callup-quick-filters" role="group" aria-label="Filtre ràpid de jugadors"><button type="button" data-callup-quick-filter="all" aria-pressed="true">Tots</button><button type="button" data-callup-quick-filter="goalkeepers" aria-pressed="false">Porters</button><button type="button" data-callup-quick-filter="own" aria-pressed="false">Plantilla pròpia</button><button type="button" data-callup-quick-filter="reinforcements" aria-pressed="false">Reforços</button><button type="button" data-callup-quick-filter="selected" aria-pressed="false">Seleccionats</button></div><p id="callupSearchEmpty" hidden>Cap jugador amb aquesta cerca.</p>':''}
  ${detail.dorsals?.editable&&canPublish&&candidates.length?`<details id="callupDorsalEditor">
   <summary>Edita els dorsals</summary>
   <label>Jugador/a <select id="dorsalPlayer">${candidates.map(p=>`<option value="${esc(p.id)}">${esc(p.full_name)}</option>`).join('')}</select></label>
   <label>Àmbit <select id="dorsalScope"><option value="match">Aquest partit</option><option value="team">Aquest equip</option><option value="habitual">Habitual al club</option></select></label>
   <label>Dorsal <input id="dorsalValue" type="text" inputmode="numeric" pattern="[0-9]{1,3}" maxlength="3"></label>
   <p>Deixa el camp buit per retirar el dorsal d’aquest àmbit.</p>
   <button id="saveDorsal" type="button">Desa el dorsal</button><p id="dorsalStatus" role="status"></p>
  </details>`:''}
  <h3>Plantilla</h3>${original}
  <h3>Reforços elegibles</h3>${groups.size?[...groups.values()].map(players=>group(players[0].origin_team,players)).join(''):'<p>Cap reforç elegible.</p>'}
  ${Array.isArray(detail.official_lineup)?'<details><summary>Acta federativa de l’equip</summary><ul>'+
   detail.official_lineup.map(p=>'<li>'+esc([p.dorsal,p.name].filter(Boolean).join(' · '))+'</li>').join('')+
   '</ul></details><p id="officialDifferences" class="warning" role="status"></p>':
   detail.official_lineup===null?'<p>Sense una acta federativa verificada comparable per a aquest equip.</p>':''}
  ${detail.staff_supported?staffInputs(proposal?.staff):''}
  ${candidates.length?'':'<p>Encara no hi ha jugadors disponibles per convocar</p>'}
  ${!previewRole()&&access?.teams.some(t=>t.id===f.team_id&&t.roster_import)?'<button type="button" id="importRoster">Importa la plantilla CSV</button>':''}
  <div class="actions"><button type="button" id="saveDraft">${canPublish?'Desa l’esborrany':'Desa la proposta'}</button>
  ${canPublish?'<button type="button" class="primary" id="reviewPublication">Revisa i publica</button>':''}
  ${!previewRole()&&baseLink(f)?'<a class="action" href="'+esc(baseLink(f))+'">🏑 Obre el registre del partit</a>':''}</div>
 </article>`:detail.can_request_reinforcement||candidates.length?`<article><h2>Plantilla</h2>
 ${playerList(candidates)}</article>`:''}
 ${canEdit&&detail.draft_history?.length?`<article><h2>Historial d’esborranys</h2>
 ${detail.draft_history.map(v=>`<details><summary>Revisió ${esc(v.revision)} · ${esc(date(v.saved_at))}</summary>${playerList(v.players)}${staffList(v.staff)}</details>`).join('')}</article>`:''}
 ${versions.length?`<article><h2>Historial de publicacions</h2>
 ${versions.map((v,i)=>`<details><summary>${esc(date(v.published_at))} · ${i===0?'Versió actual':'Versió anterior'}</summary>${playerList(v.players)}${staffList(v.staff)}</details>`).join('')}</article>`:''}`;
 const workflowVersion=sessionVersion;
 if(callup?.published&&!previewRole())mountCallupDocuments($('detail').querySelector('article'),db,f);
 const workflow=document.createElement('section');workflow.id='callupWorkflow';$('detail').append(workflow);
 mountCallupWorkflow({root:workflow,db,detail,canEdit,canImport:!!access?.teams.some(t=>t.id===f.team_id&&t.roster_import),disabled:!!previewRole(),
  onReload:()=>workflowVersion===sessionVersion?loadDetail(f.fixture_id,f.team_id,workflowVersion):Promise.resolve()});
 showGuide();
 if(!canEdit)return;
 let quickFilter='all';
 const applyCallupFilters=()=>{
  const normalize=value=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('ca').trim();
  const query=($('callupPlayerSearch')?normalize($('callupPlayerSearch').value):'').replace(/^#(?=\d)/,'');
  let any=false;
  for(const group of $('editor').querySelectorAll('[data-callup-group]')){
   let visible=false;
   for(const option of group.querySelectorAll('.roster-option')){
    const matchesText=!query||normalize(option.dataset.playerName).includes(query)||normalize(option.dataset.playerDorsal||'').includes(query);
    const isGk=option.dataset.playerRole==='goalkeeper';
    const isRef=option.dataset.playerReinforcement==='true';
    const isSel=Boolean(option.querySelector('input[type="checkbox"]')?.checked);
    const matchesQuick=
     quickFilter==='all'||
     (quickFilter==='goalkeepers'&&isGk)||
     (quickFilter==='own'&&!isRef)||
     (quickFilter==='reinforcements'&&isRef)||
     (quickFilter==='selected'&&isSel);
    option.hidden=!(matchesText&&matchesQuick);
    visible ||= !option.hidden;
   }
   group.hidden=!visible;
   any ||= visible;
  }
  if($('callupSearchEmpty'))$('callupSearchEmpty').hidden=any;
 };
 if($('callupPlayerSearch'))$('callupPlayerSearch').oninput=applyCallupFilters;
 $('editor').querySelectorAll('[data-callup-quick-filter]').forEach(btn=>{
  btn.onclick=()=>{
   quickFilter=btn.dataset.callupQuickFilter;
   $('editor').querySelectorAll('[data-callup-quick-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
   applyCallupFilters();
  };
 });
 if($('importRoster'))$('importRoster').onclick=()=>openSetup(f.team_id);
 $('editor').onchange=event=>{
  const input=event.target;
  if(!input.matches('input[type="checkbox"]'))return;
  if(input.checked)selection.add(input.value);
  else selection.delete(input.value);
  input.closest('.roster-option')?.querySelector('[data-callup-choice]')?.replaceChildren(input.checked?'Convocat':'No convocat');
  updateSelection();
 };
 $('selectAll').onclick=()=>setSelection(candidates.map(p=>p.id));
 if($('selectOwnRoster'))$('selectOwnRoster').onclick=()=>setSelection(candidates.filter(p=>!p.reinforcement).map(p=>p.id));
 $('clearSelection').onclick=()=>setSelection([]);
 $('selectionSummary').onclick=event=>{
  const button=event.target.closest('[data-remove]');
  if(!button)return;
  setSelection([...selection].filter(id=>id!==button.dataset.remove));
  $('selectedCount').focus();
 };
 $('applyReplacement').onclick=()=>{
  const outgoing=$('outgoingPlayer').value;
  const incoming=$('incomingPlayer').value;
  if(selection.has(outgoing)&&detail.candidates.some(p=>p.id===incoming)&&!selection.has(incoming)){
   setSelection([...selection].filter(id=>id!==outgoing).concat(incoming));
  }
 };
 if($('saveDraft')){
  $('saveDraft').disabled=!!previewRole();
  $('saveDraft').onclick=()=>save(false);
 }
 if($('callupDorsalEditor'))bindDorsalEditor(f);
 if(canPublish)$('reviewPublication').onclick=()=>review(detail.overlaps.filter(id=>selection.has(id)));
 updateSelection();
}
function bindDorsalEditor(fixture){
 const player=$('dorsalPlayer'),scope=$('dorsalScope'),value=$('dorsalValue'),button=$('saveDorsal'),status=$('dorsalStatus');
 const context=detail;
 const sync=()=>{ value.value=context.dorsals.players[player.value]?.[scope.value]??''; };
 player.onchange=scope.onchange=sync;
 sync();
 button.onclick=async()=>{
  if(working||detail!==context||previewRole()||!value.reportValidity())return;
  const id=player.value,kind=scope.value;
  button.disabled=player.disabled=scope.disabled=value.disabled=true;
  const editor=$('editor');
  editor.inert=true;
  try{
   const next=await rpc('set_callup_dorsal',{
    p_fixture:fixture.fixture_id,p_team:fixture.team_id,p_player:id,p_scope:kind,p_dorsal:value.value,
    p_revision:context.dorsals.players[id]?.[kind+'_revision']??0
   });
   if(detail!==context||!editor.isConnected)return;
   context.dorsals.players[id]=next;
   const candidate=context.candidates.find(p=>p.id===id);
   candidate.dorsal=next.dorsal;
   const row=[...editor.querySelectorAll('.roster-option')].find(item=>item.querySelector('input').value===id);
   const line=row?.querySelector('.profile-link');
   if(line)line.outerHTML=callupPlayerLine(candidate);
   status.textContent='Dorsal desat.';
   sync();
   updateSelection();
  }catch(error){
   if(editor.isConnected)status.textContent=callupSaveError(error);
  }finally{
   editor.inert=false;
   button.disabled=player.disabled=scope.disabled=value.disabled=false;
  }
 };
}
function setSelection(ids){
 selection=new Set(ids);
 $('editor').querySelectorAll('.roster-option input[type="checkbox"]').forEach(input=>{
  input.checked=selection.has(input.value);
  input.closest('.roster-option').querySelector('[data-callup-choice]').textContent=input.checked?'Convocat':'No convocat';
 });
 updateSelection();
}
function review(conflicts){
 acknowledged=conflicts;
 $('publicationMatch').textContent=title(detail.fixture)+' · '+selection.size+' seleccionats';
 const players=detail.candidates.filter(p=>selection.has(p.id));
 $('publicationPlayers').innerHTML=players.map(p=>'<li>'+callupPlayerLine(p)+callupPlayerDetails(p)+'</li>').join('');
 $('publicationStaff').innerHTML=staffList(selectedStaff());
 $('publicationStaff').hidden=!$('publicationStaff').hasChildNodes();
 $('publicationOfficial').textContent=Array.isArray(detail.official_lineup)?officialDifferences(players):'';
 $('publicationOfficial').hidden=!$('publicationOfficial').textContent;
 $('publicationConflicts').hidden=!conflicts.length;
 $('publicationConflicts').textContent='Hi ha un solapament amb una altra convocatòria publicada · '+players.filter(p=>conflicts.includes(p.id)).map(p=>p.full_name).join(', ');
 $('publication').returnValue='cancel';
 $('publication').showModal();
}
$('publication').onclose=()=>{
 if($('publication').returnValue==='publish'&&detail?.can_publish===true)save(true);
};
async function rpc(name,args){
  const response=await db.rpc(name,args,{get:name==='read_club_callups'});
 if(response.error)throw response.error;
 return response.data;
}
async function loadDetail(fixtureId,teamId,version){
 const request=++detailRequest, club=$('clubPicker').value;
 if(!club||teams.get(teamId)?.club_id!==club)throw Error('Selecciona el club i un equip d’aquest club abans d’obrir la convocatòria.');
 const args={p_fixture:fixtureId,p_team:teamId};
 let response=await db.rpc('read_callup_workflow',args,{get:true});
 if(!response.error&&!response.data?.workflow_supported)response={error:{code:'PGRST202'}};
 if(response.error?.code==='PGRST202')response=await db.rpc('read_club_callup_detail',args,{get:true});
 if(response.error&&response.error.code!=='PGRST202')throw response.error;
 const incoming=response.data||await rpc('read_club_callups',args);
 if(version!==sessionVersion||request!==detailRequest||$('clubPicker').value!==club)return;
 if(incoming?.fixture?.club_id!==club||incoming.fixture.team_id!==teamId)
  throw Error('La convocatòria no correspon al club actiu i l’equip seleccionat.');
 if(incoming.can_publish===true&&!previewRole()){
  const dorsalResponse=await db.rpc('callup_dorsal_workspace',args,{get:true});
  if(version!==sessionVersion||request!==detailRequest||$('clubPicker').value!==club)return;
  if(!dorsalResponse.error&&dorsalResponse.data?.players&&dorsalResponse.data.editable){
   incoming.dorsals=dorsalResponse.data;
   for(const candidate of incoming.candidates){
    const value=incoming.dorsals.players[candidate.id];
    if(value)candidate.dorsal=value.dorsal;
   }
  }
 }
 detail=incoming;
 selection=new Set(((detail.amendment||detail.callup)?.players||[]).filter(p=>detail.candidates.some(c=>c.id===p.id)).map(p=>p.id));
 brand({...teams.get(teamId),...incoming.fixture});
 renderDetail();
}
async function save(publish){
 if(working||previewRole()||!detail?.can_edit||typeof detail.can_publish!=='boolean'||
  publish&&(publicationRoleBusy||!detail.can_publish))return;
 working=true;
 const version=sessionVersion, request=detailRequest;
 const f=detail.fixture;
 if(f.club_id!==$('clubPicker').value){working=false;return;}
 $('editor').inert=true;
 $('editor').setAttribute('aria-busy','true');
 $('workspaceStatus').textContent='Desant…';
 try{
  const staff=selectedStaff();
  const args={
   p_fixture:f.fixture_id,p_team:f.team_id,p_revision:(detail.amendment||detail.callup)?.revision||0,
   p_players:[...selection],p_acknowledged:publish?acknowledged:[]
  };
  const saved=publish&&detail.dorsals
   ?await rpc('publish_callup_dorsal_snapshot',{...args,p_staff:staff,p_dorsals:Object.fromEntries(
    detail.candidates.filter(p=>selection.has(p.id)).map(p=>[p.id,p.dorsal==null?null:String(p.dorsal)]))})
   :await rpc(staff?'save_club_callup_with_staff':'save_club_callup',{...args,p_publish:publish,
    ...(staff?{p_staff:staff}:{})});
  if(version!==sessionVersion||request!==detailRequest||detail?.fixture?.club_id!==f.club_id)return;
  if(saved.requires_confirmation){
   detail.overlaps=[...new Set([...detail.overlaps,...saved.overlaps])];
   $('workspaceStatus').textContent='Revisa el solapament abans de publicar.';
   review(saved.overlaps);
   return;
  }
  await loadDetail(f.fixture_id,f.team_id,version);
  if(version===sessionVersion)$('workspaceStatus').textContent=publish?'Convocatòria aprovada i publicada.':detail.can_publish?'Esborrany desat.':'Proposta desada.';
 }catch(error){
  if(version===sessionVersion)$('workspaceStatus').textContent=callupSaveError(error);
 }finally{
  working=false;
  if(version===sessionVersion&&$('editor')){
   $('editor').inert=false;
   $('editor').removeAttribute('aria-busy');
   updateSelection();
  }
 }
}

function renderTeamPicker(preferred){
 const club=$('clubPicker').value;
 const visible=[...teams.values()].filter(t=>club&&t.club_id===club).sort((a,b)=>
  categoryHierarchyRank(a.category)-categoryHierarchyRank(b.category)||
  a.team_name.localeCompare(b.team_name,'ca',{numeric:true,sensitivity:'base'}));
 $('teamPicker').replaceChildren(...(visible.length?[new Option('Tots els equips del club','')]:[]),...visible.map(t=>{
  return new Option([$('clubControl').hidden?t.club_name:'',formatTeamLabel({category:t.category,name:t.team_name}),t.season_name].filter(Boolean).join(' · '),t.id);
 }));
 const role=selectedRole();
 const teamStaffOnly=role?['coach','delegate'].includes(role):
  allowedRoles.length>0&&allowedRoles.every(value=>['coach','delegate'].includes(value));
 const single=visible.length===1&&access?.global_admin!==true&&teamStaffOnly;
 if(single)$('teamPicker').value=visible[0].id;
 else if(visible.some(t=>t.id===preferred))$('teamPicker').value=preferred;
 else if(preferred!==''&&visible.length===1)$('teamPicker').value=visible[0].id;
 $('teamControl').hidden=!visible.length||single;
 $('singleWorkspaceTeam').hidden=!single;
 $('singleWorkspaceTeam').textContent=single?visible[0].team_name:'';
 $('accessPanel').hidden=!!visible.length;
 $('overview').hidden=!visible.length||!!detail;
 renderWorkspaceCalendar();
 if(visible.length&&!detail)renderList();
 else showGuide();
}

function renderAccess(incoming){
 access=incoming&&excludedClubs.size?{...incoming,
  clubs:incoming.clubs?.filter(club=>!excludedClubs.has(club.id)),
  seasons:incoming.seasons?.filter(excludePilotClub),
  teams:incoming.teams?.filter(excludePilotClub)
 }:incoming;
 const savedRole=isIgualadaPilot?serverRole:sessionStorage.getItem(previewKey);
 $('previewRole').replaceChildren(new Option(isIgualadaPilot?'Selecció automàtica':'Permisos del compte',''),
  ...allowedRoles.map(role=>new Option(assignedRoles.get(role),role)));
 $('previewRole').value=allowedRoles.includes(savedRole)?savedRole:'';
 if(previewRole())weekly=false;
 configureSetup(previewRole()?null:access);
 const scoped=access?.teams.filter(team=>team.operational)||[];
 const clubNames=new Map(catalogueClubs.map(club=>[club.id,club.name]));
 teams=new Map(catalogueTeams.filter(team=>clubNames.has(team.club_id)).map(team=>
  [team.id,{...team,team_name:team.name,club_name:clubNames.get(team.club_id)}]));
 for(const team of scoped)teams.set(team.id,{...teams.get(team.id),...team,season_id:team.season_id??teams.get(team.id)?.season_id});
 for(const f of fixtures){
  if(!teams.has(f.team_id))teams.set(f.team_id,{...f,id:f.team_id});
 }
 const previous=$('teamPicker').options.length?$('teamPicker').value:params.get('equip');
 const clubs=[...new Map([...catalogueClubs.map(c=>[c.id,c]),...(access?.clubs||[]).map(c=>[c.id,c]),
  ...[...teams.values()].filter(t=>t.club_id).map(t=>[t.club_id,{id:t.club_id,name:t.club_name}])]).values()];
 const requested=access?.global_admin===true?$('clubPicker').value||params.get('club'):ordinaryClub;
 const club=clubs.find(c=>c.id===requested)||
  (access?.global_admin===true&&isIgualadaPilot&&clubs.find(c=>isIgualadaName(c.name)))||
  [...clubs].sort((a,b)=>a.name.localeCompare(b.name,'ca')||a.id.localeCompare(b.id))[0];
 $('clubPicker').replaceChildren(...clubs.map(c=>new Option(c.name,c.id)));
 if(club)$('clubPicker').value=club.id;
 if(access?.global_admin!==true)ordinaryClub=club?.id??null;
 $('clubControl').hidden=access?.global_admin!==true||clubs.length<2;
 $('callupLink').hidden=!teams.size;
 $('rolePanel').hidden=!showRoleSelection();
 $('previewStatus').hidden=!previewRole();
 $('accessSetup').hidden=$('clubSetup').hidden;
 $('accessMessage').textContent=access?.global_admin
  ?'Pots donar d’alta clubs des de la configuració de la plataforma.'
  :!$('clubSetup').hidden?'Pots importar dades dins del teu àmbit.'
  :'El teu compte encara no té cap equip amb accés operatiu. Demana a l’administració del club que comprovi la teva afiliació i el rol assignat.';
 renderTeamPicker(previous);
 updateWorkspaceContext();
}

function updateWorkspaceContext(){
 refreshScopedRoles();
 coordinationContext();
 const club=$('clubPicker').value;
 const team=teams.get($('teamPicker').value)||[...teams.values()].find(t=>t.club_id===club);
 const clubName=$('clubPicker').selectedOptions[0]?.textContent;
 for(const link of $('navLinks').querySelectorAll('a[href]')){
  const url=new URL(link.href,location.href);
  if(!['dashboard.html','partit.html','historial.html'].some(page=>url.pathname.endsWith('/'+page)))continue;
  if(club)url.searchParams.set('club',club);else url.searchParams.delete('club');
  link.setAttribute('href','.'+url.pathname.slice(url.pathname.lastIndexOf('/'))+url.search+url.hash);
 }
 if(!detail)brand(team||(clubName?{club_id:club,club_name:clubName}:null));
 $('tasksLink').hidden=callupPage||$('overview').hidden;
 if(!isIgualadaPilot)return;
 const igualadaSelected=Boolean(clubName&&isIgualadaName(clubName));
 showPilotInventory(igualadaSelected&&access?.global_admin===true&&!callupPage,clubName);
 showPilotCalendar(igualadaSelected&&callupPage&&!detail);
 $('callupLink').hidden=false;
}

function currentRoleScope(){
 // The choice is club-wide for this Auth session. Operations still check the
 // selected role against the concrete team and season on the server.
 return {p_club:$('clubPicker').value,p_team:null};
}

function refreshScopedRoles(){
 if(!isIgualadaPilot)return;
 const scope=currentRoleScope(),key=JSON.stringify([sessionVersion,scope]);
 if(!scope.p_club||roleScopeKey===key)return;
 roleScopeKey=key;
 roleClub=null;
 $('rolePanel').hidden=true;
 void (async()=>{
  const [{data,error},active]=await Promise.all([
   db.rpc('workspace_scoped_roles',scope),db.rpc('read_active_callup_role',{p_club:scope.p_club})
  ]);
  if(roleScopeKey!==key||key!==JSON.stringify([sessionVersion,currentRoleScope()]))return;
  const permitted=Array.isArray(data)&&!error?data.filter(role=>assignedRoles.has(role)):[];
  const current=active.error?null:active.data;
  roleClub=active.error||error?null:scope.p_club;
  if(current===serverRole&&JSON.stringify(permitted)===JSON.stringify(allowedRoles)){
   coordinationContext();
   $('rolePanel').hidden=!showRoleSelection();
   return;
  }
  serverRole=current;
  allowedRoles=permitted;
  renderAccess(access);
  if(detail)renderDetail();
 })().catch(()=>{});
}

$('clubPicker').onchange=()=>{
 if(access?.global_admin!==true){renderAccess(access);return;}
 const url=new URL(location.href);
 detailRequest++;weekRequest++;
 detail=null;
 $('detail').hidden=true;
 $('detail').replaceChildren();
 renderTeamPicker();
 updateWorkspaceContext();
 url.searchParams.delete('partit');
 url.searchParams.set('club',$('clubPicker').value);
 if($('teamPicker').value)url.searchParams.set('equip',$('teamPicker').value);
 else url.searchParams.delete('equip');
 history.replaceState(null,'',url);
 if(!params.has('partit'))return;
 location.href=url;
};
$('previewRole').onchange=async()=>{
 const selected=selectedRole(), version=sessionVersion;
 if(isIgualadaPilot||selected){
  const scope=currentRoleScope();
  publicationRoleBusy=true;
  clearRosters();
  $('previewRole').disabled=true;
  if($('publication').open)$('publication').close('cancel');
  let result;
  try{
   result=isIgualadaPilot
    ?await db.rpc('set_callup_publication_role',{...scope,p_role:selected||null})
    :await db.rpc('workspace_roles',{p_selected:selected});
  }catch(error){result={error};}
  finally{
   publicationRoleBusy=false;
   $('previewRole').disabled=false;
  }
  if(version!==sessionVersion||$('previewRole').value!==selected||JSON.stringify(scope)!==JSON.stringify(currentRoleScope()))return;
  if(result.error){renderAccess(access);$('workspaceStatus').textContent=result.error.message;return;}
 }
 if(isIgualadaPilot)serverRole=selected||null;
 else if(selected)sessionStorage.setItem(previewKey,selected);
 else sessionStorage.removeItem(previewKey);
 if(previewRole()&&weekly)changeWeek(false);
 if($('publication').open)$('publication').close('cancel');
 renderAccess(access);
 if(isIgualadaPilot){
  try{
   const [list,setup]=await Promise.all([callupPage?rpc('read_club_callups',{}):fixtures,rpc('club_setup_access',{})]);
   if(version!==sessionVersion||selectedRole()!==selected)return;
   fixtures=list.filter(excludePilotClub);
   renderAccess(setup);
  }catch(error){
   if(version===sessionVersion)$('workspaceStatus').textContent=error.message;
  }
 }
 const openFixture=detail?.fixture?.fixture_id||(callupPage?params.get('partit'):null);
 const openTeam=detail?.fixture?.team_id||(callupPage?params.get('equip'):null);
 if(isIgualadaPilot&&openFixture&&openTeam){
  try{await loadDetail(openFixture,openTeam,version);}
  catch(error){
   if(version===sessionVersion){
    detail=null;
    $('detail').hidden=true;
    $('detail').replaceChildren();
    $('workspaceStatus').textContent=error.message;
   }
  }
  return;
 }
 if(detail){
  selection=new Set(((detail.amendment||detail.callup)?.players||[]).filter(p=>detail.candidates.some(c=>c.id===p.id)).map(p=>p.id));
  renderDetail();
 }
};

$('setupNav').onclick=$('accessSetup').onclick=event=>{
 event.preventDefault();
 $('clubSetup').open=true;
 $('clubSetup').scrollIntoView();
};
document.addEventListener('club-setup-updated',async event=>{
 renderAccess(event.detail);
 if(detail){
  try{await loadDetail(detail.fixture.fixture_id,detail.fixture.team_id,sessionVersion);}
  catch{$('workspaceStatus').textContent='Plantilla importada. Torna a obrir la convocatòria per actualitzar-la.';}
 }
});

document.addEventListener('club-auth-changed',async event=>{
 const version=++sessionVersion;
 ordinaryClub=null;
 serverRole=null;
 roleClub=null;selectedRosterSeason=null;calendarReliabilityCache.clear();clearRosters();
 disposeCoordination?.();disposeCoordination=null;coordinationKey='';coordinationRoot.hidden=true;
 weekRequest++;
 const user=event.detail;
 detail=null;
 $('pageTitle').textContent=overviewTitle;
 $('previewRole').value='';
 $('rolePanel').hidden=true;
 allowedRoles=[];matchCatalogue=null;calendarRows=[];catalogueTeams=[];catalogueClubs=[];renderWorkspaceCalendar();
 $('callupLink').hidden=true;
 $('clubControl').hidden=true;
 fixtures=[];
 $('tasksLink').hidden=true;
 if(isIgualadaPilot){
  showPilotInventory(false);
  showPilotCalendar(false);
 }
 teams.clear();
 $('clubPicker').replaceChildren();
 $('teamPicker').replaceChildren();
 access=null;
 configureSetup(null);
 if($('publication').open)$('publication').close('cancel');
 $('teamControl').hidden=true;
 $('singleWorkspaceTeam').hidden=true;
 $('singleWorkspaceTeam').textContent='';
 $('workspace').hidden=!user;
 $('detail').hidden=true;
 $('detail').replaceChildren();
 $('overview').hidden=true;
 $('accessPanel').hidden=true;
 $('fixtures').replaceChildren();
 showTeamRoster('');
 $('tasks').replaceChildren();
 brand(null);
 if(!user)return;
 $('workspaceStatus').textContent='Carregant els equips i partits…';
 try{
  const [list,setup,roles,visibleClubs,visibleTeams]=await Promise.all([
   rpc('read_club_callups',{}),
   db.rpc('club_setup_access',{}),
   db.rpc('workspace_roles',{}),
   db.from('clubs').select('id,name').order('name'),
   db.from('teams').select('id,club_id,season_id,name,category').order('name')
  ]);
  if(version!==sessionVersion)return;
  fixtures=list.filter(excludePilotClub);
  if(setup.error&&setup.error.code!=='PGRST202')throw setup.error;
  let accessData=setup.data;
  if(setup.error?.code==='PGRST202'){
   const platform=await db.rpc('is_platform_superadmin',{});
   if(version!==sessionVersion)return;
   accessData={global_admin:platform.data===true,teams:[]};
  }
  allowedRoles=(roles.error?[]:roles.data||[]).filter(role=>assignedRoles.has(role));
  catalogueClubs=(visibleClubs.data||[]).filter(club=>!excludedClubs.has(club.id));
  catalogueTeams=(visibleTeams.data||[]).filter(excludePilotClub);
  renderAccess(accessData);
  if(!callupPage)loadMatchCatalogue(db).then(catalogue=>{
   if(version!==sessionVersion)return;
   matchCatalogue=catalogue;calendarRows=navigationRows(catalogue);renderWorkspaceCalendar();
  }).catch(()=>{});

  if(params.has('partit')&&params.has('equip')&&!excludedMatches.has(params.get('partit')))
   await loadDetail(params.get('partit'),params.get('equip'),version);
  if(version===sessionVersion)updateWorkspaceContext();
  if(version===sessionVersion)$('workspaceStatus').textContent=setup.error&&access?.global_admin
   ?'La importació CSV s’activarà quan s’apliqui l’actualització de la base de dades.':'';
 }catch(error){
  if(version===sessionVersion)$('workspaceStatus').textContent='No s’han pogut carregar les convocatòries. '+(error.message||'');
 }
});
