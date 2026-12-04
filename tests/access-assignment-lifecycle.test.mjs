import assert from 'node:assert/strict';
import test from 'node:test';
import {createDatabase,asOwner,asUser,ID} from './helpers/stats-db.mjs';
import {seedCallups,callupIds} from './helpers/callup-db.mjs';

test('multi-role club administrator must select administration and stays inside the assigned club',async t=>{
 const db=await createDatabase();t.after(()=>db.close());
 const foreign=crypto.randomUUID();
 await asOwner(db,"insert into clubs(id,name) values($1,'Club fictici rival')",[foreign]);
 await asOwner(db,"insert into club_memberships(user_id,club_id,team_id,role) values($1,$2,$3,'coach')",
  [ID.manager,ID.club,ID.team]);
 await asUser(db,'manager',"select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:crypto.randomUUID()})]);
 const choose=(role,club=ID.club)=>asUser(db,'manager','select public.set_callup_publication_role($1,null,$2)',[club,role]);
 const read=(club=ID.club)=>asUser(db,'manager','select public.club_access_directory($1)',[club]);
 const write=(club=ID.club)=>asUser(db,'manager','select public.create_existing_club_access_assignment($1,$2,$3,$4,$5)',
  [club,ID.coach,'coach',ID.otherTeam,'Cobertura fictícia']);
 await assert.rejects(read(),{code:'42501'});
 await choose('coach');
 await assert.rejects(read(),{code:'42501'});
 await assert.rejects(write(),{code:'42501'});
 await assert.rejects(choose('admin',foreign),{code:'42501'});
 await choose('admin');
 await read();
 await assert.rejects(read(foreign),{code:'42501'});
 await assert.rejects(write(foreign),{code:'42501'});
 await write();
 await choose('coach');
 await assert.rejects(read(),{code:'42501'});
});

test('club administrator adds a scoped assignment to an existing account with an audit entry',async t=>{
 const db=await createDatabase();t.after(()=>db.close());
 await seedCallups(db);
 const create=(actor,account=ID.coach,role='coach',team=ID.otherTeam)=>asUser(db,actor,
  'select public.create_existing_club_access_assignment($1,$2,$3,$4,$5) data',
  [ID.club,account,role,team,'Cobertura fictícia']);
 const read=()=>asUser(db,'coach','select public.read_callup_team_roster($1)',[ID.otherTeam]);
 await assert.rejects(read(),{code:'42501'});
 await assert.rejects(create('alien'),{code:'42501'});
 await assert.rejects(create('manager',ID.alien),{code:'42501'});
 await assert.rejects(create('manager',ID.coach,'admin',null),{code:'42501'});
 await assert.rejects(create('manager',ID.manager),{code:'42501'});
 await assert.rejects(create('manager',ID.coach,'coach',crypto.randomUUID()),{code:'42501'});
 const {rows}=await create('manager');
 const created=rows[0].data.find(row=>row.account===ID.coach&&row.history.some(entry=>entry.action==='create'));
 assert.equal(created.history[0].actor,ID.manager);
 assert.equal(created.history[0].reason,'Cobertura fictícia');
 await read();
 await assert.rejects(create('manager'),{code:'23505'});
 await asUser(db,'manager','select public.manage_access_assignments($1,$2,$3,$4)',
  [ID.club,created.id,'revoke','Fi de la cobertura fictícia']);
 await assert.rejects(read(),{code:'42501'});
 await asUser(db,'coach','select public.read_callup_team_roster($1)',[ID.team]);
});

test('assignment states affect protected reads and writes without removing another responsibility',async t=>{
 const db=await createDatabase();t.after(()=>db.close());
 await seedCallups(db);
 const foreign=crypto.randomUUID();
 await asOwner(db,"insert into clubs(id,name) values($1,'Club fictici rival')",[foreign]);
 await asOwner(db,`insert into public.club_memberships(user_id,club_id,team_id,role)
  values($1,$2,null,'admin'),($3,$4,null,'admin'),($5,$2,$6,'coach'),($5,$2,$6,'delegate')`,
  [ID.manager,ID.club,ID.alien,foreign,ID.coach,ID.otherTeam]);
 const call=async(who,club,assignment=null,action='list',until=null)=>(await asUser(db,who,
  'select public.manage_access_assignments($1,$2,$3,$4,$5) data',[club,assignment,action,'Motiu fictici',until])).rows[0].data;
 const records=await call('manager',ID.club);
 const first=records.find(r=>r.account===ID.coach&&r.role==='coach'&&r.team!==records.find(r=>r.account===ID.coach&&r.role==='delegate').team);
 const second=records.find(r=>r.account===ID.coach&&r.role==='coach'&&r.id!==first.id);
 const read=team=>asUser(db,'coach','select public.read_callup_team_roster($1)',[team]);
 const request=()=>asUser(db,'coach','select public.request_callup_reinforcement($1,$2,$3,$4)',
  [ID.match,ID.team,callupIds.reinforcement,'Petició fictícia']);
 await asUser(db,'coach',"select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:crypto.randomUUID()})]);
 await asUser(db,'coach',"select public.set_callup_publication_role($1,$2,'coach')",[ID.club,ID.team]);
 await read(ID.team);await read(ID.otherTeam);await request();
 await assert.rejects(call('alien',ID.club,first.id,'suspend'),{code:'42501'});
 await call('manager',ID.club,first.id,'suspend');
 await assert.rejects(read(ID.team),{code:'42501'});
 await assert.rejects(request(),{code:'42501'});
 await read(ID.otherTeam);
 await call('manager',ID.club,first.id,'resume');await request();
 await call('manager',ID.club,first.id,'revoke');
 await assert.rejects(read(ID.team),{code:'42501'});
 await read(ID.otherTeam);
 await assert.rejects(call('manager',ID.club,first.id,'resume'),{code:'22023'});
 await call('manager',ID.club,second.id,'set_expiry',new Date(Date.now()+60_000).toISOString());
 await asOwner(db,"update public.club_memberships set access_until=statement_timestamp()-interval '1 second' where id=$1",[second.id]);
 await assert.rejects(read(ID.otherTeam),{code:'42501'});
 const remaining=(await asUser(db,'coach','select public.workspace_scoped_roles($1,$2) roles',
  [ID.club,ID.otherTeam])).rows[0].roles;
 assert.deepEqual(remaining,['delegate']);
 const status=await call('manager',ID.club);
 assert.deepEqual(status.find(row=>row.id===first.id).history.map(row=>row.action),['revoke','resume','suspend']);
});
