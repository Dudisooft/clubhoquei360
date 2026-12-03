import test from 'node:test';
import assert from 'node:assert/strict';
import {createDatabase,ID,asOwner,asUser} from './helpers/stats-db.mjs';
import {seedCallups,callupIds} from './helpers/callup-db.mjs';

test('publication follows the role stored for this session and rechecks the live assignment',async t=>{
 const db=await createDatabase();t.after(()=>db.close());
 await seedCallups(db);
 await asOwner(db,"insert into club_memberships(user_id,club_id,team_id,role) values($1,$2,$3,'section_coordinator'),($1,$2,$3,'coach')",
  [ID.secondary,ID.club,ID.team]);
 const session=async id=>asUser(db,'secondary',"select set_config('request.jwt.claims',$1,false)",
  [JSON.stringify({session_id:id})]);
 const choose=(role,actor='secondary')=>asUser(db,actor,'select public.set_callup_publication_role($1,$2,$3)',
  [ID.club,ID.team,role]);
 const detail=async()=>(await asUser(db,'secondary','select public.read_callup_workflow($1,$2) data',
  [ID.match,ID.team])).rows[0].data;
 const save=(publish,revision)=>
  asUser(db,'secondary','select public.save_club_callup($1,$2,$3,$4,$5)',
   [ID.match,ID.team,revision,[callupIds.starter],publish]);
 const first=crypto.randomUUID(),second=crypto.randomUUID();
 const currentRole=async()=>(await asUser(db,'secondary','select public.read_active_callup_role($1) role',[ID.club])).rows[0].role;
 await session(first);
 assert.equal((await detail()).can_publish,false);
 await assert.rejects(save(true,0),{code:'42501'});
 await assert.rejects(choose('general_coordinator','delegate'),{code:'42501'});
 await choose('coach');
 assert.equal((await detail()).can_edit,false);
 await assert.rejects(save(false,0),{code:'42501'});
 const request=()=>asUser(db,'secondary','select public.request_callup_reinforcement($1,$2,$3,$4)',
  [ID.match,ID.team,callupIds.reinforcement,'Petició fictícia']);
 await request();
 await choose('section_coordinator');
 assert.equal((await detail()).can_edit,true);
 await assert.rejects(request(),{code:'42501'});
 await save(false,0);
 await assert.rejects(save(true,1),{code:'42501'});
 await assert.rejects(asUser(db,'secondary',
  "select public.save_club_callup_with_staff($1,$2,1,$3,true,'{}'::jsonb,'{}'::uuid[])",
  [ID.match,ID.team,[callupIds.starter]]),{code:'42501'});
 await choose('general_coordinator');
 assert.equal(await currentRole(),'general_coordinator');
 assert.equal((await detail()).can_publish,true);
 await session(second);
 assert.equal(await currentRole(),null);
 await assert.rejects(save(true,1),{code:'42501'});
 await session(first);
 await save(true,1);
 const published=(await asUser(db,'delegate','select public.read_callup_workflow($1,$2) data',
  [ID.match,ID.team])).rows[0].data;
 assert.equal(published.callup.revision,2);
 const {rows:[membership]}=await asOwner(db,
  "select id from club_memberships where user_id=$1 and role='general_coordinator'",[ID.secondary]);
 await asUser(db,'manager','select public.manage_access_assignments($1,$2,$3,$4)',
  [ID.club,membership.id,'revoke','Baixa fictícia']);
 await assert.rejects(detail(),{code:'42501'});
 await assert.rejects(save(true,2),{code:'42501'});
 await choose('section_coordinator');
 assert.equal((await detail()).can_edit,true);
});

test('eligible reinforcement moves from coach to review, publication and delegate receipt',async t=>{
 const db=await createDatabase();t.after(()=>db.close());
 await seedCallups(db);
 const player=callupIds.reinforcement;
 const detail=async who=>(await asUser(db,who,'select public.read_callup_workflow($1,$2) data',
  [ID.match,ID.team])).rows[0].data;
 assert.deepEqual((await detail('coach')).reinforcement_options.map(row=>row.id),[player]);
 await asUser(db,'coach','select public.request_callup_reinforcement($1,$2,$3,$4)',
  [ID.match,ID.team,player,'Motiu fictici']);
 await asOwner(db,`insert into app_private.club_callups(fixture_id,team_id,revision,published,players)
  values($1,$2,1,true,jsonb_build_array(jsonb_build_object('id',$3::text)))`,[ID.otherMatch,ID.otherTeam,player]);
 const read=async who=>(await asUser(db,who,'select public.review_callup_reinforcements($1,$2) data',[ID.match,ID.team])).rows[0].data;
 assert.equal((await read('external'))[0].conflict,true);
 await assert.rejects(read('alien'),{code:'42501'});
 await assert.rejects(read('delegate'),{code:'42501'});
 const [request]=await read('external');
 const decide=async ack=>(await asUser(db,'external','select public.review_callup_reinforcements($1,$2,$3,$4,$5,$6,$7,$8) data',
  [ID.match,ID.team,player,request.requester,request.requested_at,'supported','Revisió fictícia',ack])).rows[0].data;
 await assert.rejects(decide(false),{code:'22023'});
 assert.equal((await decide(true))[0].decision,'supported');
 await decide(true);
 assert.equal((await asOwner(db,'select count(*)::int n from app_private.callup_reinforcement_reviews')).rows[0].n,1);
 assert.equal((await asOwner(db,'select count(*)::int n from app_private.club_callups where fixture_id=$1',[ID.match])).rows[0].n,0);
 await assert.rejects(asUser(db,'external',"select public.save_club_callup_with_staff($1,$2,0,$3,true,'{}','{}')",
  [ID.match,ID.team,[player]]),{code:'42501'});
 const save=async(who,revision,publish,acknowledged=[])=>(await asUser(db,who,
  "select public.save_club_callup_with_staff($1,$2,$3,$4,$5,'{}'::jsonb,$6) data",
  [ID.match,ID.team,revision,[player],publish,acknowledged])).rows[0].data;
 assert.equal((await save('external',0,false)).revision,1);
 await assert.rejects(detail('delegate'),{code:'42501'});
 assert.deepEqual(await save('secondary',1,true),{requires_confirmation:true,overlaps:[player]});
 assert.equal((await save('secondary',1,true,[player])).revision,2);
 const published=await detail('delegate');
 assert.equal(published.callup.players[0].id,player);
 assert.equal(published.history[0].revision,2);
 await asUser(db,'delegate','select public.acknowledge_callup($1,$2,2)',[ID.match,ID.team]);
 assert.equal((await detail('delegate')).receipts.length,1);
});
