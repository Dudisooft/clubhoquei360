import test from 'node:test';
import assert from 'node:assert/strict';
import {ID,asOwner,asUser,createDatabase} from './helpers/stats-db.mjs';

test('only club administration can inspect scoped affiliations',async t=>{
 const db=await createDatabase();
 t.after(()=>db.close());
 const rival='78000000-0000-4000-8000-000000000001';
 await asOwner(db,"insert into club_memberships values($1,$2,null,'admin'),($3,$2,$4,'delegate'),($5,$6,null,'admin')",
  [ID.external,ID.club,ID.delegate,ID.team,ID.alien,rival]);
 const read=async(who,club)=>(await asUser(db,who,'select public.club_access_directory($1) data',[club])).rows[0].data;
 assert.ok((await read('external',ID.club)).some(row=>row.account===ID.delegate&&row.role==='delegate'));
 await asOwner(db,"insert into club_memberships values($1,$2,$3,'coach')",[ID.delegate,ID.club,ID.otherTeam]);
 const responsibilities=(await read('external',ID.club)).filter(row=>row.account===ID.delegate);
 assert.ok(responsibilities.some(row=>row.role==='delegate'&&row.team_id===ID.team&&row.season_id===ID.season));
 assert.ok(responsibilities.some(row=>row.role==='coach'&&row.team_id===ID.otherTeam&&row.season_id===ID.season));
 assert.deepEqual((await read('alien',rival)).map(row=>row.account),[ID.alien]);
 await assert.rejects(read('alien',ID.club),{code:'42501'});
 await assert.rejects(read('delegate',ID.club),{code:'42501'});
});
