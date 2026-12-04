import {test,expect} from '@playwright/test';
const cat='60000000-0000-4000-8000-000000000001',op='60000000-0000-4000-8000-000000000002';
// Contract/UI fixtures only. PostgreSQL authorization is tested in the server PR.
async function setup(page,{age='senior',role='ordinary',provider='RFEP',title='Equip FICTICI',division='Divisió FICTÍCIA',context=false,activate=false,missing=false,ready=true,reportStatus='pending',lineups=[],emptyCalendar=false,kickoff='2027-01-01T12:00:00Z',scores=null,documents=false}={}){
 await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:''}));
 await page.route('**/app-client.js',r=>r.fulfill({contentType:'text/javascript',body:`
 const conf=${JSON.stringify({age,role,provider,title,division,context,activate,missing,ready,reportStatus,lineups,emptyCalendar,kickoff,scores,documents,cat,op})};
 let active=conf.context||localStorage.getItem('mode-fixture-active')==='true',completed=conf.ready||localStorage.getItem('mode-fixture-completed')==='true';window.modeFixture={commands:0,inserts:0,imports:0};
 const advanced=['senior','junior'].includes(conf.age)||['superadmin','general_coordinator'].includes(conf.role);
 const row={id:conf.cat,group_id:'g',home_score:conf.scores?.[0]??null,away_score:conf.scores?.[1]??null,home_team:conf.title,away_team:'Rival FICTICI',federation_start_at:conf.kickoff,raw_data:{report_status:conf.reportStatus,report_data:conf.scores?{official_status:'FINALIZAT'}:null,source_url:conf.provider==='RFEP'?'https://hockeypatines.fep.es/league/FICTICI':'https://hoqueipatins.fecapa.cat/league/FICTICI',home_team_id:'10',away_team_id:'20'}};
 const source={match_id:conf.op,federation:conf.provider,competition_id:'FICTICI',season_id:'41',home_name:conf.title,away_name:row.away_team,import_status:'pending',official_data:{source_kind:'verified_calendar',calendar_match_id:conf.cat,home_team_id:'10',away_team_id:'20'}};
 const tables=()=>({seasons:[{id:'s',label:'2026/27'}],teams:[{id:'t',club_id:'club',name:conf.title}],federation_competitions:[{id:'c',club_id:'club',season_id:'s',federation:conf.provider,external_competition_id:'FICTICI',name:conf.division}],federation_groups:[{id:'g',competition_id:'c',federation_competitions:{club_id:'club',name:conf.division,clubs:{name:'Club fictici'}}}],federation_team_entries:[{id:'e',club_team_id:'t',competition_id:'c',external_team_id:'10'}],federation_matches:conf.emptyCalendar?[]:[row],federation_match_teams:[{match_id:conf.cat,entry_id:'e',side:'home',federation_team_entries:{club_team_id:'t'}}],pilot_matches:active?[{id:conf.op,title:conf.title,starts_at:row.federation_start_at}]:[],pilot_members:active?[{match_id:conf.op,user_id:'FICTICI',role:'operator'}]:[],federation_match_sources:active?[source]:[],basic_match_contexts:active?[{catalogue_match_id:conf.cat,pilot_match_id:conf.op,practice:false}]:[],federation_match_lineups:conf.lineups,pilot_players:[],pilot_operator_state:[],pilot_events:[]});
 export const db={auth:{getUser:async()=>({data:{user:{id:'FICTICI'}}}),getSession:async()=>({data:{session:{user:{id:'FICTICI'}}}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},
 rpc:async(name,args)=>{if(name==='match_mode_access'){if(conf.missing)return {error:{message:'Missing server migration'}};const read=conf.role!=='alien'&&(args.p_catalogue===conf.cat||args.p_match===conf.op&&active);return {data:{read,base:read,advanced:read&&advanced,operational:active?conf.op:null,operational_read:read&&active,advanced_context_ready:completed,catalogue_id:conf.cat,club_id:read?'club':null,activate_base:read&&conf.activate,activate_advanced:read&&advanced&&conf.activate}};}
 if(name==='match_activate_catalogue'){if(!conf.activate||args.p_mode==='advanced'&&!advanced)return {error:{message:'Denied'}};window.modeFixture.commands++;active=true;completed=true;localStorage.setItem('mode-fixture-completed','true');localStorage.setItem('mode-fixture-active','true');return {data:conf.op};}
 if(name==='callup_federation_documents'&&conf.documents&&args.p_fixture===conf.cat&&args.p_team==='t')
  return {data:[{id:'p1',name:'Jugadora fictícia',available:true,pdf:args.p_player==='p1'?btoa('%PDF-1.4 fixture'):null}]};
 if(name==='stats_access')return {data:{read:false,manage:false}};return {error:{message:'No additional fixture RPC'}};},
 from(table){let predicates=[],a=0,b=499,single=false;const q={select(){return q},eq(k,v){predicates.push(r=>r[k]===v);return q},in(k,vs){predicates.push(r=>vs.includes(r[k]));return q},order(){return q},range(x,y){a=x;b=y;return q},maybeSingle(){single=true;return q},insert(){window.modeFixture.inserts++;return q},then(fn){const rows=(tables()[table]||[]).filter(r=>predicates.every(p=>p(r))).slice(a,b+1);return Promise.resolve({data:single?rows[0]||null:rows,error:null}).then(fn)}};return q;},
 channel(){const ch={on(){return ch},subscribe(){return ch}};return ch;},removeChannel:async()=>{},functions:{invoke:async()=>{window.modeFixture.imports++;return {error:{message:'No imports in consultation'}};}}};` }));
}
async function choose(page){await page.goto('/clubhoquei360/partit.html');await page.locator('#season').selectOption('s');await page.locator('#competition').selectOption('c');await page.locator('#team').selectOption('t');await page.locator('#fixture').selectOption(cat);await expect(page.locator('#selectionStatus')).not.toContainText('Verificant');for(const mode of ['advanced','base'])if(await page.locator('#navigationMode option[value='+mode+']').evaluate(option=>!option.disabled)){await page.locator('#navigationMode').selectOption(mode);break;}}
test('authorized match centre presents saved lineups and links to the club team',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await setup(page,{reportStatus:'verified',scores:[1,1],lineups:[
  {id:'p1',match_id:cat,side:'home',display_name:'Jugadora fictícia',shirt_number:'7'},
  {id:'p2',match_id:cat,side:'away',display_name:'Rival fictici de pista',shirt_number:'4'}
 ]});
 await page.goto('/clubhoquei360/partit-consulta.html?catalogue='+cat);
 const panel=page.locator('#matchHubPanel');
 await panel.locator('summary').click();
 await expect(panel).toContainText('Jugadora fictícia');
 await expect(panel).toContainText('Rival fictici de pista');
 await expect(panel.getByRole('link',{name:'Equip FICTICI',exact:true}).first()).toHaveAttribute('href','./historial.html?club=club&team=t');
 await panel.locator('[data-mh-side=away]').click();
 await expect(panel.locator('.mh-lineups-grid')).not.toContainText('Jugadora fictícia');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
for(const documents of [true,false])test('match shows private licenses only when the document RPC authorizes them: '+documents,async({page})=>{
 await setup(page,{documents});
 await page.goto('/clubhoquei360/partit-consulta.html?catalogue='+cat);
 await expect(page.locator('#preparationModes')).toBeVisible();
 const entry=page.getByRole('button',{name:'Fitxes federatives · Equip FICTICI'});
 if(!documents){await expect(entry).toHaveCount(0);return;}
 await entry.click();
 await expect(page.getByRole('combobox',{name:'Jugador convocat'})).toHaveValue('p1');
 await expect(page.getByRole('link',{name:'Obre el PDF privat'})).toHaveAttribute('href',/^blob:/);
});
for(const [title,age,division] of [['SIMAR FICTICI','senior','OK Lliga'],['IHC B FICTICI','senior','Tercera Catalana'],['Sènior femení FICTICI','senior','Divisió nova sense llista'],['Júnior A FICTICI','junior','Júnior Or'],['Júnior D FICTICI','junior','Altra divisió']])test(title+' has both modes and future consultation without a context',async({page})=>{
 await setup(page,{age,title,division});await choose(page);await expect(page.locator('#navigationMode option[value=advanced]')).not.toHaveAttribute('disabled');await expect(page.locator('#openMatch')).toHaveAttribute('href','./partit-consulta.html?catalogue='+cat+'&mode=advanced');
 await page.locator('#openMatch').click();await expect(page.locator('#fixtureTitle')).toContainText(title);await expect(page.locator('#fixtureDetails')).toContainText('Partit futur');await expect(page.locator('#activateMatch')).toBeHidden();expect(await page.evaluate(()=>window.modeFixture)).toEqual({commands:0,inserts:0,imports:0});
});
for(const role of ['ordinary','admin','section_coordinator','coach','delegate'])test('youth ordinary access stays Base for '+role+' despite URL role labels',async({page})=>{
 await setup(page,{age:'youth',role,context:true,division:'Juvenil / Infantil FICTICI'});await choose(page);await expect(page.locator('#navigationMode')).toHaveValue('base');await expect(page.locator('#navigationMode option[value=advanced]')).toHaveAttribute('disabled','');
 await page.goto('/clubhoquei360/avancat.html?match='+op+'&role=platform_superadmin&profile=main');await expect(page.locator('#modeAccessDenied')).toContainText('Mode Avançat');expect(await page.evaluate(()=>document.querySelector('main').inert)).toBe(true);expect(await page.evaluate(()=>window.modeFixture.inserts)).toBe(0);
});
for(const role of ['superadmin','general_coordinator'])test('server-authenticated '+role+' exception allows lower-category Advanced consultation',async({page})=>{
 await setup(page,{age:'youth',role});await choose(page);await expect(page.locator('#navigationMode option[value=advanced]')).not.toHaveAttribute('disabled');await page.locator('#openMatch').click();await expect(page.locator('#fixtureDetails')).toContainText('Avançat');expect(await page.evaluate(()=>window.modeFixture.commands)).toBe(0);
});
test('activation is an explicit command and routes to the confirmed existing canonical identity once',async({page})=>{
 await setup(page,{age:'senior',role:'superadmin',activate:true});await page.goto('/clubhoquei360/partit-consulta.html?catalogue='+cat+'&mode=advanced');await expect(page.locator('#activateMatch')).toBeVisible();expect(await page.evaluate(()=>window.modeFixture.commands)).toBe(0);
 await page.locator('#activateMatch').click();await expect(page).toHaveURL(new RegExp('avancat.html\\?match='+op));await expect(page.locator('#selectedMatchIdentity')).toContainText('Equip FICTICI');expect(await page.evaluate(()=>window.modeFixture.inserts)).toBe(0);
});
test('unknown server permission contract fails closed without activation or fallback to another match',async({page})=>{
 await setup(page,{missing:true});await choose(page);await expect(page.locator('#selectionStatus')).toContainText('Missing server migration');await expect(page.locator('#openMatch')).toHaveAttribute('aria-disabled','true');expect(await page.evaluate(()=>window.modeFixture.commands)).toBe(0);
});
for(const width of [390,820,1440])test('future consultation fits '+width,async({page})=>{await setup(page);await page.setViewportSize({width,height:900});await page.goto('/clubhoquei360/partit-consulta.html?catalogue='+cat+'&mode=advanced');await expect(page.locator('#fixtureDetails')).toContainText('Avançat');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);});


