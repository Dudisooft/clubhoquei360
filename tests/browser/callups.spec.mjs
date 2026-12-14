import {test,expect} from '@playwright/test';

const fixture={
 fixture_id:'20000000-0000-4000-8000-000000000001',team_id:'10000000-0000-4000-8000-000000000001',
 side:'home',club_name:'Igualada Hoquei Club',team_name:'IHC fictici',home_team:'IHC fictici',away_team:'Rival fictici',
 starts_at:'2030-01-14T10:30:00Z',kind:'match',can_edit:true
};
const candidates=[
 {id:'p1',full_name:'Portera fictícia',dorsal:'1',position:'goalkeeper',reinforcement:false,catalogue_player_id:'player-p1'},
 {id:'p2',full_name:'Reforç fictici',dorsal:'7',position:'field',reinforcement:true,origin_team_id:'other',origin_team:'Equip d’origen fictici'}
];
test('mobile coordinator selects, reviews, acknowledges an overlap and republishes with visible history',async({page})=>{
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.setViewportSize({width:390,height:844});
 await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:'',contentType:'text/javascript'}));
 await page.route('https://sidgad.cloud/**',r=>r.fulfill({status:404,body:''}));
 await page.route('**/app-client.js',r=>r.fulfill({contentType:'text/javascript',body:`
 const fixture=${JSON.stringify(fixture)},candidates=${JSON.stringify(candidates)};
 const club={id:'club-fixture',name:'Igualada Hoquei Club'};
 fixture.club_id=club.id;
 let callup=null,history=[];
 export const db={

  auth:{getUser:async()=>({data:{user:{id:'fictici',email:'coordinador@example.test'}}})},
  from(table){return {select(){return this;},order:async()=>({data:table==='clubs'?[club]:table==='teams'?[{id:fixture.team_id,club_id:club.id,name:fixture.team_name}]:[]})};},
  async rpc(name,args){
   if(name==='workspace_roles')return {data:['section_coordinator']};
   if(name==='callup_dorsal_workspace')return {data:{editable:true,players:{p1:{dorsal:'1'},p2:{dorsal:'7'}}}};
   if(name==='set_callup_dorsal')return {data:{dorsal:args.p_dorsal,match:args.p_dorsal,match_revision:1}};
   if(name==='read_callup_team_roster'||name==='match_calendar_notices')return {data:[]};
 if(name==='read_callup_workflow'||name==='read_callup_week_workflow')return {error:{code:'PGRST202'}};
   if(name==='club_setup_access')return {data:{teams:[]}};
   if(name==='read_club_callup_detail')return {error:{code:'PGRST202'}};
   if(name==='read_club_callups'){
    return {data:args.p_fixture?{fixture,callup,history,candidates,overlaps:['p2'],can_edit:true,can_publish:true}:[fixture]};
   }
   callup={revision:(callup?.revision||0)+1,published:args.p_publish||name==='publish_callup_dorsal_snapshot',players:candidates.filter(p=>args.p_players.includes(p.id))};
   if(callup.published)history=[{...callup,published_at:new Date().toISOString()},...history];
   return {data:{revision:callup.revision}};
  }
 };`}));
 await page.goto('/clubhoquei360/dashboard.html?vista=convocatories');
 await expect(page.locator('#teamPicker')).toBeVisible();
 await expect(page.locator('#fixtures')).toContainText('Preparar convocatòria');
 await expect(page.locator('#toggleNavigation')).toHaveAttribute('aria-expanded','false');
 await page.locator('#toggleNavigation').click();
 await expect(page.locator('#toggleNavigation')).toHaveAttribute('aria-expanded','true');
 await page.locator('#navLinks a:visible').first().press('Escape');
 await expect(page.locator('#toggleNavigation')).toHaveAttribute('aria-expanded','false');
 await expect(page.locator('#toggleNavigation')).toBeFocused();
 await page.getByRole('link',{name:'Preparar convocatòria'}).click();
 await expect(page.locator('#editor')).toBeVisible();
 const playerLine=page.locator('.roster-option').filter({hasText:'Portera fictícia'}).first();
 await expect(playerLine.getByRole('link',{name:'Portera fictícia'}).locator('.profile-shirt')).toHaveText('1');
 await expect(playerLine).not.toContainText('#1');
 const search=page.getByRole('searchbox',{name:'Cerca a la plantilla i els reforços'});
 await page.getByText('Edita els dorsals',{exact:true}).click();
 await page.locator('#dorsalValue').fill('12');
 await page.getByRole('button',{name:'Desa el dorsal'}).click();
 await expect(page.locator('#dorsalStatus')).toHaveText('Dorsal desat.');
 await expect(playerLine.locator('.profile-shirt')).toHaveText('12');
 await search.fill('#7');
 await expect(page.getByRole('checkbox',{name:/Reforç fictici/})).toBeVisible();
 await expect(playerLine).toBeHidden();
 await search.fill('reforc');
 await expect(page.getByRole('checkbox',{name:/Reforç fictici/})).toBeVisible();
 await expect(page.locator('.roster-option').filter({hasText:'Portera fictícia'})).toBeHidden();
 await search.fill('');
 await page.locator('#toggleGuide').click();
 await expect(page.locator('#guide')).toContainText('Pas 2');
 await page.locator('#selectAll').click();
 await expect(page.locator('#guide')).toContainText('aprovar i publicar');
 await expect(page.locator('#selectedCount')).toHaveText('2 seleccionats');
 await expect(page.locator('#selectedBreakdown')).toHaveText('1 propis · 1 reforços · 1 porters');
 await page.locator('#clearSelection').click();
 await expect(page.locator('#reviewPublication')).toBeDisabled();
 await page.getByRole('checkbox',{name:/Portera fictícia/}).check();
 await expect(page.locator('.roster-option').filter({hasText:'Portera fictícia'}).locator('[data-callup-choice]')).toHaveText('Convocat');
 await page.getByRole('button',{name:'Substitueix',exact:true}).click();
 await expect(page.getByRole('checkbox',{name:/Reforç fictici/})).toBeChecked();
 await expect(page.getByRole('checkbox',{name:/Portera fictícia/})).not.toBeChecked();
 await page.getByRole('button',{name:'Retira Reforç fictici'}).click();
 await expect(page.locator('#selectedCount')).toHaveText('0 seleccionats');
 await page.getByRole('checkbox',{name:/Portera fictícia/}).check();
 await page.locator('#saveDraft').click();
 await expect(page.locator('#workspaceStatus')).toHaveText('Esborrany desat.');
 await page.getByRole('checkbox',{name:/Reforç fictici/}).check();
 await expect(page.locator('#overlapWarning')).toContainText('Reforç fictici');
 await page.locator('#reviewPublication').click();
 await expect(page.locator('#publicationPlayers')).toContainText('Equip d’origen fictici');
 await expect(page.locator('#publicationConflicts')).toContainText('solapament');
 await page.getByRole('button',{name:'Revisa la selecció'}).click();
 await expect(page.locator('#publication')).toBeHidden();
 await expect(page.locator('#detail')).not.toContainText('Historial de publicacions');
 await page.locator('#reviewPublication').click();
 await page.getByRole('button',{name:'Publica la convocatòria'}).click();
 await expect(page.locator('#detail')).toContainText('Historial de publicacions');
 await page.getByRole('checkbox',{name:/Reforç fictici/}).uncheck();
 await page.locator('#reviewPublication').click();
 await page.getByRole('button',{name:'Publica la convocatòria'}).click();
 await expect(page.locator('#detail')).toContainText('Publicada · modificada');
 await page.getByText('Versió anterior',{exact:false}).click();
 await expect(page.locator('#detail details').last()).toContainText('Reforç fictici');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 expect(errors).toEqual([]);
});

