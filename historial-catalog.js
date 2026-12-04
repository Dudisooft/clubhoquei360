/* One catalogue and stable filter state for every data-centre tab. Read-only. */
let catalog=new ClubCatalog(),privateMatches=null,privateSources=null;
const cardStates=new Map();
let catalogueRequest=0,catalogueLoading=false;
const selection=()=>({season:$('season').value||'all',category:$('category').value||'all',team:$('team').value||'all',match:$('match').value||'all'});
const seasonLabel=id=>catalog.seasons.find(s=>s.id===id)?.label||'Sense temporada';
const show=v=>v===null||v===undefined||v===''?'—':esc(v);
const staffRoles=new Map([
 ['E1','Entrenador principal'],['E2','Segon entrenador'],['D','Delegat'],['DELEGADO','Delegat'],
 ['ENTRENADOR NACIONAL','Entrenador nacional'],['A','Auxiliar'],['M','Metge'],['F','Fisioterapeuta']
]);
const roleLabel=r=>staffRoles.get(String(r??'').trim().toUpperCase())||r||'Funció no publicada';
const emptyStats='<p class="notice">Sense estadístiques registrades</p>';
const section=(title,body)=>'<section><h2>'+esc(title)+'</h2>'+body+'</section>';
const dataTable=(headers,rows)=>'<div class="tablewrap"><table><thead><tr>'+headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const teamLink=t=>profileLink(t.name,{club:selectedAdminClub,team:t.id},catalog.entries.find(e=>e.club_team_id===t.id)?.raw_data?.crest_url);
const personLink=(name,person)=>profileLink(name,{club:selectedAdminClub,person});
const ownTeamLink=id=>{const t=catalog.teams.find(t=>t.id===id);return t?teamLink(t):'—'};
const fixtureLink=f=>'<a class="profile-link" href="./partit-consulta.html?'+esc(new URLSearchParams({club:selectedAdminClub,catalogue:f.id}))+'">'+esc(f.home_team+' – '+f.away_team)+'</a>';
const rosterEvidence=r=>r.raw_data?.verification==='official_match_participant'?'Acta oficial':r.raw_data?.verification==='official_roster'?'Plantilla federativa':'Registre federatiu';
function affiliationEvidence(r){
 const observed=r.raw_data?.observed_match_id;
 if(!observed)return esc(rosterEvidence(r));
 const team=catalog.entryTeam(r.entry_id);
 const competition=catalog.entryCompetition(r.entry_id);
 if(!team||!competition)return esc(rosterEvidence(r));
 const groups=new Set(catalog.groups.filter(g=>g.competition_id===competition.id).map(g=>g.id));
 const fixtures=catalog.fixtures.filter(f=>f.external_match_id===String(observed)&&groups.has(f.group_id)&&catalog.fixtureTeams(f).includes(team.id));
 return fixtures.length===1?fixtureLink(fixtures[0]):esc(rosterEvidence(r));
}
function teamStaff(team){
 const people=catalog.persons({team:team.id},'staff');
 function rowsFor(observed){
  return people.flatMap(p=>p.rows.filter(r=>(r.raw_data?.verification==='official_match_participant')===observed).map(r=>[
   personLink(p.name,p.key),esc(roleLabel(r.raw_data?.staff_role||r.raw_data?.observed_role))+
    (r.raw_data?.observed_role&&!r.raw_data?.staff_role?' <span class="small muted">(observada en acta)</span>':''),
   esc(catalog.entryCompetition(r.entry_id)?.name||'—'),affiliationEvidence(r)
  ]));
 }
 const registered=rowsFor(false),observed=rowsFor(true);
 const headings=['Nom','Funció federativa','Competició','Font'];
 return section('Responsables esportius',
  '<p class="muted">Registres federatius de l’equip. Les afiliacions d’accés al club es gestionen per separat.</p>'+
  '<h3>Staff de plantilla</h3>'+(registered.length?dataTable(headings,registered):'<p class="muted">No hi ha registres de staff de plantilla disponibles.</p>')+
  (observed.length?'<details><summary>Staff observat en actes oficials</summary>'+dataTable(headings,observed)+'</details>':''));
}
function visiblePeople(role='player'){return searchVisibleSportsRows(catalog.persons(selection(),role),$('filter').value,p=>[p.name])}
async function loadClubCatalog(){
 const club=selectedAdminClub, request=++catalogueRequest;
 if(!club){catalog=new ClubCatalog();return false;}
 if(privateMatches===null){privateMatches=matches.map(m=>({...m}));privateSources=sources.map(s=>({...s}))}
 const loaded=await ClubCatalog.load(db,club);
 if(request!==catalogueRequest||club!==selectedAdminClub)return false;
 catalog=loaded;clubTeams=catalog.teams;clubEntries=catalog.entries;clubRoster=catalog.roster;clubPeople=catalog.people;
 const officialIds=new Set(catalog.fixtures.map(f=>f.id));
 const sourceByMatch=new Map(privateSources.map(source=>[source.match_id,source]));
 const clubMatches=privateMatches.filter(match=>{
  const owner=matchOwners.get(match.id);
  if(owner)return owner.club_id===club;
  const source=sourceByMatch.get(match.id);
  return source?officialIds.has(source.official_data?.calendar_match_id):clubList.length===1;
 });
 const matchIds=new Set(clubMatches.map(match=>match.id));
 sources=privateSources.filter(source=>matchIds.has(source.match_id));
 matches=catalog.combine(clubMatches,sources);
 for(const m of matches)if(m._officialOnly&&!sources.some(s=>s.match_id===m.id)){const f=m._federationFixture;sources.push({match_id:m.id,home_name:f.home_team,away_name:f.away_team,official_data:{...f.raw_data,home_score:f.home_score,away_score:f.away_score}})}
 return true;
}
function populate(){
 const previous=selection();const fill=(id,options,allLabel)=>{const el=$(id);el.innerHTML='<option value="all">'+allLabel+'</option>'+options.map(o=>'<option value="'+esc(o.value)+'">'+esc(o.label)+'</option>').join('');el.value=options.some(o=>o.value===previous[id])?previous[id]:'all'};
 fill('season',catalog.seasons.map(s=>({value:s.id,label:s.label})),'Totes');
 fill('category',catalog.categories($('season').value).map(c=>({value:c,label:c})),'Totes');
 fill('team',catalog.teamsFor({season:$('season').value,category:$('category').value}).map(t=>({value:t.id,label:t.category+' · '+t.name})),'Tots');
 const eligible=matches.filter(m=>catalog.accepts(m,{...selection(),match:'all'}));fill('match',eligible.map(m=>({value:m.id,label:(m.starts_at?new Date(m.starts_at).toLocaleDateString('ca-ES')+' · ':'')+matchTitle(m)})),'Tots els partits');
 const picker=$('clubPicker');
 $('historyClubControl').hidden=!isPlatformAdmin||clubList.length<2;
 picker.replaceChildren(...(isPlatformAdmin?clubList:[]).map(c=>new Option(c.name,c.id)));
 picker.value=selectedAdminClub||'';
}
function syncFilterMode(){populate();$('match').closest('label').classList.toggle('hidden',tab==='club'||tab==='admin');$('category').title='Categories del catàleg oficial del club'}
function teamVerification(team){
 if(team.verification_status==='verified')return 'Verificat';
 if(team.verification_status!=='pending')return 'Sense verificació registrada';
 return 'Pendent de verificació federativa directa';
}
function catalogueTeams(){const rows=searchVisibleSportsRows(catalog.teamsFor(selection()),$('filter').value,t=>[t.name,t.category]);return dataTable(['Categoria','Equip','Temporada','Plantilla','Staff','Verificació'],rows.map(t=>[btn(t.category,'clubcategory',t.category),teamLink(t),esc(seasonLabel(t.season_id)),catalog.persons({team:t.id},'player').length,catalog.persons({team:t.id},'staff').length,teamVerification(t)]))}
function personTable(people){return dataTable(['Nom','Equips','Dorsals','Identitat'],people.map(p=>[personLink(p.name,p.key),[...new Set(p.rows.map(r=>catalog.entryTeam(r.entry_id)?.id))].map(ownTeamLink).join('<br>'),[...new Set(p.rows.map(r=>r.shirt_number).filter(Boolean))].map(esc).join(' / ')||'—',p.rows[0].player_id?'Identificador federatiu verificat':p.rows[0].external_person_id?'Codi federatiu':'Identitat per conciliar']))}
function officialStats(person){const ids=new Set(person.rows.map(r=>r.player_id).filter(Boolean));const rows=catalog.stats.filter(s=>ids.has(s.player_id));return rows.length?dataTable(['Competició','PJ','Gols publicats','Assist.','Grogues','Blaves','Vermelles'],rows.map(s=>[esc(catalog.competitions.find(c=>c.id===s.competition_id)?.name),show(s.games),show(s.goals),show(s.assists),show(s.yellow_cards),show(s.blue_cards),show(s.red_cards)])):emptyStats}
function renderPerson(key){const rows=catalog.roster.filter(r=>catalog.personKey(r)===key);if(!rows.length)return section('Fitxa no disponible','<p>No està autoritzada en el club seleccionat.</p>');const person={key,name:rows[0].display_name,role:rows[0].role,rows};
 const linkedTeams=[...new Set(rows.map(r=>catalog.entryTeam(r.entry_id)).filter(Boolean))];
 const affiliationsModel=rows.flatMap(row=>{
  const team=catalog.entryTeam(row.entry_id),competition=catalog.entryCompetition(row.entry_id);
  return team?[{teamId:team.id,teamName:team.name,category:team.category,competitionId:competition?.id,
   competitionName:competition?.name,season:seasonLabel(team.season_id)}]:[];
 });
 const shirtNumbers=[...new Set(rows.map(row=>row.shirt_number).filter(value=>/^\d+$/.test(value??'')))];
 const appearances=person.role==='player'?catalog.playerAppearances(rows):[];
 const goalkeeper=appearances.some(row=>row.is_goalkeeper===true)||rows.some(row=>row.raw_data?.position==='goalkeeper');
 const profile=person.role==='player'?renderPlayerProfileView({
  club:sportClub(),
  player:{fullName:person.name,dorsal:shirtNumbers.length===1?Number(shirtNumbers[0]):null,
   isGoalkeeper:goalkeeper,positionLabel:goalkeeper?'Porteria':null},
  affiliations:affiliationsModel,
  competitions:[...new Set(rows.map(row=>catalog.entryCompetition(row.entry_id)).filter(Boolean))],
  fixtures:appearances.flatMap(row=>{
   const fixture=catalog.fixtures.find(match=>match.id===row.match_id);
   if(!fixture)return [];
   const model=sportFixture(fixture);
   const teamId=row.side==='home'?model.homeTeamId:row.side==='away'?model.awayTeamId:null;
   return [{...model,unequivocal:true,teamId,teamName:catalog.teams.find(team=>team.id===teamId)?.name,
    playerStats:{goals:row.reported_goals,assists:row.reported_assists}}];
  })
 }):renderStaffProfileView({club:sportClub(),staff:{name:person.name},evidenceOnly:true,
  assignedTeams:linkedTeams.map(team=>({teamId:team.id,teamName:team.name,category:team.category,
   season:seasonLabel(team.season_id),activeRoles:[],historicalRoles:[]})),
  summary:{teamsCount:linkedTeams.length}});
 const affiliations=dataTable(['Categoria','Equip','Competició','Temporada','Funció','Dorsal','Font'],rows.map(r=>{const e=catalog.entries.find(e=>e.id===r.entry_id),t=catalog.entryTeam(r.entry_id),c=catalog.competitions.find(c=>c.id===e?.competition_id);return[btn(t?.category||'—','clubcategory',t?.category||''),ownTeamLink(t?.id),esc(c?.name),esc(seasonLabel(t?.season_id)),r.role==='player'?show(r.raw_data?.position):esc(roleLabel(r.raw_data?.staff_role||r.raw_data?.observed_role)),show(r.shirt_number),affiliationEvidence(r)]}));
 let out=profile+section('Procedència de les afiliacions',affiliations);
 if(person.role==='player'){out+=section('Estadístiques oficials publicades',officialStats(person));const games=catalog.playerAppearances(rows);out+=section('Presències en actes oficials',dataTable(['Partit','Dorsal','Porter/a','Titular','Gols publicats','Assist.'],games.map(l=>{const m=matches.find(m=>m._federationFixture?.id===l.match_id);return[m?btn(matchTitle(m),'match',m.id):'—',show(l.shirt_number),l.is_goalkeeper===null?'—':l.is_goalkeeper?'Sí':'No',l.raw_data?.starter===null?'—':l.raw_data?.starter?'Sí':'No',show(l.reported_goals),show(l.reported_assists)]})));out+=section('Estadístiques internes autoritzades',internalPersonStats(person))}
 else{const presences=catalog.staffAppearances(rows);out+=section('Presències oficials publicades',dataTable(['Partit','Funció','Grogues','Blaves','Vermelles','Identitat'],presences.map(s=>{const m=matches.find(m=>m._federationFixture?.id===s.match_id);return[m?btn(matchTitle(m),'match',m.id):'—',esc(roleLabel(s.role)),show(s.yellow_cards),show(s.blue_cards),show(s.red_cards),'Codi verificat']})))+'<p class="notice">Fitxa de consulta oficial. Sense notes tècniques ni entrada d’estadístiques per als delegats.</p>'}return out}
