import {applyWorkspaceSkin} from './workspace-skin.js';
import {catalogueCard,handleMatchCardScope,handleMatchCards,matchCards,newMatchCardState} from './match-cards.js';
import {excludedMatches} from './pilot-visibility.js';
import {db} from './app-client.js';
import {readModeAccess} from './match-mode-access.js';
import {loadMatchCatalogue} from './match-catalogue.js';
import {navigationRows,navigationTeams,filteredRows,matchHref,officialReportHref} from './match-navigation.js?v=20261114';
const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data,rows=[],modeAccess=null,modeRequest=0;const ids=['season','competition','team','fixture'];
const set=(id,list)=>{$(id).innerHTML='<option value="">Selecciona…</option>'+list.map(([v,t])=>`<option value="${esc(v)}">${esc(t)}</option>`).join('');$(id).disabled=!list.length;};
const choice=()=>({season:$('season').value,competition:$('competition').value,team:$('team').value});
const calendarState=newMatchCardState();
const requestedClub=new URLSearchParams(location.search).get('club');
const label=r=>`${r.federation_start_at?new Date(r.federation_start_at).toLocaleString('ca-ES',{timeZone:'Europe/Madrid'}):'Data pendent'} · ${r.home_team} – ${r.away_team} · ${r.external_match_id?'Acta '+r.external_match_id+' · ':''}${r.operational?'Context operatiu disponible':'Només calendari federatiu'}`;
function teamFixtures(){
 const list=filteredRows(rows,choice());
 const played=list.filter(r=>r.home_score!=null&&r.away_score!=null);
 const recent=played.filter(r=>r.federation_start_at).reverse();
 return [...recent,...played.filter(r=>!r.federation_start_at),...list.filter(r=>r.home_score==null||r.away_score==null)];
}
function drawCalendar() {
 const selected=choice();
 const list=rows.filter(row=>(!selected.season||row.season===selected.season)&&
  (!selected.competition||row.competition===selected.competition)&&(!selected.team||row.teams.includes(selected.team)));
 const cards=list.map(fixture=>catalogueCard({fixture,competition:data?.competitions.find(c=>c.id===fixture.competition),
  homeTeam:fixture.homeTeam,awayTeam:fixture.awayTeam},data?.entries||[],'./partit-consulta.html?'+new URLSearchParams({club:data.competitions.find(c=>c.id===fixture.competition)?.club_id||'',catalogue:fixture.id})));
 $('calendar').innerHTML=matchCards(cards,{id:'selector',scope:true,state:calendarState});
}
function draw(){const list=teamFixtures(),row=list.find(r=>r.id===$('fixture').value),mode=$('navigationMode'),video=mode.querySelector('[value=video]');
 mode.disabled=!modeAccess?.read;
 mode.querySelector('[value=base]').disabled=!modeAccess?.base;
 mode.querySelector('[value=advanced]').disabled=!modeAccess?.advanced;
 video.disabled=!modeAccess?.advanced||!modeAccess?.operational_read;
 if(mode.selectedOptions[0]?.disabled)mode.value='';
 const href=row&&matchHref(row,mode.value,modeAccess),reportHref=officialReportHref(row),report=$('officialReport');
 report.hidden=!reportHref;
 if(reportHref)report.href=reportHref;else report.removeAttribute('href');
 drawCalendar();$('openMatch').setAttribute('aria-disabled',String(!href));if(href)$('openMatch').href=href;else $('openMatch').removeAttribute('href');$('selectionStatus').textContent=row?(modeAccess?.read&&!mode.value?'Selecciona explícitament el mode autoritzat.':href?(row.operational?'S’obrirà exactament el context autoritzat seleccionat.':'Obre la consulta del mode seleccionat. L’activació, si està autoritzada, és una acció separada.'):'Només calendari federatiu. Aquest mode no té context operatiu disponible; aquesta pantalla no activa partits ni concedeix permisos.'):'Cap partit seleccionat.';}
