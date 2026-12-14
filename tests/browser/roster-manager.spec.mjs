import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {asOwner,asUser,createDatabase,ID} from '../helpers/stats-db.mjs';

test('club roster review on the dashboard uses server proposals, refreshes the overview and clears on logout',async({page})=>{
 test.setTimeout(75000);
 const db=await createDatabase();
 try{
  const comp=randomUUID(),entry=randomUUID(),player=randomUUID();
  await asOwner(db,"insert into club_memberships values($1,$2,null,'general_coordinator')",[ID.secondary,ID.club]);
  await asOwner(db,"update teams set verification_status='verified',category='Categoria de prova' where id=$1",[ID.team]);
  await asOwner(db,"insert into federation_competitions values($1,$2,$3,'FECAPA','51')",[comp,ID.club,ID.season]);
  await asOwner(db,'insert into federation_players values($1,\'FECAPA\',$2,$3)',[player,player,'Persona de prova']);
  await asOwner(db,'insert into federation_team_entries(id,club_team_id,competition_id,external_team_id) values($1,$2,$3,$4)',[entry,ID.team,comp,'team1']);
  await asOwner(db,`insert into federation_team_roster(id,entry_id,player_id,external_person_id,display_name,role,shirt_number,raw_data)
    values($1,$2,$3,$4,'Persona de prova','player','7',$5)`,[randomUUID(),entry,player,player,JSON.stringify({
     verification:'official_roster',active_in_latest_roster:true,position:'field'
    })]);
  const calls=[];
  await page.exposeFunction('testRosterRPC',async(name,args)=>{
   calls.push(name);
   const params=[args.p_club,args.p_season];
   if(name==='confirm_club_roster_import')params.push(JSON.stringify(args.p_items));
   const sql=params.length===3?'select public.confirm_club_roster_import($1,$2,$3) data':'select public.simulate_club_roster_import($1,$2) data';
   return (await asUser(db,'secondary',sql,params)).rows[0];
  });
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:390,height:844});
  await page.route('https://**',r=>r.abort());
  await page.route('**/dashboard.html*',async r=>{
   const response=await r.fetch();
   await r.fulfill({response,body:(await response.text()).replace('<html lang="ca">','<html lang="ca" data-pilot="igualada">')});
  });
  await page.route('**/app-client.js',r=>r.fulfill({contentType:'text/javascript',body:`
   const club={id:'${ID.club}',name:'Club de prova'};
   const team={club_id:club.id,id:'${ID.team}',name:'Equip de prova',season_id:'${ID.season}'};
   const teams=[team,{...team,id:'old',name:'Altra temporada',season_id:'old-season'}];
   export const db={
    auth:{getUser:async()=>({data:{user:{id:'fictici',email:'test@example.test'}}})},
    from(table){return {select(){return this},order:async()=>({data:table==='clubs'?[club]:table==='teams'?teams:[]})}},
    async rpc(name,args){
     if(name.endsWith('_club_roster_import'))return window.testRosterRPC(name,args);
     if(name==='club_setup_access')return {data:{teams:[{id:team.id,team_name:team.name,club_id:club.id,operational:true}]}};
     if(name==='workspace_roles'||name==='workspace_scoped_roles')return {data:['general_coordinator']};
     if(name==='read_active_callup_role')return {data:null};
     if(name==='read_club_callups'||name==='match_calendar_notices')return {data:[]};
     return {error:{code:'PGRST202'}};
    }
   };`}));
  await page.goto('/clubhoquei360/dashboard.html?vista=convocatories');
  const panel=page.locator('#clubRosterManager');
  await expect(panel).toContainText('Selecciona un equip');
  expect(calls).toEqual([]);
  await page.locator('#teamPicker').selectOption(ID.team);
  await expect(panel).toContainText('Persona de prova');
  await expect(panel).not.toContainText('Altra temporada');
  const overview=page.locator('#clubCoordinationOverview');
  await expect(overview).toContainText('Plantilles pendents: 1');
  await panel.locator('[data-rm-action="select-ready"]').click();
  await panel.locator('[data-rm-action="preview"]').click();
  expect(calls).toEqual(['simulate_club_roster_import']);
  await panel.locator('[data-rm-action="confirm"]').click();
  await expect(overview).toContainText('Plantilles completes: 1');
  expect(calls).toEqual(['simulate_club_roster_import','confirm_club_roster_import','simulate_club_roster_import']);
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('club-auth-changed',{detail:null})));
  await expect(panel).toBeEmpty();
  await expect(overview).toBeEmpty();
  expect(errors).toEqual([]);
 }finally{await db.close();}
});