test('setup shows the superadministrator next step and previews CSV before commit',async({page})=>{
 const calls=[];
 await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:'',contentType:'text/javascript'}));
 await page.route('**/app-client.js',r=>r.fulfill({contentType:'text/javascript',body:`
 export const db={
 from(table){const q={select(){return q;},eq(){return q;},order(){return q;},then(resolve,reject){return db.rpc('club_setup_access',{}).then(({data})=>{const teams=data?.teams||[];const clubs=data?.clubs||[...new Map(teams.filter(t=>t.club_id).map(t=>[t.club_id,{id:t.club_id,name:t.club_name}])).values()];return {data:table==='clubs'?clubs:table==='teams'?teams.map(t=>({...t,name:t.name||t.team_name})):[]};}).then(resolve,reject);}};return q;},
  auth:{getUser:async()=>({data:{user:{id:'fictici',email:'admin@example.test'}}})},
  async rpc(name,args){
   if(name==='workspace_roles')return {data:['platform_superadmin','general_coordinator','coach']};
   if(name==='read_callup_team_roster'||name==='match_calendar_notices')return {data:[]};
 if(name==='read_callup_workflow'||name==='read_callup_week_workflow')return {error:{code:'PGRST202'}};
   if(name==='read_club_callups')return {data:[]};
   if(name==='club_setup_access')return {data:{global_admin:true,teams:[]}};
   await fetch('/csv-test',{method:'POST',body:JSON.stringify(args)});
   return {data:[{name:'Portera fictícia',status:'new',position:'porteria'},
    {name:'Portera fictícia',status:'repeated',position:'porteria'}]};
  }
 };`}));
 await page.route('**/csv-test',r=>{
  calls.push(r.request().postDataJSON());
  return r.fulfill({body:''});
 });
 await page.goto('/clubhoquei360/dashboard.html');
 await expect(page.locator('#teamPicker')).toBeHidden();
 await expect(page.locator('#accessMessage')).toContainText('donar d’alta clubs');
 await page.locator('#accessSetup').click();
 await page.locator('#csvKind').selectOption('clubs');
 await page.locator('#csvFile').setInputFiles({
  name:'clubs.csv',mimeType:'text/csv',buffer:Buffer.from('nom\nClub fictici\nClub fictici')
 });
 await expect(page.locator('#csvCommit')).toBeDisabled();
 await page.getByRole('button',{name:'Previsualitza el CSV'}).click();
 await expect(page.locator('#csvPreview')).toContainText('Repetida al fitxer');
 expect(calls).toHaveLength(1);
 expect(calls[0]).not.toHaveProperty('p_preview');
 await page.locator('#csvCommit').click();
 await expect(page.locator('#csvStatus')).toHaveText('Files importades: 1.');
 expect(calls[1].p_preview).toHaveLength(2);
});

