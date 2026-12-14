import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {asOwner,asUser,createDatabase,ID} from './helpers/stats-db.mjs';

async function setup(t){
 const db=await createDatabase();
 t.after(()=>db.close());
 const comp=randomUUID();
 await asOwner(db,"insert into club_memberships values($1,$2,null,'general_coordinator')",[ID.secondary,ID.club]);
 await asOwner(db,"update teams set verification_status='verified',category='Categoria de prova'");
 await asOwner(db,"insert into federation_competitions values($1,$2,$3,'FECAPA','51')",[comp,ID.club,ID.season]);
 async function register({team=ID.team,player=randomUUID(),name='Persona '+player,position='field',verified=true}={}){
  const entry=randomUUID(),row=randomUUID();
  await asOwner(db,"insert into federation_players values($1,'FECAPA',$2,$3) on conflict do nothing",[player,player,name]);
  await asOwner(db,"insert into federation_team_entries(id,club_team_id,competition_id,external_team_id) values($1,$2,$3,$4)",[entry,team,comp,team]);
  await asOwner(db,`insert into federation_team_roster(id,entry_id,player_id,external_person_id,display_name,role,shirt_number,raw_data)
   values($1,$2,$3,$4,$5,'player','7',$6)`,[row,entry,player,player,name,JSON.stringify({
    verification:verified?'official_roster':'appearance',active_in_latest_roster:true,position
   })]);
  return {player,row};
 }
 async function simulate(actor='secondary',season=ID.season){
  return (await asUser(db,actor,'select public.simulate_club_roster_import($1,$2) data',[ID.club,season])).rows[0].data;
 }
 async function confirm(items,actor='secondary'){
  return (await asUser(db,actor,'select public.confirm_club_roster_import($1,$2,$3) data',
   [ID.club,ID.season,JSON.stringify(items)])).rows[0].data;
 }
 return {db,register,simulate,confirm};
}

test('repeated entries and multiple teams retain one identity and one review per affiliation',async t=>{
 const {db,register,simulate,confirm}=await setup(t);
 const {player}=await register();
 await register({player});
 await register({player,team:ID.otherTeam});
 const {candidates,summary}=await simulate();
 assert.deepEqual(summary,{ready:2,review:0,blocked:0,existing:0});
 assert.equal(candidates.find(c=>c.team_id===ID.team).sources.length,2);
 assert.equal((await asOwner(db,'select * from app_private.callup_roster')).rows.length,0);
 const items=candidates.map(({team_id,player_id,version})=>({team_id,player_id,version,full_name:'Ignored',dorsal:'99'}));
 assert.deepEqual(await confirm(items),{inserted:2,existing:0});
 assert.deepEqual(await confirm(items),{inserted:0,existing:2});
 assert.equal((await simulate()).summary.existing,2);
 const rows=(await asOwner(db,`select r.*,v.reviewed_by,v.evidence from app_private.callup_roster r
 join app_private.callup_proposal_reviews v on r.team_id=v.team_id and v.player_id=r.catalogue_player_id`)).rows;
 assert.equal(rows.length,2);
 assert.ok(rows.every(r=>r.catalogue_player_id===player&&r.dorsal==='7'&&r.full_name!=='Ignored'&&r.reviewed_by===ID.secondary&&r.evidence.sources.length));
 assert.equal((await asOwner(db,'select * from app_private.callup_eligibility')).rows.length,0);
});

test('manual exception, stale sources, tampering and rollback of a mixed batch',async t=>{
 const {db,register,simulate,confirm}=await setup(t);
 const {row}=await register();
 await register({position:null});
 const {candidates}=await simulate();
 const ready=candidates.find(c=>c.status==='ready');
 const review=candidates.find(c=>c.status==='review');
 assert.deepEqual(review.reasons,['unknown_position']);
 await assert.rejects(confirm([ready,review]),{code:'22023'});
 await assert.rejects(confirm([ready,ready]),{code:'22023'});
 await assert.rejects(confirm([{...ready,team_id:randomUUID()}]),{code:'22023'});
 await assert.rejects(confirm([{...ready,position:'goalkeeper'}]),{code:'22023'});
 await asOwner(db,"update federation_team_roster set shirt_number='8' where id=$1",[row]);
 await assert.rejects(confirm([ready]),{code:'40001'});
 assert.equal((await asOwner(db,'select * from app_private.callup_roster')).rows.length,0);
 assert.equal((await confirm([{...review,position:'goalkeeper',reason:'Revisió fictícia'}])).inserted,1);
 const result=(await asOwner(db,'select evidence from app_private.callup_proposal_reviews')).rows[0].evidence;
 assert.equal(result.reviewed_position,'goalkeeper');
 assert.equal(result.reason,'Revisió fictícia');
});

