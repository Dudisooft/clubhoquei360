import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarGate,attachCalendarGuard,matchesCalendarFields,messageMatchesCalendar} from '../calendar-reliability.js';
import {calendarRows,sheetWeek,sheetTime,planCalendarRefresh,readSheetCalendar,googleSheetsReader,manualSheetReader} from '../calendar-source-reader.js';
const effective={starts_at:'2026-12-04T19:30:00Z',venue:'Pavelló FICTICI',maps_url:'https://maps.app.goo.gl/fictici'};
test('five visible states fail closed except reviewed confirmation with complete time and venue',()=>{
 for(const status of ['pending','discrepancy','changed_after_confirmation'])assert.equal(calendarGate({supported:true,status,effective}).allowed,false);
 for(const status of ['coordination_confirmed','federation_confirmed'])assert.equal(calendarGate({supported:true,status,effective}).allowed,true);
 assert.equal(calendarGate(null).allowed,false);
 assert.equal(calendarGate({supported:true,status:'coordination_confirmed',review_required:true,effective}).allowed,false);
 assert.equal(calendarGate({supported:true,status:'coordination_confirmed',effective:{...effective,maps_url:null}}).allowed,false);
 assert.equal(matchesCalendarFields(effective,{starts_at:'2026-12-19T12:45Z',venue:effective.venue,maps:effective.maps_url}),false);
});
test('copy is denied when a confirmed schedule changes after the dialog opened',async()=>{
 let status='coordination_confirmed',copied=0;
 const button={onclick:()=>{copied++;}},feedback={};
 const guard=attachCalendarGuard({db:{rpc:async()=>({data:{supported:true,status,effective}})},match:'FICTICI',buttons:[button],status:feedback});
 await guard.refresh();assert.equal(button.disabled,false);
 status='changed_after_confirmation';await button.onclick();
 assert.equal(copied,0);assert.equal(button.disabled,true);assert.match(feedback.textContent,/Canvi posterior/);
});
test('missing RPC and offline mode permit a draft but never invoke clipboard',async()=>{
 let copied=0;const button={onclick:()=>{copied++;}},status={};
 const guard=attachCalendarGuard({db:{rpc:async()=>({error:{code:'PGRST202'}})},match:'FICTICI',buttons:[button],status});
 await guard.refresh();await button.onclick();assert.equal(copied,0);assert.equal(button.disabled,true);
});
const config={clubId:'club-fictici',seasonId:'season-fictici',documentId:'document-fictici',seasonStartYear:2026,calendarBlocks:[3,21],lastColumn:'T',
 teams:[{header:'Infantil D',teamId:'inf-d'},{header:'FEM15',teamId:'fem15'},{header:'FEM11',teamId:'fem11'}]};