function standingsFor(teamId){const allowed=new Set(catalog.teamsFor(selection()).map(t=>t.id));const entries=catalog.entries.filter(e=>allowed.has(e.club_team_id)&&(!teamId||e.club_team_id===teamId));const rows=entries.flatMap(e=>(e.raw_data?.standings||[]).flatMap(g=>(g.rows||[]).filter(r=>r.team_name===e.display_name).map(r=>({e,r}))));return rows.length?dataTable(['Equip','Competició','Pos.','PJ','V','E','D','GF','GC','DG','Punts'],rows.map(({e,r})=>[ownTeamLink(e.club_team_id),esc(catalog.competitions.find(c=>c.id===e.competition_id)?.name),...['rank','played','won','drawn','lost','goals_for','goals_against','goal_difference','points'].map(k=>show(r[k]))])):'<p>Classificació no publicada o pendent d’actualització.</p>'}
function renderOfficialMatch(m){const f=m._federationFixture;if(!f)return '';const preparation='<p><a href="./partit-consulta.html?'+esc(new URLSearchParams({club:selectedAdminClub,catalogue:f.id}))+'">Obre la fitxa i els modes de preparació</a></p>';const data=f.raw_data?.report_data||{},lineups=catalog.lineups.filter(l=>l.match_id===f.id),staff=catalog.staffPresences.filter(s=>s.match_id===f.id);const safeUrl=f.raw_data?.source_url;const link=safeUrl&&/^https:\/\/(www\.)?(hoqueipatins\.fecapa\.cat|hockeypatines\.fep\.es)\//.test(safeUrl)?'<a href="'+esc(safeUrl)+'" target="_blank" rel="noopener">Portal federatiu oficial · codi de fitxa '+esc(f.external_match_id||'quan es publiqui')+'</a>':'';
 return section('Dades oficials · '+matchTitle(m),'<p>'+esc(f.round_label)+' · '+esc(m.starts_at?new Date(m.starts_at).toLocaleString('ca-ES'):'Data/hora pendent')+' · '+show(f.venue)+'</p><p>Resultat federatiu: <strong>'+show(f.home_score)+' – '+show(f.away_score)+'</strong> · Codi: '+show(f.external_match_id)+'</p><p>Faltes oficials: '+show(data.home_fouls)+' – '+show(data.away_fouls)+' · '+show(data.official_status)+'</p><p class="small muted">Actualitzat: '+esc(f.fetched_at)+' · '+esc(f.raw_data?.report_status==='metadata_only'?'Només metadades':f.raw_data?.report_status||'Acta pendent')+'</p>'+preparation+link+(f.raw_data?.provenance==='preexisting_official_match_metadata'?'<p class="notice">Metadades recuperades d’una còpia federativa anterior. L’acta nominal no s’ha incorporat a aquest club.</p>':'')+(data.score_discrepancy?'<p class="notice">Discrepància de font: l’acta publica '+show(data.reported_home_score)+' – '+show(data.reported_away_score)+'. Es conserva separat del resultat del calendari.</p>':''))+section('Convocatòries oficials',dataTable(['Equip','Dorsal','Jugador/a','Posició','Titular','Gols','Assist.','G/B/V'],lineups.map(l=>{const own=catalog.people.find(p=>p.id===l.player_id),r=catalog.roster.find(r=>r.player_id===own?.id);return[esc(l.side==='home'?f.home_team:f.away_team),show(l.shirt_number),r?personLink(own.display_name,catalog.personKey(r)):esc(l.display_name),l.is_goalkeeper===null?'—':l.is_goalkeeper?'Porter/a':'Pista',l.raw_data?.starter===true?'Sí':l.raw_data?.starter===false?'No':'—',show(l.reported_goals),show(l.reported_assists),[l.raw_data?.yellow,l.raw_data?.blue,l.raw_data?.red].map(show).join(' / ')]})))+section('Staff present a l’acta',dataTable(['Equip','Nom','Funció','G/B/V'],staff.map(s=>[esc(s.side==='home'?f.home_team:f.away_team),btn(s.display_name,'reportstaff',s.id),esc(roleLabel(s.role)),[s.yellow_cards,s.blue_cards,s.red_cards].map(show).join(' / ')])))+section('Incidències oficials',data.event_timeline_status==='not_published'?'<p>La federació no publica la cronologia en aquesta fitxa. No s’infereixen minuts de gols o targetes.</p>':dataTable(['Període','Temps publicat','Tipus','Jugador/a','Resultat de l’acció'],(data.incidents||[]).map(e=>[show(e.period_label),show(e.clock_label),esc(e.label||e.event_type),show(e.player_name),show(e.outcome||e.score_label)]))+'<p class="small muted">Temps exactes de la font; no es converteixen en minuts transcorreguts.</p>')}
