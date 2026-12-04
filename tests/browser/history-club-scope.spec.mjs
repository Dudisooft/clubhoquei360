import {test,expect} from '@playwright/test';

for(const globalAdmin of [false,true])test('history club selector follows the global grant: '+globalAdmin,async({page})=>{
 const queried=[];
 await page.exposeFunction('recordHistoryScope',club=>queried.push(club));
 await page.route('https://cdn.jsdelivr.net/**',route=>route.fulfill({contentType:'text/javascript',body:`
  const clubs=[{id:'club-a',name:'Club fictici A'},{id:'club-b',name:'Club fictici B'}];
  window.supabase={createClient:()=>({
   auth:{getUser:async()=>({data:{user:{id:'fictici'}}})},
   rpc:async()=>({data:${globalAdmin}}),
   from(table){
    const filters={};
    const q={select(){return q;},eq(key,value){filters[key]=value;return q;},in(){return q;},order(){return q;},range(){return q;},
     then(resolve,reject){
      return Promise.resolve().then(async()=>{
       if(table==='teams'&&filters.club_id)await recordHistoryScope(filters.club_id);
       return {data:table==='clubs'?clubs:[]};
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
});