test('existing Base context offers explicit completion for Advanced without choosing another match',async({page})=>{
 await setup(page,{age:'senior',context:true,ready:false,activate:true,division:'Tercera Catalana FICTÍCIA'});await choose(page);await expect(page.locator('#openMatch')).toHaveAttribute('href','./partit-consulta.html?catalogue='+cat+'&mode=advanced');await page.locator('#openMatch').click();
 await expect(page.locator('#activateMatch')).toHaveText('Prepara el context del Mode Avançat');expect(await page.evaluate(()=>window.modeFixture.commands)).toBe(0);await page.locator('#activateMatch').click();await expect(page).toHaveURL(new RegExp('avancat.html\\?match='+op));
});

test('RFEP future explicit Base activation opens the same operative match without a FECAPA-only roster error',async({page})=>{
 await setup(page,{age:'senior',activate:true,provider:'RFEP'});await page.goto('/clubhoquei360/partit-consulta.html?catalogue='+cat+'&mode=base');await expect(page.locator('#activateMatch')).toBeVisible();await page.locator('#activateMatch').click();await expect(page).toHaveURL(new RegExp('base.html\\?match='+op));await expect(page.locator('#status')).toContainText('Preparant convocatòries');await expect(page.locator('#preparation')).toBeVisible();expect(await page.evaluate(()=>window.modeFixture.inserts)).toBe(0);
});

