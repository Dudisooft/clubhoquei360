import {test,expect} from '@playwright/test';
import {asUser,asOwner,createDatabase,ID} from '../helpers/stats-db.mjs';
import {callupIds,seedCallups} from '../helpers/callup-db.mjs';

const rpcArguments={
 read_callup_workflow:['p_fixture','p_team'],
 request_callup_reinforcement:['p_fixture','p_team','p_player','p_reason'],
 review_callup_reinforcements:['p_fixture','p_team','p_player','p_requester','p_requested_at',
  'p_decision','p_reason','p_acknowledge_conflict'],
 save_club_callup_with_staff:['p_fixture','p_team','p_revision','p_players','p_publish','p_staff','p_acknowledged'],
 acknowledge_callup:['p_fixture','p_team','p_revision']
};
const roles={coach:'coach',external:'section_coordinator',secondary:'general_coordinator',delegate:'delegate'};

test('four sporting roles complete a reinforcement with conflicts and a receipt using PostgreSQL',async({page})=>{
 const database=await createDatabase();
 try{
  await seedCallups(database);
  await asOwner(database,`insert into app_private.club_callups(fixture_id,team_id,revision,published,players)
   values($1,$2,1,true,jsonb_build_array(jsonb_build_object('id',$3::text)))`,
  [ID.otherMatch,ID.otherTeam,callupIds.reinforcement]);
  const {rows:[fixture]}=await asOwner(database,'select * from app_private.callup_fixtures where fixture_id=$1 and team_id=$2',[ID.match,ID.team]);
  await page.route('https://cdn.jsdelivr.net/**',route=>route.fulfill({body:'',contentType:'text/javascript'}));
  await page.route('**/reinforcement-circuit-rpc',async route=>{
   const {user,name,args}=route.request().postDataJSON();
   const keys=rpcArguments[name];
   if(!keys||!Object.hasOwn(roles,user))return route.fulfill({status:404});
   try{
    const values=keys.map(key=>key==='p_staff'?JSON.stringify(args[key]??{}):args[key]??null);
    const parameters=keys.map((_,index)=>'$'+(index+1)).join(',');
    const {rows}=await asUser(database,user,`select public.${name}(${parameters}) data`,values);
    await route.fulfill({json:{data:rows[0].data}});
   }catch(error){await route.fulfill({json:{error:{code:error.code,message:error.message}}});}
  });
  await page.route('**/app-client.js',route=>route.fulfill({contentType:'text/javascript',body:`
   const user=new URLSearchParams(location.search).get('syntheticActor');
   const role=${JSON.stringify(roles)}[user];
   const fixture=${JSON.stringify(fixture)};
   const club={id:fixture.club_id,name:'Club fictici de proves'};
   const team={id:fixture.team_id,club_id:club.id,name:fixture.team_name,team_name:fixture.team_name};
   export const db={
    auth:{getUser:async()=>({data:{user:{id:user,email:user+'@example.test'}}})},
    from(table){return {select(){return this;},order:async()=>({data:table==='clubs'?[club]:table==='teams'?[team]:[]})};},
    async rpc(name,args){
     if(name==='workspace_roles')return {data:[role]};
     if(name==='read_club_callups')return {data:[fixture]};
     if(name==='club_setup_access')return {data:{teams:[{...team,operational:true}]}};
     if(!${JSON.stringify(Object.keys(rpcArguments))}.includes(name))return {error:{code:'PGRST202'}};
     const response=await fetch('/reinforcement-circuit-rpc',{method:'POST',body:JSON.stringify({user,name,args})});
     return response.json();
    }
   };`}));
  const visit=user=>page.goto('/clubhoquei360/dashboard.html?'+new URLSearchParams({
   vista:'convocatories',partit:ID.match,equip:ID.team,syntheticActor:user
  }));
  await visit('coach');
  await page.getByLabel('Reforç elegible').selectOption(callupIds.reinforcement);
  await page.getByLabel('Motiu esportiu').fill('Cal cobrir una baixa fictícia.');
  await page.getByRole('button',{name:'Demana el reforç'}).click();
  await expect(page.locator('#callupWorkflow')).toContainText('Cal cobrir una baixa fictícia.');

  await visit('external');
  await page.getByText('Revisa peticions i conflictes',{exact:true}).click();
  await expect(page.locator('[data-review]')).toContainText('Conflicte horari');
  await page.getByLabel('Motiu de revisió').fill('Solapament revisat amb el cos tècnic.');
  await page.getByLabel('He revisat el conflicte').check();
  await page.getByRole('button',{name:'Dona suport'}).click();
  await expect(page.getByText('Revisa peticions i conflictes',{exact:true})).toBeVisible();
  await expect(page.locator('#reviewPublication')).toHaveCount(0);
  await page.locator('#editor').getByRole('checkbox',{name:/Reforç elegible fictici/}).check();
  await page.locator('#saveDraft').click();
  await expect(page.locator('#workspaceStatus')).toHaveText('Proposta desada.');

  await visit('secondary');
  await page.getByText('Revisa peticions i conflictes',{exact:true}).click();
  await expect(page.locator('[data-review]')).toContainText('Amb suport');
  await page.locator('#reviewPublication').click();
  await expect(page.locator('#publicationConflicts')).toContainText('solapament');
  await page.getByRole('button',{name:'Publica la convocatòria'}).click();
  await expect(page.locator('#detail')).toContainText('Historial de publicacions');

  await visit('delegate');
  await expect(page.locator('#detail')).toContainText('Reforç elegible fictici');
  await page.getByRole('button',{name:'He llegit la convocatòria'}).click();
  await expect(page.locator('#callupWorkflow')).toContainText('Llegida pel delegat');
 }finally{await database.close();}
});