async function checkMode(){
 const request=++modeRequest,id=$('fixture').value;modeAccess=null;draw();
 if(!id)return;
 try{const access=await readModeAccess(db,{catalogue:id});if(request===modeRequest){modeAccess=access;draw();}}
 catch(error){if(request===modeRequest)$('selectionStatus').textContent=error.message;}
}
function paintSelectionClub(){
 const season=data.seasons.find(s=>s.id===$('season').value);
 const club=data.clubs.find(c=>c.id===(season?.club_id||requestedClub))||(data.clubs.length===1?data.clubs[0]:null);
 applyWorkspaceSkin(club?.name||'',{club_id:club?.id});
}
function changed(index){paintSelectionClub();calendarState.limit=newMatchCardState().limit;$('navigationMode').value='';for(const id of ids.slice(index+1))set(id,[]);const s=choice();if(index===0)set('competition',data.competitions.filter(c=>c.season_id===s.season).map(c=>[c.id,`${c.federation} · ${c.name||c.category||c.external_competition_id}`]));if(index===1)set('team',navigationTeams(data,s).map(t=>[t.id,t.name]));if(index===2)set('fixture',teamFixtures().map(r=>[r.id,label(r)]));void checkMode();}
$('reportSearch').onsubmit=event=>{
 event.preventDefault();
 const code=$('reportCode').value.trim();
 const candidates=[];
 for(const row of rows){
  if(String(row.external_match_id)!==code)continue;
  const teams=navigationTeams(data,row).filter(team=>row.teams.includes(team.id));
  if(teams.length)candidates.push({row,team:teams.find(team=>team.id===$('team').value)||teams[0]});
 }
 if(candidates.length!==1){
  $('selectionStatus').textContent=candidates.length?'Aquest codi correspon a més d’un partit accessible. Selecciona la competició i l’equip.':'Cap partit accessible amb aquest número d’acta.';
  return;
 }
 const [{row,team}]=candidates;
 selectFixture(row,team);
};
function selectFixture(row,team) {
 for(const [index,value] of [row.season,row.competition,team.id,row.id].entries()){
  $(ids[index]).value=value;
  changed(index);
 }
 $('navigationMode').focus();
}
$('calendar').addEventListener('change',event=>handleMatchCardScope(event.target,'selector',calendarState,drawCalendar));
$('calendar').addEventListener('click',event=>{
 if(handleMatchCards(event.target,'selector',calendarState)){drawCalendar();return;}
 const button=event.target.closest('[data-choose-fixture]');
 const row=rows.find(item=>item.id===button?.dataset.chooseFixture);
 if(!row)return;
 const teams=navigationTeams(data,row).filter(t=>row.teams.includes(t.id));
 const team=teams.find(t=>t.id===$('team').value)||teams[0];
 if(team)selectFixture(row,team);
});
ids.forEach((id,i)=>$(id).onchange=()=>changed(i));$('navigationMode').onchange=draw;ids.forEach(id=>set(id,[]));
(async()=>{const auth=await db.auth.getUser();if(auth.error&&auth.error.name!=='AuthSessionMissingError')throw auth.error;if(!auth.data.user){$('selectionStatus').textContent='Inicia sessió al Dashboard per consultar el catàleg del club.';return;}void showTemporaryMatches().catch(()=>{});data=await loadMatchCatalogue(db,{operational:true});
if(requestedClub){
 data.seasons=data.seasons.filter(season=>season.club_id===requestedClub);
 data.competitions=data.competitions.filter(competition=>competition.club_id===requestedClub);
}
paintSelectionClub();
rows=navigationRows(data);set('season',data.seasons.map(s=>[s.id,s.label]));draw();if(!data.seasons.length){$('selectionStatus').textContent='La sessió és activa. El catàleg no retorna cap temporada accessible per a aquest compte.';$('calendar').textContent='Cap temporada accessible.';return;}$('reportCode').disabled=false;$('findReport').disabled=false;
const requested=rows.find(row=>row.id===new URLSearchParams(location.search).get('fixture'));
const team=requested&&navigationTeams(data,requested).find(t=>requested.teams.includes(t.id));
if(team)selectFixture(requested,team);
})().catch(e=>$('selectionStatus').textContent='No s’ha carregat el selector: '+e.message);


async function showTemporaryMatches(){
 const result=await db.rpc('match_temporary_list',{p_match:null});
 if(result.error||!Array.isArray(result.data))return;
 const grants=result.data.filter(grant=>!excludedMatches.has(grant.match_id));
 if(!grants.length)return;
 const section=document.createElement('section');
 section.className='panel';section.id='temporaryMatches';
 const title=document.createElement('h2');
 title.textContent='Partits amb accés temporal';section.append(title);
 for(const grant of grants){
  const row=document.createElement('p');
  row.textContent=grant.match_title+' · '+grant.status+' · caduca '+new Date(grant.expires_at).toLocaleString('ca-ES',{timeZone:'Europe/Madrid'});
  if(grant.status==='active'){
   const link=document.createElement('a');
   link.href='./avancat.html?match='+encodeURIComponent(grant.match_id)+'&view=stats';
   link.textContent=' Obre el Mode Avançat';row.append(link);
  }
  section.append(row);
 }
 document.querySelector('main').prepend(section);
}