function teamOperationalHistory(team){
 const own=matches.filter(m=>m._clubTeamIds?.includes(team.id)&&m._catalogSeason===team.season_id&&!m._officialOnly);
 return own.length?section('Historial operatiu de l’equip',renderMatches(own,'team:'+team.id)):'';
}
function sportFixture(f,teamId){
 const own=side=>catalog.entryTeam(catalog.links.find(l=>l.match_id===f.id&&l.side===side)?.entry_id)?.id;
 const competition=catalog.competitions.find(c=>c.id===catalog.groups.find(g=>g.id===f.group_id)?.competition_id);
 const observed=Number.isFinite(f.home_score)&&Number.isFinite(f.away_score);
 return {id:f.id,round:f.round_label,roundId:f.round_label,homeTeam:f.home_team,awayTeam:f.away_team,
  homeTeamId:own('home'),awayTeamId:own('away'),homeScore:f.home_score,awayScore:f.away_score,
  side:own('home')===teamId?'home':own('away')===teamId?'away':null,
  dateLabel:f.federation_start_at?new Date(f.federation_start_at).toLocaleString('ca-ES',{timeZone:'Europe/Madrid'}):null,
  venue:f.venue,competitionName:competition?.name,
  status:observed?'played':Date.parse(f.federation_start_at)>Date.now()?'upcoming':'pending',isClubMatch:true};
}
function sportClub(){return clubList.find(club=>club.id===selectedAdminClub)||{};}
function sportStandings(entries){
 return entries.flatMap(entry=>(entry.raw_data?.standings||[]).flatMap(group=>(group.rows||[])
  .filter(row=>row.team_name===entry.display_name).map(row=>({teamId:entry.club_team_id,teamName:row.team_name,
   position:row.rank,played:row.played,won:row.won,drawn:row.drawn,lost:row.lost,points:row.points,
   goalsFor:row.goals_for,goalsAgainst:row.goals_against,goalDiff:row.goal_difference,isClubTeam:true,isCurrentTeam:true}))));
}
function sportTeamProfile(team){
 const entries=catalog.entries.filter(entry=>entry.club_team_id===team.id);
 const roster=catalog.persons({team:team.id},'player').map(person=>{
  const shirts=[...new Set(person.rows.map(row=>row.shirt_number).filter(value=>/^\d+$/.test(value??'')))];
  return {id:person.key,fullName:person.name,dorsal:shirts.length===1?Number(shirts[0]):null,
   otherTeams:[...new Set(catalog.roster.filter(row=>catalog.personKey(row)===person.key)
    .map(row=>catalog.entryTeam(row.entry_id)).filter(other=>other&&other.id!==team.id).map(other=>other.name))]};
 });
 const fixtures=catalog.fixtures.filter(f=>catalog.fixtureTeams(f).includes(team.id)).map(f=>sportFixture(f,team.id));
 const standings=sportStandings(entries);
 const competitions=[...new Set(entries.map(entry=>entry.competition_id))]
  .map(id=>catalog.competitions.find(c=>c.id===id)).filter(Boolean);
 return renderTeamProfileView({club:sportClub(),
  team:{...team,season:seasonLabel(team.season_id),crest:entries.find(e=>e.raw_data?.crest_url)?.raw_data.crest_url},
  standings,competitions,roster,teamStats:{...(standings.length===1?standings[0]:{}),rosterCount:roster.length},
  results:fixtures.filter(f=>f.status==='played'),upcoming:fixtures.filter(f=>f.status!=='played'),
  staff:null});
}
let displayedCompetition=null;
function sportCompetition(id,selectedRound='all'){
 const competition=catalog.competitions.find(c=>c.id===id);
 if(!competition)return null;
 const groups=new Set(catalog.groups.filter(g=>g.competition_id===id).map(g=>g.id));
 const fixtures=catalog.fixtures.filter(f=>groups.has(f.group_id)).map(f=>sportFixture(f));
 const rounds=[...new Set(fixtures.map(f=>f.roundId).filter(Boolean))].map(round=>{
  const rows=fixtures.filter(f=>f.roundId===round);
  return {id:round,label:round,totalCount:rows.length,playedCount:rows.filter(f=>f.status==='played').length};
 });
 return renderCompetitionCenterView({club:sportClub(),competition,fixtures,rounds,
  standings:sportStandings(catalog.entries.filter(e=>e.competition_id===id))},{selectedRound});
}
function renderMatches(ms,id='history'){
 if(!cardStates.has(id))cardStates.set(id,newMatchCardState());
 const rows=ms.map(m=>{
  const href='./historial.html?'+new URLSearchParams({club:selectedAdminClub,match:m.id});
  const fixture=m._federationFixture;
  if(fixture){
   const group=catalog.groups.find(g=>g.id===fixture.group_id);
   const competition=catalog.competitions.find(c=>c.id===group?.competition_id);
   const sideTeam=side=>catalog.entryTeam(catalog.links.find(l=>l.match_id===fixture.id&&l.side===side)?.entry_id)?.id;
   return catalogueCard({fixture,competition,homeTeam:sideTeam('home'),awayTeam:sideTeam('away'),
    category:m._catalogCategories?.join(' / ')},catalog.entries,href);
  }
  const participant=side=>{
   const name=teamName(m,side);
   const team=catalog.teams.find(t=>m._clubTeamIds?.includes(t.id)&&t.name===name);
   return {name,target:team?{club:selectedAdminClub,team:team.id}:null};
  };
  return {id:m.id,href,home:participant('home'),away:participant('away'),startsAt:m.starts_at,
   category:m._catalogCategories?.join(' / '),homeScore:score(m.id,'home')==='—'?null:score(m.id,'home'),
   awayScore:score(m.id,'away')==='—'?null:score(m.id,'away')};
 });
 return matchCards(rows,{id,state:cardStates.get(id)});
}
function render(){
 if(catalogueLoading)return;
 const ms=filtered(),m=matches.find(m=>m.id===selectedMatch),team=catalog.teams.find(t=>t.id===selectedClubTeam);let out='';
 if(selectedFederationPerson)out=renderPerson(selectedFederationPerson);
 else if(tab==='admin')out=section('Superadministració · Clubs',dataTable(['Club','Acció'],clubList.map(c=>[btn(c.name,'adminclub',c.id),btn('Consultar','adminclub',c.id)])));
 else if(tab==='club')out=section('Club i categories',catalogueTeams());
 else if(tab==='equip'){
  const id=team?.id||($('team').value!=='all'?$('team').value:null);if(id){const t=catalog.teams.find(t=>t.id===id);out=sportTeamProfile(t)+teamStaff(t)+teamOperationalHistory(t)}else out=section('Equips de la selecció',catalogueTeams())+section('Plantilles oficials',personTable(visiblePeople()))}
 else if(tab==='jugadors')out=selectedPlayer?renderPlayer(aggregateRoster(ms).find(p=>p.key===selectedPlayer)||{name:'Jugador no disponible',records:[]}):section('Jugadors del club',personTable(visiblePeople()));
 else if(tab==='partits')out=m?renderOfficialMatch(m)+(m._officialOnly?'':renderMatch(m)):section('Partits · calendari oficial i historial intern',renderMatches(ms));
 else if(tab==='auditoria')out=m&&!m._officialOnly?renderAudit(m):section('Revisió postpartit',emptyStats+'<p>La conciliació de minuts només s’aplica a partits amb dades internes enregistrades.</p>'+renderMatches(ms.filter(m=>!m._officialOnly)));
 else if(tab==='resum')out=section('Resum del club','<div class="grid"><div class="metric">Equips de la selecció<strong>'+catalog.teamsFor(selection()).length+'</strong></div><div class="metric">Partits disponibles<strong>'+ms.length+'</strong></div><div class="metric">Jugadors amb identitat federativa<strong>'+visiblePeople().length+'</strong></div></div>')+section('Classificacions oficials',standingsFor($('team').value==='all'?null:$('team').value))+section('Estadístiques internes',ms.some(m=>events(m.id).length)?renderSummary(ms.filter(m=>!m._officialOnly)):emptyStats);
 else if(tab==='comparar')out=section('Comparativa oficial',dataTable(['Jugador/a','Equips','Competicions amb dades','Gols publicats'],visiblePeople().map(p=>{const ids=new Set(p.rows.map(r=>r.player_id)),comps=new Set(p.rows.map(r=>catalog.entries.find(e=>e.id===r.entry_id)?.competition_id)),ss=catalog.stats.filter(s=>ids.has(s.player_id)&&comps.has(s.competition_id));return[personLink(p.name,p.key),[...new Set(p.rows.map(r=>catalog.entryTeam(r.entry_id)?.id))].map(ownTeamLink).join('<br>'),ss.length,ss.length?ss.map(s=>esc(catalog.competitions.find(c=>c.id===s.competition_id)?.name)+': '+show(s.goals)).join('<br>'):'—']})))+section('Comparativa interna',ms.some(m=>events(m.id).length)?renderComparison(ms.filter(m=>!m._officialOnly)):emptyStats);
 $('content').innerHTML=out||section('Dades',emptyStats);$('tabs').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));sortableTables();
 if(selectedFederationPerson?.startsWith('player:')){
  const player=selectedFederationPerson.slice(7);
  const teams=[...new Map(catalog.roster.filter(row=>row.player_id===player&&row.role==='player'&&row.raw_data?.active_in_latest_roster!==false)
   .map(row=>catalog.entryTeam(row.entry_id)).filter(team=>team?.club_id===selectedAdminClub)
   .map(team=>[team.id,team])).values()];
  if(teams.length){
   const notes=document.createElement('section');
   notes.className='panel';
   notes.hidden=true;
   $('content').append(notes);
   import('./player-sports-notes.js').then(({mountPlayerSportsNotes})=>mountPlayerSportsNotes(notes,db,player,teams)).catch(()=>{});
  }
 }
}
function wire(){
 for(const id of ['season','category','team','match'])$(id).onchange=()=>{selectedFederationPerson=null;selectedPlayer=null;selectedClubTeam=null;selectedMatch=null;populate();if(id==='match')selectedMatch=$('match').value==='all'?null:$('match').value;render();saveNavigation()};
 $('clubPicker').onchange=async()=>{const selected=clubList.find(club=>club.id===$('clubPicker').value);if(!isPlatformAdmin||!selected)return;selectedAdminClub=selected.id;paintHistoryClub(selected.name,{club_id:selectedAdminClub});selectedClubTeam=selectedFederationPerson=selectedMatch=null;for(const id of ['season','category','team','match'])$(id).value='all';$('status').textContent='Carregant el catàleg autoritzat…';const club=selectedAdminClub, request=catalogueRequest+1;catalogueLoading=true;$('content').replaceChildren();$('tabs').inert=true;
  try{if(!await loadClubCatalog())return;catalogueLoading=false;populate();render();saveNavigation();$('status').textContent='Catàleg del club carregat · '+catalog.teams.length+' equips · '+catalog.fixtures.length+' partits oficials'}
  catch(e){if(request===catalogueRequest&&club===selectedAdminClub){catalog=new ClubCatalog();matches=[];sources=[];populate();$('status').textContent=e.message;}}
  finally{if(request===catalogueRequest&&club===selectedAdminClub){catalogueLoading=false;$('tabs').inert=false;}}};
 $('filter').oninput=()=>{render();saveNavigation()};$('tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(!b)return;tab=b.dataset.tab;selectedFederationPerson=null;selectedPlayer=null;selectedClubTeam=null;selectedMatch=$('match').value==='all'?null:$('match').value;syncFilterMode();render();saveNavigation()};
 $('content').onchange=e=>{
  if(e.target.matches('[data-sc-round-select]')&&displayedCompetition){
   const view=sportCompetition(displayedCompetition,e.target.value);
   if(view){$('content').innerHTML=view;$('scRoundSelect')?.focus();}
  }
 };
 $('content').onclick=e=>{const list=e.target.closest('[data-card-list]')?.dataset.cardList;
  const round=e.target.closest('[data-sc-round]');
  if(round&&displayedCompetition){
   const view=sportCompetition(displayedCompetition,round.dataset.scRound);
   if(view){$('content').innerHTML=view;$('scRoundSelect')?.focus();}
   return;
  }
  const sport=e.target.closest('[data-sc-open]');
  if(sport){
   const {scOpen:kind,scId:id}=sport.dataset;
   if(kind==='match'&&catalog.fixtures.some(f=>f.id===id)){location.href='./partit-consulta.html?'+new URLSearchParams({club:selectedAdminClub,catalogue:id});return;}
   if(kind==='competition'){
    const view=sportCompetition(id);
    if(view){displayedCompetition=id;$('content').innerHTML=view;}
    return;
   }
   if(kind==='team'&&catalog.teams.some(t=>t.id===id)){location.href='./historial.html?'+new URLSearchParams({club:selectedAdminClub,team:id});return;}
   if(['staff','player'].includes(kind)&&catalog.roster.some(row=>catalog.personKey(row)===id))
    location.href='./historial.html?'+new URLSearchParams({club:selectedAdminClub,person:id});
   return;
  }
  if(list&&cardStates.has(list)&&handleMatchCards(e.target,list,cardStates.get(list))){render();return;}
  const b=e.target.closest('[data-action]');if(!b)return;const {action:a,id}=b.dataset;
  if(a==='match'||a==='audit'||a==='roster'){selectedMatch=id;selectedFederationPerson=null;selectedClubTeam=null;tab=a==='audit'?'auditoria':a==='roster'?'equip':'partits';$('match').value=id}
  else if(a==='clubteam'){selectedClubTeam=id;selectedFederationPerson=null;selectedMatch=null;tab='equip';const t=catalog.teams.find(t=>t.id===id);if(t){$('season').value=t.season_id;$('category').value=t.category;populate();$('team').value=id;$('match').value='all'}}
  else if(a==='clubcategory'||a==='category'){selectedFederationPerson=selectedClubTeam=selectedMatch=null;$('category').value=id||'all';$('team').value='all';$('match').value='all';tab='equip';populate()}
  else if(a==='clubperson'){selectedFederationPerson=id;selectedPlayer=null;tab=catalog.roster.find(r=>catalog.personKey(r)===id)?.role==='player'?'jugadors':'equip'}
  else if(a==='reportstaff'){const s=catalog.staffPresences.find(s=>s.id===id);if(s){$('content').innerHTML=section('Fitxa oficial · '+s.display_name,'<p>Funció: '+esc(roleLabel(s.role))+'</p><p>Identificador federatiu: '+show(s.external_person_id)+'</p><p>Presència documentada en l’acta, sense fusió per nom ni permisos d’accés.</p>'+dataTable(['Grogues','Blaves','Vermelles'],[[show(s.yellow_cards),show(s.blue_cards),show(s.red_cards)]]));sortableTables();return}}
  else if(a==='adminclub'){$('clubPicker').value=id;$('clubPicker').onchange();return}
  else if(a==='player'){selectedPlayer=id;selectedFederationPerson=null;tab='jugadors'}
  else if(a==='team'){const t=catalog.teams.find(t=>t.name===id);if(t){selectedClubTeam=t.id;tab='equip'}}
  else if(a==='compareadd'){comparePlayers=[...new Set([...comparePlayers,id])].slice(0,4);tab='comparar'}
  else if(a==='compareremove')comparePlayers=comparePlayers.filter(x=>x!==id);
  else if(a==='clearcompare')comparePlayers=[];
  else if(a==='addpicked'){const v=$('comparePicker')?.value;if(v)comparePlayers=[...new Set([...comparePlayers,v])].slice(0,4)}
  syncFilterMode();render();saveNavigation();
 };
 restoreNavigation();
 const params=new URLSearchParams(location.search),rawPerson=params.get('person'),team=params.get('team');
 const rosterRow=rawPerson?.startsWith('roster:')&&catalog.roster.find(r=>r.id===rawPerson.slice(7));
 const person=rosterRow?catalog.personKey(rosterRow):rawPerson;
 if(params.has('match')){selectedFederationPerson=null;selectedClubTeam=null;}else if(person&&catalog.roster.some(r=>catalog.personKey(r)===person)){selectedFederationPerson=person;selectedClubTeam=null;selectedMatch=null;tab=catalog.roster.find(r=>catalog.personKey(r)===person).role==='player'?'jugadors':'equip'}else if(team&&catalog.teams.some(t=>t.id===team)){selectedClubTeam=team;selectedFederationPerson=null;selectedMatch=null;tab='equip'}
}
function saveNavigation(){const s=selection();sessionStorage.setItem('clubhoquei360.catalog.'+selectedAdminClub,JSON.stringify({...s,tab,person:selectedFederationPerson,detailTeam:selectedClubTeam,selectedMatch}));const url=new URL(location.href);url.search='';if(selectedAdminClub)url.searchParams.set('club',selectedAdminClub);url.searchParams.set('view',tab);if(selectedFederationPerson)url.searchParams.set('person',selectedFederationPerson);if(selectedClubTeam)url.searchParams.set('team',selectedClubTeam);if(selectedMatch)url.searchParams.set('match',selectedMatch);history.replaceState(null,'',url)}
function restoreNavigation(){try{const s=JSON.parse(sessionStorage.getItem('clubhoquei360.catalog.'+selectedAdminClub)||'null');if(!s)return;for(const key of ['season','category','team','match']){if([...$(key).options].some(o=>o.value===s[key]))$(key).value=s[key];populate()}if(['club','resum','partits','equip','jugadors','comparar','auditoria','admin'].includes(s.tab))tab=s.tab;selectedFederationPerson=catalog.roster.some(r=>catalog.personKey(r)===s.person)?s.person:null;selectedClubTeam=catalog.teams.some(t=>t.id===s.detailTeam)?s.detailTeam:null;selectedMatch=matches.some(m=>m.id===s.selectedMatch)?s.selectedMatch:null}catch{}}
function internalPersonStats(person){const ids=new Set(person.rows.map(r=>r.player_id)),refs=catalog.people.filter(p=>ids.has(p.id)),records=[];for(const p of players){const s=privateSources?.find(s=>s.match_id===p.match_id);if(!refs.some(r=>r.external_player_id===p.federation_player_id&&r.federation===s?.federation))continue;const m=matches.find(m=>m.id===p.match_id),sp=state(p.match_id).players?.find(sp=>sp.id===p.id);if(m&&sp)records.push({match:m,player:sp})}if(!records.length)return emptyStats+'<p class="small muted">No es vinculen estadístiques per coincidència de nom.</p>';return dataTable(['Partit','Minuts desats','Gols interns','Assist. internes','G/B/V'],records.map(r=>{const st=pStats(r);return[btn(matchTitle(r.match),'match',r.match.id),fmt(st.minutes),show(st.goals),show(st.assists),[st.yellows,st.blues,st.reds].map(show).join(' / ')]}))}
