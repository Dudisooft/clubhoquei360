import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
// Explicit RPC/clipboard doubles. Not production Auth, not writes to real fixtures.
for(const width of [390,820,1440])test('P0 blocks a disputed schedule, reloads validated data and rejects later changes at '+width,async({browser})=>{
 const html=readFileSync('partit-consulta.html','utf8');
 const fragment=html.slice(html.indexOf('<button type="button" id="matchWhatsApp"'),html.indexOf('</dialog>')+9);
 let kickoff='2026-12-19T12:45:00Z',state='discrepancy';
 const maps='https://www.google.com/maps/search/?api=1&query=FICTICI';
 const context=await browser.newContext({viewport:{width,height:950}});
 const page=await context.newPage();
 await page.route('**/p0-fixture.html',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:fragment+`
 <script type="module">
 import {mountMatchWhatsApp} from './match-whatsapp.js';
 window.copied=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copied.push(text)}});
 window.open=url=>{window.opened=url;};
 mountMatchWhatsApp({fixture:{id:'match-fictici',home_team:'Local FICTICI',away_team:'IHC FICTICI',
 venue:'Pavelló FICTICI',federation_start_at:${JSON.stringify(kickoff)},raw_data:{}},competition:'FICTICIA',
 teams:[{id:'team-fictici',club_id:'club-fictici',name:'Infantil FICTICI'}],userId:'fictici',
 db:{rpc:async(name,args)=>(await fetch('p0-rpc',{method:'POST',body:JSON.stringify({name,args})})).json()}});
 </script>`}));
 await page.route('**/p0-rpc',route=>{
  const {name}=route.request().postDataJSON();
  if(name==='read_calendar_reliability')return route.fulfill({json:{data:{supported:true,status:state,effective:{starts_at:kickoff,venue:'Pavelló FICTICI',maps_url:maps}}}});
  if(name==='read_match_venues')return route.fulfill({json:{data:{host_name:'Local FICTICI',options:[{id:'venue-fictici',name:'Pavelló FICTICI',maps_url:maps,status:'verified',selected:true}]}}});
  return route.fulfill({json:{error:{code:'42501'}}});
 });
 try{
  await page.goto('/clubhoquei360/p0-fixture.html');await page.locator('#matchWhatsApp').click();
  await expect(page.locator('[data-calendar-safety]')).toContainText('Discrepància');
  await expect(page.locator('[data-copy]')).toBeDisabled();await expect(page.locator('[name=message]')).toBeEditable();
  kickoff='2026-12-04T19:30:00Z';state='coordination_confirmed';
  await page.reload();await page.locator('#matchWhatsApp').click();
  await expect(page.locator('[data-copy]')).toBeEnabled();
  await expect(page.locator('[name=message]')).toHaveValue(/04\/12/);
  await page.locator('[data-copy]').click();
  await expect.poll(()=>page.evaluate(()=>window.copied.length)).toBe(1);
  const old=await page.locator('[name=message]').inputValue();
  await page.locator('[name=message]').fill(old.replace('04/12','19/12'));
  await page.locator('[data-copy]').click();
  expect(await page.evaluate(()=>window.copied.length)).toBe(1);
  await expect(page.locator('[data-copy]')).toBeDisabled();
  await page.reload();await page.locator('#matchWhatsApp').click();await expect(page.locator('[data-copy]')).toBeEnabled();
  state='changed_after_confirmation';
  await page.locator('[data-whatsapp]').click();
  await expect(page.locator('[data-calendar-safety]')).toContainText('Canvi posterior');
  expect(await page.evaluate(()=>window.opened)).toBeUndefined();
 }finally{await context.close();}
});
