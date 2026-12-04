import {test,expect} from '@playwright/test';

for(const globalAdmin of [false,true])test('history club selector follows the global grant: '+globalAdmin,async({page})=>{
 const queried=[];
 await page.exposeFunction('recordHistoryScope',club=>queried.push(club));
 await page.route('https://cdn.jsdelivr.net/**',route=>route.fulfill({contentType:'text/javascript',body:`(()=>{
  const clubs=[{id:'club-a',name:'Club fictici A'},{id:'club-b',name:'Club fictici B'}];
  const teams=clubs.map(c=>({id:'team-'+c.id,club_id:c.id,name:'Equip de '+c.name,season_id:'season-'+c.id,category:'Sènior'}));
  const seasons=clubs.map(c=>({id:'season-'+c.id,club_id:c.id,label:'2026/27'}));
  const entries=teams.map(t=>({id:'entry-'+t.club_id,club_team_id:t.id}));
  const roster=entries.flatMap(e=>[
   {id:'player-'+e.id,entry_id:e.id,player_id:'player-'+e.id,role:'player',display_name:'Portera fictícia',raw_data:{position:'goalkeeper'}},
   {id:'staff-'+e.id,entry_id:e.id,staff_person_id:'staff-'+e.id,role:'staff',display_name:'Tècnic fictici'}
  ]);
  window.supabase={createClient:()=>({
   auth:{getUser:async()=>({data:{user:{id:'fictici'}}})},
   rpc:async()=>({data:${globalAdmin}}),
   from(table){
    const filters={};
    const q={select(){return q;},eq(key,value){filters[key]=value;return q;},in(key,values){filters[key]=values;return q;},order(){return q;},range(){return q;},
     then(resolve,reject){
      return Promise.resolve().then(async()=>{
       if(table==='teams'&&filters.club_id)await recordHistoryScope(filters.club_id);
       const rows={clubs,teams,seasons,federation_team_entries:entries,federation_team_roster:roster}[table]||[];
       return {data:rows.filter(row=>Object.entries(filters).every(([key,value])=>Array.isArray(value)?value.includes(row[key]):row[key]===value))};
      }).then(resolve,reject);
     }};
    return q;
   }
  })};
 })();`}));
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
 await page.locator('.sc-team-view').getByRole('button',{name:'Portera fictícia'}).click();
 await expect(page.locator('.sc-player-view')).toContainText('Porteria');
 await page.locator('.sc-player-view').getByRole('button',{name:/Equip de Club fictici/}).first().click();
 await page.getByRole('link',{name:'Tècnic fictici'}).click();
 await expect(page.locator('.sc-staff-view')).toContainText('Vigència no acreditada');
});