for(const title of ['FEM11','FEM15','Infantil D'])test(title+' FICTICI keeps Base ordinary and explicitly pending official lineup',async({page})=>{await setup(page,{age:'youth',title:title+' FICTICI',division:title});await choose(page);await expect(page.locator('#navigationMode')).toHaveValue('base');await page.locator('#openMatch').click();await expect(page.locator('#lineupStatus')).toContainText('Alineacions oficials pendents');expect(await page.evaluate(()=>window.modeFixture.commands)).toBe(0);});
test('SIMAR–Vic FICTICI 10+10 saved official rows stay distinct from candidates and consultation writes nothing',async({page})=>{const lineups=Array.from({length:20},(_,i)=>({id:'FICTIONAL-'+i,match_id:cat,side:i<10?'home':'away'}));await setup(page,{title:'SIMAR–Vic FICTICI',reportStatus:'verified',lineups});await page.goto('/clubhoquei360/partit-consulta.html?catalogue='+cat+'&mode=advanced');await expect(page.locator('#lineupStatus')).toContainText('10 locals i 10 visitants');expect(await page.evaluate(()=>window.modeFixture)).toEqual({commands:0,inserts:0,imports:0});});
test('SIMAR–Noia future FICTICI never presents season candidates as an official lineup',async({page})=>{await setup(page,{title:'SIMAR–Noia FICTICI',kickoff:'2026-11-14T19:30:00Z'});await page.clock.setFixedTime(new Date('2026-11-01T10:00:00Z'));await page.goto('/clubhoquei360/partit-consulta.html?catalogue='+cat+'&mode=advanced');await expect(page.locator('#fixtureDetails')).toContainText('Partit futur');await expect(page.locator('#fixtureDetails')).toContainText('20:30');await expect(page.locator('#fixtureDetails')).toContainText('14/11/2026');await expect(page.locator('#lineupStatus')).toContainText('són candidates');await expect(page.locator('#lineupStatus')).toContainText('Alineacions oficials pendents');expect(await page.evaluate(()=>window.modeFixture.commands)).toBe(0);});

