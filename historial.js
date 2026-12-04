/* ClubHoquei360: read-only sports intelligence centre. All private queries are
   restricted to the authenticated user's member match IDs; RLS remains mandatory. */
const db=supabase.createClient('https://oevprbchlhyglhvopnvy.supabase.co','sb_publishable_ZUDvghEdg8XzhfvscOMCfw_FH3GFvh5');
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=v=>{let n=Math.max(0,Math.round(Number(v)||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')};
const num=v=>Number.isFinite(Number(v))?Number(v):0;
let paintHistoryClub=()=>{};
let searchVisibleSportsRows=rows=>rows;
let renderTeamProfileView,renderCompetitionCenterView,renderPlayerProfileView,renderStaffProfileView;
let profileLink,catalogueCard,handleMatchCards,matchCards,newMatchCardState;
let matchOwners=new Map();
let isPlatformAdmin=false,clubList=[],selectedAdminClub=null;let matches=[],sources=[],members=[],states=[],players=[],allEvents=[],active=[],tab='club',selectedPlayer=null,comparePlayers=[],selectedMatch=null,selectedTeam=null,selectedCategory=null,clubTeams=[],clubEntries=[],clubRoster=[],clubPeople=[],selectedClubTeam=null,selectedFederationPerson=null,clubLoadError='';
const memberIds=()=>new Set(members.map(m=>m.match_id));
const hasHistoryMatch=id=>isPlatformAdmin||memberIds().has(id);
const source=id=>sources.find(x=>x.match_id===id);
const state=id=>states.find(x=>x.match_id===id)?.state||{};
const matchTitle=m=>{let f=source(m.id);return f?.home_name&&f?.away_name?f.home_name+' – '+f.away_name:m.title||m.home_team+' – '+m.away_team};
const season=m=>{const d=new Date(m.starts_at||0),y=d.getFullYear();if(!y||y<2020)return 'Sense temporada';return d.getMonth()>=6?y+'/'+(y+1):(y-1)+'/'+y};
const category=m=>m._catalogCategories?.join(' / ')||(()=>{let t=(m.title||'').match(/^(FEM\s*\d+|INFANTIL|ALEVÍ|JUVENIL|JÚNIOR|SÈNIOR|OK LIGA)/i);return t?t[1].toUpperCase():'Sense categoria'})();
const kind=e=>e.payload?.kind||e.event_type;
const events=id=>active.filter(e=>e.match_id===id);
const namedPlayer=(id,matchId)=>{let p=players.find(x=>x.match_id===matchId&&x.id===id);return p?.full_name||state(matchId).players?.find(x=>x.id===id)?.name||'Jugador no identificat'};
const teamName=(m,side)=>{const f=source(m.id);return side==='home'?(f?.home_name||m.home_team||'Local'):(f?.away_name||m.away_team||'Visitant')};
const score=(id,side)=>{let ev=events(id),f=source(id),official=f?.official_data;let goals=ev.filter(e=>e.team===side).reduce((n,e)=>n+(kind(e)==='gol'?1:kind(e)==='gol_resta'?-1:0),0);return ev.some(e=>kind(e)==='gol'||kind(e)==='gol_resta')?Math.max(0,goals):(official?.[side+'_score']??'—')};
const count=(id,k,side)=>events(id).filter(e=>kind(e)===k&&(!side||e.team===side)).length;
const playerEventCount=(id,p,k)=>events(id).filter(e=>kind(e)===k&&e.payload?.actor===p).length;
const filterMatch=m=>catalog.accepts(m,selection())&&searchVisibleSportsRows([m],$('filter').value,match=>
 [matchTitle(match),...((match._clubTeamIds||[]).map(id=>catalog.teams.find(t=>t.id===id)?.name))]).length>0;
const filtered=()=>matches.filter(m=>(m._officialOnly||hasHistoryMatch(m.id))&&filterMatch(m)).sort((a,b)=>new Date(b.starts_at||0)-new Date(a.starts_at||0));
const btn=(label,action,id)=>'<button class="link" data-action="'+action+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
const badge=(v,warning=false)=>'<span class="pill '+(warning?'warn':'good')+'">'+esc(v)+'</span>';
function effectiveRows(rows){const removed=new Set(rows.filter(e=>e.event_type==='correction'&&e.related_event_id).map(e=>e.related_event_id));return rows.filter(e=>e.event_type!=='correction'&&!removed.has(e.id))}
function roster(m){let p=state(m.id).players||[];return p.map(x=>({...x,full_name:x.name,dorsal:x.num,team:x.side,match_id:m.id}))}
function aggregateRoster(ms){const map=new Map();for(let m of ms)for(let p of roster(m)){const key=(p.side||'')+'|'+(p.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();if(!map.has(key))map.set(key,{key,name:p.name,num:p.num,side:p.side,records:[]});map.get(key).records.push({match:m,player:p})}return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'ca'))}
function pStats(rec){const m=rec.match,p=rec.player,id=m.id;return {minutes:num(p.secs),goals:playerEventCount(id,p.id,'gol'),assists:events(id).filter(e=>kind(e)==='gol'&&e.payload?.details?.assist===p.id).length,yellows:playerEventCount(id,p.id,'groga'),blues:playerEventCount(id,p.id,'blava'),reds:playerEventCount(id,p.id,'vermella'),stats:p.stats||{}}}
function totals(records){return records.reduce((o,r)=>{let a=pStats(r);for(let k of ['minutes','goals','assists','yellows','blues','reds'])o[k]=(o[k]||0)+a[k];for(let [k,v] of Object.entries(a.stats))o['stat:'+k]=(o['stat:'+k]||0)+num(v);return o},{})}
function audit(m){const st=state(m.id),ps=st.players||[],initial=events(m.id).find(e=>kind(e)==='titulars_confirmats')?.payload?.details;if(!initial?.home||!initial?.away||!ps.length)return {rows:[],issues:['Sense alineació inicial completa'],complete:false};const on={home:new Set(initial.home),away:new Set(initial.away)},seconds=Object.fromEntries(ps.map(p=>[p.id,0])),issues=[];let last=0;const changes=events(m.id).filter(e=>['canvi','entrada','sortida'].includes(kind(e))).sort((a,b)=>a.match_second-b.match_second||new Date(a.created_at)-new Date(b.created_at));for(let e of [...changes,{match_second:3000,payload:{kind:'end'}}]){let next=Math.min(3000,Math.max(last,num(e.match_second)));for(let side of ['home','away'])for(let id of on[side])if(id in seconds)seconds[id]+=next-last;last=next;const k=kind(e),side=e.team,id=e.payload?.actor,out=e.payload?.details?.out;if(k==='canvi'&&on[side]){if(!on[side].has(out))issues.push('Sortida sense jugador a pista · '+fmt(next)+' · '+namedPlayer(out,m.id));if(on[side].has(id))issues.push('Entrada duplicada · '+fmt(next)+' · '+namedPlayer(id,m.id));on[side].delete(out);on[side].add(id)}else if(k==='entrada'&&on[side]){if(on[side].has(id))issues.push('Entrada duplicada · '+fmt(next));on[side].add(id)}else if(k==='sortida'&&on[side])on[side].delete(id)}
const rows=ps.map(p=>({p,stored:num(p.secs),calculated:seconds[p.id]??0,difference:(seconds[p.id]??0)-num(p.secs)}));for(let side of ['home','away']){let total=rows.filter(r=>r.p.side===side).reduce((n,r)=>n+r.calculated,0);if(total!==15000)issues.push('Suma de participació de '+(side==='home'?'locals':'visitants')+': '+fmt(total)+' (referència de cinc places: 250:00)')}return {rows,issues,complete:!issues.length}}
function renderSummary(ms){const completed=ms.filter(m=>events(m.id).some(e=>kind(e)==='partit_finalitzat')||m.status==='finished');const goals=ms.reduce((a,m)=>a+num(score(m.id,'home'))+num(score(m.id,'away')),0);return '<h2>Visió general</h2><div class="grid"><div class="metric">Partits autoritzats<strong>'+ms.length+'</strong></div><div class="metric">Partits finalitzats<strong>'+completed.length+'</strong></div><div class="metric">Gols enregistrats / oficials disponibles<strong>'+goals+'</strong></div><div class="metric">Jugadors amb registres<strong>'+aggregateRoster(ms).length+'</strong></div></div><section><h3>Partits recents</h3>'+renderMatches(ms.slice(0,10))+'</section><section><h3>Estat de les dades</h3><p class="notice">Les estadístiques avançades només apareixen si han estat enregistrades. La font federativa no substitueix les dades manuals; les dues es poden contrastar.</p></section>'}
function renderMatches(ms){return '<div class="tablewrap"><table><thead><tr><th>Data</th><th>Categoria</th><th>Partit</th><th>Marcador</th><th>Origen</th><th>Acció</th></tr></thead><tbody>'+ms.map(m=>'<tr><td>'+esc(m.starts_at?new Date(m.starts_at).toLocaleDateString('ca-ES'):'—')+'</td><td>'+esc(category(m))+'</td><td>'+esc(matchTitle(m))+'</td><td><b>'+esc(score(m.id,'home'))+' – '+esc(score(m.id,'away'))+'</b></td><td>'+badge(source(m.id)?'Federació + club':'Club')+'</td><td>'+btn('Veure postpartit','match',m.id)+'</td></tr>').join('')+'</tbody></table></div>'}
function renderMatch(m){const a=audit(m),f=source(m.id),off=f?.official_data||{},ev=events(m.id),manualGoals=ev.filter(e=>kind(e)==='gol').length;let officialScore=off.home_score!=null?off.home_score+' – '+off.away_score:'Pendent';return '<section><div class="flex"><h2>'+esc(matchTitle(m))+'</h2>'+badge(category(m))+'</div><div class="grid"><div class="metric">Marcador a ClubHoquei360<strong>'+esc(score(m.id,'home'))+' – '+esc(score(m.id,'away'))+'</strong></div><div class="metric">Marcador federatiu<strong>'+esc(officialScore)+'</strong></div><div class="metric">Faltes d’equip<strong>'+count(m.id,'falta','home')+' – '+count(m.id,'falta','away')+'</strong></div><div class="metric">Incidències vigents<strong>'+ev.length+'</strong></div></div><p class="small muted">Gols manuals: '+manualGoals+' · Groga: '+count(m.id,'groga')+' · Blava: '+count(m.id,'blava')+' · Vermella: '+count(m.id,'vermella')+'. Les fonts es mantenen separades.</p><div class="flex">'+btn('Revisió de minuts','audit',m.id)+btn('Veure plantilla','roster',m.id)+'</div></section><section><h3>Jugadors i estadístiques individuals</h3>'+renderPlayerTable(roster(m).map(p=>({key:p.id,name:p.name,num:p.num,side:p.side,records:[{match:m,player:p}]})))+'</section><section><h3>Incidències del partit</h3><div class="tablewrap"><table><tr><th>Minut</th><th>Equip</th><th>Tipus</th><th>Jugador</th></tr>'+ev.filter(e=>!['canvi','entrada','titulars_confirmats'].includes(kind(e))).sort((a,b)=>a.match_second-b.match_second).map(e=>'<tr><td>'+fmt(e.match_second)+'</td><td>'+esc(teamName(m,e.team))+'</td><td>'+esc(kind(e))+'</td><td>'+esc(e.player_label||namedPlayer(e.payload?.actor,m.id))+'</td></tr>').join('')+'</table></div></section>'}
function renderPlayerTable(rows){return '<div class="tablewrap"><table><thead><tr><th>Dorsal</th><th>Jugador</th><th>Equip</th><th>Partits</th><th>Minuts*</th><th>Gols</th><th>Assist.</th><th>Blaves</th><th>Acció</th></tr></thead><tbody>'+rows.map(p=>{const t=totals(p.records);return '<tr><td>'+esc(p.num??'—')+'</td><td>'+btn(p.name,'player',p.key)+'</td><td>'+esc(p.records[0]?.match?teamName(p.records[0].match,p.side):p.side)+'</td><td>'+p.records.length+'</td><td>'+fmt(t.minutes)+'</td><td>'+t.goals+'</td><td>'+t.assists+'</td><td>'+t.blues+'</td><td>'+btn('Fitxa','player',p.key)+'</td></tr>'}).join('')+'</tbody></table></div><p class="small muted">* Minuts desats; consulteu l’auditoria per veure discrepàncies.</p>'}
function renderPlayer(p){const t=totals(p.records),allKeys=[...new Set(p.records.flatMap(r=>Object.keys(pStats(r).stats)))];return '<section><div class="flex"><div class="portrait-placeholder" aria-label="Foto federativa no disponible">👤<span>Foto federativa<br>pendent</span></div><div><h2>Fitxa esportiva · '+esc(p.name)+'</h2><p class="muted">Data de naixement: no disponible o pendent de verificació</p><p class="small muted">Només s’admetrà una fotografia oficial federativa de tipus carnet, amb autorització escrita quan correspongui. No es publiquen fotos automàticament.</p></div></div><p>'+badge('Dorsal '+(p.num??'—'))+' '+esc(p.records[0]?.match?teamName(p.records[0].match,p.side):'')+'</p><div class="grid"><div class="metric">Partits<strong>'+p.records.length+'</strong></div><div class="metric">Minuts desats<strong>'+fmt(t.minutes)+'</strong></div><div class="metric">Gols<strong>'+t.goals+'</strong></div><div class="metric">Assistències<strong>'+t.assists+'</strong></div><div class="metric">Grogues / Blaves / Vermelles<strong>'+t.yellows+' / '+t.blues+' / '+t.reds+'</strong></div></div><h3>Evolució per partit</h3><div class="tablewrap"><table><tr><th>Partit</th><th>Minuts</th><th>Gols</th><th>Assist.</th><th>Evolució de minuts</th></tr>'+p.records.map(r=>{let v=pStats(r);return '<tr><td>'+btn(matchTitle(r.match),'match',r.match.id)+'</td><td>'+fmt(v.minutes)+'</td><td>'+v.goals+'</td><td>'+v.assists+'</td><td><div class="bar"><span style="width:'+Math.min(100,v.minutes/3000*100)+'%"></span></div></td></tr>'}).join('')+'</table></div><h3>Estadístiques avançades</h3><p>'+(allKeys.length?allKeys.map(k=>esc(k)+': '+num(t['stat:'+k])).join(' · '):'No registrades en aquests partits')+'</p><h3>Anotacions de l’entrenador</h3><p class="notice">Espai reservat per a anotacions privades del club. Encara no s’han habilitat l’edició ni l’emmagatzematge de notes.</p><div class="flex">'+btn('Afegir a comparativa','compareadd',p.key)+'</div></section>'}
function renderAudit(m){const a=audit(m),diff=a.rows.filter(r=>Math.abs(r.difference)>60);return '<section><h2>Revisió postpartit · '+esc(matchTitle(m))+'</h2><p class="notice">Motor de conciliació en mode diagnòstic: calcula la participació segons els canvis enregistrats. No modifica els minuts originals ni inventa substitucions.</p><div class="grid"><div class="metric">Jugadors amb discrepància superior a 1 min<strong>'+diff.length+'</strong></div><div class="metric">Inconsistències de canvis<strong>'+a.issues.length+'</strong></div><div class="metric">Estat<strong style="font-size:18px">'+(a.complete?'Sense incidències':'Cal revisar')+'</strong></div></div><h3>Temps desats i reconstruïts</h3><div class="tablewrap"><table><tr><th>Equip</th><th>Jugador</th><th>Aplicació</th><th>Reconstruït</th><th>Diferència</th><th>Estat</th></tr>'+a.rows.sort((x,y)=>x.p.side.localeCompare(y.p.side)||num(x.p.num)-num(y.p.num)).map(r=>'<tr><td>'+esc(teamName(m,r.p.side))+'</td><td>#'+esc(r.p.num)+' '+esc(r.p.name)+'</td><td>'+fmt(r.stored)+'</td><td>'+fmt(r.calculated)+'</td><td>'+((r.difference>=0)?'+':'−')+fmt(Math.abs(r.difference))+'</td><td>'+badge(Math.abs(r.difference)>60?'Revisar':'Dins marge',Math.abs(r.difference)>60)+'</td></tr>').join('')+'</table></div><h3>Alertes cronològiques</h3>'+(a.issues.length?'<ul>'+a.issues.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'<p>Sense alertes estructurals detectades.</p>')+'<p class="small muted">No s’apliquen canvis automàtics quan la cronologia conté contradiccions. Una estimació no és una dada verificada.</p></section>'}
function renderComparison(ms){const rosterList=aggregateRoster(ms),chosen=comparePlayers.map(k=>rosterList.find(p=>p.key===k)).filter(Boolean);const rows=ms.map(m=>({m,gHome:count(m.id,'gol','home'),gAway:count(m.id,'gol','away'),fHome:count(m.id,'falta','home'),fAway:count(m.id,'falta','away')}));return '<section><h2>Comparar partits i equips</h2><p class="muted small">La comparació d’equips utilitza únicament dades dels partits autoritzats; no recupera estadístiques internes de clubs rivals.</p><div class="tablewrap"><table><tr><th>Partit</th><th>Gols local</th><th>Gols visitant</th><th>Faltes local</th><th>Faltes visitant</th><th>Blaves</th></tr>'+rows.map(r=>'<tr><td>'+btn(matchTitle(r.m),'match',r.m.id)+'</td><td>'+esc(score(r.m.id,'home'))+'</td><td>'+esc(score(r.m.id,'away'))+'</td><td>'+r.fHome+'</td><td>'+r.fAway+'</td><td>'+count(r.m.id,'blava')+'</td></tr>').join('')+'</table></div></section><section><h2>Comparar jugadors</h2><p class="muted small">Selecciona fins a quatre jugadors de la mateixa selecció de partits.</p><div class="toolbar"><select id="comparePicker"><option value="">Selecciona jugador</option>'+rosterList.filter(p=>!comparePlayers.includes(p.key)).map(p=>'<option value="'+esc(p.key)+'">'+esc(p.name)+'</option>').join('')+'</select><button data-action="addpicked">Afegir</button><button data-action="clearcompare">Netejar</button></div><div class="tablewrap"><table><tr><th>Jugador</th><th>Partits</th><th>Minuts</th><th>Gols</th><th>Assist.</th><th>Blaves</th><th></th></tr>'+chosen.map(p=>{let t=totals(p.records);return '<tr><td>'+esc(p.name)+'</td><td>'+p.records.length+'</td><td>'+fmt(t.minutes)+'</td><td>'+t.goals+'</td><td>'+t.assists+'</td><td>'+t.blues+'</td><td>'+btn('Retirar','compareremove',p.key)+'</td></tr>'}).join('')+'</table></div></section>'}


const federationEntriesFor=teamId=>clubEntries.filter(e=>e.club_team_id===teamId);
const federationRosterFor=teamId=>{const ids=new Set(federationEntriesFor(teamId).map(e=>e.id));return clubRoster.filter(r=>ids.has(r.entry_id))};
const federationPersonKey=r=>r.player_id||r.staff_person_id||r.external_person_id||r.id;
function renderClubLegacy(){
 const categories=[...new Set(clubTeams.map(t=>t.category||'Sense categoria'))].sort((a,b)=>a.localeCompare(b,'ca'));
 if(selectedFederationPerson){const rows=clubRoster.filter(r=>federationPersonKey(r)===selectedFederationPerson),person=rows[0],related=clubTeams.filter(t=>federationRosterFor(t.id).some(r=>federationPersonKey(r)===selectedFederationPerson));return '<section><div class="flex"><div class="portrait-placeholder" aria-label="Sense fotografia federativa autoritzada">👤<span>Foto oficial<br>no disponible</span></div><div><h2>'+esc(person?.display_name||'Fitxa federativa')+'</h2><p class="muted">Data de naixement: no disponible o no autoritzada</p><p class="small muted">Fotografia: només fitxa federativa oficial tipus carnet, i autorització escrita dels representants legals quan sigui menor.</p></div></div><h3>Equips i categories</h3><div class="tablewrap"><table><tr><th>Categoria</th><th>Equip</th><th>Temporada</th><th>Rol</th><th>Dorsal</th></tr>'+related.flatMap(t=>rows.filter(r=>federationRosterFor(t.id).some(z=>z.id===r.id)).map(r=>'<tr><td>'+btn(t.category,'clubcategory',t.category)+'</td><td>'+btn(t.name,'clubteam',t.id)+'</td><td>2026/27</td><td>'+esc(r.role==='staff'?'Staff':'Jugador')+'</td><td>'+esc(r.shirt_number||'—')+'</td></tr>')).join('')+'</table></div><h3>Estadístiques</h3><p class="notice">Les dades federatives individuals i l’historial estadístic s’incorporaran quan existeixi una vinculació d’identitat verificada. No s’atribueixen estadístiques per coincidència de nom.</p><div class="flex">'+btn('Tornar a l’equip','clubteam',selectedClubTeam||related[0]?.id||'')+'</div></section>'}
 if(selectedClubTeam){const t=clubTeams.find(x=>x.id===selectedClubTeam);if(!t)return '<section>Equip no disponible.</section>';const rows=federationRosterFor(t.id),people=rows.filter(x=>x.role==='player'),staff=rows.filter(x=>x.role==='staff');const table=(list,staffMode)=>'<div class="tablewrap"><table><tr><th>Nom</th><th>'+(staffMode?'Funció':'Dorsal')+'</th><th>Font</th></tr>'+list.map(p=>'<tr><td>'+btn(p.display_name,'clubperson',federationPersonKey(p))+'</td><td>'+esc(staffMode?'Staff (funció per verificar)':p.shirt_number||'—')+'</td><td>Fitxa federativa</td></tr>').join('')+'</table></div>';return '<section><div class="flex"><h2>'+esc(t.name)+'</h2>'+badge(t.category)+'</div><p class="muted">Temporada 2026/27 · '+esc(t.verification_status==='verified'?'Equip verificat':'Verificació pendent')+'</p><p>'+btn('Veure la categoria','clubcategory',t.category)+' · '+btn('Tots els equips','clubback','')+'</p><div class="grid"><div class="metric">Jugadors en registres federatius<strong>'+people.length+'</strong></div><div class="metric">Registres de staff<strong>'+staff.length+'</strong></div></div><h3>Plantilla</h3>'+(people.length?table(people,false):'<p class="muted">Sense jugadors visibles o amb permisos pendents.</p>')+'<h3>Staff tècnic</h3>'+(staff.length?table(staff,true):'<p class="muted">Sense staff visible o amb permisos pendents.</p>')+'<p class="notice">Els delegats només tindran presències i sancions oficials; sense notes ni entrada d’estadístiques. Les dades de staff encara no identifiquen de manera fiable la funció concreta.</p></section>'}
 const visible=clubTeams.filter(t=>(!selectedCategory||t.category===selectedCategory)&&(!$('filter').value||[t.name,t.category].join(' ').toLowerCase().includes($('filter').value.toLowerCase())));
 return '<section><h2>Igualada Hoquei Club · Equips 2026/27</h2><div class="grid"><div class="metric">Equips visibles<strong>'+clubTeams.length+'</strong></div><div class="metric">Categories visibles<strong>'+categories.length+'</strong></div><div class="metric">Registres de plantilla accessibles<strong>'+clubRoster.filter(x=>x.role==='player').length+'</strong></div><div class="metric">Registres de staff accessibles<strong>'+clubRoster.filter(x=>x.role==='staff').length+'</strong></div></div>'+(clubLoadError?'<p class="notice">'+esc(clubLoadError)+'</p>':'')+'<p class="small muted">Només equips del club, segons els permisos de la sessió. Els rivals no es mostren com a equips propis.</p>'+(selectedCategory?'<p>'+btn('Totes les categories','clubcategory','')+'</p>':'')+'<div class="tablewrap"><table><tr><th>Categoria</th><th>Equip</th><th>Jugadors</th><th>Staff</th><th>Estat</th></tr>'+visible.map(t=>{let rs=federationRosterFor(t.id);return '<tr><td>'+btn(t.category,'clubcategory',t.category)+'</td><td>'+btn(t.name,'clubteam',t.id)+'</td><td>'+rs.filter(r=>r.role==='player').length+'</td><td>'+rs.filter(r=>r.role==='staff').length+'</td><td>'+esc(t.verification_status||'Pendent')+'</td></tr>'}).join('')+'</table></div>'+(clubTeams.length===0?'<p class="notice">No hi ha equips visibles amb els permisos actuals. Les dades federatives poden estar importades, però cal que l’administrador autoritzi l’accés al club a Supabase.</p>':'')+'</section>'
}

/* Sort any visible data table by clicking its column header.
   First click ascends; second descends. Sort state is retained per view/table. */
const tableSort=new Map();
function sortableTables(){
 document.querySelectorAll('#content table').forEach((table,index)=>{
  const headers=[...table.querySelectorAll('tr:first-child th')];
  if(!headers.length)return;
  const key=[tab,selectedMatch||'all',selectedClubTeam||'',selectedFederationPerson||'',index].join(':');
  const sort=tableSort.get(key);
  const sortRows=(column,direction)=>{
   const tbody=table.querySelector('tbody')||table;
   const rows=[...tbody.querySelectorAll('tr')].filter(row=>row.querySelectorAll('td').length);
   const value=row=>{const cell=row.querySelectorAll('td')[column];return cell?.querySelector('[data-sort]')?.getAttribute('data-sort')??cell?.textContent.trim()??''};
   const parse=v=>{
    try{const pair=JSON.parse(v);if(Array.isArray(pair)&&pair.length===2&&pair.every(n=>Number.isFinite(Number(n))))return {type:'number',value:Number(pair[0])*10000+Number(pair[1])}}catch{}
    const time=v.match(/^(\d+):(\d{2})$/);
    if(time)return {type:'number',value:Number(time[1])*60+Number(time[2])};
    const date=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if(date)return {type:'number',value:Date.UTC(+date[3],+date[2]-1,+date[1])};
    const n=v.replace(/\s/g,'').replace(',','.');
    if(/^[+-]?\d+(?:\.\d+)?$/.test(n))return {type:'number',value:Number(n)};
    return {type:'text',value:v};
   };
   rows.sort((a,b)=>{
    const x=parse(value(a)),y=parse(value(b));
    const result=x.type==='number'&&y.type==='number'?x.value-y.value:String(x.value).localeCompare(String(y.value),'ca',{numeric:true,sensitivity:'base'});
    return direction==='asc'?result:-result;
   });
   rows.forEach(row=>tbody.appendChild(row));
   headers.forEach((h,i)=>{h.setAttribute('aria-sort',i===column?(direction==='asc'?'ascending':'descending'):'none');const arrow=h.querySelector('.sort-arrow');if(arrow)arrow.textContent=i===column?(direction==='asc'?' ▲':' ▼'):' ↕'});
  };
  headers.forEach((th,column)=>{
   th.style.cursor='pointer';
   th.title='Ordenar aquesta columna (ascendent / descendent)';
   th.setAttribute('tabindex','0');
   th.setAttribute('role','button');
   th.setAttribute('aria-label','Ordenar per '+th.textContent.trim());
   const arrow=document.createElement('span');arrow.className='sort-arrow';arrow.textContent=' ↕';arrow.setAttribute('aria-hidden','true');th.appendChild(arrow);
   const toggle=()=>{const prev=tableSort.get(key);const direction=prev?.column===column&&prev.direction==='asc'?'desc':'asc';tableSort.set(key,{column,direction});sortRows(column,direction)};
   th.addEventListener('click',toggle);
   th.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle()}});
  });
  if(sort&&sort.column<headers.length)sortRows(sort.column,sort.direction);
 });
}

