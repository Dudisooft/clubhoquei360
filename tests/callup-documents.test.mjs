import test from 'node:test';
import assert from 'node:assert/strict';
import {ID,asOwner,asUser,createDatabase} from './helpers/stats-db.mjs';
import {callupIds,seedCallups} from './helpers/callup-db.mjs';

test('only published, scoped call-ups reveal their own private test document',async t=>{
 const db=await createDatabase();
 t.after(()=>db.close());
 await seedCallups(db);
 const fixture=callupIds.catalogueMatch, player=callupIds.starter;
 const pdf=Buffer.from('%PDF-1.4\n% DOCUMENT FICTICI PER A PROVES\n%%EOF','utf8');
 await asOwner(db,`insert into app_private.club_callups(fixture_id,team_id,revision,published,players)
  values($1,$2,1,true,jsonb_build_array(jsonb_build_object('id',$3::text,'full_name','Jugador fictici')))`,[fixture,ID.team,player]);
 await asOwner(db,'insert into app_private.player_federation_documents(club_id,player_id,pdf) values($1,$2,$3)',[ID.club,player,pdf]);
 const read=async(who,which=null)=>(await asUser(db,who,
  'select public.callup_federation_documents($1,$2,$3) documents',[fixture,ID.team,which])).rows[0].documents;
 assert.deepEqual(await read('delegate'),[{id:player,name:'Jugador fictici',available:true,pdf:null}]);
 assert.deepEqual(Buffer.from((await read('delegate',player))[0].pdf,'base64'),pdf);
 await assert.rejects(read('alien',player),{code:'42501'});
 await assert.rejects(read('delegate',ID.player),{code:'42501'});
 await assert.rejects(asUser(db,'delegate','select pdf from app_private.player_federation_documents'),{code:'42501'});
 await asOwner(db,'update app_private.club_callups set published=false where fixture_id=$1',[fixture]);
 await assert.rejects(read('delegate',player),{code:'42501'});
});
