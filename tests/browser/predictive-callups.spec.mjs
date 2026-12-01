import {test,expect} from '@playwright/test';

async function setup(page,{fallback=false}={}){
 await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:'',contentType:'text/javascript'}));
 await page.route('https://sidgad.cloud/**',r=>r.fulfill({status:404,body:''}));
 await page.addInitScript(({fallback})=>{
  window.open=(url)=>{window.fixtureOpened=url;return null;};
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{if(fallback)throw Error('denied');window.fixtureCopied=text;}}});
 },{fallback});
 await page.route('**/app-client.js',r=>r.fulfill({contentType:'text/javascript',body:`
 const role=new URLSearchParams(location.search).get('fixtureRole');
 const delegate=role==='delegate',coach=role==='coach',section=role==='section';
 const canEdit=!delegate&&!coach;
 const fixture={fixture_id:'match',team_id:'team',club_id:'club',team_name:'FEM15',club_name:'Club FICTICI',home_team:'Club FICTICI',away_team:'Rival FICTICI',starts_at:'2030-01-15T09:00:00Z',can_edit:canEdit,can_request_reinforcement:coach};
 const player={id:'internal',full_name:'Nom privat FICTICI',position:'goalkeeper',dorsal:'1'};
 const scope={entry_id:'entry',season_id:'season',competition_id:'comp',match_id:'match',cutoff:fixture.starts_at};
 function state(){return JSON.parse(sessionStorage.getItem('workflow-fixture')||JSON.stringify({revision:1,read:null,prefRevision:1,preferences:{kit:'Fictícia',street:'Polo fictici',margin_minutes:60},adopted:false}));}
 function store(s){sessionStorage.setItem('workflow-fixture',JSON.stringify(s));}
 export const db={from(table){const query={select(){return this;},order(){return this;},eq(){return this;},then(resolve){return Promise.resolve({data:table==='clubs'?[{id:'club',name:'Club FICTICI'}]:table==='teams'?[{id:'team',club_id:'club',season_id:'season',name:'FEM15',category:'FEM15'}]:[]}).then(resolve);}};return query;},auth:{getUser:async()=>({data:{user:{id:'fixture-user',email:'fixture@example.test'}}})},async rpc(name,args){
  const s=state();
  if(name==='read_calendar_reliability')return {data:{supported:true,status:'coordination_confirmed',review_required:false,effective:{starts_at:fixture.starts_at,venue:'Pavelló fictici',maps_url:'https://maps.app.goo.gl/fixture'}}};
  if(name==='workspace_roles')return {data:[delegate?'delegate':coach?'coach':section?'section_coordinator':'general_coordinator']};
  if(name==='club_setup_access')return {data:{teams:[{id:'team',team_name:'FEM15',club_id:'club',club_name:'Club FICTICI',operational:true,roster_import:canEdit,can_read_roster:coach}]}};
  if(name==='read_club_callups')return {data:[fixture]};
  if(name==='read_callup_team_roster')return {data:[player]};
  if(name==='read_callup_workflow')return {data:{workflow_supported:true,fixture,can_edit:canEdit,can_publish:canEdit&&!section,candidates:coach||section||s.adopted?[player]:[],
   callup:coach||section?null:{fixture_id:'match',team_id:'team',published:true,revision:s.revision,players:[player]},history:[],overlaps:[],can_acknowledge:delegate,
   can_request_reinforcement:coach,reinforcement_options:coach?[{id:'eligible',full_name:'Reforç fictici',origin_team:'Un altre equip'}]:[],
   reinforcement_requests:s.request?[s.request]:[],
   receipts:s.read===s.revision?[{reader_id:'delegate-fixture',read_at:'2030-01-01T10:00:00Z'}]:[],preferences:s.preferences,preferences_revision:s.prefRevision,
   message_fields:{round:'8',competition_name:'FEM. OR',venue:'Pavelló fictici',maps_url:'https://maps.app.goo.gl/fixture',maps_verified:true},
   evidence:{scope,appearances:[{...scope,match_id:'past',at:'2030-01-01T10:00Z',player_id:'catalogue-person',full_name:'Nom privat FICTICI',verified:true}]}}};
  if(name==='request_callup_reinforcement'){
   s.request={full_name:'Reforç fictici',origin_team:'Un altre equip',reason:args.p_reason};store(s);return {data:null};
  }
  if(name==='save_club_callup'&&section&&!args.p_publish){return {data:{revision:1}};}
  if(name==='acknowledge_callup'){s.read=args.p_revision;store(s);return {data:{}};}
  if(name==='save_callup_preferences'){s.preferences=args.p_preferences;s.prefRevision++;store(s);return {data:{}};}
  if(name==='accept_callup_proposal'){s.adopted=true;store(s);return {data:'internal'};}
  return {error:{code:'PGRST202'}};
 }};` }));
}
const url='/clubhoquei360/dashboard.html?vista=convocatories&partit=match&equip=team';
for(const width of [390,820,1280])test('delegate reads a revision, shares exact non-nominal text and reloads at '+width,async({page})=>{
 await page.setViewportSize({width,height:950});await setup(page);
 await page.goto(url+'&fixtureRole=delegate');
 await expect(page.locator('#editor')).toHaveCount(0);
 await page.getByRole('button',{name:'He llegit la convocatòria',exact:true}).click();
 await expect(page.locator('#callupWorkflow')).toContainText('Llegida pel delegat');
 await page.reload();await expect(page.locator('#callupWorkflow')).toContainText('Llegida pel delegat');
 await page.screenshot({path:'work/delegate-callup-'+width+'.png',fullPage:true});
 const area=page.locator('[data-message]');
 await expect(area).toHaveValue(/‼️ CONVOCATÒRIA FEM15/);
 expect(await area.inputValue()).not.toContain('Nom privat FICTICI');
 expect(await area.inputValue()).toContain('⏰ *Convocats: 09:00h');
 expect(await area.inputValue()).toContain('📍Pista: Pavelló fictici https://maps.app.goo.gl/fixture');
 await area.fill((await area.inputValue()).replace('Polo fictici','Polo revisat'));
 await page.getByRole('button',{name:'Copia el text',exact:true}).click();
 expect(await page.evaluate(()=>window.fixtureCopied)).toContain('Polo revisat');
 expect(await page.evaluate(()=>window.fixtureOpened)).toBeUndefined();
 await page.evaluate(()=>{const s=JSON.parse(sessionStorage.getItem('workflow-fixture'));s.revision++;sessionStorage.setItem('workflow-fixture',JSON.stringify(s));});
 await page.reload();await expect(page.locator('#callupWorkflow')).toContainText('Pendent de lectura');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
test('coordinator adopts a separate suggestion and persists only this team preferences',async({page})=>{
 await setup(page);page.on('dialog',d=>d.accept());await page.goto(url);
 await expect(page.locator('#editor')).toContainText('Encara no hi ha jugadors disponibles per convocar');
 await page.getByLabel('Posició pendent de verificar').selectOption('field');
 await page.getByRole('button',{name:'Valida i incorpora a la plantilla interna',exact:true}).click();
 await expect(page.locator('#editor')).toContainText('Nom privat FICTICI');
 await page.getByText('Revisa les dades i l’equipació',{exact:true}).click();
 await page.getByLabel('Marge habitual abans del partit (minuts)').fill('45');
 await page.getByLabel('Roba de carrer',{exact:true}).fill('Xandall revisat');
 await page.getByRole('button',{name:'Desa les preferències d’aquest equip',exact:true}).click();
 await page.reload();await page.getByText('Revisa les dades i l’equipació',{exact:true}).click();await expect(page.getByLabel('Marge habitual abans del partit (minuts)')).toHaveValue('45');
 await expect(page.getByLabel('Roba de carrer',{exact:true})).toHaveValue('Xandall revisat');
});
test('clipboard denial provides selected manual text without opening WhatsApp',async({page})=>{
 await setup(page,{fallback:true});await page.goto(url+'&fixtureRole=delegate');
 await page.getByRole('button',{name:'Copia el text',exact:true}).click();
 await expect(page.locator('[data-copy-status]')).toContainText('Copia manualment');
 await expect(page.locator('[data-whatsapp]')).toHaveCount(0);
 expect(await page.evaluate(()=>window.fixtureOpened)).toBeUndefined();
});

test('coach consults the roster and requests an eligible player with a reason',async({page})=>{
 await setup(page);
 await page.goto('/clubhoquei360/dashboard.html?vista=convocatories&equip=team&fixtureRole=coach');
 await page.getByText('Plantilla de l’equip',{exact:true}).click();
 await expect(page.locator('#teamRosterContent')).toContainText('Nom privat FICTICI');
 await page.goto(url+'&fixtureRole=coach');
 await expect(page.locator('#editor')).toHaveCount(0);
 await expect(page.locator('#detail')).toContainText('Nom privat FICTICI');
 await page.getByLabel('Reforç elegible').selectOption('eligible');
 await page.getByLabel('Motiu esportiu').fill('Cal cobrir una baixa.');
 await page.getByRole('button',{name:'Demana el reforç'}).click();
 await expect(page.locator('#callupWorkflow li')).toContainText('Cal cobrir una baixa.');
 await expect(page.locator('[data-message]')).toHaveCount(0);
});

test('section coordinator saves a proposal with no publication button',async({page})=>{
 await setup(page);
 await page.goto(url+'&fixtureRole=section');
 await page.locator('#editor').getByRole('checkbox').check();
 await expect(page.locator('#reviewPublication')).toHaveCount(0);
 await page.getByRole('button',{name:'Desa la proposta'}).click();
 await expect(page.locator('#workspaceStatus')).toHaveText('Proposta desada.');
});
