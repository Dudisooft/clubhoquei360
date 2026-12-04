import test from 'node:test';
import assert from 'node:assert/strict';
import {asOwner,asUser,createDatabase,ID} from './helpers/stats-db.mjs';

test('historical origin requires evidence and dependent impact confirmation',async t=>{
 const db=await createDatabase();t.after(()=>db.close());
 await asOwner(db,`create or replace function app_private.is_platform_superadmin()
  returns boolean language sql stable security definer set search_path=''
  as $$select auth.uid()='${ID.secondary}'::uuid$$`);
 const {rows:[membership]}=await asOwner(db,`insert into public.club_memberships(user_id,club_id,role)
  values($1,$2,'general_coordinator') returning id`,[ID.delegate,ID.club]);
 await asOwner(db,`insert into pilot_members(match_id,user_id,role,source_match_id)
  values($1,$2,'operator',$3)`,[ID.otherMatch,ID.delegate,ID.match]);
 await asOwner(db,"insert into pilot_members(match_id,user_id,role) values($1,$2,'viewer')",[ID.match,ID.principal]);
 const review=async(actor,decision=null,assignment=null,evidence=null,confirm=false,account=ID.delegate)=>
  (await asUser(db,actor,'select public.review_historical_match_grant($1,$2,$3,$4,$5,$6) data',
   [ID.match,account,decision,assignment,evidence,confirm])).rows[0].data;
 const evidence='Registre d’autorització fictici';
 const directory=async actor=>(await asUser(db,actor,'select public.historical_match_grant_directory() data')).rows[0].data;
 await assert.rejects(directory('manager'),{code:'42501'});
 const initial=(await directory('secondary')).find(row=>row.match_id===ID.match&&row.account===ID.delegate);
 assert.equal(initial.origin,'unverified');
 assert.deepEqual(initial.dependents.map(row=>row.id),[ID.otherMatch]);
 assert.deepEqual(initial.assignments,[{id:membership.id,active:true}]);
 const hold=(actor,held)=>asUser(db,actor,'select public.set_historical_match_grant_hold($1,$2,$3,$4)',
  [ID.match,ID.delegate,held,'Motiu fictici']);
 const write=()=>asUser(db,'delegate',`insert into public.pilot_events(id,match_id,user_id,event_type,team,payload)
  values(gen_random_uuid(),$1,$2,'goal','home','{"kind":"gol","details":{"origin":"basic"}}')`,[ID.match,ID.delegate]);
 await write();
 await assert.rejects(hold('manager',true),{code:'42501'});
 await hold('secondary',true);
 assert.deepEqual((await asUser(db,'delegate','select match_id from public.pilot_members')).rows,[]);
 await assert.rejects(write(),{code:'42501'});
 const held=(await directory('secondary')).find(row=>row.match_id===ID.match&&row.account===ID.delegate);
 assert.equal(held.held,true);
 assert.equal(held.hold_history[0].reason,'Motiu fictici');
 await hold('secondary',false);
 await write();
 await assert.rejects(review('manager'),{code:'42501'});
 const independent=await review('secondary','independent',null,evidence,false,ID.principal);
 assert.equal(independent.origin,'independent');
 assert.equal(independent.review.membership_id,null);
 assert.equal((await review('secondary')).origin,'unverified');
 assert.equal((await review('secondary')).dependent_count,1);
 await assert.rejects(review('secondary','club_assignment',membership.id,'  ',true),{code:'22023'});
 await assert.rejects(review('secondary','club_assignment',crypto.randomUUID(),evidence,true),{code:'22023'});
 await assert.rejects(review('secondary','club_assignment',membership.id,evidence),{code:'22023'});
 const classify=await review('secondary','club_assignment',membership.id,evidence,true);
 assert.equal(classify.origin,'club_assignment');
 assert.equal(classify.review.evidence,evidence);
 assert.equal(classify.review.reviewed_by,ID.secondary);
 assert.equal((await directory('secondary')).find(row=>row.match_id===ID.match&&row.account===ID.delegate).review.evidence,evidence);
 await assert.rejects(review('secondary','independent',null,evidence),{code:'22023'});
 const visible=async()=>(await asUser(db,'delegate','select match_id from pilot_members')).rows.map(row=>row.match_id);
 assert.deepEqual(await visible(),[]);
 await asUser(db,'delegate',"select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:crypto.randomUUID()})]);
 const selectRole=role=>asUser(db,'delegate','select public.set_callup_publication_role($1,$2,$3)',[ID.club,ID.team,role]);
 await selectRole('delegate');
 assert.deepEqual(await visible(),[]);
 await selectRole('general_coordinator');
 assert.deepEqual(await visible(),[ID.match]);
 await asUser(db,'manager','select public.manage_access_assignments($1,$2,$3,$4)',
  [ID.club,membership.id,'revoke','Baixa fictícia']);
 assert.deepEqual(await visible(),[]);
 const {rows}=await asUser(db,'principal','select role from pilot_members where match_id=$1',[ID.match]);
 assert.deepEqual(rows,[{role:'viewer'}]);
});