test('club administrator can submit a new assignment with a reason and a team from the selected club',async({page})=>{
 const grants=[];
 await page.route('https://cdn.jsdelivr.net/**',route=>route.fulfill({body:'',contentType:'text/javascript'}));
 await page.route('**/new-assignment-test',route=>{
  grants.push(route.request().postDataJSON());
  return route.fulfill({body:''});
 });
 await page.route('**/app-client.js',route=>route.fulfill({contentType:'text/javascript',body:`
 const club={id:'club-a',name:'Club fictici A'};
 const teams=[{id:'team-a',club_id:club.id,team_name:'Equip A',season_name:'2026/27',roster_import:true},
  {id:'team-b',club_id:'club-b',team_name:'Equip B',season_name:'2026/27'}];
 const account='10000000-0000-4000-8000-000000000001';
 const row={id:'delegate-grant',account,role:'delegate',status:'active',history:[]};
 export const db={
  auth:{getUser:async()=>({data:{user:{id:'fictici',email:'admin@example.test'}}})},
  from(){const q={select(){return q;},eq(){return q;},order(){return q;},
   then(resolve){return Promise.resolve({data:[]}).then(resolve);}};return q;},
  async rpc(name,args){
   if(name==='club_setup_access')return {data:{clubs:[club],teams}};
   if(name==='workspace_roles')return {data:['admin']};
   if(name==='read_club_setup_progress')return args.p_club===club.id
    ?{data:{venues:1,staff_assignments:2,access_assignments:3,catalogue_fixtures:4,verified_reports:0}}
    :{error:{code:'42501'}};
   if(name==='manage_access_assignments')return {data:[row]};
   if(name==='create_existing_club_access_assignment'){
    await fetch('/new-assignment-test',{method:'POST',body:JSON.stringify(args)});
    return {data:[row,{...row,id:'coach-grant',role:'coach',team:'Equip A'}]};
   }
   return {data:[]};
  }
 };`}));
 await page.goto('/clubhoquei360/dashboard.html');
 await page.locator('#setupNav').click();
 await expect(page.locator('#clubSetupEvidence')).toContainText('1 registre de pavelló verificat');
 await expect(page.locator('#clubSetupEvidence')).toContainText('0 actes federatives verificades');
 await page.locator('#loadAccessAssignments').click();
 const form=page.locator('#accessAssignmentCreate');
 await form.getByLabel('Compte').selectOption({label:'Compte 10000000'});
 await expect(form.getByLabel('Rol').locator('option[value=admin]')).toHaveCount(0);
 await form.getByLabel('Rol').selectOption('coach');
 await expect(form.getByLabel('Equip').locator('option[value=team-b]')).toHaveCount(0);
 await form.getByLabel('Equip').selectOption('team-a');
 await form.getByLabel('Motiu').fill('Cobertura fictícia');
 await form.getByRole('button',{name:'Crea l’assignació'}).click();
 await expect(page.locator('#accessAssignmentsStatus')).toHaveText('Assignacions: 2');
 expect(grants).toEqual([{p_club:'club-a',p_account:'10000000-0000-4000-8000-000000000001',
  p_role:'coach',p_team:'team-a',p_reason:'Cobertura fictícia',p_access_until:null}]);
});

