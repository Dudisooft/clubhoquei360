import test from 'node:test';
import assert from 'node:assert/strict';
import {createDatabase,ID,asOwner,asUser} from './helpers/stats-db.mjs';
import {seedCallups,callupIds} from './helpers/callup-db.mjs';

test('coach requests an eligible player; review sees conflicts but cannot publish',async t=>{
 const db=await createDatabase();t.after(()=>db.close());
 await seedCallups(db);
 const player=callupIds.reinforcement;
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
});
