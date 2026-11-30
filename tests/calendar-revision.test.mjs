import test from 'node:test';
import assert from 'node:assert/strict';
import {ID,asOwner,asUser,createDatabase} from './helpers/stats-db.mjs';
import {callupIds,seedCallups} from './helpers/callup-db.mjs';

const fixture=callupIds.catalogueMatch;
const correction='select public.match_calendar_correct($1,$2,$3,$4) result';
const state='select public.match_calendar_state($1) result';
const ingest='select public.calendar_ingest_observation($1,$2,$3,$4,$5) result';
const firstClubCompetition='71000000-0000-4000-8000-000000000008';

test('calendar records a confirmed provisional reprogramming without editing the published call-up',async t=>{
 const db=await createDatabase();
 t.after(()=>db.close());
 await seedCallups(db);
 await asOwner(db,"update public.federation_matches set federation_start_at='2026-12-03T19:00:00Z',venue='Pavelló habitual fictici' where id=$1",[fixture]);
 await asOwner(db,`insert into app_private.club_callups(fixture_id,team_id,revision,published,players)
  values($1,$2,2,true,jsonb_build_array(jsonb_build_object('id',$3::text))),
  ($4,$5,1,true,jsonb_build_array(jsonb_build_object('id',$3::text)))`,
 [fixture,ID.team,callupIds.starter,ID.otherMatch,ID.otherTeam]);
 await asOwner(db,"update pilot_matches set starts_at='2026-12-04T20:30:00Z' where id=$1",[ID.otherMatch]);
 const save=[fixture,0,JSON.stringify({local_starts_at:'2026-12-04T21:00',venue:'Pavelló provisional fictici',status:'rescheduled'}),'Ajornament de prova'];
 await assert.rejects(asUser(db,'delegate',correction,save),{code:'42501'});
 await assert.rejects(asUser(db,'external',correction,[fixture,0,JSON.stringify({local_starts_at:'2026-10-25T02:30'}),'Ambigüitat de prova']),{code:'22023'});
 const result=(await asUser(db,'external',correction,save)).rows[0].result;
 assert.equal(result.official.status,'scheduled');
 assert.equal(Date.parse(result.official.starts_at),Date.parse('2026-12-03T19:00Z'));
 assert.equal(Date.parse(result.effective.starts_at),Date.parse('2026-12-04T20:00Z'));
 assert.equal(result.effective.status,'rescheduled');
 assert.equal(result.changes[0].previous.venue,'Pavelló habitual fictici');
 assert.equal(result.changes[0].by,ID.external);
 assert.equal(result.reviews[0].overlap_count,1);
 assert.equal(result.review_required,true);
 const [view,saved]=await Promise.all([
  asOwner(db,'select starts_at from app_private.callup_catalogue_fixtures where fixture_id=$1',[fixture]),
  asOwner(db,'select revision,published,players from app_private.club_callups where fixture_id=$1',[fixture])
 ]);
 assert.equal(+view.rows[0].starts_at,Date.parse('2026-12-04T20:00Z'));
 assert.deepEqual(saved.rows[0],{revision:2,published:true,players:[{id:callupIds.starter}]});
 assert.equal((await asUser(db,'delegate',state,[fixture])).rows[0].result.review_required,true);
 assert.equal((await asUser(db,'delegate','select public.match_calendar_notices($1) result',[[fixture]])).rows[0].result.length,1);
 await assert.rejects(asUser(db,'delegate','select public.match_calendar_acknowledge($1,$2,1)',[fixture,ID.team]),{code:'42501'});
 const acknowledged=(await asUser(db,'external','select public.match_calendar_acknowledge($1,$2,1) result',[fixture,ID.team])).rows[0].result;
 assert.equal(acknowledged.review_required,false);
 await assert.rejects(asUser(db,'external',correction,save),{code:'40001'});
});