test('an assigned team is selectable even with an empty fixture list',async({page})=>{
 await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:'',contentType:'text/javascript'}));
 await page.route('**/app-client.js',r=>r.fulfill({contentType:'text/javascript',body:`
 export const db={
 from(table){const q={select(){return q;},eq(){return q;},order(){return q;},then(resolve,reject){return db.rpc('club_setup_access',{}).then(({data})=>{const teams=data?.teams||[];const clubs=data?.clubs||[...new Map(teams.filter(t=>t.club_id).map(t=>[t.club_id,{id:t.club_id,name:t.club_name}])).values()];return {data:table==='clubs'?clubs:table==='teams'?teams.map(t=>({...t,name:t.name||t.team_name})):[]};}).then(resolve,reject);}};return q;},
  auth:{getUser:async()=>({data:{user:{id:'fictici',email:'coord@example.test'}}})},
  async rpc(name){
   if(name==='workspace_roles')return {data:['general_coordinator']};
   if(name==='read_callup_team_roster'||name==='match_calendar_notices')return {data:[]};
   if(name==='read_club_callups')return {data:[]};
   return {data:{teams:[{id:'equip',club_id:'club-fictici',team_name:'Equip sense calendari',club_name:'Club fictici',season_name:'2026/27',operational:true}]}};
  }
 };`}));
 await page.goto('/clubhoquei360/dashboard.html');
 await expect(page.locator('#teamPicker')).toHaveValue('equip');
 await expect(page.locator('#fixtures')).toContainText('encara no té partits');
 await expect(page.locator('#accessPanel')).toBeHidden();
});