function renderLegacy(){if(tab==='club'||tab==='admin')syncFilterMode();const ms=filtered(),m=matches.find(x=>x.id===selectedMatch&&hasHistoryMatch(x.id)),rosters=aggregateRoster(ms);let out='';if(tab==='club')out=renderClub();if(tab==='admin'&&isPlatformAdmin){out='<section><h2>Superadministració · Consulta i diagnòstic</h2><p class="notice">Accés global de lectura. Les dades privades es mantenen segregades per club. Les correccions encara no estan habilitades des d’aquest panell.</p><div class="grid"><div class="metric">Clubs visibles<strong>'+clubList.length+'</strong></div><div class="metric">Equips del club seleccionat<strong>'+clubTeams.length+'</strong></div><div class="metric">Partits pilot visibles<strong>'+matches.length+'</strong></div></div><h3>Seleccionar club</h3><div class="tablewrap"><table><tr><th>Club</th><th>Acció</th></tr>'+clubList.map(c=>'<tr><td>'+esc(c.name)+'</td><td>'+btn('Consultar equips','adminclub',c.id)+'</td></tr>').join('')+'</table></div><p class="small muted">La selecció només canvia el context de consulta. No transfereix dades entre clubs ni modifica registres.</p></section>'}if(tab==='resum')out=renderSummary(ms);if(tab==='partits')out=m?renderMatch(m):'<section><h2>Historial de partits</h2>'+renderMatches(ms)+'</section>';if(tab==='equip'&&selectedTeam){const ownMatches=ms.filter(x=>[teamName(x,'home'),teamName(x,'away')].includes(selectedTeam));out='<section><h2>Equip · '+esc(selectedTeam)+'</h2><p class="muted">Partits i jugadors disponibles en l’historial autoritzat del club.</p>'+renderMatches(ownMatches)+'<h3>Plantilla</h3>'+renderPlayerTable(aggregateRoster(ownMatches).filter(p=>p.records.some(r=>teamName(r.match,p.side)===selectedTeam)))+'</section>'}else if(tab==='equip'&&selectedCategory){const categoryMatches=ms.filter(x=>category(x)===selectedCategory);const names=[...new Set(categoryMatches.flatMap(x=>[teamName(x,'home'),teamName(x,'away')]))];out='<section><h2>Categoria · '+esc(selectedCategory)+'</h2><p class="muted">Equips de l’IHC: pendent de sincronització de l’inventari federatiu complet. Es mostren només equips amb partits autoritzats, sense incorporar rivals com a equips propis.</p>'+renderMatches(categoryMatches)+'</section>'}else if(tab==='equip')out=m?'<section><h2>Plantilla · '+esc(matchTitle(m))+'</h2>'+renderPlayerTable(roster(m).map(p=>({key:p.id,name:p.name,num:p.num,side:p.side,records:[{match:m,player:p}]})))+'</section>':'<section><h2>Plantilles dels partits seleccionats</h2>'+renderPlayerTable(rosters)+'</section>';if(tab==='jugadors'){const p=rosters.find(p=>p.key===selectedPlayer)||rosters.find(p=>p.records.some(r=>r.player.id===selectedPlayer));out=p?renderPlayer(p):'<section><h2>Jugadors</h2>'+renderPlayerTable(rosters)+'</section>'}if(tab==='comparar')out=renderComparison(ms);if(tab==='auditoria')out=m?renderAudit(m):'<section><h2>Revisió postpartit</h2><p>Selecciona un partit per consultar el motor de conciliació.</p>'+renderMatches(ms)+'</section>';$('content').innerHTML=out||'<section>No hi ha dades disponibles amb aquests filtres.</section>';$('tabs').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));sortableTables()}
function populateLegacy(){
 const clubMode=tab==='club'||tab==='admin';
 const values={
  season:clubMode?['2026/2027']:[...new Set(matches.filter(m=>hasHistoryMatch(m.id)).map(season))].sort().reverse(),
  category:clubMode?[...new Set(clubTeams.map(t=>t.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ca')):[...new Set(matches.filter(m=>hasHistoryMatch(m.id)).map(category))].sort(),
  team:clubMode?clubTeams.filter(t=>!selectedCategory||t.category===selectedCategory).map(t=>({value:t.id,label:t.category+' · '+t.name})): [...new Set(matches.filter(m=>hasHistoryMatch(m.id)).flatMap(m=>[teamName(m,'home'),teamName(m,'away')]))].sort().map(v=>({value:v,label:v}))
 };
 for(const id of ['season','category','team']){
  const el=$(id),previous=el.value;
  const options=(id==='team'?values[id]:values[id].map(v=>({value:v,label:v})));
  el.innerHTML='<option value="all">'+(id==='team'?'Tots': 'Totes')+'</option>'+options.map(o=>'<option value="'+esc(o.value)+'">'+esc(o.label)+'</option>').join('');
  if(options.some(o=>o.value===previous))el.value=previous;
 }
 $('match').innerHTML='<option value="all">Tots els partits</option>'+matches.filter(m=>hasHistoryMatch(m.id)).map(m=>'<option value="'+esc(m.id)+'">'+esc(matchTitle(m))+'</option>').join('');
 $('category').value=clubMode&&selectedCategory||'all';
 $('team').value=clubMode&&selectedClubTeam||'all';
}
function syncFilterModeLegacy(){
 const clubMode=tab==='club'||tab==='admin';
 $('match').closest('label').classList.toggle('hidden',clubMode);
 $('category').closest('label').querySelector('select').title=clubMode?'Categories oficials dels equips del club':'Categories dels partits enregistrats';
 populate();
}
function wireLegacy(){for(let id of ['season','category','team','match'])$(id).onchange=()=>{if(tab==='club'||tab==='admin'){if(id==='category'){selectedCategory=$('category').value==='all'?null:$('category').value;selectedClubTeam=null;selectedFederationPerson=null}else if(id==='team'){selectedClubTeam=$('team').value==='all'?null:$('team').value;selectedFederationPerson=null}else if(id==='season'){selectedCategory=null;selectedClubTeam=null;selectedFederationPerson=null}render();return}selectedMatch=$('match').value==='all'?null:$('match').value;selectedPlayer=null;render()};$('filter').oninput=render;$('tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(!b)return;tab=b.dataset.tab;selectedPlayer=null;selectedTeam=null;selectedCategory=null;selectedClubTeam=null;selectedFederationPerson=null;syncFilterMode();render()};$('content').onclick=e=>{const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,id=b.dataset.id;if(a==='match'||a==='audit'||a==='roster'){selectedMatch=id;selectedTeam=null;selectedCategory=null;tab=a==='audit'?'auditoria':a==='roster'?'equip':'partits';$('match').value=id;history.replaceState(null,'','?match='+encodeURIComponent(id));render()}if(a==='adminclub'){selectedAdminClub=id;paintHistoryClub(clubList.find(club=>club.id===id)?.name);selectedClubTeam=null;selectedFederationPerson=null;selectedCategory=null;tab='club';loadClubCatalog().then(()=>{syncFilterMode();render()}).catch(e=>{$('status').textContent=e.message})}if(a==='clubteam'){selectedClubTeam=id;selectedFederationPerson=null;selectedCategory=null;tab='club';render()}if(a==='clubperson'){selectedFederationPerson=id;tab='club';render()}if(a==='clubcategory'){selectedCategory=id||null;selectedClubTeam=null;selectedFederationPerson=null;tab='club';render()}if(a==='clubback'){selectedClubTeam=null;selectedFederationPerson=null;selectedCategory=null;tab='club';render()}if(a==='player'){selectedPlayer=id;tab='jugadors';render()}if(a==='team'){selectedTeam=id;selectedCategory=null;selectedMatch=null;$('match').value='all';tab='equip';render()}if(a==='category'){selectedCategory=id;selectedTeam=null;selectedMatch=null;$('match').value='all';tab='equip';render()}if(a==='compareadd'){comparePlayers=[...new Set([...comparePlayers,id])].slice(0,4);tab='comparar';selectedPlayer=null;render()}if(a==='addpicked'){const v=$('comparePicker')?.value;if(v)comparePlayers=[...new Set([...comparePlayers,v])].slice(0,4);render()}if(a==='compareremove'){comparePlayers=comparePlayers.filter(x=>x!==id);render()}if(a==='clearcompare'){comparePlayers=[];render()}}}
async function loadClubCatalogLegacy(){
 const t=await db.from('teams').select('id,club_id,season_id,name,category,verification_status,short_name').eq('club_id',selectedAdminClub).order('category').order('name');
 if(t.error)throw t.error;
 clubTeams=t.data||[];
 const ids=clubTeams.map(x=>x.id);
 clubEntries=[];clubRoster=[];clubLoadError='';
 if(!ids.length)return;
 const e=await db.from('federation_team_entries').select('id,club_team_id,display_name').in('club_team_id',ids);
 if(e.error){clubLoadError=e.error.message;return}
 clubEntries=e.data||[];
 const entryIds=clubEntries.map(x=>x.id);
 if(!entryIds.length)return;
 for(let i=0;i<entryIds.length;i+=100){
  const rr=await db.from('federation_team_roster').select('id,entry_id,player_id,staff_person_id,external_person_id,display_name,role,shirt_number').in('entry_id',entryIds.slice(i,i+100)).range(0,1999);
  if(rr.error){clubLoadError=rr.error.message;break}
  clubRoster.push(...(rr.data||[]));
 }
}
async function historyRows(table,columns,key,matchColumn,ids){
 if(!isPlatformAdmin&&!ids.length)return [];
 const rows=[];
 for(let start=0;;start+=500){
  let query=db.from(table).select(columns).order(key).range(start,start+499);
  if(!isPlatformAdmin)query=query.in(matchColumn,ids);
  const {data,error}=await query;
  if(error)throw error;
  rows.push(...data);
  if(data.length<500)return rows;
 }
}

async function readPlatformAccess(){
 const result=await db.rpc('is_platform_superadmin');
 if(result.error?.code!=='PGRST202')return result.data===true;
 const fallback=await db.rpc('club_setup_access',{});
 return fallback.data?.global_admin===true;
}

async function loadVisibleClubs(){
 const result=await db.from('clubs').select('id,name,short_name').order('name');
 if(result.error?.code==='42703')return db.from('clubs').select('id,name').order('name');
 return result;
}

async function init(){
 [{profileLink},{catalogueCard,handleMatchCards,matchCards,newMatchCardState}]=await Promise.all([import('./profile-links.js'),import('./match-cards.js')]);

 const {excludedClubs, excludedMatches}=await import('./pilot-visibility.js');
 const {isIgualadaName}=await import('./pilot-igualada.js');
 ({applyWorkspaceSkin:paintHistoryClub}=await import('./workspace-skin.js'));
 ({searchVisibleSportsRows}=await import('./sport-ui-integration.js'));
 ({renderTeamProfileView,renderCompetitionCenterView,renderPlayerProfileView,renderStaffProfileView}=await import('./sport-center-views.js'));
 const {data:{user}}=await db.auth.getUser();
 if(!user){$('status').textContent='Inicia sessió des del Centre de partit per consultar les dades privades.';return;}
 const [memberResponse,adminCheck,clubsResponse]=await Promise.all([
  db.from('pilot_members').select('match_id,role').eq('user_id',user.id),
  readPlatformAccess(),
  loadVisibleClubs()
 ]);
 if(memberResponse.error)throw memberResponse.error;
 if(clubsResponse.error)throw clubsResponse.error;
 members=memberResponse.data||[];
 isPlatformAdmin=adminCheck;
 clubList=(clubsResponse.data||[]).filter(club=>!excludedClubs.has(club.id));
 const requestedClub=new URLSearchParams(location.search).get('club');
 const defaultClub=[...clubList].sort((a,b)=>a.name.localeCompare(b.name,'ca')||a.id.localeCompare(b.id))[0];
 selectedAdminClub=(isPlatformAdmin?(clubList.find(c=>c.id===requestedClub)||
  clubList.find(c=>c.short_name==='IHC'||isIgualadaName(c.name))):null)?.id||defaultClub?.id||null;
 const initialClub=clubList.find(club=>club.id===selectedAdminClub);
 if(initialClub)paintHistoryClub(initialClub.name,{club_id:initialClub.id});
 if(isPlatformAdmin){
  const adminTab=document.createElement('button');
  adminTab.dataset.tab='admin';
  adminTab.textContent='Superadministració';
  $('tabs').appendChild(adminTab);
 }
 const ids=[...memberIds()];
 if(!isPlatformAdmin&&!ids.length)$('status').textContent='Comprovant el catàleg del club…';
 let ownership;
 [matches,sources,states,players,allEvents,ownership]=await Promise.all([
  historyRows('pilot_matches','id,title,home_team,away_team,starts_at,status','id','id',ids),
  historyRows('federation_match_sources','match_id,federation,competition_id,season_id,federation_match_id,federation_url,home_name,away_name,official_data','match_id','match_id',ids),
  historyRows('pilot_operator_state','match_id,state','match_id','match_id',ids),
  historyRows('pilot_players','id,match_id,team,dorsal,full_name,federation_player_id','id','match_id',ids),
  historyRows('pilot_events','id,match_id,event_type,team,player_label,payload,related_event_id,match_second,created_at','id','match_id',ids),
  historyRows('stats_matches','match_id,club_id,season_id','match_id','match_id',ids)
 ]);
 matchOwners=new Map(ownership.map(row=>[row.match_id,row]));
 matches=matches.filter(match=>!excludedMatches.has(match.id));
 allEvents=allEvents.filter(event=>!excludedMatches.has(event.match_id));
 const operationalCount=matches.length;
 allEvents.sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id));
 active=effectiveRows(allEvents);
 await loadClubCatalog();
 syncFilterMode();
 wire();
 const requestedTab=location.hash.slice(1);
 if(['club','equip','resum','partits','jugadors','comparar','auditoria'].includes(requestedTab)){
  tab=requestedTab;
  syncFilterMode();
 }
 const requested=new URLSearchParams(location.search).get('match');
 if(requested&&matches.some(m=>m.id===requested&&(m._officialOnly||hasHistoryMatch(m.id)))){
  selectedMatch=requested;
  $('match').value=requested;
  tab='partits';
 }
 $('status').textContent=(isPlatformAdmin?'Superadministrador global · ':'')+operationalCount+' partits autoritzats · '+active.length+' incidències vigents · consulta privada';
 render();
}
document.addEventListener('DOMContentLoaded',()=>init().catch(e=>{$('status').textContent='No s’han pogut carregar les dades: '+e.message}));