for(const title of ['FEM11','FEM15','Infantil D','Júnior A','SIMAR'])test(title+' stays selectable with a missing calendar and no automatic match',async({page})=>{
 await setup(page,{title:title+' FICTICI',emptyCalendar:true});await page.goto('/clubhoquei360/partit.html');await page.locator('#season').selectOption('s');await page.locator('#competition').selectOption('c');await expect(page.locator('#team option[value=t]')).toHaveText(title+' FICTICI');await page.locator('#team').selectOption('t');await expect(page.locator('#fixture')).toHaveValue('');await expect(page.locator('#openMatch')).toHaveAttribute('aria-disabled','true');await expect(page.locator('#calendar')).toContainText('Cap partit amb aquests filtres');expect(await page.evaluate(()=>window.modeFixture)).toEqual({commands:0,inserts:0,imports:0});
});

test('explicit mode is required and reset after changing the fixture or team, including mode URL hints',async({page})=>{await setup(page);await page.goto('/clubhoquei360/partit.html?mode=base');await expect(page.locator('#navigationMode')).toHaveValue('');for(const [id,value] of [['season','s'],['competition','c'],['team','t'],['fixture',cat]])await page.locator('#'+id).selectOption(value);await expect(page.locator('#selectionStatus')).toContainText('Selecciona explícitament');await expect(page.locator('#openMatch')).toHaveAttribute('aria-disabled','true');await page.locator('#navigationMode').selectOption('advanced');await expect(page.locator('#openMatch')).toHaveAttribute('aria-disabled','false');await page.locator('#fixture').selectOption('');await expect(page.locator('#navigationMode')).toHaveValue('');await expect(page.locator('#openMatch')).toHaveAttribute('aria-disabled','true');await page.locator('#team').selectOption('');await expect(page.locator('#fixture')).toHaveValue('');expect(await page.evaluate(()=>window.modeFixture)).toEqual({commands:0,inserts:0,imports:0});});
test('played fixture consultation preserves its identity and offers an explicit video analysis link',async({page})=>{await setup(page,{context:true,reportStatus:'verified',kickoff:'2026-10-24T18:30:00Z',scores:[1,1]});await choose(page);await expect(page.locator('#openMatch')).toHaveAttribute('href','./avancat.html?match='+op+'&analysis=video&view=stats');await page.goto('/clubhoquei360/partit-consulta.html?catalogue='+cat+'&mode=advanced');await expect(page.locator('#openExisting')).toHaveAttribute('href','./avancat.html?match='+op+'&analysis=video&view=stats');expect(await page.evaluate(()=>window.modeFixture)).toEqual({commands:0,inserts:0,imports:0});});
test('preview rejects a missing or manipulated mode without activation',async({page})=>{await setup(page,{activate:true});for(const suffix of ['', '&mode=administrator']){await page.goto('/clubhoquei360/partit-consulta.html?catalogue='+cat+suffix);if(suffix)await expect(page.locator('#previewStatus')).toContainText('Mode de partit desconegut');else{await expect(page.locator('#preparationModes')).toBeVisible();await expect(page.locator('#preparationModes a')).toHaveCount(2);}await expect(page.locator('#activateMatch')).toBeHidden();expect(await page.evaluate(()=>window.modeFixture.commands)).toBe(0);}});