test('platform administrator with club memberships can select a club and preview without changing the account',async({page})=>{
 const clubs=[{id:'club1',name:'Club fictici 1'},{id:'club2',name:'Club fictici 2'}];
 const teams=clubs.map((c,i)=>({id:'equip'+(i+1),club_id:c.id,club_name:c.name,team_name:'Equip '+(i+1),operational:true}));
 const match={...fixture,club_id:'club2',team_id:'equip2',team_name:'Equip 2',published:false,revision:1};
 const calls=[];
 await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:'',contentType:'text/javascript'}));
 await page.route('**/write-test',r=>{calls.push(r.request().postData());return r.fulfill({body:''});});
 await page.route('**/app-client.js',r=>r.fulfill({contentType:'text/javascript',body:`
 const fixture=${JSON.stringify(match)},candidates=${JSON.stringify(candidates)};
 export const db={
 from(table){const q={select(){return q;},eq(){return q;},order(){return q;},then(resolve,reject){return db.rpc('club_setup_access',{}).then(({data})=>{const teams=data?.teams||[];const clubs=data?.clubs||[...new Map(teams.filter(t=>t.club_id).map(t=>[t.club_id,{id:t.club_id,name:t.club_name}])).values()];return {data:table==='clubs'?clubs:table==='teams'?teams.map(t=>({...t,name:t.name||t.team_name})):[]};}).then(resolve,reject);}};return q;},
  auth:{getUser:async()=>({data:{user:{id:'global',email:'global@example.test'}}})},
  async rpc(name,args){
   if(name==='workspace_roles')return {data:['platform_superadmin','general_coordinator','coach']};
   if(name==='read_callup_team_roster'||name==='match_calendar_notices')return {data:[]};
 if(name==='read_callup_workflow'||name==='read_callup_week_workflow')return {error:{code:'PGRST202'}};
   if(name==='club_setup_access')return {data:{global_admin:true,clubs:${JSON.stringify(clubs)},teams:${JSON.stringify(teams)}}};
   if(name==='read_club_callup_detail')return {error:{code:'PGRST202'}};
   if(name==='read_club_callups')return {data:args.p_fixture?{
    fixture,can_edit:true,can_publish:true,candidates,callup:{revision:1,players:candidates,published:false},history:[],overlaps:[]
   }:[fixture]};
   await fetch('/write-test',{method:'POST',body:JSON.stringify(args)});
   return {data:{revision:2}};
  }
 };`}));
 await page.goto('/clubhoquei360/dashboard.html');
 await page.locator('#clubPicker').selectOption('club2');
 await expect(page.locator('#teamPicker')).toHaveValue('equip2');
 await page.locator('#previewRole').selectOption('coach');
 await page.getByRole('link',{name:'Consultar convocatòria'}).click();
 await expect(page.locator('#previewRole')).toHaveValue('coach');
 await expect(page.locator('#editor')).toHaveCount(0);
 await expect(page.locator('#detail')).not.toContainText('Esborrany');
 await page.locator('#previewRole').selectOption('general_coordinator');
 await expect(page.locator('#editor')).toHaveCount(0);
 await page.locator('#previewRole').selectOption('');
 await expect(page.locator('#saveDraft')).toBeEnabled();
 expect(calls).toEqual([]);
});

