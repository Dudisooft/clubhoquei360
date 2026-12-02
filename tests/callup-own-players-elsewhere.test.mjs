import test from 'node:test';
import assert from 'node:assert/strict';
import {ID,asOwner,asUser,createDatabase} from './helpers/stats-db.mjs';
import {callupIds,seedCallups} from './helpers/callup-db.mjs';

test('a coach sees only their own player in another team’s published call-up',async t=>{
 const db=await createDatabase();t.after(()=>db.close());
 await seedCallups(db);
 const player=crypto.randomUUID();
 await asOwner(db,"insert into federation_players values($1,'FECAPA','9','Nom fictici')",[player]);
 await asOwner(db,'update app_private.callup_roster set catalogue_player_id=$1 where id=any($2)',
  [player,[callupIds.starter,callupIds.reinforcement]]);
 await asOwner(db,`insert into app_private.club_callups(fixture_id,team_id,revision,published,players)
  values($1,$2,1,true,jsonb_build_array(jsonb_build_object('id',$3::text),jsonb_build_object('id',$4::text)))`,
  [ID.otherMatch,ID.otherTeam,callupIds.reinforcement,callupIds.ineligible]);
 const read=async user=>(await asUser(db,user,'select public.read_own_players_called_elsewhere($1) data',[ID.team])).rows[0].data;
 const result=await read('coach');
 assert.equal(result.length,1);
 assert.equal(result[0].fixture_id,ID.otherMatch);
 assert.equal(result[0].player,'Jugadora convocada fictícia');
 await assert.rejects(read('alien'),{code:'42501'});
 await assert.rejects(read('delegate'),{code:'42501'});
 await asOwner(db,'update app_private.club_callups set published=false where fixture_id=$1',[ID.otherMatch]);
 assert.deepEqual(await read('coach'),[]);
});
