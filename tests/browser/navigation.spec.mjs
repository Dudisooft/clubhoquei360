import {test,expect} from '@playwright/test';
const fixture={seasons:[{id:'s',label:'2026/27'},{id:'s2',label:'2025/26'}],federation_competitions:[{id:'c',season_id:'s',federation:'FECAPA',name:'Infantil',external_competition_id:'4786'}],teams:[{id:'t',name:'Equip FICTICI'},{id:'t2',name:'Altre FICTICI'}],federation_groups:[{id:'g',competition_id:'c'}],federation_team_entries:[{id:'e',competition_id:'c',external_team_id:'10',club_team_id:'t'},{id:'e2',competition_id:'c',external_team_id:'11',club_team_id:'t2'}],federation_match_teams:[],federation_match_sources:[],basic_match_contexts:[],pilot_matches:[{id:'f0'}],federation_matches:Array.from({length:26},(_,i)=>({id:'f'+i,group_id:'g',raw_data:{home_team_id:i===25?'11':'10',away_team_id:'20'},home_team:'Local FICTICI',away_team:'Rival FICTICI',federation_start_at:`2027-01-${String(i+1).padStart(2,'0')}T12:00:00Z`}))};
async function setup(page){await page.route('https://cdn.jsdelivr.net/**',r=>r.fulfill({body:''}));await page.route('**/app-client.js',r=>r.fulfill({contentType:'text/javascript',body:`const data=${JSON.stringify(fixture)};export const db={rpc:async(name,args)=>({data:{read:true,base:true,advanced:true,operational_read:args.p_catalogue==='f0',operational:args.p_catalogue==='f0'?'f0':null}}),auth:{getUser:async()=>({data:{user:{id:'FICTICI'}}})},from(t){let a=0,b=499;const q={select(){return q},order(){return q},range(x,y){a=x;b=y;return q},then(fn){return Promise.resolve({data:(data[t]||[]).slice(a,b+1)}).then(fn)}};return q}};`}));}
test('video and official portal links reflect the selected fixture',async({page})=>{
 fixture.federation_matches[0].external_match_id='152043';
 try{
  await setup(page);
  await page.goto('/clubhoquei360/partit.html');
  await page.locator('#season').selectOption('s');
  await page.locator('#competition').selectOption('c');
  await page.locator('#team').selectOption('t');
  await page.locator('#fixture').selectOption('f0');
  await expect(page.locator('#officialReport')).toHaveAttribute('href','https://www.hoqueipatins.fecapa.cat/?liga=4786&partido=152043');
  await page.locator('#navigationMode').selectOption('video');
  await expect(page.locator('#openMatch')).toHaveAttribute('href','./avancat.html?match=f0&view=stats&analysis=video');
  await page.locator('#fixture').selectOption('f1');
  await expect(page.locator('#officialReport')).toBeHidden();
  await expect(page.locator('#navigationMode option[value=video]')).toHaveJSProperty('disabled',true);
  await expect(page.locator('#openMatch')).toHaveAttribute('aria-disabled','true');
 }finally{
  delete fixture.federation_matches[0].external_match_id;
 }
});
test('Dashboard and both modes enter an empty shared selector without write/import requests',async({page})=>{await setup(page);let writes=0;page.on('request',r=>{if(r.method()!=='GET')writes++});await page.goto('/clubhoquei360/dashboard.html');await page.locator('nav a').filter({hasText:'Partit'}).click();await expect(page.locator('#season')).toHaveValue('');for(const mode of ['base','avancat']){await page.goto('/clubhoquei360/'+mode+'.html');await expect(page).toHaveURL(/partit.html/);await expect(page.locator('#fixture')).toHaveValue('');await expect(page.locator('#openMatch')).toHaveAttribute('aria-disabled','true');}expect(writes).toBe(0);});
test('four explicit levels, full season, operational distinction, incompatible selections and reload',async({page})=>{await setup(page);await page.goto('/clubhoquei360/partit.html');await page.locator('#season').selectOption('s');await page.locator('#competition').selectOption('c');await page.locator('#team').selectOption('t');await expect(page.locator('#fixture option')).toHaveCount(26);await expect(page.locator('#calendar .match-card')).toHaveCount(12);await page.locator('#fixture').selectOption('f0');await expect(page.locator('#navigationMode')).toHaveValue('');await expect(page.locator('#openMatch')).toHaveAttribute('aria-disabled','true');await expect(page.locator('#navigationMode option[value=advanced]')).toHaveJSProperty('disabled',false);await page.locator('#navigationMode').selectOption('advanced');await expect(page.locator('#openMatch')).toHaveAttribute('href','./avancat.html?match=f0');await page.locator('#fixture').selectOption('f1');await expect(page.locator('#navigationMode')).toHaveValue('');await expect(page.locator('#navigationMode option[value=advanced]')).toHaveJSProperty('disabled',false);await page.locator('#navigationMode').selectOption('advanced');await expect(page.locator('#openMatch')).toHaveAttribute('href','./partit-consulta.html?catalogue=f1&mode=advanced');await page.locator('#navigationMode').selectOption('base');await expect(page.locator('#openMatch')).toHaveAttribute('href','./partit-consulta.html?catalogue=f1&mode=base');await page.locator('#team').selectOption('t2');await expect(page.locator('#fixture')).toHaveValue('');await expect(page.locator('#fixture option')).toHaveCount(2);await page.locator('#season').selectOption('s2');await expect(page.locator('#team')).toHaveValue('');await expect(page.locator('#fixture')).toHaveValue('');await page.reload();await expect(page.locator('#season')).toHaveValue('');});
for(const [width,height] of [[390,844],[820,1180],[1440,1000]])test('responsive selector '+width,async({page})=>{await setup(page);await page.setViewportSize({width,height});await page.goto('/clubhoquei360/partit.html');await expect(page.locator('#season')).toBeEnabled();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);});
test('search by acta selects the linked team and fixture without opening it',async({page})=>{
 fixture.federation_matches[0].external_match_id='152043';
 try{
  await setup(page);
  await page.goto('/clubhoquei360/partit.html');
  await page.getByText('Cerca per número d’acta',{exact:true}).click();
  await page.locator('#reportCode').fill('152043');
  await page.locator('#findReport').click();
  await expect(page.locator('#team')).toHaveValue('t');
  await expect(page.locator('#fixture')).toHaveValue('f0');
  await expect(page.locator('#officialReport')).toHaveAttribute('href',/partido=152043$/);
  await expect(page).toHaveURL(/partit.html$/);
 }finally{delete fixture.federation_matches[0].external_match_id;}
});