test('weekly view groups all visible club teams and keeps the date on return',async({page})=>{
 const week='2030-01-14';
 const club={id:'club',name:'Club fictici'};
 const clubs=[club,{id:'other',name:'Un altre club fictici'}];
 const teams=[
  {id:'equip-a',club_id:club.id,club_name:club.name,team_name:'Equip A',operational:true},
  {id:'equip-b',club_id:club.id,club_name:club.name,team_name:'Equip B',operational:true},
  {id:'equip-c',club_id:'other',club_name:'Un altre club fictici',team_name:'Equip C',operational:true}
 ];
 const matches=teams.map((t,i)=>({...fixture,fixture_id:'match-'+i,club_id:t.club_id,team_id:t.id,team_name:t.team_name,
  starts_at:'2030-01-'+(15+i)+'T09:30:00Z'}));
 matches[0].published=true;
 matches[0].published_players=candidates;
 matches[0].published_staff={coaches:['Tècnica fictícia']};
 await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:'',contentType:'text/javascript'}));
 await page.route('**/app-client.js',r=>r.fulfill({contentType:'text/javascript',body:`
 const matches=${JSON.stringify(matches)},candidates=${JSON.stringify(candidates)};
 export const db={
 from(table){const q={select(){return q;},eq(){return q;},order(){return q;},then(resolve,reject){return db.rpc('club_setup_access',{}).then(({data})=>{const teams=data?.teams||[];const clubs=data?.clubs||[...new Map(teams.filter(t=>t.club_id).map(t=>[t.club_id,{id:t.club_id,name:t.club_name}])).values()];return {data:table==='clubs'?clubs:table==='teams'?teams.map(t=>({...t,name:t.name||t.team_name})):[]};}).then(resolve,reject);}};return q;},
  auth:{getUser:async()=>({data:{user:{id:'global',email:'global@example.test'}}})},
  async rpc(name,args){
   if(name==='workspace_roles')return {data:['platform_superadmin','general_coordinator','coach']};
   if(name==='read_callup_team_roster'||name==='match_calendar_notices')return {data:[]};
 if(name==='read_callup_workflow'||name==='read_callup_week_workflow')return {error:{code:'PGRST202'}};
   if(name==='club_setup_access')return {data:{global_admin:true,clubs:${JSON.stringify(clubs)},teams:${JSON.stringify(teams)}}};
   if(name==='read_club_callup_week')return {data:args.p_monday==='${week}'?matches.filter(f=>f.club_id===args.p_club):[]};
   if(name==='read_callup_week_draft_export'){
    if(new URLSearchParams(location.search).has('draftDenied'))return {error:{code:'42501'}};
    return {data:args.p_club===matches[1].club_id?[{...matches[1],published:false,draft_players:[{full_name:'Fictici XLSX',dorsal:8}]}]:[]};
   }
   if(name==='read_calendar_reliability')return {data:{supported:true,effective:{starts_at:matches[0].starts_at,venue:'Pavelló fictici acreditat'}}};
   if(name==='review_callup_reinforcements'){
    if(args.p_decision||args.p_team==='team-c')throw Error('Petició de resum fora d’àmbit');
    return {data:args.p_fixture==='match-0'?[{decision:null,conflict:true},{decision:'supported',conflict:false}]:[]};
   }
   if(name==='read_club_callup_detail')return {data:{fixture:matches[0],can_edit:true,can_publish:true,candidates,staff_supported:true,
    callup:{revision:1,published:true,players:candidates,staff:matches[0].published_staff},history:[],overlaps:[]}};
   return {data:matches};
  }
 };`}));
 await page.goto('/clubhoquei360/dashboard.html?vista=convocatories&setmana='+week);
 await expect(page.locator('#fixtures')).toContainText('Equip A');
 await expect(page.locator('#fixtures')).toContainText('Equip B');
 await expect(page.locator('#fixtures')).not.toContainText('Equip C');
 await expect(page.locator('#weeklyReinforcements')).toContainText('Peticions: 2 · Pendents: 1 · Conflictes: 1');
 await expect(page.locator('#weeklyReinforcements')).not.toContainText('Equip C');
 await page.setViewportSize({width:390,height:844});
 const downloadEvent=page.waitForEvent('download');
 await page.locator('#downloadCallupWeek').click();
 const download=await downloadEvent;
 const chunks=[];
 for await(const chunk of await download.createReadStream())chunks.push(chunk);
 expect(Buffer.concat(chunks).toString('utf8')).toContain('Pavelló fictici acreditat');
 expect(download.suggestedFilename()).not.toContain('ESBORRANY');
 const draftEvent=page.waitForEvent('download');
 await page.locator('#downloadCallupWeekDraft').click();
 const draft=await draftEvent;
 expect(draft.suggestedFilename()).toBe('convocatories-ESBORRANY-'+week+'.xlsx');
 const draftChunks=[];
 for await(const chunk of await draft.createReadStream())draftChunks.push(chunk);
 expect(Buffer.concat(draftChunks).toString('utf8')).toContain('ESBORRANY');
 await page.goto('/clubhoquei360/dashboard.html?vista=convocatories&draftDenied=1&setmana='+week);
 await expect(page.locator('#downloadCallupWeek')).toBeEnabled();
 await expect(page.locator('#downloadCallupWeekDraft')).toBeHidden();
 await page.getByText('Convocats (2)',{exact:true}).click();
 await expect(page.getByText('Tècnica fictícia',{exact:false})).toBeVisible();
 await page.getByRole('link',{name:'Preparar convocatòria'}).first().click();
 await expect(page.getByLabel('Entrenadors assignats')).toHaveValue('Tècnica fictícia');
 await page.getByRole('link',{name:'Torna a les convocatòries'}).click();
 await expect(page.locator('#weeklyView')).toHaveAttribute('aria-pressed','true');
 await page.locator('#nextWeek').click();
 await expect(page.locator('#fixtures')).toContainText('Cap partit disponible');
 await expect(page.locator('#weeklyReinforcements')).toBeHidden();
});