test('no appearance, ambiguous name, conflicting position or unverified team enters automatically',async t=>{
 const {db,register,simulate,confirm}=await setup(t);
 await register({verified:false});
 await register({name:'Nom repetit'});
 await register({name:'Nom repetit'});
 const {player}=await register();
 await register({player,position:'goalkeeper'});
 await register({team:ID.otherTeam});
 await asOwner(db,"update teams set verification_status='pending', category=null where id=$1",[ID.otherTeam]);
 const {candidates,summary}=await simulate();
 assert.equal(summary.blocked,5);
 for(const item of candidates)await assert.rejects(confirm([item]),{code:'22023'});
});

test('club, season, role and revocation constrain reads and writes in the same session',async t=>{
 const {db,register,simulate,confirm}=await setup(t);
 await register();
 const {candidates}=await simulate();
 for(const actor of ['manager','coach','delegate','alien']){
  await assert.rejects(simulate(actor),{code:'42501'});
  await assert.rejects(confirm(candidates,actor),{code:'42501'});
 }
 await assert.rejects(simulate('secondary',randomUUID()),{code:'22023'});
 await asOwner(db,"insert into club_memberships values($1,$2,$3,'delegate')",[ID.secondary,ID.club,ID.team]);
 await asUser(db,'secondary',"select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:randomUUID()})]);
 const selectRole=role=>asUser(db,'secondary','select public.set_callup_publication_role($1,null,$2)',[ID.club,role]);
 await selectRole('delegate');
 await assert.rejects(simulate(),{code:'42501'});
 await selectRole('general_coordinator');
 await simulate();
 await asOwner(db,"update club_memberships set revoked_at=now() where role='general_coordinator'");
 await assert.rejects(confirm(candidates),{code:'42501'});
 await assert.rejects(asUser(db,'secondary','select app_private.roster_import_plan($1,$2)',[ID.club,ID.season]),{code:'42501'});
});

test('ambiguous team mappings and wrong federation identity are never eligible',async t=>{
 const {db,register,simulate,confirm}=await setup(t);
 const {row}=await register();
 const {candidates}=await simulate();
 await asOwner(db,`insert into federation_team_entries(id,club_team_id,competition_id,external_team_id)
  select $1,$2,competition_id,external_team_id from federation_team_entries where club_team_id=$3`,
  [randomUUID(),ID.otherTeam,ID.team]);
 assert.ok((await simulate()).candidates[0].reasons.includes('ambiguous_team'));
 await assert.rejects(confirm(candidates),{code:'22023'});
 await asOwner(db,"update federation_team_roster set external_person_id='incorrect' where id=$1",[row]);
 const invalid=(await simulate()).candidates[0];
 assert.equal(invalid.full_name,null);
 assert.ok(invalid.reasons.includes('identity_mismatch'));
});

test('one broken reference blocks the entire team-player pair, without duplicating it',async t=>{
 const {db,register,simulate,confirm}=await setup(t);
 const {player}=await register();
 const {row}=await register({player});
 await asOwner(db,"update federation_team_roster set external_person_id='incorrect' where id=$1",[row]);
 const {candidates}=await simulate();
 assert.equal(candidates.length,1);
 assert.equal(candidates[0].sources.length,2);
 assert.ok(candidates[0].reasons.includes('identity_mismatch'));
 await assert.rejects(confirm(candidates),{code:'22023'});
});

test('wrong season or unrelated club entry cannot be selected by identifier',async t=>{
 const {db,register,simulate,confirm}=await setup(t);
 await register();
 const {candidates}=await simulate();
 await asOwner(db,'update federation_competitions set club_id=$1',[randomUUID()]);
 assert.deepEqual((await simulate()).candidates,[]);
 await assert.rejects(confirm(candidates),{code:'22023'});
 await asOwner(db,'update federation_competitions set club_id=$1,season_id=$2',[ID.club,randomUUID()]);
 assert.deepEqual((await simulate()).candidates,[]);
 await assert.rejects(confirm(candidates),{code:'22023'});
});
