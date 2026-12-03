import {test,expect} from '@playwright/test';

test('only the global administrator sees the review panel and confirms dependent impact',async({page})=>{
 const decisions=[];
 await page.route('https://cdn.jsdelivr.net/**',route=>route.fulfill({body:'',contentType:'text/javascript'}));
 await page.route('**/historical-review-test',route=>{
  decisions.push(route.request().postDataJSON());
  return route.fulfill({body:''});
 });
 await page.route('**/app-client.js',route=>route.fulfill({contentType:'text/javascript',body:`
 const platform=new URLSearchParams(location.search).has('platform');
 const club={id:'synthetic-club',name:'Club fictici'};
 const row={match_id:'synthetic-match',match:'Partit fictici',club:club.name,account:'synthetic-account',
  role:'operator',origin:'unverified',dependents:[{id:'dependent',title:'Partit dependent fictici'}],
  assignments:[{id:'assignment',active:false}]};
 export const db={
  auth:{getUser:async()=>({data:{user:{id:'synthetic-user',email:'admin@example.test'}}})},
  from(){return {select(){return this;},order:async()=>({data:[]})};},
  async rpc(name,args){
   if(name==='club_setup_access')return {data:{global_admin:platform,clubs:[club],teams:[]}};
   if(name==='workspace_roles')return {data:[platform?'platform_superadmin':'admin']};
   if(name==='historical_match_grant_directory')return {data:[row]};
   if(name==='set_historical_match_grant_hold'){
    await fetch('/historical-review-test',{method:'POST',body:JSON.stringify(args)});
    row.held=args.p_hold;
    row.hold_history=[{held:row.held,reason:args.p_reason,actor:'synthetic-user',date:'2026-12-03T19:00:00Z'}];
   }
   if(name==='review_historical_match_grant'){
    await fetch('/historical-review-test',{method:'POST',body:JSON.stringify(args)});
    row.origin='club_assignment';
    row.review={evidence:args.p_evidence,reviewed_by:'synthetic-user',reviewed_at:'2026-12-03T19:00:00Z'};
   }
   return {data:[]};
  }
 };`}));
 await page.goto('/clubhoquei360/dashboard.html');
 await page.locator('#setupNav').click();
 await expect(page.locator('#historicalMatchGrants')).toBeHidden();
 await page.goto('/clubhoquei360/dashboard.html?platform');
 await page.locator('#setupNav').click();
 await page.getByRole('button',{name:'Consulta els permisos de partit'}).click();
 await page.getByText('Origen pendent de verificar',{exact:false}).click();
 await expect(page.locator('#historicalMatchGrantRows')).toContainText('Partit dependent fictici');
 await page.getByLabel('Motiu de la restricció o represa').fill('Restricció fictícia');
 await page.getByRole('button',{name:'Restringeix aquest permís'}).click();
 expect(decisions).toEqual([]);
 await page.getByLabel('Confirmo el canvi d’accés per a aquest partit i els dependents indicats').check();
 await page.getByRole('button',{name:'Restringeix aquest permís'}).click();
 await page.getByText('Ús restringit',{exact:false}).click();
 await expect(page.getByText('Restricció fictícia',{exact:false})).toBeVisible();
 expect(decisions.shift()).toEqual({p_match:'synthetic-match',p_account:'synthetic-account',
  p_hold:true,p_reason:'Restricció fictícia'});
 await page.getByLabel('Origen acreditat').selectOption('club_assignment');
 await page.getByLabel('Assignació de coordinació general').selectOption('assignment');
 await page.getByLabel('Referència de l’evidència').fill('Autorització fictícia documentada');
 await page.getByRole('button',{name:'Registra la revisió'}).click();
 expect(decisions).toEqual([]);
 await page.getByLabel('Confirmo que es retiraran els permisos dependents indicats').check();
 await page.getByRole('button',{name:'Registra la revisió'}).click();
 await expect(page.locator('#historicalMatchGrantsStatus')).toContainText('Revisió registrada');
 await page.getByText('Assignació de club',{exact:false}).click();
 await expect(page.getByText('Autorització fictícia documentada',{exact:false})).toBeVisible();
 expect(decisions).toEqual([{p_match:'synthetic-match',p_account:'synthetic-account',p_decision:'club_assignment',
  p_membership:'assignment',p_evidence:'Autorització fictícia documentada',p_confirm_dependents:true}]);
});
