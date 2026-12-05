import {mountOfficialPreview} from './official-source-preview.js';
import {mountStats,normalizeVideoUrl} from './stats-ui.js?v=temporary1';
import {db} from './app-client.js';
import {readModeAccess} from './match-mode-access.js';
import {applyWorkspaceSkin} from './workspace-skin.js';
import {mountRoster} from './advanced-roster.js';
import {fromRow,mergeEvents,score} from './federation-model.js';
import {competitionOptions,isCalendarOnlySource} from './federation-selection.js';
import {syncFederation,federationSyncMessage} from './basic-store.js?v=federation-refresh2';
/* Federation cache and operator stream are deliberately independent. */
(async function(){
 if(!new URLSearchParams(location.search).get('match')){location.replace('./partit.html');return;}
 const query=new URLSearchParams(location.search),entryMatch=query.get('match'),requestedView=query.get('view'),requestedAnalysisMode=['video','live'].includes(query.get('analysis'))?query.get('analysis'):null;
 let requestedVideo=null;try{requestedVideo=normalizeVideoUrl(query.get('video'))||null;}catch{}
 const main=document.querySelector('main');main.inert=true;let modeCapabilities=null;
 try{const auth=await db.auth.getUser();if(auth.error)throw auth.error;if(!auth.data.user){location.href='./dashboard.html?signin=1';return;}
  const access=await readModeAccess(db,{match:entryMatch});modeCapabilities=access;
  if(!access.read||!access.operational_read)throw Error('No tens accés al partit sol·licitat.');
  if(!access.advanced)throw Error('No tens accés al Mode Avançat d’aquest partit amb la categoria i el rol verificats.');
 }catch(e){$('federationStatus').textContent=e.message;const notice=document.createElement('p');notice.id='modeAccessDenied';notice.setAttribute('role','alert');notice.textContent=e.message;const link=document.createElement('a');link.href='./partit.html';link.textContent=' Torna al selector de partits';notice.append(link);main.before(notice);return;}
 const analysis=mountStats({db,getOfficialClock:()=>({period:s.half,ms:Math.max(0,Math.round((s.sec-(s.half-1)*1500)*1000)),remaining_ms:Math.max(0,Math.round((s.half*1500-s.sec)*1000)),home:score(s.events,'home'),away:score(s.events,'away'),status:s.finished?'Finalitzat':s.running?'En joc':'Pausat'})});
 const writerId=crypto.randomUUID();let uid=null,match=null,role=null,loading=true,channel=null,revision=0,saving=false,changed=false,timer=null;
 let dbEvents=[],sources=[],matches=[],pending=[],source=null,writeSession=false,federationRefreshing=null;
 const officialPreviewRoot=document.createElement('div');$('federationStatus').parentElement.after(officialPreviewRoot);
 const officialPreview=mountOfficialPreview({db,root:officialPreviewRoot,getMatch:()=>match});
 const status=$('federationStatus'), originalLog=log,baseRender=render;
 const identity=document.createElement('p');identity.id='selectedMatchIdentity';status.before(identity);
 const rosterRoot=document.createElement('div');rosterRoot.className='roster-preparation';rosterRoot.id='rosterPreparation';rosterRoot.hidden=true;$('starterGrid').before(rosterRoot);
 const roster=mountRoster({db,root:rosterRoot,getState:()=>s,getRevision:()=>revision,onChange:()=>controls(),onSaved:async()=>{loading=true;try{await refreshState();await refreshEvents();await loadFederation();await openAnalysis();}finally{loading=false;render();}}});
 const saveStarterDraft=document.createElement('button');
 saveStarterDraft.id='saveStarterDraft';
 saveStarterDraft.textContent='Desa el cinc provisional';
 saveStarterDraft.type='button';
 saveStarterDraft.onclick=()=>roster.saveDraft();
 $('confirmStarters').before(saveStarterDraft);
 const officialReady=()=>!!source&&(!isCalendarOnlySource(source)||(roster.prepared&&s.startersConfirmed));
 $('openTeamRecording').onclick=()=>{if(loading||!analysis.canOpenTeamRecorder)return;$('profile').value='stats';$('profile').onchange();analysis.showTeamRecorder(requestedAnalysisMode||'live');$('statsRoot').scrollIntoView({block:'start'});};
 function matchLocation(){const params=new URLSearchParams({match});if($('profile').value==='stats')params.set('view','stats');if(requestedAnalysisMode)params.set('analysis',requestedAnalysisMode);if(requestedVideo&&match===entryMatch)params.set('video',requestedVideo);return '?'+params;}
 async function openAnalysis(){await analysis.open({match,uid,initialMode:requestedAnalysisMode,initialVideo:match===entryMatch?requestedVideo:null,players:s.players.map(p=>({id:p.id,team:p.side,dorsal:p.num,full_name:p.name,position:p.goalie?'goalkeeper':'field',federation_player_id:p.federation_player_id})),teamNames,matchTitle:matches.find(m=>m.id===match)?.title||'Partit'});}
 $('starterGrid').addEventListener('change',()=>{roster.rememberDraft();controls();});
 for(const id of ['kitHomePlayer','kitHomeGoalie','kitAwayPlayer','kitAwayGoalie'])$(id).addEventListener('change',()=>roster.rememberDraft());
 $('confirmStarters').onclick=()=>{if(role!=='operator'||loading||roster.busy)return;if(isCalendarOnlySource(source))roster.confirm(snapshot());else{confirmStarters();render();}};
 async function paintClubForMatch(id){
  applyWorkspaceSkin('');
  const access=id===entryMatch?modeCapabilities:await readModeAccess(db,{match:id});
  if(!access?.read||!access.operational_read||!access.club_id)return;
  const {data,error}=await db.from('clubs').select('id,name').eq('id',access.club_id).maybeSingle();
  if(match===id&&!error&&data?.id===access.club_id)applyWorkspaceSkin(data.name,{club_id:data.id});
 }
 const kinds={gol:'goal',gol_resta:'goal',falta:'team_foul',blava:'card_blue',vermella:'card_red',assistència_manual:'assist',canvi:'substitution',entrada:'lineup',titulars_confirmats:'lineup',clock:'clock'};
 const localKey=()=>`ch360_pending_${uid}_${match}`;
 function preservePending(){localStorage.setItem(localKey(),JSON.stringify(pending));}
 function snapshot(){const {events,...state}=s;return {...JSON.parse(JSON.stringify(state)),_writer:writerId};}
 function applyState(row){if(!row)return;revision=Number(row.revision);const next=row.state||{};const events=s.events;s={...s,...next,events};// Never infer played time from the interval between saved state and reopening: the video may be paused or the tablet closed.
s.running=false;s.timeoutRunning=false;last=performance.now();}
 function recalcStats(){for(const p of [...s.players,...s.staff]){p.stats={};p.yellow=0;p.red=false;}for(const e of s.events){const p=person(e.actor);if(!p)continue;if(e.kind==='estadística'&&e.details?.stat)p.stats[e.details.stat]=(p.stats[e.details.stat]||0)+1;if(e.kind==='groga')p.yellow++;if(e.kind==='vermella'){p.red=true;if('on' in p)p.on=false;}}}
 const pendingButton=document.createElement('button');pendingButton.id='resumeOfficialPending';pendingButton.type='button';pendingButton.hidden=true;pendingButton.textContent='Revisa i desa les anotacions pendents';$('feed').before(pendingButton);
 pendingButton.onclick=async()=>{writeSession=true;await flush();controls();};
 const recoverButton=document.createElement('button');recoverButton.type='button';recoverButton.id='recoverCancelledGoal';recoverButton.textContent='↶ Recuperar un gol anul·lat';recoverButton.className='secondary';recoverButton.hidden=true;
 $('feed').before(recoverButton);
 function cancelledGoals(){const restored=new Set(dbEvents.filter(r=>r.event_type==='goal'&&r.payload?.details?._restoredFrom).map(r=>r.payload.details._restoredFrom));return dbEvents.filter(r=>r.event_type==='correction'&&r.payload?.details?.previous?.kind==='gol'&&!restored.has(r.id));}
 function refreshRecoverButton(){recoverButton.hidden=role!=='operator'||loading||s.finished||!cancelledGoals().length;}
 recoverButton.onclick=()=>{if(role!=='operator'||loading||s.finished)return;const items=cancelledGoals();if(!items.length)return;modal('Recuperar gol anul·lat',items.map(row=>{const e=row.payload.details.previous,p=person(e.actor),a=person(e.details?.assist);const label=eventClockLabel(e)+' · '+sideName(e.side)+' · '+(p?.name||'Sense golejador')+(a?' · Assistència: '+a.name:'');return {label,fn:async()=>{if(role!=='operator'||loading||s.finished)return;if(!confirm('Recuperar aquest gol amb el golejador i l’assistència originals? S’afegirà un sol gol.'))return;recoverButton.disabled=true;const original=row.payload.details.previous;const details={...original.details,_restoredFrom:row.id,recuperat:true};const newRow=rowFor({...original,kind:'gol',details});const result=await db.from('pilot_events').insert(newRow);recoverButton.disabled=false;if(result.error){status.textContent='No s’ha pogut recuperar el gol: '+result.error.message;return;}await refreshEvents();}}}), 'Selecciona una anotació anul·lada. Es recupera completa, sense haver de tornar a introduir els jugadors.');};
 function controls(){
  $('resumeOfficialPending').hidden=!pending.length||role!=='operator'||loading;
  const entry=$('teamRecordingEntry');if(entry)entry.hidden=loading||!match||$('profile').value!=='main'||!analysis.canOpenTeamRecorder;
  const operator=role==='operator'&&!loading&&!s.finished&&$('profile').value==='main'&&!roster.busy;
  const prepare=operator&&(!isCalendarOnlySource(source)||roster.available),play=operator&&officialReady();
  for(const id of ['kitHomePlayer','kitHomeGoalie','kitAwayPlayer','kitAwayGoalie'])$(id).disabled=!prepare||s.matchStarted;
  $('editStarters').disabled=!prepare||s.running||s.matchStarted;
  if($('finishMatch'))$('finishMatch').disabled=!play||!s.startersConfirmed;
  for(const id of ['timePlus','timeMinus','reset','timeoutToggle'])if($(id))$(id).disabled=!play;
  for(const id of ['play','half'])if($(id))$(id).disabled=!play||!s.startersConfirmed;
  const ready=['home','away'].every(side=>{const list=s.starterSelections[side].map(person);return list.length===5&&list.filter(p=>p?.goalie).length===1;});
  $('confirmStarters').disabled=!prepare||!ready||s.matchStarted;
  const draftButton=$('saveStarterDraft');
  if(draftButton){
   draftButton.hidden=!roster.available;
   draftButton.disabled=!prepare||s.matchStarted||s.sec>0||s.startersConfirmed;
  }
  document.querySelectorAll('[data-starter]').forEach(el=>el.disabled=!prepare||s.matchStarted);
  for(const side of ['home','away']){const cap=side==='home'?'Home':'Away';$('timeout'+cap).disabled=!play||!s.startersConfirmed||s.timeoutsUsed[side][s.half]>=timeoutLimit();$('timeoutMinus'+cap).disabled=!play||!s.startersConfirmed||s.timeoutsUsed[side][s.half]<=0;}
  document.querySelectorAll('[data-goal-team]').forEach(b=>b.disabled=!play);
  if($('syncFederation'))$('syncFederation').disabled=role!=='operator'||loading||!source?.federation_match_id||!!federationRefreshing;
  document.querySelectorAll('[data-set-piece]').forEach(b=>b.disabled=!play||!s.startersConfirmed);
  document.querySelectorAll('[data-team-foul],[data-team-foul-minus],[data-action],[data-person]').forEach(b=>{if(!play)b.disabled=true;});
  document.querySelectorAll('[data-event-edit],[data-event-remove]').forEach(b=>b.disabled=!operator);
  if(match)for(const a of document.querySelectorAll('a[href*="base.html"]'))a.href='./base.html?match='+encodeURIComponent(match);
  for(const n of [1,2])$('period'+n).disabled=!play||!s.startersConfirmed;refreshRecoverButton();
 }
 function paint(){baseRender();for(const side of ['home','away'])$(side+'Score').textContent=score(s.events,side);controls();}
 render=function(){paint();if(!loading&&role==='operator'&&$('profile').value==='main'&&officialReady()){changed=true;clearTimeout(timer);timer=setTimeout(saveState,800);}};
 async function saveState(){if(saving||loading||!officialReady()||role!=='operator'||!changed||!match||($('profile').value!=='main'&&!s.running&&!s.timeoutRunning))return;saving=true;changed=false;const active=match,state=snapshot();try{const r=await db.rpc('pilot_save_operator_state',{p_match:active,p_revision:revision,p_state:state});if(r.error)throw r.error;if(active!==match)return;if(!r.data?.length){status.textContent='Un altre dispositiu ha actualitzat l’estat. S’ha recuperat la versió desada; les anotacions continuen conservades.';loading=true;await refreshState();loading=false;}else revision=Number(r.data[0].revision);}catch(e){changed=true;status.textContent='Estat pendent de sincronitzar: '+e.message;}finally{saving=false;}}
 async function refreshState(){const r=await db.from('pilot_operator_state').select('*').eq('match_id',match).maybeSingle();if(r.error)throw r.error;applyState(r.data);recalcStats();try{baseRender();controls();}catch(renderError){status.textContent='Estat desat carregat; visualització pendent: '+renderError.message;}}
 async function refreshEvents(){const active=match;const r=await db.from('pilot_events').select('*').eq('match_id',active).order('created_at');if(r.error)throw r.error;if(active!==match)return;const ids=new Set((r.data||[]).map(x=>x.id));pending=pending.filter(x=>!ids.has(x.id));preservePending();dbEvents=r.data||[];s.events=mergeEvents(r.data||[],pending);recalcStats();
  // Reconcile a cancelled blue card left in a persisted operator snapshot.
  for(const p of s.players){
   if(p.blueRemaining<=0||s.events.some(e=>e.kind==='blava'&&e.actor===p.id))continue;
   const cancelled=(r.data||[]).some(row=>row.event_type==='correction'&&row.payload?.details?.previous?.kind==='blava'&&row.payload.details.previous.actor===p.id);
   if(!cancelled)continue;
   p.blueRemaining=0;s.returnPending=s.returnPending.filter(id=>id!==p.id);
   if(!p.on&&!p.red&&s.players.filter(x=>x.side===p.side&&x.on).length<5)p.on=true;
   // Recovered display state is persisted only with an explicit operator action.
  }
  baseRender();for(const side of ['home','away'])$(side+'Score').textContent=Math.max(0,s.events.reduce((n,e)=>n+(e.side===side?(e.kind==='gol'?1:e.kind==='gol_resta'?-1:0):0),0));controls();}
 async function flush(){if(!uid||loading||!writeSession)return;const active=match;for(const row of [...pending]){const r=await db.from('pilot_events').insert(row);if(r.error&&r.error.code!=='23505'){status.textContent='Anotació pendent de desar: '+r.error.message;break;}if(active!==match)return;pending=pending.filter(x=>x.id!==row.id);preservePending();}await refreshEvents();}
 function rowFor(e){return {id:crypto.randomUUID(),match_id:match,user_id:uid,event_type:kinds[e.kind]||'note',team:['home','away'].includes(e.side)?e.side:'none',delta:e.kind==='gol_resta'?-1:1,match_second:Math.floor(e.sec),player_label:person(e.actor)?.name||null,details:e.kind,payload:{kind:e.kind,actor:e.actor,details:{...e.details,...(isCalendarOnlySource(source)?{origin:'operator_prepared'}:{})},half:e.half}};}
 log=function(kind,side,actor,details={}){if(loading||!uid||!officialReady()||(s.finished&&kind!=='partit_finalitzat'))return;if(role!=='operator'&&['gol','falta','blava','vermella','canvi','entrada','titulars_confirmats','clock'].includes(kind))return;originalLog(kind,side,actor,details);const e=s.events.at(-1),row=rowFor(e);e._remoteId=row.id;pending.push(row);preservePending();writeSession=true;changed=true;saveState();flush().catch(e=>status.textContent=e.message);};
 async function correctionEvent(index,replacement){const e=s.events[index];if(!e?._remoteId||role!=='operator')return;const row={...rowFor({kind:'correction',side:e.side,actor:e.actor,sec:s.sec,half:s.half,details:{previous:e}}),event_type:'correction',related_event_id:e._remoteId};const batch=[row];
  const linkedBlue=!replacement&&e.kind==='groga'?s.events.find(x=>x.kind==='blava'&&x.actor===e.actor&&x.details?.automatic&&x.details?.originYellowId===e._remoteId):null;
  if(linkedBlue?._remoteId)batch.push({...rowFor({kind:'correction',side:linkedBlue.side,actor:linkedBlue.actor,sec:s.sec,half:s.half,details:{previous:linkedBlue}}),event_type:'correction',related_event_id:linkedBlue._remoteId});
  if(replacement)batch.push(rowFor(replacement));const result=await db.from('pilot_events').insert(batch);if(result.error){status.textContent=result.error.message;return;}await refreshEvents();
  if(!replacement&&(e.kind==='blava'||linkedBlue)){
   const p=person(e.actor);
   if(p&&'blueRemaining' in p){
    const stillActive=s.events.some(x=>x.kind==='blava'&&x.actor===p.id);
    if(!stillActive){
     p.blueRemaining=0;
     s.returnPending=s.returnPending.filter(id=>id!==p.id);
     if((e.details?.wasOn===true||linkedBlue?.details?.wasOn===true)&&!p.red&&s.players.filter(x=>x.side===p.side&&x.on).length<5)p.on=true;
    }
   }
   baseRender();
  }
  changed=true;saveState();}
 // In federation mode, decrementing a team foul must cancel the persisted event,
 // not merely splice the local list (which refreshEvents would restore).
 teamFoulMinus=function(side){
  if(role!=='operator'||loading||s.finished||!s.startersConfirmed||$('profile').value!=='main')return;
  const index=s.events.findLastIndex(e=>e.kind==='falta'&&e.side===side);
  if(index<0)return;
  if(!confirm('Anul·lar la darrera falta d’equip de '+sideName(side)+'? La correcció quedarà registrada.'))return;
  correctionEvent(index,null);
 };
 removeEvent=function(i){if(role!=='operator')return;if(confirm('Anul·lar aquesta anotació? La correcció quedarà desada.'))correctionEvent(i,null);};
 saveEventEdit=function(i,side,actor,details){const old=s.events[i];if(!old||s.finished)return;correctionEvent(i,{...old,side,actor,details:details||{...old.details,corregit:true}});};
 async function loadFederation({preservePreparation=false}={}){const activeMatch=match;const [a,b]=await Promise.all([db.from('federation_match_sources').select('*').eq('match_id',activeMatch).maybeSingle(),db.from('pilot_players').select('*').eq('match_id',activeMatch).eq('federation_active',true).order('dorsal')]);if(activeMatch!==match)return;if(a.error||b.error)throw a.error||b.error;source=a.data;
  if(!source){status.textContent='Aquest partit encara no té dades federatives vinculades.';return;}
  teamNames={home:source.home_name,away:source.away_name};
  for(const side of ['home','away']){const name=teamNames[side],crest=source[side+'_crest_url'];const score=document.querySelector('.score>div:'+(side==='home'?'first':'last')+'-child');score.querySelector('.name').textContent=name;const box=document.querySelector('.'+side+'-team');box.querySelector('h2').textContent=name;if(crest){let img=score.querySelector('.score-side img');if(!img){img=document.createElement('img');score.querySelector('.score-side').prepend(img);score.querySelector('.crest-pending')?.remove();}img.src=crest;img.alt='Escut '+name;const large=document.createElement('img');large.className='crest';large.src=crest;large.alt=img.alt;box.querySelector('h2').prepend(large);box.style.setProperty('--crest',`url("${crest}")`);}document.querySelector('[data-mobile-team="'+side+'"]').textContent=name;document.querySelectorAll('[data-team-foul="'+side+'"]').forEach(b=>b.textContent='+ Falta');document.querySelectorAll('[data-team-foul-minus="'+side+'"]').forEach(b=>b.textContent='− Falta');$(side==='home'?'timeoutHome':'timeoutAway').textContent='+ TM';document.querySelectorAll('[data-goal-team="'+side+'"]').forEach(b=>b.textContent=Number(b.dataset.goalDelta)>0?'+ Gol':'− Gol'); const kitLabel=document.querySelector('#kit'+(side==='home'?'Home':'Away')+'Player')?.closest('.starter-grid > div')?.querySelector('b');if(kitLabel)kitLabel.textContent=name;}
  if(source.import_status!=='verified'&&!isCalendarOnlySource(source)){status.textContent='Aquest partit encara no té alineacions federatives verificades.';baseRender();controls();return;}
  const old=new Map(s.players.map(p=>[p.id,p]));const current=(b.data||[]).map(p=>({...{on:false,blueRemaining:0,red:false,yellow:0,secs:0,entries:0,stats:{}},...old.get(p.id),id:p.id,side:p.team,num:p.dorsal,name:p.full_name,goalie:p.position==='goalkeeper',federation_player_id:p.federation_player_id,official_source:p.official_source}));
  // Do not discard persons referenced by operator events or an active lineup.
  for(const p of s.players)if(!current.some(x=>x.id===p.id)&&(p.on||s.events.some(e=>e.actor===p.id)))current.push(p);s.players=current;
  if(!preservePreparation&&!s.startersConfirmed&&!s.events.length){s.starterSelections={home:[],away:[]};s.assigned=[];s.statTarget=null;}
  if(!s.staff.length)s.staff=(source.official_data?.staff||[]).map((p,i)=>({id:'staff-'+p.team+'-'+i,side:p.team,name:p.name+' · '+p.role,yellow:0,red:false}));
  await roster.open({match,uid,teamNames,enabled:role==='operator'&&isCalendarOnlySource(source)});roster.restoreDraft();
  if(isCalendarOnlySource(source)){status.textContent='Calendari '+source.federation+' verificat · fitxa i alineacions del partit pendents. '+(roster.prepared&&s.startersConfirmed?'Cinc inicial confirmat · registre oficial manual de l’operador disponible.':'Prepara la convocatòria i confirma el cinc inicial per habilitar el registre oficial manual.');recalcStats();baseRender();controls();return;}
  const official=source.official_data||{};status.textContent=`${source.federation} · partit ${source.federation_match_id} · resultat oficial ${official.home_score??'—'}–${official.away_score??'—'} · actualització ${source.last_imported_at?new Date(source.last_imported_at).toLocaleString('ca-ES',{timeZone:'Europe/Madrid'}):'pendent'}. El marcador de registre es calcula amb les anotacions dels operadors.`;recalcStats();baseRender();controls();
 }
 async function selectMatch(id){officialPreview.clear();if(match===id)return;if(saving){status.textContent='Desant l’estat del partit; torna a seleccionar el partit quan acabi.';return;}if(match){await saveState();if(pending.length){status.textContent='Hi ha anotacions pendents de desar; torna a provar quan hi hagi connexió.';return;}}await analysis.beforeMatchChange();loading=true;writeSession=false;if(channel)await db.removeChannel(channel);match=id;void paintClubForMatch(id).catch(()=>{});identity.textContent=matches.find(m=>m.id===id)?.title||id;source=null;revision=0;roster.reset();s=initial();s.players=[];s.staff=[];s.assigned=[];s.statTarget=null;teamNames={home:'Local',away:'Visitant'};pending=JSON.parse(localStorage.getItem(localKey())||'[]');const member=await db.from('pilot_members').select('role').eq('match_id',match).eq('user_id',uid).maybeSingle();if(member.error)throw member.error;role=member.data?.role||null;if(!role){const access=await db.rpc('stats_access',{p_match:match});if(access.error||!access.data?.read)throw Error('No tens accés a aquest partit.');const assigned=await db.from('stats_assignments').select('role,expires_at,revoked_at').eq('match_id',match).eq('user_id',uid);if(assigned.error)throw assigned.error;role=access.data?.temporary?.active?'statistician':assigned.data.some(a=>!a.revoked_at&&Date.parse(a.expires_at)>Date.now()&&['primary','operator'].includes(a.role))?'statistician':'viewer';} if(modeCapabilities?.temporary_stats_only)role='statistician';$('profile').value=requestedView==='stats'?'stats':role==='operator'?'main':role==='statistician'?'stats':'coach';await refreshState();try{await refreshEvents();}catch(eventError){status.textContent='Estat del partit carregat; incidències pendents: '+eventError.message;}try{await loadFederation();}catch(federationError){status.textContent='Estat del partit carregat; dades federatives pendents: '+federationError.message;}loading=false;main.inert=false;await openAnalysis();try{paint();}catch(renderError){status.textContent='Estat recuperat però hi ha un error visual: '+renderError.message;}channel=db.channel('advanced-'+match).on('postgres_changes',{event:'INSERT',schema:'public',table:'pilot_events',filter:'match_id=eq.'+match},()=>refreshEvents()).on('postgres_changes',{event:'*',schema:'public',table:'pilot_operator_state',filter:'match_id=eq.'+match},async payload=>{if(saving||payload.new?.state?._writer===writerId)return;loading=true;await refreshState();loading=false;controls();}).subscribe();history.replaceState(null,'',matchLocation());}
 const archive=document.createElement('section');archive.className='panel';archive.innerHTML='<h2>Partits finalitzats · consulta històrica</h2><p class="muted">Dades registrades pels operadors. Les estadístiques tècniques no observades consten com a no registrades.</p><button type="button" id="loadArchive">Consulta partits finalitzats</button><div id="archiveResults" class="feed" aria-live="polite"></div>';$('federationStatus').parentElement.before(archive);
 $('loadArchive').onclick=async()=>{const output=$('archiveResults');output.textContent='Carregant historial…';try{const [states,allMatches,allSources]=await Promise.all([db.from('pilot_operator_state').select('match_id,state,updated_at').order('updated_at',{ascending:false}),db.from('pilot_matches').select('id,title,starts_at'),db.from('federation_match_sources').select('match_id,home_name,away_name')]);for(const result of [states,allMatches,allSources])if(result.error)throw result.error;const finished=(states.data||[]).filter(r=>r.state?.finished);if(!finished.length){output.textContent='No hi ha partits finalitzats accessibles amb aquest usuari.';return;}output.innerHTML=finished.map((r,i)=>{const meta=(allMatches.data||[]).find(m=>m.id===r.match_id);const names=(allSources.data||[]).find(m=>m.match_id===r.match_id);return '<details data-archive="'+i+'"><summary>'+esc(meta?.title||((names?.home_name||'Local')+' – '+(names?.away_name||'Visitant')))+' · '+new Date(r.updated_at).toLocaleDateString('ca-ES')+'</summary><div class="archive-detail">Obre per consultar les dades desades.</div></details>';}).join('');output.querySelectorAll('[data-archive]').forEach(el=>el.addEventListener('toggle',async()=>{if(!el.open||el.dataset.loaded)return;el.dataset.loaded='1';const r=finished[Number(el.dataset.archive)],target=el.querySelector('.archive-detail');try{const response=await db.from('pilot_events').select('id,event_type,team,delta,payload,related_event_id').eq('match_id',r.match_id);if(response.error)throw response.error;const rows=response.data||[],cancelled=new Set(rows.filter(x=>x.event_type==='correction').map(x=>x.related_event_id));const valid=rows.filter(x=>x.event_type!=='correction'&&!cancelled.has(x.id));const eventKind=x=>x.payload?.kind||(x.event_type==='team_foul'?'falta':x.event_type==='goal'?'gol':x.event_type);const score=side=>Math.max(0,valid.filter(x=>x.team===side).reduce((n,x)=>n+(eventKind(x)==='gol'?1:eventKind(x)==='gol_resta'?-1:0),0));const fouls=side=>valid.filter(x=>x.team===side&&eventKind(x)==='falta').length;const players=r.state?.players||[];const names=(allSources.data||[]).find(m=>m.match_id===r.match_id);const statsCount=valid.filter(x=>eventKind(x)==='estadística').length;target.innerHTML='<p><b>'+esc(names?.home_name||'Local')+' '+score('home')+' – '+score('away')+' '+esc(names?.away_name||'Visitant')+'</b> · Faltes '+fouls('home')+'–'+fouls('away')+'</p><p>Estadístiques tècniques: '+(statsCount?'Registres: '+statsCount:'No registrades')+'</p><table><thead><tr><th>Jugador</th><th>Equip</th><th>Minuts</th><th>Gols anotats</th><th>Assistències</th><th>Faltes atribuïdes</th></tr></thead><tbody>'+players.map(p=>{const playerEvents=valid.filter(x=>x.payload?.actor===p.id),goals=playerEvents.filter(x=>eventKind(x)==='gol').length,assists=valid.filter(x=>eventKind(x)==='gol'&&x.payload?.details?.assist===p.id).length,personalFouls=playerEvents.filter(x=>eventKind(x)==='falta').length;return '<tr><td>'+esc(p.name)+'</td><td>'+esc(p.side==='home'?'Local':'Visitant')+'</td><td>'+Math.floor((Number(p.secs)||0)/60)+':'+String(Math.floor((Number(p.secs)||0)%60)).padStart(2,'0')+'</td><td>'+goals+'</td><td>'+assists+'</td><td>'+personalFouls+'</td></tr>';}).join('')+'</tbody></table><p class="muted">Els gols sense jugador identificat i les rectificacions de marcador no s’atribueixen automàticament. Consulta de només lectura.</p>';}catch(e){target.textContent='No s’han pogut carregar les dades: '+e.message;el.dataset.loaded='';}}));}catch(e){output.textContent='Error de consulta: '+e.message;}};
 const box=document.createElement('div');box.id='federationFilters';box.hidden=true;box.style.display='none';box.className='panel flex';box.innerHTML='<label>Competició <select id="federationCompetition"></select></label><label>Equip <select id="federationTeam"></select></label><label>Partit <select id="federationMatch"></select></label><p id="federationPending" class="muted" aria-live="polite"></p><button id="syncFederation" type="button" disabled>Actualitza dades oficials</button><details><summary>Calendari oficial de la competició</summary><div id="federationCalendar" class="feed"></div></details>';$('federationStatus').parentElement.before(box);
 async function calendar(){const src=sources.find(x=>x.federation+':'+x.competition_id===$('federationCompetition').value);if(!src)return [];const r=await db.from('federation_calendar_cache').select('data').eq('federation',src.federation).eq('competition_id',src.competition_id).eq('season_id',src.season_id).maybeSingle();const rows=r.data?.data||[];$('federationCalendar').textContent=rows.map(x=>`${x.round} · ${x.date} ${x.time} · ${x.home_name} – ${x.away_name} · ${x.result??'pendent'}`).join('\n');return rows;}
 async function optionsForCompetition(){const rows=await calendar(),team=$('federationTeam');let result=competitionOptions(matches,sources,rows,$('federationCompetition').value,team.value);team.innerHTML='<option value="">Tots els equips</option>'+result.teams.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join('');team.value=result.selectedTeam;$('federationMatch').innerHTML=result.options.map(o=>'<option value="'+esc(o.value)+'"'+(o.disabled?' disabled':'')+'>'+esc(o.label)+'</option>').join('');$('federationPending').textContent=result.pending?result.pending+(result.pending===1?' partit del calendari encara no té':' partits del calendari encara no tenen')+' fitxa federativa publicada. Es mostren com a pendents; no se n’inventa cap codi.':'';return result.visible;}
 for(const id of ['federationCompetition','federationTeam','federationMatch'])$(id).onchange=()=>{location.href='./partit.html';};
 box.after($('syncFederation'));
 $('syncFederation').onclick=async()=>{
  if(role!=='operator'||loading||!source?.federation_match_id||federationRefreshing)return;
  const activeMatch=match;
  federationRefreshing=activeMatch;
  $('syncFederation').disabled=true;
  status.textContent='Consultant la font oficial des del servidor…';
  try{
   const result=await syncFederation(db,activeMatch,source),message=federationSyncMessage(result);
   if(match!==activeMatch)return;
   if(result==='verified'||result==='team_verified'){
    try{await loadFederation({preservePreparation:true});if(match===activeMatch)await calendar();}
    catch{if(match===activeMatch)status.textContent=message+' No s’ha pogut recarregar la vista.';return;}
   }
   if(match===activeMatch)status.textContent=message;
  }catch(error){if(match===activeMatch)status.textContent='Consulta federativa fallida. '+error.message;}
  finally{federationRefreshing=null;controls();}
 };
 document.querySelectorAll('[data-goal-team]').forEach(b=>b.onclick=()=>{if(role==='operator')log(Number(b.dataset.goalDelta)<0?'gol_resta':'gol',b.dataset.goalTeam,null);});
 $('reset').onclick=()=>status.textContent='Les anotacions persistents es corregeixen des de l’historial. No s’eliminen en bloc.';
 $('profile').onchange=()=>{if(role==='statistician')$('profile').value='stats';else if(role!=='operator'&&$('profile').value==='main')$('profile').value='coach';analysis.profileChanged($('profile').value).catch(e=>status.textContent=e.message);paint();history.replaceState(null,'',matchLocation());};
 document.querySelectorAll('a[href="estadistiques.html"]').forEach(a=>a.onclick=e=>{e.preventDefault();$('profile').value='stats';$('profile').onchange();});
 const session=await db.auth.getSession();if(!session.data.session){location.href='./dashboard.html?signin=1';return;}uid=session.data.session.user.id;const [a,b]=await Promise.all([db.from('pilot_matches').select('*').order('starts_at'),db.from('federation_match_sources').select('*')]);if(a.error||b.error)throw a.error||b.error;matches=a.data||[];sources=b.data||[];const keys=[...new Set(sources.map(f=>f.federation+':'+f.competition_id))];$('federationCompetition').innerHTML=keys.map(k=>`<option value="${esc(k)}">${esc(k==='RFEP:3575'?'RFEP · OK Lliga Plata Sud':k==='FECAPA:4786'?'FECAPA · Infantil OR':k)}</option>`).join('');const requested=new URLSearchParams(location.search).get('match');if(requested&&!matches.some(m=>m.id===requested)){role='viewer';loading=false;$('profile').value='stats';if(/^[0-9a-f-]{36}$/i.test(requested))await analysis.open({match:requested,uid,players:[],teamNames:{home:'Local',away:'Visitant'},matchTitle:'Partit no autoritzat'});render();status.textContent='No tens accés al partit sol·licitat. Selecciona un partit autoritzat.';return;}const wanted=sources.find(f=>f.match_id===requested);if(wanted){$('federationCompetition').value=wanted.federation+':'+wanted.competition_id;await optionsForCompetition();$('federationMatch').value=requested;}await selectMatch(requested);await calendar();
 for(const id of ['play','timeoutToggle']){const previous=$(id).onclick;$(id).onclick=()=>{if(role!=='operator'||loading)return;previous();changed=true;saveState();};}
 setInterval(()=>{if(!loading){if(s.running||s.timeoutRunning)changed=true;saveState();flush().catch(()=>{});}},5000);window.addEventListener('online',()=>flush());document.addEventListener('visibilitychange',()=>{if(document.hidden){if(s.running||s.timeoutRunning)changed=true;saveState();}});
})().catch(e=>{$('federationStatus').textContent='Connexió pendent: '+e.message;});
