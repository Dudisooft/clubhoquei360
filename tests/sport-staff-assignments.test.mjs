import test from 'node:test';
import assert from 'node:assert/strict';
import {ID,asOwner,asUser,createDatabase} from './helpers/stats-db.mjs';

test('one staff identity has independent team responsibilities and no access grants',async t=>{
 const db=await createDatabase();t.after(()=>db.close());
 const foreign=crypto.randomUUID(),foreignTeam=crypto.randomUUID();
 await asOwner(db,"insert into clubs(id,name) values($1,'Club fictici rival')",[foreign]);
 await asOwner(db,"insert into teams(id,club_id,name) values($1,$2,'Equip fictici rival')",[foreignTeam,foreign]);
 await asOwner(db,"insert into club_memberships values($1,$2,null,'admin'),($3,$4,null,'admin')",
  [ID.external,ID.club,ID.alien,foreign]);
 const call=async(user,club,action,person=null,name=null,team=null,role=null,assignment=null)=>
  (await asUser(db,user,'select public.manage_sport_staff($1,$2,$3,$4,$5,$6,$7) data',
   [club,action,person,name,team,role,assignment])).rows[0].data;
 const grants=(await asOwner(db,'select count(*)::int count from public.club_memberships')).rows[0].count;
 const [person]=await call('external',ID.club,'create',null,'Persona tècnica fictícia');
 await call('external',ID.club,'assign',person.id,null,ID.team,'coach');
 await call('external',ID.club,'assign',person.id,null,ID.team,'coach');
 await call('external',ID.club,'assign',person.id,null,ID.otherTeam,'delegate');
 const [{assignments}]=await call('external',ID.club,'assign',person.id,null,ID.otherTeam,'coordinator');
 assert.equal(assignments.length,3);
 assert.ok(assignments.every(a=>a.season));
 await assert.rejects(call('external',ID.club,'assign',person.id,null,foreignTeam,'coach'),{code:'22023'});
 await assert.rejects(call('alien',ID.club,'list'),{code:'42501'});
 await assert.rejects(call('alien',foreign,'end',null,null,null,null,assignments[0].id),{code:'42501'});
 await assert.rejects(call('coach',ID.club,'list'),{code:'42501'});
 const [after]=await call('external',ID.club,'end',null,null,null,null,assignments[0].id);
 assert.equal(after.assignments.filter(a=>a.ended_at).length,1);
 assert.equal(after.assignments.filter(a=>!a.ended_at).length,2);
 assert.equal((await asOwner(db,'select count(*)::int count from public.club_memberships')).rows[0].count,grants);
});
