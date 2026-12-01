import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';

test('WhatsApp uses the host automatically and reads a shared venue in a fresh browser context',async({browser})=>{
 const html=readFileSync('partit-consulta.html','utf8');
 const partial=html.slice(html.indexOf('<button type="button" id="matchWhatsApp"'),html.indexOf('</dialog>')+9);
 const fixture={id:'fixture-test',home_team:'Amfitrió fictici',away_team:'Equip fictici',venue:'Pavelló fictici',
  federation_start_at:'2026-12-04T19:00:00Z',raw_data:{address:'Adreça fictícia'}};
 let options=[];
 async function open(width){
  const context=await browser.newContext({viewport:{width,height:850}});
  const page=await context.newPage();
  await page.route('**/venue-test.html',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:partial+`
   <script type="module">
   import {mountMatchWhatsApp} from './match-whatsapp.js';
   mountMatchWhatsApp({fixture:${JSON.stringify(fixture)},competition:'Competició fictícia',
    teams:[{id:'equip',club_id:'club',name:'Equip fictici'}],userId:'usuari',db:{rpc:async(name,args)=>{
     const response=await fetch('venue-rpc',{method:'POST',body:JSON.stringify({name,args})});
     return response.json();
    }}});
   window.open=url=>{window.lastOpened=url;};
   </script>`}));
  await page.route('**/venue-rpc',async route=>{
   const {name,args}=route.request().postDataJSON();
   if(name==='save_match_venue')options=[{id:'shared',name:args.p_name,address:args.p_address,
    maps_url:args.p_maps_url,status:args.p_status,selected:args.p_assign}];
   await route.fulfill({json:{data:{host_name:'Club amfitrió oficial fictici',options}}});
  });
  await page.goto('http://127.0.0.1:4173/clubhoquei360/venue-test.html');
  await page.locator('#matchWhatsApp').click();
  await page.getByText('Dades del partit i ubicació',{exact:true}).click();
  await expect(page.locator('[data-save-maps]')).toBeEnabled();
  return {context,page};
 }
 const first=await open(390);
 try{
  await first.page.locator('[data-search-maps]').click();
  const url=await first.page.evaluate(()=>window.lastOpened);
  expect(new URL(url).searchParams.get('query')).toContain('Club amfitrió oficial fictici');
  await first.page.locator('[name=maps]').fill('https://www.google.com/maps/search/?api=1&query=FICTICI');
  await first.page.locator('[name=mapsVerified]').check();
  await first.page.locator('[data-save-maps]').click();
  await expect(first.page.locator('[role=status]:not([data-calendar-safety])')).toContainText('desada al catàleg compartit');
  await first.page.locator('[data-close]').click();
  // A second independent browser updates the same fictional shared backend.
  const second=await open(1440);
  try{
   await second.page.locator('[name=maps]').fill('https://www.google.com/maps/search/?api=1&query=FICTICI-SEGON');
   await second.page.locator('[name=mapsVerified]').check();
   await second.page.locator('[data-save-maps]').click();
   await expect(second.page.locator('[role=status]:not([data-calendar-safety])')).toContainText('desada al catàleg compartit');
  }finally{await second.context.close();}
  await first.page.locator('#matchWhatsApp').click();
  await expect(first.page.locator('[name=maps]')).toHaveValue(options[0].maps_url);
  expect(options[0].maps_url).toContain('FICTICI-SEGON');
 }finally{await first.context.close();}
 for(const width of [820,1440]){
  const next=await open(width);
  try{
   await expect(next.page.locator('[name=maps]')).toHaveValue(options[0].maps_url);
   await expect(next.page.locator('[name=message]')).toHaveValue(/query=FICTICI/);
  }finally{await next.context.close();}
 }
});
