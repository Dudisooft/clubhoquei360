import test from 'node:test';
import assert from 'node:assert/strict';
import {asOwner,asUser,createDatabase,ID} from './helpers/stats-db.mjs';

test('sports notes preserve authorship and require a current scoped coach or coordinator',async()=>{
 const db=await createDatabase();
 const note='fc000000-0000-4000-8000-000000000001';
 const competition='fc000000-0000-4000-8000-000000000002';
 const entry='fc000000-0000-4000-8000-000000000003';
 const roster='fc000000-0000-4000-8000-000000000004';
 const otherClub='fc000000-0000-4000-8000-000000000005';
 const scope=[ID.club,ID.team,ID.player];
 const read=(who,scopeArgs=scope)=>asUser(db,who,'select * from public.read_player_sports_notes($1,$2,$3)',scopeArgs);
 const add=(who,body='Seguiment fictici')=>asUser(db,who,'select public.add_player_sports_note($1,$2,$3,$4,$5)',[...scope,note,body]);
 try{
  await asOwner(db,'create table public.profiles(user_id uuid primary key,display_name text)');
  await asOwner(db,'insert into public.profiles values ($1,$2)',[ID.coach,'Entrenador fictici']);
  await asOwner(db,"insert into public.clubs values ($1,'Club rival fictici')",[otherClub]);
  await asOwner(db,"insert into public.club_memberships values ($1,$2,null,'general_coordinator'),($3,$4,null,'general_coordinator'),($5,$2,$6,'section_coordinator')",
   [ID.secondary,ID.club,ID.alien,otherClub,ID.external,ID.team]);
  await asOwner(db,"insert into public.federation_competitions values($1,$2,$3,'FECAPA','100')",[competition,ID.club,ID.season]);
  await asOwner(db,"insert into public.federation_team_entries(id,club_team_id,competition_id,external_team_id) values($1,$2,$3,'255')",[entry,ID.team,competition]);
  await asOwner(db,"insert into public.federation_players values ($1,'FECAPA','1','Jugadora fictícia')",[ID.player]);
  await asOwner(db,"insert into public.federation_team_roster(id,entry_id,player_id,role,raw_data) values($1,$2,$3,'player','{}')",[roster,entry,ID.player]);
  assert.deepEqual((await read('coach')).rows,[]);
  await add('coach');
  await add('coach');
  for(const role of ['coach','secondary','external']){
   const {rows}=await read(role);
   assert.equal(rows.length,1);
   assert.equal(rows[0].author_label,'Entrenador fictici');
   assert.equal(rows[0].body,'Seguiment fictici');
   assert.ok(Number.isFinite(Date.parse(rows[0].created_at)));
  }
  for(const role of ['delegate','manager','alien']){
   await assert.rejects(read(role),{code:'42501'});
   await assert.rejects(add(role),{code:'42501'});
  }
  await asOwner(db,"insert into public.club_memberships(user_id,club_id,team_id,role) values($1,$2,$3,'delegate')",
   [ID.secondary,ID.club,ID.team]);
  await asUser(db,'secondary',"select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:crypto.randomUUID()})]);
  const choose=role=>asUser(db,'secondary','select public.set_callup_publication_role($1,$2,$3)',[ID.club,ID.team,role]);
  await assert.rejects(read('secondary'),{code:'42501'});
  await choose('delegate');
  await assert.rejects(read('secondary'),{code:'42501'});
  await assert.rejects(add('secondary'),{code:'42501'});
  await choose('general_coordinator');
  assert.equal((await read('secondary')).rows.length,1);
  await assert.rejects(read('coach',[ID.club,ID.otherTeam,ID.player]),{code:'42501'});
  await assert.rejects(add('coach','Text amb identificador repetit'),{code:'22023'});
  const {rows:[privileges]}=await asOwner(db,`select
   has_table_privilege('authenticated','app_private.player_sports_notes','select,insert,update,delete') as direct,
   has_function_privilege('anon','public.read_player_sports_notes(uuid,uuid,uuid)','execute') as anonymous`);
  assert.deepEqual(privileges,{direct:false,anonymous:false});
  await asOwner(db,`update public.federation_team_roster set raw_data='{"active_in_latest_roster":false}' where id=$1`,[roster]);
  await assert.rejects(read('coach'),{code:'42501'});
 }finally{await db.close();}
});
