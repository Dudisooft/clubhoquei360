import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {ID,asOwner,asUser,createDatabase} from './helpers/stats-db.mjs';
import {seedCallups,callupIds} from './helpers/callup-db.mjs';

const data=readFileSync(new URL('../docs/INVENTARI_CONVOCATORIES_2026_27.csv',import.meta.url),'utf8')
 .trim().split(/\r?\n/).slice(1).map(line=>line.split(';'));
async function rpc(db,user,sql,args=[]){
 return (await asUser(db,user,'select '+sql+' as data',args)).rows[0].data;
}

test('each 2026/27 entry follows the club-scoped proposal, approval, publication and receipt flow',async t=>{
 const db=await createDatabase();
 t.after(()=>db.close());
 assert.equal(data.filter(row=>row[0]==='Igualada HC').length,37);
 assert.equal(data.filter(row=>row[0]==='CP Manresa').length,11);
 assert.equal(new Set(data.map(row=>row.join(';'))).size,data.length);
 const clubs=[
  {name:'Igualada HC',general:'secondary',section:'external',coach:'coach'},
  {name:'CP Manresa',general:'alien',section:'principal',coach:'manager'}
 ];
 await asOwner(db,`create or replace function app_private.is_platform_superadmin()
  returns boolean language sql stable security definer set search_path='' as
  $$ select auth.uid()='${ID.principal}'::uuid $$`);
 const monday=(await asOwner(db,"select date_trunc('week', now() at time zone 'Europe/Madrid')::date + 7 as monday")).rows[0].monday;
 for(const club of clubs){
  const [id,season]=[randomUUID(),randomUUID()];
  await asOwner(db,'insert into clubs(id,name) values($1,$2)',[id,club.name]);
  await asOwner(db,"insert into seasons(id,club_id,label) values($1,$2,'2026/27')",[season,id]);
  await asOwner(db,"insert into club_memberships values($1,$2,null,'general_coordinator')",[ID[club.general],id]);
  const categoryScopes=new Set();
  const teams=[];
  for(const [, ,federation,competition,externalCompetition,externalTeam,variant] of data.filter(r=>r[0]===club.name)){
   const category=competition.split(/ Or$| Plata$| Bronze$/)[0];
   const name=[competition,variant].filter(Boolean).join(' ');
   const [team,fixture,comp,group,entry,player]=Array.from({length:6},randomUUID);
   await asOwner(db,'insert into teams(id,club_id,season_id,name,category) values($1,$2,$3,$4,$5)',[team,id,season,name,category]);
   await asOwner(db,'insert into federation_competitions values($1,$2,$3,$4,$5)',[comp,id,season,federation,externalCompetition]);
   await asOwner(db,'insert into federation_groups values($1,$2)',[group,comp]);
   await asOwner(db,'insert into federation_team_entries(id,club_team_id,competition_id,external_team_id) values($1,$2,$3,$4)',[entry,team,comp,externalTeam||null]);
   await asOwner(db,`insert into federation_matches(id,group_id,home_team,away_team,federation_start_at,raw_data)
    values($1,$2,$3,'Rival fictici',($4::date+1)::timestamp at time zone 'Europe/Madrid','{}')`,[fixture,group,name,monday]);
   await asOwner(db,"insert into federation_match_teams values($1,$2,'home')",[fixture,entry]);
   await asOwner(db,"insert into app_private.callup_roster(id,team_id,full_name,position) values($1,$2,'Porteria fictícia','goalkeeper')",[player,team]);
   await asOwner(db,"insert into club_memberships values($1,$3,$4,'coach'),($2,$3,$4,'delegate')",[ID[club.coach],ID.delegate,id,team]);
   if(teams.length<2){
    await asOwner(db,"insert into club_memberships values($1,$2,$3,'section_coordinator')",[ID[club.section],id,team]);
   }else{
    categoryScopes.add(category);
   }
   teams.push({team,fixture,player});
  }
  for(const category of categoryScopes){
   const args=[season,category,ID[club.section]];
   await assert.rejects(rpc(db,'delegate','public.set_callup_section_category($1,$2,$3,true)',args),{code:'42501'});
   await rpc(db,club.general,'public.set_callup_section_category($1,$2,$3,true)',args);
  }
  club.teams=teams;
  club.id=id;
  club.season=season;
 }
 for(const club of clubs){
  const other=clubs.find(c=>c!==club);
  for(const [actor,role] of [[club.section,'section_coordinator'],[club.general,'general_coordinator'],[club.coach,'coach']]){
   await asUser(db,actor,"select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:ID.secondary})]);
   await rpc(db,actor,'public.set_callup_publication_role($1,null,$2)',[club.id,role]);
  }
  const scope=await rpc(db,club.section,'public.club_setup_access()');
  assert.deepEqual(new Set(scope.teams.filter(x=>x.operational).map(x=>x.id)),new Set(club.teams.map(x=>x.team)));
  assert.deepEqual(await rpc(db,club.general,'public.read_callup_week_workflow($1,$2)',[monday,other.id]),[]);
  for(const {team,fixture,player} of club.teams){
   const args=[fixture,team];
   const detail=user=>rpc(db,user,'public.read_callup_workflow($1,$2)',args);
   const save=(user,revision,publish)=>rpc(db,user,'public.save_club_callup_with_staff($1,$2,$3,$4,$5,$6)',
    [...args,revision,[player],publish,JSON.stringify({delegates:['Delegat fictici']})]);
   assert.equal((await detail(club.section)).can_publish,false);
   assert.equal((await detail(club.coach)).candidates[0].id,player);
   await assert.rejects(save(club.coach,0,false),{code:'42501'});
   assert.equal((await save(club.section,0,false)).revision,1);
   await assert.rejects(detail('delegate'),{code:'42501'});
   await assert.rejects(save(club.section,1,true),{code:'42501'});
   await assert.rejects(save(other.general,1,true),{code:'42501'});
   assert.equal((await detail(club.general)).can_publish,true);
   assert.equal((await save(club.general,1,true)).revision,2);
   assert.equal((await detail(club.coach)).callup,null);
   assert.equal((await detail('delegate')).callup.players[0].id,player);
   await rpc(db,'delegate','public.acknowledge_callup($1,$2,2)',args);
   assert.equal((await detail('delegate')).receipts.length,1);
  }
  const coachWeek=await rpc(db,club.coach,'public.read_callup_week_workflow($1,$2)',[monday,club.id]);
  assert.equal(coachWeek.length,club.teams.length);
  assert.ok(coachWeek.every(f=>f.published===null&&f.published_players===null&&f.receipt_state===null));
 }
});

test('reinforcement requests are justified, eligible, private, and independent of multi-role publication',async t=>{
 const db=await createDatabase();
 t.after(()=>db.close());
 await seedCallups(db);
 const {reinforcement,ineligible}=callupIds;
 const args=[ID.match,ID.team];
 const details=user=>rpc(db,user,'public.read_callup_workflow($1,$2)',args);
 const request=(user,player,reason)=>rpc(db,user,'public.request_callup_reinforcement($1,$2,$3,$4)',[...args,player,reason]);
 assert.deepEqual((await details('coach')).reinforcement_options.map(p=>p.id),[reinforcement]);
 const roster=await rpc(db,'coach','public.read_callup_team_roster($1)',[ID.team]);
 assert.deepEqual(new Set(roster.map(p=>p.id)),new Set([callupIds.starter,callupIds.reserve]));
 await assert.rejects(rpc(db,'coach','public.read_callup_team_roster($1)',[ID.otherTeam]),{code:'42501'});
 const delegateRoster=await rpc(db,'delegate','public.read_callup_team_roster($1)',[ID.team]);
 assert.deepEqual(delegateRoster,roster);
 await assert.rejects(rpc(db,'delegate','public.read_callup_team_roster($1)',[ID.otherTeam]),{code:'42501'});
 await assert.rejects(request('coach',reinforcement,'   '),{code:'22023'});
 await assert.rejects(request('coach',ineligible,'Manca una jugadora de pista.'),{code:'22023'});
 await assert.rejects(request('external',reinforcement,'Manca una jugadora de pista.'),{code:'42501'});
 await request('coach',reinforcement,'Manca una jugadora de pista.');
 await request('coach',reinforcement,'  Cal cobrir la baixa.  ');
 assert.equal((await details('coach')).reinforcement_requests.length,1);
 assert.equal((await details('external')).reinforcement_requests[0].reason,'Cal cobrir la baixa.');
 assert.deepEqual((await details('secondary')).amendment,null);
 assert.equal((await details('secondary')).callup,null);
 await asOwner(db,"insert into club_memberships values($1,$2,$3,'delegate')",[ID.coach,ID.club,ID.team]);
 await assert.rejects(details('coach'),{code:'42501'});
 await assert.rejects(request('coach',reinforcement,'Motiu fictici'),{code:'42501'});
 await rpc(db,'secondary','public.save_club_callup($1,$2,0,$3,true)',[...args,[callupIds.starter]]);
 await asUser(db,'coach',"select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:randomUUID()})]);
 await rpc(db,'coach','public.set_callup_publication_role($1,$2,$3)',[ID.club,ID.team,'delegate']);
 const delegate=await details('coach');
 assert.equal(delegate.can_acknowledge,true);
 assert.equal(delegate.can_request_reinforcement,false);
 assert.equal(delegate.callup.players[0].id,callupIds.starter);
 await rpc(db,'coach','public.set_callup_publication_role($1,$2,$3)',[ID.club,ID.team,'coach']);
 const coach=await details('coach');
 assert.equal(coach.can_acknowledge,false);
 assert.equal(coach.can_request_reinforcement,true);
 assert.equal(coach.callup,null);
 assert.deepEqual((await details('delegate')).reinforcement_requests,[]);
});
