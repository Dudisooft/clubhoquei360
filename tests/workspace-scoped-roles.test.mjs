import assert from 'node:assert/strict';
import test from 'node:test';
import {createDatabase,asOwner,asUser,ID} from './helpers/stats-db.mjs';

test('role validation follows existing club and team grants on every call',async t=>{
 const db=await createDatabase();t.after(()=>db.close());
 const foreign=crypto.randomUUID(),team=crypto.randomUUID();
 await asOwner(db,"insert into clubs(id,name) values($1,'Club fictici rival')",[foreign]);
 await asOwner(db,"insert into teams(id,club_id) values($1,$2)",[team,foreign]);
 await asOwner(db,`insert into public.club_memberships values
  ($1,$2,$3,'coach'),($1,$2,$4,'delegate'),($1,$2,null,'general_coordinator'),($5,$6,null,'admin')`,
  [ID.external,ID.club,ID.team,ID.otherTeam,ID.alien,foreign]);
 const read=async(who,club,scope=null,selected=null)=>(await asUser(db,who,
  'select public.workspace_scoped_roles($1,$2,$3) roles',[club,scope,selected])).rows[0].roles;
 assert.deepEqual(await read('external',ID.club),['coach','delegate','general_coordinator']);
 assert.deepEqual(await read('external',ID.club,ID.team),['coach','general_coordinator']);
 assert.deepEqual(await read('external',ID.club,ID.otherTeam),['delegate','general_coordinator']);
 await assert.rejects(read('external',ID.club,ID.otherTeam,'coach'),{code:'42501'});
 await assert.rejects(read('external',ID.club,team),{code:'42501'});
 assert.deepEqual(await read('alien',ID.club,ID.team),[]);
 assert.deepEqual(await read('alien',foreign,team),['admin']);
 await asOwner(db,"insert into club_memberships values($1,$2,$3,'coach'),($1,$2,$4,'coach')",
  [ID.secondary,ID.club,ID.team,ID.otherTeam]);
 assert.deepEqual(await read('secondary',ID.club,ID.team),['coach']);
 assert.deepEqual(await read('secondary',ID.club,ID.otherTeam),['coach']);
 await asOwner(db,"delete from public.club_memberships where user_id=$1 and role='delegate'",[ID.external]);
 await assert.rejects(read('external',ID.club,ID.otherTeam,'delegate'),{code:'42501'});
 assert.deepEqual(await read('external',ID.club,ID.team),['coach','general_coordinator']);
});
