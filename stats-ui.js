import {mountVideoPlaybackControls,renderVideoBookmarks} from './video-studio-controls.js';
import {ACTIONS,CATEGORIES,action,fmt,parseTime,effectiveEvents,aggregate,eventCsv,csv} from './stats-model.js';
import {AnalysisClock} from './stats-clock.js';
import {StatsStore} from './stats-store.js?v=temporary1';
import {StatsStoreAnalyticsAdapter} from './video-stats-integration.js';
import {StatsLiveSync} from './stats-realtime.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const requiredPlayer=code=>['assist','player_in','player_out'].includes(code)||action(code)?.category==='goalkeeper';
const keeperMetrics=[['saves','Aturades'],['goalsConceded','Gols encaixats'],['keeperTargets','Xuts a porteria registrats'],['reboundsConceded','Rebuigs concedits'],['secondInterventions','Segones intervencions'],['keeperExitsComplete','Sortides correctes'],['keeperExitsFailed','Sortides fallades']];
const seasonMetrics=[['goals','Gols'],['assists','Assistències'],['shots','Xuts'],['passes','Passades'],['recoveries','Recuperacions'],['losses','Pèrdues'],...keeperMetrics];
const value=v=>v===null||v===undefined?'No registrat':String(v);
const percent=v=>v===null||v===undefined?'—':v+'%';
const options=(items,current)=>items.map(([id,label])=>`<option value="${esc(id)}" ${id===current?'selected':''}>${esc(label)}</option>`).join('');
export function normalizeVideoUrl(value){
 const text=String(value??'').trim();if(!text)return '';
 if(text.length>2000)throw Error('L’enllaç del vídeo és massa llarg.');
 let url;try{url=new URL(text);}catch{throw Error('Utilitza un enllaç HTTP o HTTPS sense credencials.');}
 if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw Error('Utilitza un enllaç HTTP o HTTPS sense credencials.');
 return url.href;
}
export function mountStats({db,getOfficialClock=()=>({ms:0,period:1}),onProfile=()=>{}}){
 const root=document.getElementById('statsRoot');if(!root)return {open:async()=>{}};
 const $=id=>root.querySelector('#'+id);
 root.innerHTML=`<section class="panel"><h2>Estadístiques del partit</h2><div id="statsIdentity" class="stats-meta"></div><p id="statsOfficial" class="notice"></p><p id="statsMessage" class="stats-status" role="status" aria-live="polite">Selecciona un partit autoritzat.</p><p id="statsTemporaryNotice" class="notice" role="status" hidden></p><div id="statsSync" class="stats-meta" aria-live="polite"></div><div id="statsLive" class="stats-meta" role="status" aria-live="polite" hidden></div><div id="statsOutbox"></div><div class="stats-toolbar"><button id="statsRecoverSegment" type="button" hidden>Recupera el tram pendent</button><button id="statsRetry" type="button">Reintenta desament</button><button id="statsSave" type="button">Desa sessió</button><button id="statsRestore" type="button" hidden>Recupera còpia local del rellotge</button></div></section>
 <div id="statsContent" hidden><div id="statsOwnSetup" class="panel" hidden><p>Activa el registre amb el teu compte durant vuit hores, només per a aquest partit. Les accions es desaran al partit i es podran anul·lar des de l’historial.</p><button id="statsOwnStart" class="primary" type="button">Activa el meu registre (8 h)</button></div><div class="stats-tabs" role="group" aria-label="Vista estadística"><button data-stats-view="record">Registre</button><button data-stats-view="report">Globals i individuals</button><button data-stats-view="evolution">Comparació i evolució</button><button data-stats-view="access" id="statsAccessTab">Operadors</button></div>
 <section id="statsRecord"><div class="panel"><h2>Cronòmetre d’anàlisi manual</h2><p class="muted">Independent del rellotge oficial. El vídeo es controla manualment. Pausar o ajustar no afegeix temps de possessió. En recuperar la sessió, el rellotge queda pausat.</p><div class="stats-toolbar"><label>Mode <select id="statsMode"><option value="video">Vídeo en diferit</option><option value="live">Partit en directe</option></select></label><label>Període <select id="statsPeriod">${options(Array.from({length:8},(_,i)=>[String(i+1),'P'+(i+1)]),'1')}</select></label><strong id="statsClock" class="clock">00:00</strong><button id="statsPlay" class="primary" type="button">▶ Inicia anàlisi</button><button id="statsBack" type="button">−10 s</button><button id="statsForward" type="button">+10 s</button><label>Temps jugat <input id="statsTime" placeholder="mm:ss" inputmode="numeric" size="7" maxlength="7"></label><button id="statsAdjust" type="button">Ajusta</button><button id="statsCopyClock" type="button">Copia temps oficial</button></div>
 <p id="statsTvGuide" class="muted" hidden>Vídeo a la TV: controla la gravació amb el comandament i pausa o reprèn també aquest cronòmetre. Indica el temps jugat del període: en una part de 25 minuts, si a la TV en resten 18:30, introdueix 06:30. <a id="statsTvVideoLink" target="_blank" rel="noopener noreferrer" hidden>Obre la gravació</a></p>
 <details><summary>Estudi de vídeo</summary><div class="stats-toolbar"><label>Enllaç extern <input id="statsVideoUrl" type="url" placeholder="https://…" maxlength="2000"></label><button id="statsVideoSave" type="button">Desa enllaç</button><a id="statsVideoLink" target="_blank" rel="noopener noreferrer" hidden>Obre vídeo</a><label>Fitxer d’aquest dispositiu <input id="statsVideoFile" type="file" accept="video/*"></label></div><p class="muted">El fitxer es reprodueix al dispositiu i no es puja al servidor. Cal tornar-lo a seleccionar en reobrir.</p><video id="statsVideo" class="stats-video" controls hidden></video><div id="statsPlaybackControls" class="stats-toolbar" hidden></div></details>
 <details id="statsBookmarks"><summary>Marcadors d’anàlisi de vídeo</summary><button id="statsBookmarkAdd" type="button">Marca aquest punt</button><p class="muted" id="statsBookmarkCount"></p><ul id="statsBookmarkList"></ul></details>
 <div class="stats-possession" aria-label="Possessió observada"><button data-possession="home" type="button">Local</button><button data-possession="disputed" type="button">En disputa</button><button data-possession="away" type="button">Visitant</button></div><p id="statsPossession" class="muted">Sense temps de possessió observat.</p></div>
 <div class="panel"><div class="stats-toolbar"><h2>Registre d’accions</h2><button data-stats-side="home" type="button">Local</button><button data-stats-side="away" type="button">Visitant</button></div><div class="stats-toolbar"><label>Sistema <select id="statsScope"><option value="team">Equip · un toc per acció</option><option value="player">Individual</option></select></label><label id="statsOrderLabel" hidden>Via <select id="statsOrder"><option value="player_first">Jugador → Acció</option><option value="action_first">Acció → Jugador</option></select></label><label>Categoria <select id="statsCategory">${options(Object.entries(CATEGORIES).filter(([id])=>id!=='possession'),'pass')}</select></label></div><p id="statsSelection" class="notice"></p><div id="statsPlayers" class="stats-players"></div><div id="statsActions" class="stats-actions"></div><p class="muted">Una acció individual compta també per a l’equip. Per atribuir una acció ja registrada, corregeix-la a l’historial. Els xuts i els gols són observacions diferents: un gol oficial no pressuposa un xut observat.</p></div></section>
 <section id="statsReport" hidden><div class="panel"><h2>Comparativa del partit · dades observades</h2><p class="muted">«No registrat» indica que falta observació; un zero requereix observació o cobertura completa declarada. Els percentatges descriuen només la mostra registrada. La possessió inclou el temps en disputa en el denominador i mostra el temps observat.</p><div id="statsTeamReport" class="stats-table-wrap"></div></div><div class="panel"><h2>Estadístiques individuals</h2><p class="muted">Participació calculada només amb entrades i sortides completes del mateix període; sense deduccions per noms o minuts oficials.</p><div id="statsPlayerReport" class="stats-table-wrap"></div></div><div class="panel" id="statsCoveragePanel"><h2>Cobertura revisada</h2><p class="muted">Marca una categoria completa només després de revisar tot el partit per a l’equip seleccionat. Això permet distingir zero de dades absents.</p><div class="stats-toolbar"><label>Equip <select id="statsCoverageSide"><option value="home">Local</option><option value="away">Visitant</option></select></label><label>Categoria <select id="statsCoverageCategory">${options(Object.entries(CATEGORIES),'pass')}</select></label><button id="statsCoverageComplete">Marca completa</button><button id="statsCoveragePartial">Marca parcial</button></div><div id="statsCoverageList" class="stats-meta"></div></div></section>
 <section id="statsEvolution" class="panel" hidden><h2>Comparació entre partits i evolució</h2><p class="muted">Només partits autoritzats. Les identitats individuals es relacionen pel codi federatiu dins de la mateixa federació, mai pel nom.</p><button id="statsLoadEvolution">Carrega partits autoritzats</button><label>Equip <select id="statsEvolutionTeam"><option value="">Selecciona equip</option></select></label><label>Jugador <select id="statsEvolutionPlayer"><option value="">Equip complet</option></select></label><button id="statsExportSeason" disabled>Exporta l’informe de temporada (CSV)</button><div id="statsEvolutionReport" class="stats-table-wrap"></div></section>
 <section id="statsAccess" class="panel" hidden><h2>Assignacions temporals</h2><p class="muted">Utilitza el UUID d’un usuari ja existent i verificat. Aquest panell no crea comptes. Les categories, equips i jugadors assignats es comproven a cada escriptura. Els àmbits de registre no poden solapar-se; la consulta sí que pot compartir-se.</p><form id="statsGrantForm"><div class="stats-grid"><label>UUID d’usuari <input id="statsGrantUser" required pattern="[0-9a-fA-F-]{36}" maxlength="36"></label><label>Rol <select id="statsGrantRole"><option value="operator">Operador estadístic</option><option value="viewer">Consulta</option><option value="primary" id="statsGrantPrimary">Operador principal</option></select></label><label>Caducitat · hora del dispositiu <input id="statsGrantExpiry" type="datetime-local" required></label><label>Equip observat <select id="statsGrantSide"><option value="both">Tots dos + disputa</option><option value="home">Local</option><option value="away">Visitant</option></select></label></div><h3>Categories de registre</h3><div id="statsGrantCategories" class="stats-checks">${Object.entries(CATEGORIES).map(([code,label])=>`<label><input type="checkbox" name="grantCategory" value="${code}">${esc(label)}</label>`).join('')}</div><h3>Jugadors autoritzats</h3><p class="muted">Sense selecció: equip i tots els jugadors del costat assignat. Amb selecció: només accions d’aquests jugadors.</p><div id="statsGrantPlayers" class="stats-checks"></div><button class="primary" type="submit">Desa assignació</button></form><div id="statsAssignmentList"></div><section id="statsTemporaryAdmin" hidden><h3>Accés extern al Mode Avançat</h3><p class="muted">Només aquest partit. Compte autenticat existent; no canvia rols ni permisos oficials. Durada proposada: 24 h; màxim: 7 dies.</p><form id="statsTemporaryForm"><div class="stats-grid"><label>UUID del compte verificat <input id="statsTemporaryUser" required pattern="[0-9a-fA-F-]{36}" maxlength="36"></label><label>Equip <select id="statsTemporaryTeam" required></select></label><label>Inici · hora del dispositiu <input id="statsTemporaryStart" type="datetime-local" required></label><label>Caducitat · hora del dispositiu <input id="statsTemporaryEnd" type="datetime-local" required></label><label>Costat observat <select id="statsTemporarySide"><option value="home">Local</option><option value="away">Visitant</option><option value="both">Tots dos + disputa</option></select></label></div><div class="stats-checks">${Object.entries(CATEGORIES).map(([code,label])=>`<label><input type="checkbox" name="temporaryCategory" value="${code}">${esc(label)}</label>`).join('')}</div><button type="submit" class="primary">Autoritza aquest partit</button></form><div id="statsTemporaryList"></div></section></section>
 <section class="panel"><h2>Historial analític i exportació</h2><div class="stats-toolbar"><button id="statsUndo">Desfés darrera acció pròpia</button><button id="statsExport">Exporta CSV</button><button id="statsExportJson">Exporta JSON d’auditoria</button><label><input id="statsShowVoided" type="checkbox"> Mostra anul·lades</label></div><p class="muted">Les incidències del registre de partit es mostren com a referències. Corregir-les aquí només canvia l’anàlisi. Els informes federatius agregats no s’importen com si fossin accions individuals.</p><div id="statsHistory" class="feed"></div></section></div>
 <dialog id="statsEdit" class="stats-dialog"><form id="statsEditForm"><h2>Correcció analítica</h2><p class="muted">Es conserva la revisió anterior. El registre oficial no canvia.</p><label>Equip <select id="statsEditSide"><option value="home">Local</option><option value="away">Visitant</option><option value="disputed">En disputa · possessió</option></select></label><label>Jugador <select id="statsEditPlayer"></select></label><label>Acció <select id="statsEditAction">${options(ACTIONS.map(a=>[a.code,a.label]),'pass_complete')}</select></label><label>Assistència del gol <select id="statsEditAssist"></select></label><label>Període <select id="statsEditPeriod">${options(Array.from({length:8},(_,i)=>[String(i+1),'P'+(i+1)]),'1')}</select></label><label>Temps jugat <input id="statsEditTime" required placeholder="mm:ss"></label><label id="statsEditDurationLabel">Durada observada (segons) <input id="statsEditDuration" type="number" min="0.001" step="0.001"></label><label>Nota de correcció <textarea id="statsEditNote" maxlength="500"></textarea></label><div class="stats-toolbar"><button class="primary" type="submit">Desa correcció</button><button id="statsEditCancel" type="button">Cancel·la</button></div></form><div id="statsEditMessage" role="status"></div></dialog>`;
 let pendingRecovery=null,recordingTouched=false,temporaryRequest=null,temporaryRows=[],temporaryExpiryShown=null;
 let opened=false,clock=new AnalysisClock(),roster=[],names={home:'Local',away:'Visitant'},title='',side='home',playerId=null,pendingAction=null,view='record',editing=null,videoObject=null,sessionBusy=false,sessionConflict=false,ownSetupBusy=false,lastSave=0,lastClick=null,evolution=null,disposed=false;
 const store=new StatsStore(db,{onChange:()=>{if(opened)draw();}});
 const analytics=new StatsStoreAnalyticsAdapter(store);
 const message=(text,error=false)=>{$('statsMessage').textContent=text;$('statsMessage').dataset.error=String(error);};
 const live=new StatsLiveSync(db,{refresh:async()=>{await store.refresh();return !!store.access.read;},onChange:()=>drawLive(),onError:e=>message('Actualització en directe pendent: '+e.message,true)});
 const run=fn=>async(...args)=>{try{await fn(...args);}catch(e){message(e.message||String(e),true);}};
 function activeAssignments(){const existing=store.assignments.filter(a=>!a.revoked_at&&Date.parse(a.expires_at)>Date.now());const t=store.access.temporary;if(store.access.read&&t?.active===true&&Date.parse(t.expires_at)>Date.now()&&Date.parse(t.starts_at)<=Date.now())existing.push({id:'temporary:'+t.id,user_id:store.uid,role:'operator',actions:t.actions,categories:[...new Set(t.actions.map(code=>action(code)?.category).filter(Boolean))],sides:t.sides,player_ids:t.player_ids,expires_at:t.expires_at});return existing;}
 function writable(){return store.access.read&&activeAssignments().some(a=>a.user_id===store.uid&&['primary','operator'].includes(a.role));}
 function allowed(code,whichSide=side,whichPlayer=playerId){
  if(pendingRecovery)return false;
  const category=action(code)?.category;
  return activeAssignments().some(a=>a.user_id===store.uid&&['primary','operator'].includes(a.role)&&(a.role==='primary'||((!a.actions||a.actions.includes(code))&&a.categories.includes(category)&&a.sides.includes(whichSide)&&(!a.player_ids.length||a.player_ids.includes(whichPlayer))))&&!activeAssignments().some(o=>o.user_id!==store.uid&&o.role==='operator'&&o.categories.includes(category)&&o.sides.includes(whichSide)&&(!o.player_ids.length||o.player_ids.includes(whichPlayer))));
 }
 const currentEvents=()=>effectiveEvents(store.optimistic(),store.official);
 const playerLabel=id=>{const p=roster.find(p=>p.id===id);return p?'#'+p.dorsal+' '+p.full_name:id?'Identitat '+id:'Equip / sense jugador';};
 const eventOwner=e=>e.readonly?store.access.manage:store.access.manage||(e.operator_id===store.uid&&allowed(e.action,e.side,e.player_id));
 const download=(content,name,type)=>{const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 async function saveSession(){if(!writable()||sessionBusy||sessionConflict||pendingRecovery)return;recordingTouched=true;sessionBusy=true;try{await analytics.saveVideoSessionState({clock});lastSave=Date.now();message('Sessió desada al servidor.');}catch(e){if(e.code==='40001'){clock.pause();sessionConflict=true;$('statsRestore').hidden=false;message('Un altre dispositiu ha desat aquest rellotge. La còpia local es conserva: revisa-la abans de recuperar-la.',true);}else message('Rellotge conservat localment; desament compartit pendent: '+e.message,true);}finally{sessionBusy=false;drawClock();}}
 async function chunks(items){if(items.length)recordingTouched=true;for(const segment of items){if(segment.duration_ms<=0)continue;await analytics.recordEvent({...segment,origin:clock.mode,validation:'recorded',player_id:null,assist_player_id:null});}drawReports();}
 async function pause(){const observed=clock.pause();drawClock();await chunks(observed);await saveSession();}
 function setView(next){view=next;draw();if(next!=='record'&&clock.running)pause().catch(e=>message(e.message,true));}
 function drawClock(){
  let videoHref='';try{videoHref=normalizeVideoUrl(clock.videoUrl);}catch{}for(const id of ['statsTvVideoLink','statsVideoLink']){$(id).hidden=!videoHref;$(id).href=videoHref||'';}
  const official=getOfficialClock();$('statsOfficial').hidden=!store.access.read;$('statsOfficial').textContent='Marcador de registre: '+(official.home??'—')+' – '+(official.away??'—')+' · P'+official.period+' · '+fmt(official.remaining_ms??0)+' · '+(official.status||'Consulta');
  $('statsTvGuide').hidden=clock.mode!=='video';$('statsClock').textContent=fmt(clock.ms);$('statsPlay').textContent=clock.running?'⏸ Pausa anàlisi':'▶ Inicia anàlisi';$('statsMode').value=clock.mode;$('statsPeriod').value=String(clock.period);
  for(const id of ['statsPlay','statsBack','statsForward','statsTime','statsAdjust','statsCopyClock','statsMode','statsPeriod'])$(id).disabled=!writable()||sessionConflict||!!pendingRecovery;
  root.querySelectorAll('[data-possession]').forEach(b=>{b.setAttribute('aria-pressed',String(clock.possession===b.dataset.possession));b.disabled=!clock.running||!allowed('possession',b.dataset.possession,null);b.textContent=b.dataset.possession==='disputed'?'En disputa':names[b.dataset.possession];});
 }
 function drawLive(){
  const status=$('statsLive');status.hidden=!opened||disposed||!store.access.read;if(status.hidden)return;
  const state=live.snapshot(),labels={idle:'sense connexió en directe',connecting:'connectant…',connected:'establerta',reconnecting:'reconnectant…'};
  const text='Connexió compartida: '+labels[state.status]+'. '+(state.lastUpdateAt===null?'Pendent de rebre un canvi en directe.':'Darrera actualització en directe: '+new Date(state.lastUpdateAt).toLocaleTimeString('ca-ES',{timeZone:'Europe/Madrid'})+'.')+(state.status==='connected'?'':' Es reintenta l’actualització cada 15 s.');
  if(status.textContent!==text)status.textContent=text;
 }
 function draw(){
  drawBookmarks();
  drawLive();
  const temp=store.access.temporary,expired=temp&&Date.parse(temp.expires_at)<=Date.now();
  if(temp&&(!store.access.read||expired)&&clock.running){clock.running=false;clock.possession=null;}
  $('statsTemporaryNotice').hidden=!temp;$('statsTemporaryNotice').textContent=temp?(temp.active&&!expired?'Accés temporal al Mode Avançat · caduca '+new Date(temp.expires_at).toLocaleString('ca-ES',{timeZone:'Europe/Madrid'})+' · sense permisos sobre l’acta oficial.':'Accés temporal '+(temp.status==='revoked'?'revocat':temp.status==='scheduled'?'pendent d’inici':'caducat')+'. Les estadístiques desades es conserven; no es permeten noves anotacions.'):'';
  const canRead=!!store.access.read;$('statsContent').hidden=!canRead;$('statsSave').disabled=!writable()||sessionBusy||sessionConflict||!!pendingRecovery;
  $('statsRecoverSegment').hidden=!pendingRecovery||!writable();$('statsRetry').hidden=!store.pending.length;$('statsIdentity').textContent=title+' · Operador '+store.uid+(writable()?' · Registre autoritzat':' · Consulta');
  $('statsSync').textContent=store.pending.length?store.pending.length+' accions pendents de confirmació del servidor'+(store.error?' · '+store.error:''):'Accions confirmades al servidor';
  $('statsOutbox').innerHTML=store.pending.filter(p=>p.blocked).map(p=>`<div class="stats-warning">${esc(action(p.event.action)?.label)} · ${esc(p.error)} <button data-discard="${p.event.mutation_id}">Descarta aquesta petició pendent</button></div>`).join('');
  if(!canRead)return;
  $('statsOwnSetup').hidden=!store.access.club_manager||writable()||activeAssignments().some(a=>a.role==='primary');$('statsOwnStart').disabled=ownSetupBusy;
  $('statsAccessTab').hidden=!store.access.manage&&!store.access.temporary_manage;$('statsGrantPrimary').disabled=!store.access.club_manager;
  if(view==='access'&&!store.access.manage&&!store.access.temporary_manage)view='report';if(!writable()&&!store.access.club_manager&&view==='record')view='report';
  const sections={record:'statsRecord',report:'statsReport',evolution:'statsEvolution',access:'statsAccess'};
  for(const [key,id] of Object.entries(sections))$(id).hidden=view!==key;
  root.querySelectorAll('[data-stats-view]').forEach(b=>{b.classList.toggle('active',b.dataset.statsView===view);b.hidden=(b.dataset.statsView==='record'&&!writable()&&!store.access.club_manager)||(b.dataset.statsView==='access'&&!store.access.manage&&!store.access.temporary_manage);});
  root.querySelectorAll('[data-stats-side]').forEach(b=>{b.textContent=names[b.dataset.statsSide];b.setAttribute('aria-pressed',String(side===b.dataset.statsSide));});
  const individual=$('statsScope').value==='player';$('statsOrderLabel').hidden=!individual;$('statsPlayers').hidden=!individual;
  $('statsSelection').textContent=individual?($('statsOrder').value==='action_first'?(pendingAction?'Acció: '+action(pendingAction).label+' · toca un jugador.':'Selecciona una acció i després el jugador.'):'Jugador: '+playerLabel(playerId)+' · toca una acció.'):'Equip: '+names[side]+' · no cal seleccionar jugador.';
  $('statsPlayers').innerHTML=roster.filter(p=>p.team===side).map(p=>`<button type="button" data-stats-player="${p.id}" aria-pressed="${p.id===playerId}" ${pendingAction&&!allowed(pendingAction,side,p.id)?'disabled':''}>#${esc(p.dorsal)} · ${esc(p.full_name)}${p.position==='goalkeeper'?' · PORTER':''}</button>`).join('')||'<span class="muted">Convocatòria no disponible. Pots registrar dades d’equip; no s’inventa una plantilla.</span>';
  const category=$('statsCategory').value;
  $('statsActions').innerHTML=ACTIONS.filter(a=>a.category===category&&a.code!=='possession').map(a=>{
   const needsPlayer=individual&&$('statsOrder').value==='player_first';const disabled=!writable()||(!individual&&requiredPlayer(a.code))||(needsPlayer&&!playerId)||(!allowed(a.code,side,individual?playerId:null)&&!(individual&&$('statsOrder').value==='action_first'&&roster.some(p=>p.team===side&&allowed(a.code,side,p.id))));
   return `<button type="button" data-stats-action="${a.code}" ${disabled?'disabled':''}>+ ${esc(a.label)}</button>`;
  }).join('');
  drawClock();drawReports();drawHistory();drawAssignments();
 }
 function drawReports(){
  const ev=currentEvents(),metrics=[['goals','Gols'],['shots','Xuts totals'],['onTarget','Xuts a porteria'],['offTarget','Xuts fora'],['blocked','Xuts bloquejats'],['effectiveness','Efectivitat dels xuts observats'],['passes','Passades totals'],['completed','Passades completades'],['failed','Passades fallades'],['passAccuracy','Precisió de passada'],['recoveries','Recuperacions'],['losses','Pèrdues'],['fouls','Faltes'],['assists','Assistències']];
  const totals={home:aggregate(ev,{side:'home',coverage:store.coverage}),away:aggregate(ev,{side:'away',coverage:store.coverage})};
  $('statsTeamReport').innerHTML='<table class="stats-table"><thead><tr><th>Indicador</th><th>'+esc(names.home)+'</th><th>'+esc(names.away)+'</th></tr></thead><tbody>'+metrics.map(([key,label])=>'<tr><th>'+esc(label)+'</th>'+['home','away'].map(s=>'<td>'+esc(['passAccuracy','effectiveness'].includes(key)?percent(totals[s][key]):value(totals[s][key]))+'</td>').join('')+'</tr>').join('')+'<tr><th>Possessió · temps observat</th>'+['home','away'].map(s=>'<td>'+esc(totals[s].possessionMs===null?'No registrat':fmt(totals[s].possessionMs)+' · '+percent(totals[s].possessionPercent))+'</td>').join('')+'</tr></tbody></table>';
  const observed=totals.home.observedMs,disputed=ev.filter(e=>e.action==='possession'&&e.side==='disputed').reduce((n,e)=>n+e.duration_ms,0);
  $('statsPossession').textContent=observed?'Temps observat: '+fmt(observed)+' · '+names.home+' '+fmt(totals.home.possessionMs)+' · disputa '+fmt(disputed)+' · '+names.away+' '+fmt(totals.away.possessionMs):'Sense temps de possessió observat.';
  const ids=new Set([...roster.map(p=>p.id),...ev.flatMap(e=>[e.player_id,e.assist_player_id]).filter(Boolean)]);
  $('statsPlayerReport').innerHTML='<table class="stats-table"><thead><tr><th>Jugador</th><th>Participació</th><th>Gols</th><th>Assist.</th><th>Xuts</th><th>Passades</th><th>Recup.</th><th>Pèrdues</th><th>Faltes</th><th>Aturades</th></tr></thead><tbody>'+[...ids].map(id=>{const p=roster.find(p=>p.id===id),t=aggregate(ev,{side:p?.team,playerId:id});return '<tr><th>'+esc(playerLabel(id))+'</th><td>'+esc(t.participationMs===null?'No registrada':fmt(t.participationMs))+'</td>'+['goals','assists','shots','passes','recoveries','losses','fouls','saves'].map(k=>'<td>'+esc(value(t[k]))+'</td>').join('')+'</tr>';}).join('')+'</tbody></table>';
  $('statsCoveragePanel').hidden=!store.access.manage;$('statsCoverageList').textContent=store.coverage.map(c=>(names[c.side]||c.side)+' · '+(CATEGORIES[c.category]||c.category)+': '+(c.complete?'completa':'parcial')).join(' | ')||'Cap cobertura completa declarada.';
  let keeperReport=$('statsKeeperReport');
  if(!keeperReport){
   keeperReport=document.createElement('div');keeperReport.id='statsKeeperReport';keeperReport.className='stats-table-wrap';
   $('statsPlayerReport').after(keeperReport);
  }
  const keeperIds=new Set([...roster.filter(p=>p.position==='goalkeeper').map(p=>p.id),...ev.filter(e=>e.player_id&&action(e.action)?.category==='goalkeeper').map(e=>e.player_id)]);
  const keepers=[...keeperIds].map(id=>[playerLabel(id),aggregate(ev,{playerId:id})]);
  keeperReport.innerHTML='<h3>Porteria</h3>'+reportTable('Porter',keeperMetrics,keepers);
 }
 function reportTable(label,metrics,rows){
  if(!rows.length)return '<p class="muted">Sense dades disponibles.</p>';
  return '<table class="stats-table"><thead><tr><th>'+esc(label)+'</th>'+metrics.map(([,name])=>'<th>'+esc(name)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(([name,totals])=>'<tr><th>'+esc(name)+'</th>'+metrics.map(([key])=>'<td>'+esc(value(totals[key]))+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 }
 function drawHistory(){
  const ev=[...currentEvents(),...($('statsShowVoided').checked?store.optimistic().filter(e=>e.validation==='void'):[])].sort((a,b)=>String(b.created_at||'').localeCompare(String(a.created_at||''))||b.match_ms-a.match_ms);
  $('statsHistory').innerHTML=ev.slice(0,150).map(e=>`<div class="stats-history-row" data-stat-event="${esc(e.id)}"><strong>P${e.period} · ${fmt(e.match_ms)} · ${esc(action(e.action)?.label||e.action)}</strong> · ${esc(names[e.side]||'En disputa')} · ${esc(playerLabel(e.player_id))}<div class="stats-meta">${esc(e.origin)} · ${esc(e.operator_id||'Origen oficial')} · ${esc(e.validation)}${e.pending?' · PENDENT DE DESAR':''}${e.duration_ms?' · '+(e.duration_ms/1000)+' s':''}</div>${eventOwner(e)?`<button data-stats-edit="${esc(e.id)}">${e.readonly?'Revisa a l’anàlisi':'Corregeix / assigna jugador'}</button>${e.validation==='void'?`<button data-stats-restore="${esc(e.id)}">Recupera observació</button>`:`<button data-stats-void="${esc(e.id)}">Anul·la a l’anàlisi</button>`}`:''}${!e.readonly?`<button data-stats-audit="${esc(e.id)}">Revisions</button>`:''}${store.access.manage&&!e.readonly&&e.validation!=='validated'?`<button data-stats-validate="${esc(e.id)}">Valida</button>`:''}</div>`).join('')||'<p class="muted">Encara no hi ha accions observades.</p>';
  $('statsUndo').disabled=!store.optimistic().some(e=>e.operator_id===store.uid&&e.validation!=='void'&&!e.pending);
 }
 function drawAssignments(){
  $('statsTemporaryAdmin').hidden=!store.access.temporary_manage;
  if(store.access.temporary_manage){const chosen=$('statsTemporaryTeam').value;$('statsTemporaryTeam').innerHTML=options((store.access.temporary_teams||[]).map(t=>[t.id,t.name]),chosen);if(!chosen&&store.access.temporary_teams?.[0])$('statsTemporaryTeam').value=store.access.temporary_teams[0].id;
   if(!$('statsTemporaryStart').value){const local=d=>new Date(d-new Date(d).getTimezoneOffset()*60000).toISOString().slice(0,16);$('statsTemporaryStart').value=local(Date.now());$('statsTemporaryEnd').value=local(Date.now()+24*3600000);}
   $('statsTemporaryList').innerHTML=temporaryRows.map(g=>'<div class="stats-history-row">'+esc(g.user_id)+' · '+esc(g.status)+' · '+esc(new Date(g.expires_at).toLocaleString('ca-ES',{timeZone:'Europe/Madrid'}))+(!g.revoked_at?'<button data-temporary-revoke="'+esc(g.id)+'">Revoca accés extern</button>':'')+'</div>').join('')||'Cap accés extern en aquest partit.';
  }
  if(!store.access.manage)return;
  const selectedPlayers=new Set([...root.querySelectorAll('[name=grantPlayer]:checked')].map(i=>i.value));
  $('statsGrantPlayers').innerHTML=roster.map(p=>`<label><input type="checkbox" name="grantPlayer" value="${p.id}" ${selectedPlayers.has(p.id)?'checked':''}>#${esc(p.dorsal)} · ${esc(p.full_name)} (${esc(names[p.team])})</label>`).join('');
  $('statsAssignmentList').innerHTML=store.assignments.map(a=>`<div class="stats-history-row">${esc(a.user_id)} · ${esc(a.role)} · ${esc(a.categories.map(c=>CATEGORIES[c]||c).join(', '))} · ${esc(a.sides.map(s=>names[s]||'disputa').join(', '))} · ${esc(a.player_ids.length?a.player_ids.map(playerLabel).join(', '):'Tots els jugadors')}<div class="stats-meta">Caduca ${esc(new Date(a.expires_at).toLocaleString('ca-ES',{timeZone:'Europe/Madrid'}))} · ${a.revoked_at?'Revocada':Date.parse(a.expires_at)<=Date.now()?'Caducada':'Activa'}</div>${!a.revoked_at&&(a.role!=='primary'||store.access.club_manager)?`<button data-stats-revoke="${a.id}">Revoca</button>`:''}</div>`).join('')||'Cap operador assignat.';
 }
 function baseEvent(code,id){return {action:code,side,player_id:id||null,assist_player_id:null,period:clock.period,match_ms:Math.round(clock.advance()),origin:clock.mode,validation:'recorded',duration_ms:null,source_event_id:null};}
 async function record(code,id){
  if(!allowed(code,side,id))throw Error('Acció fora de l’assignació vigent.');
  if(requiredPlayer(code)&&!id)throw Error('Selecciona el jugador corresponent.');
  const stamp=Date.now(),key=[code,side,id||''].join(':');if(lastClick?.key===key&&stamp-lastClick.at<650)return;lastClick={key,at:stamp};
  const e=baseEvent(code,id),near=currentEvents().filter(x=>x.action===code&&x.side===side&&x.period===e.period&&Math.abs(x.match_ms-e.match_ms)<=1000);
  if(near.length){
   const existing=near.find(x=>!x.player_id||x.player_id===id)||near[0];
   if(confirm('Ja consta una acció equivalent en aquest instant. Vols conservar i, si cal, atribuir el registre existent? Cancel·la només si és una acció diferent.')){
    if(id&&!existing.player_id){openEdit(existing);$('statsEditPlayer').value=id;}else message('S’ha conservat el registre existent, sense duplicar-lo.');return;
   }
  }
  await analytics.recordEvent(e);message(store.pending.length?'Acció conservada localment; pendent de confirmació.':'Acció desada.');pendingAction=null;draw();
 }
 function editableCopy(e){return {...e,id:e.readonly?crypto.randomUUID():e.id,match_id:store.match,source_event_id:e.source_event_id||null,origin:e.readonly?'official_reference':e.origin,validation:e.validation||'recorded'};}
 function editPlayers(){const s=$('statsEditSide').value;const list=roster.filter(p=>p.team===s).map(p=>[p.id,'#'+p.dorsal+' '+p.full_name]);const selected=$('statsEditPlayer').value,assist=$('statsEditAssist').value;$('statsEditPlayer').innerHTML=options([['','Equip / sense jugador'],...list],selected);$('statsEditAssist').innerHTML=options([['','Sense assistència identificada'],...list],assist);}
 function openEdit(e){
  editing=e;$('statsEditSide').value=e.side;editPlayers();$('statsEditPlayer').value=e.player_id||'';$('statsEditAssist').value=e.assist_player_id||'';$('statsEditAction').value=e.action;$('statsEditPeriod').value=String(e.period);$('statsEditTime').value=fmt(e.match_ms);$('statsEditDuration').value=e.duration_ms?e.duration_ms/1000:'';$('statsEditDurationLabel').hidden=e.action!=='possession';$('statsEditNote').value=e.note||'';$('statsEditMessage').textContent='';$('statsEdit').showModal();
 }
 async function revise(e,changes){await analytics.correctEvent(editableCopy(e),changes,e.readonly?0:e.revision);}
 root.addEventListener('click',run(async e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.statsView){setView(b.dataset.statsView);return;}
  if(b.dataset.statsSide){side=b.dataset.statsSide;playerId=null;pendingAction=null;draw();return;}
  if(b.dataset.statsPlayer){playerId=b.dataset.statsPlayer;if($('statsOrder').value==='action_first'&&pendingAction)await record(pendingAction,playerId);else draw();return;}
  if(b.dataset.statsAction){if($('statsScope').value==='player'&&$('statsOrder').value==='action_first'){pendingAction=b.dataset.statsAction;draw();}else await record(b.dataset.statsAction,$('statsScope').value==='player'?playerId:null);return;}
  if(b.dataset.possession){await chunks(clock.selectPossession(b.dataset.possession));drawClock();return;}
  const ev=currentEvents();
  if(b.dataset.statsEdit){const item=ev.find(x=>x.id===b.dataset.statsEdit);if(item)openEdit(item);return;}
  if(b.dataset.statsVoid){const item=ev.find(x=>x.id===b.dataset.statsVoid);if(item&&confirm('Anul·lar només aquesta observació analítica? La font oficial es conserva.'))await revise(item,{validation:'void'});return;}
  if(b.dataset.statsRestore){const item=store.optimistic().find(x=>x.id===b.dataset.statsRestore);if(item)await revise(item,{validation:'recorded'});return;}
  if(b.dataset.statsValidate){const item=ev.find(x=>x.id===b.dataset.statsValidate);if(item)await revise(item,{validation:'validated'});return;}
  if(b.dataset.statsAudit){const result=await store.all('stats_event_audit','*',q=>q.eq('event_id',b.dataset.statsAudit));const out=document.createElement('pre');out.className='stats-audit';out.textContent=result.map(r=>'Revisió '+r.revision+' · '+r.at+' · '+r.actor_id+'\n'+JSON.stringify({previous:r.previous,current:r.current},null,2)).join('\n');b.parentElement.append(out);return;}
  if(b.dataset.statsRevoke){if(confirm('Revocar aquest accés? Els registres es conservaran.')){const r=await db.rpc('stats_revoke',{p_id:b.dataset.statsRevoke});if(r.error)throw r.error;await store.refresh();}return;}
  if(b.dataset.discard){if(confirm('Descartar la petició local rebutjada? Els registres confirmats del servidor es conservaran.')){store.discard(b.dataset.discard);await store.refresh();await store.flush();}return;}
 }));
 $('statsPlay').onclick=run(async()=>{if(clock.running)await pause();else{clock.play();drawClock();await saveSession();}});
 $('statsBack').onclick=run(async()=>{await chunks(clock.adjust(Math.max(0,clock.advance()-10000)));await saveSession();drawClock();});
 $('statsForward').onclick=run(async()=>{await chunks(clock.adjust(clock.advance()+10000));await saveSession();drawClock();});
 $('statsAdjust').onclick=run(async()=>{const ms=parseTime($('statsTime').value);if(ms===null)throw Error('Introdueix el temps com mm:ss.');await chunks(clock.adjust(ms));await saveSession();drawClock();});
 $('statsCopyClock').onclick=run(async()=>{await pause();const official=getOfficialClock();await chunks(clock.adjust(official.ms,official.period));await saveSession();drawClock();});
 $('statsPeriod').onchange=run(async()=>{const chosen=Number($('statsPeriod').value);await pause();await chunks(clock.adjust(0,chosen));await saveSession();drawClock();});
 $('statsMode').onchange=run(async()=>{const chosen=$('statsMode').value;await pause();clock.mode=chosen;await saveSession();drawBookmarks();});
 for(const id of ['statsScope','statsOrder','statsCategory'])$(id).onchange=()=>{pendingAction=null;draw();};
 $('statsSave').onclick=run(async()=>{await chunks(clock.flush());await store.flush();await saveSession();});
 async function recoverSegment(){if(!pendingRecovery||!writable())return;const segment=pendingRecovery;await store.refresh();if(!store.events.some(e=>e.id===segment.id)){if(store.pending.some(p=>p.event.id===segment.id))await store.retry();else await chunks([segment]);}if(store.events.some(e=>e.id===segment.id)){pendingRecovery=null;await saveSession();draw();}else message('El tram es conserva pendent; revisa la connexió i els permisos abans de tornar-ho a provar.',true);}
 $('statsRecoverSegment').onclick=run(recoverSegment);
 $('statsRetry').onclick=run(async()=>{recordingTouched=true;await store.refresh();await recoverSegment();await store.retry();});
 $('statsRestore').onclick=run(async()=>{if(!confirm('Recuperar la còpia local del rellotge després de comparar-la amb la sessió compartida?'))return;const recovery=await analytics.prepareLocalRecovery();if(!recovery||!writable())return;clock=new AnalysisClock(recovery.state);const recovered=recovery.pendingPossession;if(recovered&&!store.events.some(e=>e.id===recovered.id)&&!store.pending.some(p=>p.event.id===recovered.id))await chunks([recovered]);sessionConflict=false;$('statsRestore').hidden=true;await saveSession();draw();});
 $('statsVideoSave').onclick=run(async()=>{clock.videoUrl=normalizeVideoUrl($('statsVideoUrl').value);drawClock();await saveSession();});
 function drawBookmarks(){
  $('statsBookmarks').hidden=clock.mode!=='video';
  const canEdit=writable()&&!sessionConflict&&!pendingRecovery;
  $('statsBookmarkAdd').disabled=!canEdit||clock.videoBookmarks.length>=32;
  $('statsBookmarkCount').textContent=clock.videoBookmarks.length+' de 32 marcadors';
  renderVideoBookmarks($('statsBookmarkList'),clock.videoBookmarks,{
   canEdit,
   jumpTo:run(async(period,ms)=>{
    if(!writable()||sessionBusy||sessionConflict||pendingRecovery)return;
    await chunks(clock.pause());
    clock.adjust(ms,period);
    await saveSession();
    draw();
   }),
   removeAt:run(async index=>{
    if(!writable()||sessionBusy||sessionConflict||pendingRecovery)return;
    clock.videoBookmarks=clock.videoBookmarks.filter((_,i)=>i!==index);
    await saveSession();
    draw();
   })
  });
 }
 $('statsBookmarkAdd').onclick=run(async()=>{
  if(!writable()||sessionBusy||sessionConflict||pendingRecovery||clock.videoBookmarks.length>=32)return;
  const ms=Math.round(clock.advance()),period=clock.period;
  if(clock.videoBookmarks.some(mark=>mark.ms===ms&&mark.period===period))return;
  clock.videoBookmarks=[...clock.videoBookmarks,{ms,period}];
  await saveSession();
  draw();
 });
 mountVideoPlaybackControls($('statsPlaybackControls'),$('statsVideo'));
 $('statsVideoFile').onchange=()=>{if(videoObject)URL.revokeObjectURL(videoObject);const file=$('statsVideoFile').files[0];$('statsVideo').hidden=!file;if(file){videoObject=URL.createObjectURL(file);$('statsVideo').src=videoObject;}};
 $('statsVideo').addEventListener('pause',()=>{if(clock.running)pause().catch(e=>message(e.message,true));});
 $('statsShowVoided').onchange=drawHistory;
 $('statsUndo').onclick=run(async()=>{const latest=store.optimistic().filter(e=>e.operator_id===store.uid&&e.validation!=='void'&&!e.pending).sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at)))[0];if(latest)await revise(latest,{validation:'void'});});
 $('statsExport').onclick=()=>download(eventCsv(currentEvents().map(e=>({...store.context,...e}))),`clubhoquei360-${store.match}.csv`,'text/csv;charset=utf-8');
 $('statsExportJson').onclick=run(async()=>{const audit=await store.all('stats_event_audit','*',q=>q.eq('match_id',store.match));download(JSON.stringify({schemaVersion:2,exportedAt:new Date().toISOString(),context:store.context,events:store.events,officialReferences:store.official,coverage:store.coverage,audit,pending:store.pending,session:clock.snapshot()},null,2),`clubhoquei360-${store.match}.json`,'application/json');});
 for(const [id,complete] of [['statsCoverageComplete',true],['statsCoveragePartial',false]])$(id).onclick=run(async()=>{if(complete&&!confirm('Has revisat tot el partit per a aquesta categoria i equip?'))return;const r=await db.rpc('stats_set_coverage',{p_match:store.match,p_side:$('statsCoverageSide').value,p_category:$('statsCoverageCategory').value,p_complete:complete});if(r.error)throw r.error;await store.refresh();});
 $('statsOwnStart').onclick=run(async()=>{if(ownSetupBusy)return;ownSetupBusy=true;$('statsOwnStart').disabled=true;const match=store.match,uid=store.uid;try{const r=await db.rpc('stats_grant',{p_grant:{match_id:match,user_id:uid,role:'primary',categories:[],sides:['home','away','disputed'],player_ids:[],expires_at:new Date(Date.now()+8*60*60*1000).toISOString()}});if(r.error)throw r.error;if(store.match!==match||store.uid!==uid)return;await store.refresh();if(store.match!==match||store.uid!==uid)return;view='record';draw();message('Registre propi activat durant vuit hores en aquest partit. Pots revocar-lo a Operadors.');}finally{ownSetupBusy=false;$('statsOwnStart').disabled=false;}});
 $('statsTemporaryForm').onsubmit=run(async e=>{e.preventDefault();if(!store.access.temporary_manage)throw Error('No pots autoritzar accessos externs.');
  if(!temporaryRequest){const categories=[...root.querySelectorAll('[name=temporaryCategory]:checked')].map(i=>i.value),selected=$('statsTemporarySide').value;temporaryRequest={request_id:crypto.randomUUID(),match_id:store.match,club_id:store.context.club_id,team_id:$('statsTemporaryTeam').value,user_id:$('statsTemporaryUser').value.trim(),starts_at:new Date($('statsTemporaryStart').value).toISOString(),expires_at:new Date($('statsTemporaryEnd').value).toISOString(),actions:ACTIONS.filter(a=>categories.includes(a.category)).map(a=>a.code),sides:selected==='both'?['home','away','disputed']:[selected]};}
  const r=await db.rpc('match_temporary_grant',{p_grant:temporaryRequest});if(r.error)throw r.error;temporaryRequest=null;const list=await db.rpc('match_temporary_list',{p_match:store.match});if(list.error)throw list.error;temporaryRows=list.data||[];draw();message('Accés extern autoritzat només per a aquest partit i termini.');
 });
 $('statsTemporaryForm').addEventListener('change',()=>{temporaryRequest=null;});
 $('statsTemporaryList').onclick=run(async e=>{const b=e.target.closest('[data-temporary-revoke]');if(!b||!store.access.temporary_manage)return;const r=await db.rpc('match_temporary_revoke',{p_id:b.dataset.temporaryRevoke});if(r.error)throw r.error;const list=await db.rpc('match_temporary_list',{p_match:store.match});if(list.error)throw list.error;temporaryRows=list.data||[];draw();message('Accés extern revocat. Les estadístiques registrades es conserven.');});
 $('statsGrantForm').onsubmit=run(async e=>{e.preventDefault();const selected=$('statsGrantSide').value;const p_grant={match_id:store.match,user_id:$('statsGrantUser').value.trim(),role:$('statsGrantRole').value,expires_at:new Date($('statsGrantExpiry').value).toISOString(),categories:[...root.querySelectorAll('[name=grantCategory]:checked')].map(i=>i.value),sides:selected==='both'?['home','away','disputed']:[selected],player_ids:[...root.querySelectorAll('[name=grantPlayer]:checked')].map(i=>i.value)};const r=await db.rpc('stats_grant',{p_grant});if(r.error)throw r.error;await store.refresh();message('Assignació temporal desada.');});
 $('statsEditCancel').onclick=()=>$('statsEdit').close();$('statsEditSide').onchange=editPlayers;$('statsEditAction').onchange=()=>{$('statsEditDurationLabel').hidden=$('statsEditAction').value!=='possession';};
 $('statsEditForm').onsubmit=async e=>{e.preventDefault();try{const ms=parseTime($('statsEditTime').value);if(ms===null)throw Error('Temps no vàlid.');const code=$('statsEditAction').value;await revise(editing,{action:code,side:$('statsEditSide').value,player_id:$('statsEditPlayer').value||null,assist_player_id:code==='goal'?$('statsEditAssist').value||null:null,period:Number($('statsEditPeriod').value),match_ms:ms,duration_ms:code==='possession'?Math.round(Number($('statsEditDuration').value)*1000):null,note:$('statsEditNote').value});$('statsEdit').close();}catch(err){$('statsEditMessage').textContent=err.message;}};
 async function loadEvolution(){
  const context=store.context;
  if(!opened||!context||!store.access.read)return false;
  const generation=store.generation,team=$('statsEvolutionTeam').value,player=$('statsEvolutionPlayer').value;
  message('Carregant comparatives autoritzades…');
  await store.refresh();
  if(!opened||store.generation!==generation||!store.access.read)return false;
  const [contexts,matches,players,events,official,coverage,sources]=await Promise.all(['stats_matches','pilot_matches','pilot_players','stats_events','pilot_events','stats_coverage','federation_match_sources'].map(t=>store.all(t)));
  if(!opened||store.generation!==generation||!store.access.read)return false;
  const scoped=contexts.filter(c=>c.club_id===context.club_id&&c.season_id===context.season_id);
  const allowedMatches=new Set(scoped.map(c=>c.match_id));
  evolution={contexts:scoped,matches,players,events:events.filter(e=>allowedMatches.has(e.match_id)),official:official.filter(e=>allowedMatches.has(e.match_id)),coverage,sources};
  const teams=[...new Set(scoped.flatMap(c=>[c.home_team_id,c.away_team_id]).filter(Boolean))];
  $('statsEvolutionTeam').innerHTML=options([['','Selecciona equip'],...teams.map(id=>{const c=scoped.find(c=>[c.home_team_id,c.away_team_id].includes(id)),m=matches.find(m=>m.id===c.match_id);return [id,(c.home_team_id===id?m?.home_team:m?.away_team)||id];})],team);
  drawEvolution(player);message('Comparatives carregades.');
  return $('statsEvolutionTeam').value===team&&$('statsEvolutionPlayer').value===player;
 }
 $('statsLoadEvolution').onclick=run(loadEvolution);
 function drawEvolution(pkey=$('statsEvolutionPlayer').value){
  if(!evolution)return;const team=$('statsEvolutionTeam').value;
  const playerKey=p=>{const src=evolution.sources.find(s=>s.match_id===p.match_id);return p.federation_player_id&&src?.federation?src.federation+':'+p.federation_player_id:'match:'+p.match_id+':'+p.id;};
  const contexts=evolution.contexts.filter(c=>[c.home_team_id,c.away_team_id].includes(team));const ids=new Set(contexts.map(c=>c.match_id));
  const persons=evolution.players.filter(p=>{const c=contexts.find(c=>c.match_id===p.match_id);return c&&p.team===(c.home_team_id===team?'home':'away');});
  const people=new Map(persons.map(p=>[playerKey(p),p.full_name]));
  $('statsEvolutionPlayer').innerHTML=options([['','Equip complet'],...people],pkey);
  pkey=$('statsEvolutionPlayer').value;
  const rows=evolution.matches.filter(m=>ids.has(m.id)).sort((a,b)=>String(a.starts_at).localeCompare(String(b.starts_at))).map(m=>{
   const c=contexts.find(c=>c.match_id===m.id),side=c.home_team_id===team?'home':'away';
   const player=persons.find(p=>p.match_id===m.id&&playerKey(p)===pkey);
   const events=effectiveEvents(evolution.events.filter(e=>e.match_id===m.id),evolution.official.filter(e=>e.match_id===m.id));
   const totals=pkey&&!player?{}:aggregate(events,{side,playerId:player?.id,coverage:evolution.coverage.filter(c=>c.match_id===m.id)});
   return [m.title,totals];
  });
  const summary=Object.fromEntries(seasonMetrics.map(([key])=>{
   const observed=rows.map(([,totals])=>totals[key]).filter(Number.isFinite);
   return [key,observed.length?observed.reduce((sum,n)=>sum+n,0):null];
  }));
  $('statsEvolutionReport').innerHTML=(rows.length?'<h3>Temporada del partit actiu</h3><p class="muted">Totals de les observacions disponibles als partits autoritzats.</p>'+reportTable('Àmbit',seasonMetrics,[[pkey?'Jugador seleccionat':'Equip complet',summary]])+'<h3>Desglossament per partit</h3>':'')+reportTable('Partit',seasonMetrics,rows);
  $('statsExportSeason').disabled=!rows.length;
  return rows.length?{rows,summary,person:people.get(pkey)||'Equip complet'}:null;
 }
 $('statsEvolutionTeam').onchange=()=>drawEvolution('');
 $('statsEvolutionPlayer').onchange=()=>drawEvolution();
 $('statsExportSeason').onclick=run(async()=>{
  if(!await loadEvolution())return;
  const report=drawEvolution();
  if(!report)return;
  const {rows,summary,person}=report;
  const exportRows=[['Equip',$('statsEvolutionTeam').selectedOptions[0].textContent],['Àmbit',person],
   ['Partit',...seasonMetrics.map(([,label])=>label)],
   ...[['Total temporada',summary],...rows].map(([label,totals])=>[label,...seasonMetrics.map(([key])=>value(totals[key]))])];
  download(csv(exportRows),'clubhoquei360-temporada.csv','text/csv;charset=utf-8');
 });
 const timer=setInterval(()=>{if(!opened||disposed)return;if(store.access.temporary&&Date.parse(store.access.temporary.expires_at)<=Date.now()&&temporaryExpiryShown!==store.access.temporary.id){temporaryExpiryShown=store.access.temporary.id;clock.running=false;clock.possession=null;draw();}clock.advance();drawClock();if(clock.running&&writable()){try{store.saveLocalClock(clock.snapshot());}catch(e){clock.running=false;message('No es pot recuperar el rellotge local: '+e.message,true);}if(Date.now()-lastSave>=5000){lastSave=Date.now();chunks(clock.flush()).then(saveSession).catch(e=>message(e.message,true));}}},200);
 const poll=setInterval(()=>{if(opened&&!disposed)store.refresh().then(()=>{if(!store.access.read)live.stop();if(!writable()&&clock.running)clock.pause();}).catch(e=>message('Actualització pendent: '+e.message,true));},15000);
 const online=()=>(recordingTouched?store.flush():Promise.resolve()).then(()=>store.refresh()).catch(e=>message(e.message,true));window.addEventListener('online',online);
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&opened&&clock.running)pause().catch(e=>message(e.message,true));});
 db.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT'){clock.running=false;opened=false;live.stop();root.querySelectorAll('input,select,textarea,button').forEach(e=>e.disabled=true);$('statsContent').hidden=true;message('Sessió tancada. Les dades pendents es conserven amb l’identificador del seu usuari.');}});
 return {
  get canOpenTeamRecorder(){return opened&&store.access.read&&(writable()||store.access.club_manager);},
  showTeamRecorder(initialMode='live'){if(!opened||!store.access.read)return;$('statsScope').value='team';playerId=null;pendingAction=null;view='record';if(!store.session&&!store.localClock()&&!clock.running&&getOfficialClock().status!=='Finalitzat')clock.mode=initialMode==='video'?'video':'live';draw();},
  async open({match,uid,players,teamNames,matchTitle,initialMode,initialVideo}){
   if(opened&&store.match===match){roster=players;names=teamNames;draw();return;}
   if(opened&&clock.running)await pause();opened=false;await live.stop();if(videoObject){URL.revokeObjectURL(videoObject);videoObject=null;}$('statsVideo').pause();$('statsVideo').removeAttribute('src');$('statsVideo').hidden=true;$('statsVideoFile').value='';
   roster=players;names=teamNames;title=matchTitle;sessionConflict=false;lastClick=null;pendingAction=null;playerId=null;side='home';evolution=null;pendingRecovery=null;recordingTouched=false;temporaryRows=[];temporaryRequest=null;temporaryExpiryShown=null;
   $('statsEvolutionTeam').replaceChildren(new Option('Selecciona equip',''));
   $('statsEvolutionPlayer').replaceChildren(new Option('Equip complet',''));
   $('statsEvolutionReport').replaceChildren();
   $('statsExportSeason').disabled=true;
   try{const session=await analytics.loadSession(match,{uid});clock=new AnalysisClock(session?.state);if(!session?.local&&!session?.remote&&['video','live'].includes(initialMode))clock.mode=initialMode;opened=true;if(store.access.temporary_manage){const r=await db.rpc('match_temporary_list',{p_match:match});if(r.error)throw r.error;temporaryRows=r.data||[];}const recoverySegment=session?.state?.pendingPossession;if(recoverySegment&&!store.events.some(e=>e.id===recoverySegment.id)&&!store.pending.some(p=>p.event.id===recoverySegment.id))pendingRecovery=recoverySegment;
    if(!session?.local&&!session?.remote&&initialVideo){try{clock.videoUrl=normalizeVideoUrl(initialVideo);}catch{}}
    $('statsVideoUrl').value=clock.videoUrl;
    message(store.access.read?(session?.preferLocal?'Sessió recuperada de la còpia local, amb el rellotge pausat.'+(pendingRecovery?' Hi ha un tram pendent: recupera’l explícitament abans de reprendre el registre.':''):'Estadístiques connectades. El rellotge d’anàlisi és independent de l’oficial.'):'No tens permisos d’anàlisi per a aquest partit. Els permisos oficials no donen accés avançat automàticament.',!store.access.read);
    view=(writable()||(['video','live'].includes(initialMode)&&store.access.club_manager))?'record':'report';draw();if(store.access.read){await live.start({match,uid});}
   }catch(e){opened=true;store.access={read:false};draw();message('Estadístiques no disponibles: '+e.message+'. Cal instal·lar i verificar la migració del mòdul abans d’habilitar-lo.',true);}
  },
  async beforeMatchChange(){if(opened&&clock.running)await pause();},
  async profileChanged(profile){if(profile!=='stats'&&opened&&clock.running)await pause();},
  dispose(){disposed=true;clearInterval(timer);clearInterval(poll);window.removeEventListener('online',online);live.stop();},
 };
}
