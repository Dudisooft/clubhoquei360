import test from 'node:test';
import assert from 'node:assert/strict';
import {createDatabase,ID,asOwner,asUser} from './helpers/stats-db.mjs';
import {seedCallups,callupIds} from './helpers/callup-db.mjs';

test('real person overlap spans roster IDs only within the club and season',async t=>{
 const db=await createDatabase();t.after(()=>db.close());
 await seedCallups(db);
 const {starter,ineligible,reinforcement}=callupIds;
 const identity=crypto.randomUUID();
 await asOwner(db,"insert into public.federation_players values($1,'FECAPA','99','Identitat fictícia')",[identity]);
 await asOwner(db,'update app_private.callup_roster set catalogue_player_id=$1 where id=any($2)',[identity,[starter,ineligible]]);
 await asOwner(db,`insert into app_private.club_callups(fixture_id,team_id,revision,published,players)
  values($1,$2,1,true,jsonb_build_array(jsonb_build_object('id',$3::text)))`,[ID.match,ID.team,starter]);
 const query=`select app_private.callup_overlaps($1,$2,
  (select starts_at from public.pilot_matches where id=$1),$3) ids`;
 const params=[ID.otherMatch,ID.club,[ineligible,reinforcement]];
 assert.deepEqual((await asOwner(db,query,params)).rows[0].ids,[ineligible]);
 await assert.rejects(asUser(db,'alien',query,params),{code:'42501'});
 await asOwner(db,'update public.teams set season_id=$1 where id=$2',[crypto.randomUUID(),ID.otherTeam]);
 assert.deepEqual((await asOwner(db,query,params)).rows[0].ids,[]);
});