const fixture={id:'match-fictici',clubId:config.clubId,seasonId:config.seasonId,teamId:'inf-d',acceptedLabels:['Rival FICTICI - IHC']};
const tab={id:123,title:'5-6 Des',index:0};
const block={firstRow:21,rows:[['','Infantil D'],['Partit','Rival FICTICI - IHC'],['Hora','Div 20,30h']]};
test('club-sheet calendar resolves Friday preceding weekend; unknown or empty cells are not cancellation',()=>{
 const result=calendarRows({config,tab,blocks:[block],fixtures:[fixture]});
 assert.equal(result.observations[0].values.starts_at,'2026-12-04T19:30:00.000Z');
 assert.equal(result.observations[0].comparison.state,'comparator_unavailable');
 assert.deepEqual(result.observations[0].source.rows,[21,22,23]);
 for(const value of [null,'','NO PARTIT']){
  const rows=structuredClone(block);rows.rows[1][1]=value;
  assert.equal(calendarRows({config,tab,blocks:[rows],fixtures:[fixture]}).observations.length,0);
 }
});
test('same rules cover every configured team, reject other clubs/seasons and ambiguous identities',()=>{
 for(const team of config.teams){
  const b={firstRow:3,rows:[['',team.header],['Partit','Rival FICTICI - IHC'],['Hora','Diu 14,15h']]};
  const f={...fixture,teamId:team.teamId};
  assert.equal(calendarRows({config,tab,blocks:[b],fixtures:[f]}).observations.length,1);
  assert.equal(calendarRows({config,tab,blocks:[b],fixtures:[{...f,clubId:'other'}]}).observations.length,0);
  assert.equal(calendarRows({config,tab,blocks:[b],fixtures:[{...f,seasonId:'old'}]}).observations.length,0);
  assert.equal(calendarRows({config,tab,blocks:[b],fixtures:[f,{...f,id:'duplicate'}]}).observations.length,0);
 }
});
test('layout changes and approximate opponent names require review; outputs omit any unrelated rows',()=>{
 const b=structuredClone(block);b.rows.push(['DADES PERSONALS FICTICIES NO IMPORTAR']);
 const result=calendarRows({config,tab,blocks:[b],fixtures:[fixture]});
 assert.ok(!JSON.stringify(result).includes('PERSONALS'));
 assert.equal(calendarRows({config,tab,blocks:[block],fixtures:[{...fixture,acceptedLabels:['Un altre rival - IHC']}]}).observations.length,0);
 b.rows[1][0]='unexpected';assert.equal(calendarRows({config,tab,blocks:[b],fixtures:[fixture]}).issues[0].kind,'layout_changed');
});
test('season/year and DST ambiguity are explicit; source changes retain provenance fingerprints',()=>{
 assert.deepEqual(sheetWeek('31-1 Nov',2026),{start:'2026-10-31',end:'2026-11-01'});
 assert.equal(sheetTime('Dts 8/12',sheetWeek('5-6 Des',2026),2026),null);
 assert.throws(()=>sheetTime('Diu 02,30h',{start:'2026-10-25'},2026),/ambigua/);
 const first=calendarRows({config,tab,blocks:[block],fixtures:[fixture]}).observations[0];
 const changed=structuredClone(block);changed.rows[2][1]='Div 21,30h';
 const next=calendarRows({config,tab,blocks:[changed],fixtures:[fixture]}).observations[0];
 assert.notEqual(first.fingerprint,next.fingerprint);assert.deepEqual(first.source,next.source);
});
test('reader detects new weekly tabs and requests only three calendar rows per configured block',async()=>{
 const ranges=[];
 const result=await readSheetCalendar({config,fixtures:[fixture],previousTabs:[],reader:{
  listTabs:async()=>[tab],readRows:async(id,title,range)=>{ranges.push(range);return range.startsWith('A21')?block.rows:[[],['Partit'],['Hora']];}
 }});
 assert.equal(result.newTab,true);assert.deepEqual(ranges,['A3:T5','A21:T23']);
});
test('Sheets transport is GET-only, bound to the approved document and needs independent OAuth',async()=>{
 const requests=[];
 const reader=googleSheetsReader({allowedDocumentId:'approved',getAccessToken:async()=>'FAKE-TEST-TOKEN',fetchImpl:async(url,options)=>{
  requests.push({url,options});return {ok:true,json:async()=>({sheets:[]})};
 }});
 await reader.listTabs('approved');assert.equal(requests[0].options.method,undefined);
 await assert.rejects(reader.listTabs('other'),/fora/);assert.equal(requests.length,1);
 const denied=googleSheetsReader({allowedDocumentId:'approved',getAccessToken:async()=>null,fetchImpl:()=>{throw Error('must not fetch');}});
 await assert.rejects(denied.listTabs('approved'),/OAuth/);
});
test('Wednesday evening and Sunday use configured intensive cadence; no scheduler is activated',()=>{
 assert.equal(planCalendarRefresh(new Date('2026-12-02T16:00Z')),360);
 assert.equal(planCalendarRefresh(new Date('2026-12-02T18:00Z')),60);
 assert.equal(planCalendarRefresh(new Date('2026-12-06T12:00Z')),60);
});