test('federation calendar resolves within competition, preserves manual values and rejects alternate or unauthorized writes',async t=>{
 const db=await createDatabase();
 t.after(()=>db.close());
 await seedCallups(db);
 const otherClub=crypto.randomUUID(),otherSeason=crypto.randomUUID(),otherTeam=crypto.randomUUID(),
  otherComp=crypto.randomUUID(),otherGroup=crypto.randomUUID(),otherEntry=crypto.randomUUID(),otherMatch=crypto.randomUUID();
 await asOwner(db,"insert into public.clubs(id,name) values($1,'Altre club fictici')",[otherClub]);
 await asOwner(db,"insert into public.seasons(id,club_id,label) values($1,$2,'2026/27')",[otherSeason,otherClub]);
 await asOwner(db,"insert into public.teams(id,club_id,season_id,name) values($1,$2,$3,'Altre equip fictici')",[otherTeam,otherClub,otherSeason]);
 await asOwner(db,"insert into public.club_memberships values($1,$2,$3,'delegate')",[ID.alien,otherClub,otherTeam]);
 await asOwner(db,"insert into public.federation_competitions values($1,$2,$3,'FECAPA','fictici')",[otherComp,otherClub,otherSeason]);
 await asOwner(db,"insert into public.federation_groups values($1,$2)",[otherGroup,otherComp]);
 await asOwner(db,"insert into public.federation_team_entries(id,club_team_id,competition_id) values($1,$2,$3)",[otherEntry,otherTeam,otherComp]);
 await asOwner(db,"insert into public.federation_matches(id,group_id,external_match_id,venue) values($1,$2,'REF-FICTICI','Altre pavelló')",[otherMatch,otherGroup]);
 await asOwner(db,"insert into public.federation_match_teams values($1,$2,'home')",[otherMatch,otherEntry]);
 await asOwner(db,"update public.federation_matches set external_match_id='REF-FICTICI', venue='Pavelló federatiu' where id=$1",[fixture]);
 await assert.rejects(asUser(db,'alien',state,[fixture]),{code:'42501'});
 await assert.rejects(asUser(db,'external',state,[otherMatch]),{code:'42501'});
 assert.deepEqual((await asUser(db,'alien','select public.match_calendar_notices($1) result',[[fixture]])).rows[0].result,[]);
 await assert.rejects(asUser(db,'external',correction,[otherMatch,0,'{}','Intent fora de club']),{code:'42501'});
 await assert.rejects(asUser(db,'external',"insert into app_private.calendar_match_state(match_id) values($1)",[fixture]),{code:'42501'});
 await assert.rejects(asUser(db,'external',ingest,[firstClubCompetition,'REF-FICTICI','fictici',new Date(),'{"status":"suspended"}']),{code:'42501'});
 await db.exec('reset role; set role anon');
 await assert.rejects(db.query(state,[fixture]),{code:'42501'});
 const official=async (source,offset,patch)=>{
  await db.exec('reset role; set role service_role');
  return (await db.query(ingest,[firstClubCompetition,'REF-FICTICI',source,new Date(Date.now()+offset),JSON.stringify(patch)])).rows[0].result;
 };
 await assert.rejects(official('fictici',0,{status:'suspended'}),{code:'42501'});
 await asOwner(db,"insert into app_private.calendar_source_scopes values($1,'fictici',true,true),($1,'alternativa',true,false)",[firstClubCompetition]);
 await asUser(db,'manager',correction,[fixture,0,'{"venue":"Pavelló alternatiu"}','Ajust manual de prova']);
 const first=await official('fictici',0,{starts_at:'2026-12-04T21:00:00+01:00',status:'rescheduled',venue:'Pavelló nou oficial'});
 assert.equal(first.result,'accepted');
 assert.equal(first.match_id,fixture);
 const alternate=await official('alternativa',1000,{status:'suspended'});
 assert.equal(alternate.result,'discrepancy');
 const active=(await asUser(db,'delegate',state,[fixture])).rows[0].result;
 assert.equal(active.effective.venue,'Pavelló alternatiu');
 assert.equal(active.official.venue,'Pavelló nou oficial');
 assert.equal(active.official.status,'rescheduled');
 assert.equal(active.discrepancies,1);
 assert.equal((await asUser(db,'alien',state,[otherMatch])).rows[0].result.effective.venue,'Altre pavelló');
 assert.equal((await asOwner(db,"select count(*)::int n from public.federation_matches where external_match_id='REF-FICTICI'")).rows[0].n,2);
});
