import {test,expect} from '@playwright/test';

for(const globalAdmin of [false,true])test('history club selector follows the global grant: '+globalAdmin,async({page})=>{
 const queried=[];
 await page.exposeFunction('recordHistoryScope',club=>queried.push(club));
 await page.route('https://cdn.jsdelivr.net/**',route=>route.fulfill({contentType:'text/javascript',body:`
  const clubs=[{id:'club-a',name:'Club fictici A'},{id:'club-b',name:'Club fictici B'}];
  const teams=clubs.map(c=>({id:'team-'+c.id,club_id:c.id,name:'Equip de '+c.name,season_id:'season-'+c.id,category:'Sènior'}));
  const seasons=clubs.map(c=>({id:'season-'+c.id,club_id:c.id,label:'2026/27'}));
  window.supabase={createClient:()=>({
   auth:{getUser:async()=>({data:{user:{id:'fictici'}}})},
   rpc:async()=>({data:${globalAdmin}}),
   from(table){
    const filters={};
    const q={select(){return q;},eq(key,value){filters[key]=value;return q;},in(){return q;},order(){return q;},range(){return q;},
     then(resolve,reject){
      return Promise.resolve().then(async()=>{
       if(table==='teams'&&filters.club_id)await recordHistoryScope(filters.club_id);
       const rows={clubs,teams,seasons}[table]||[];
       return {data:rows.filter(row=>Object.entries(filters).every(([key,value])=>row[key]===value))};
      }).then(resolve,reject);
     }};
    return q;
   }
  })};`}));
 await page.goto('/clubhoquei360/historial.html?club=club-b');
 await expect.poll(()=>queried[0]).toBe(globalAdmin?'club-b':'club-a');
 if(globalAdmin){
  await expect(page.locator('#historyClubControl')).toBeVisible();
  await page.locator('#clubPicker').selectOption('club-a');
  await expect.poll(()=>queried.includes('club-a')).toBe(true);
 }else{
  await expect(page.locator('#historyClubControl')).toBeHidden();
  await expect(page.locator('#clubPicker option')).toHaveCount(0);
  expect(new Set(queried)).toEqual(new Set(['club-a']));
 }
 const active=globalAdmin?'club-b':'club-a';
 await page.goto('/clubhoquei360/historial.html?club='+active+'&team=team-'+active);
 await expect(page.locator('.sc-team-view')).toContainText('Equip de Club fictici '+(globalAdmin?'B':'A'));
 await expect(page.locator('.sc-team-view')).toContainText('Sènior');
});