test('editing the free-text date, match time, venue or Maps cannot bypass the final copy guard',()=>{
 const text='📅 Divendres 04/12\n⏰ Hora Partit: 20:30h\n📍Pista: Pavelló FICTICI '+effective.maps_url;
 assert.equal(messageMatchesCalendar(text,effective),true);
 for(const wrong of [text.replace('04/12','19/12'),text.replace('20:30','13:45'),text.replace('Pavelló FICTICI','Un altre pavelló'),text.replace('/fictici','/altre')])
  assert.equal(messageMatchesCalendar(wrong,effective),false);
});

test('manual calendar fallback rejects extra player rows and other-club exports',async()=>{
 const pack={clubId:config.clubId,seasonId:config.seasonId,documentId:config.documentId,tab,blocks:[block,{firstRow:3,rows:[[],['Partit'],['Hora']]}]};
 assert.equal((await readSheetCalendar({config,reader:manualSheetReader(pack,config),fixtures:[fixture]})).observations.length,1);
 assert.throws(()=>manualSheetReader({...pack,clubId:'other'},config),/fora/);
 const unsafe=structuredClone(pack);unsafe.blocks[0].rows.push(['DADES PERSONALS FICTICIES']);
 assert.throws(()=>manualSheetReader(unsafe,config),/tres files/);
});

test('an unrecognized new leading tab cannot silently import an older week',async()=>{
 const result=await readSheetCalendar({config,fixtures:[fixture],reader:{listTabs:async()=>[{id:999,title:'Nou format pendent',index:0},{...tab,index:1}],readRows:async()=>{throw Error('must not read old tab');}}});
 assert.equal(result.issues[0].kind,'unrecognized_latest_tab');assert.equal(result.observations.length,0);
});

test('an explicit postponement is evidence while an empty cell or NO PARTIT never becomes cancellation',()=>{
 const b=structuredClone(block);b.rows[2][1]='AJORNAT';
 const obs=calendarRows({config,tab,blocks:[b],fixtures:[fixture]}).observations[0];
 assert.deepEqual(obs.values,{status:'postponed'});
 b.rows[2][1]='SUSPÈS';
 const next=calendarRows({config,tab,blocks:[b],fixtures:[fixture]}).observations[0];
 assert.notEqual(obs.fingerprint,next.fingerprint);
});


test('only the actual Pista link can validate Maps; duplicate schedule headers remain a draft',()=>{
 const text='📅 Divendres 04/12\n⏰ Hora Partit: 20:30h\n📍Pista: Pavelló FICTICI '+effective.maps_url;
 const wrong=text.replace(effective.maps_url,'https://maps.app.goo.gl/erroni-fictici')+'\nObservacions: '+effective.maps_url;
 assert.equal(messageMatchesCalendar(wrong,effective),false);
 assert.equal(messageMatchesCalendar(text.replace(' '+effective.maps_url,'\n'+effective.maps_url),effective),true);
 assert.equal(messageMatchesCalendar(text+'\n📅 Dissabte 19/12',effective),false);
 assert.equal(messageMatchesCalendar(text+'\n⏰ Hora Partit: 13:45h',effective),false);
});

test('stale server evidence blocks final copying even with a confirmed label',()=>{
 assert.equal(calendarGate({supported:true,status:'coordination_confirmed',stale:true,effective}).allowed,false);
});

test('postponed, suspended, cancelled and unknown operational fixtures cannot produce a definitive call-up',()=>{
 for(const status of ['postponed','suspended','cancelled','unknown'])assert.equal(calendarGate({supported:true,status:'coordination_confirmed',effective:{...effective,status}}).allowed,false);
 assert.equal(calendarGate({supported:true,status:'coordination_confirmed',effective:{...effective,status:'rescheduled'}}).allowed,true);
});

test('manual calendar exports reject unrelated personal fields rather than silently ignoring them',()=>{
 const pack={clubId:config.clubId,seasonId:config.seasonId,documentId:config.documentId,tab,blocks:[block]};
 assert.throws(()=>manualSheetReader({...pack,players:['PERSONA FICTÍCIA NO IMPORTAR']},config),/camp addicional/);
});
