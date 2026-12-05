import test from 'node:test';
import assert from 'node:assert/strict';
import {parseClubCsv} from '../club-csv.js';
import {asOwner,asUser,createDatabase,ID} from './helpers/stats-db.mjs';

test('setup progress aggregates accredited data with the active administration role only',async t=>{
 const db=await createDatabase();
 t.after(()=>db.close());
 const foreign=crypto.randomUUID();
 await asOwner(db,"insert into clubs(id,name) values($1,'Club fictici rival')",[foreign]);
 await asOwner(db,"insert into club_memberships(user_id,club_id,team_id,role) values($1,$2,$3,'coach')",[ID.manager,ID.club,ID.team]);
 await asOwner(db,`insert into app_private.club_venues(club_id,federation,host_key,name,maps_url,status,verified_by)
  values($1,'FECAPA','test','Pavelló fictici','https://maps.google.com/?q=test','verified',$2)`,[ID.club,ID.manager]);
 const competition=crypto.randomUUID(),group=crypto.randomUUID();
 await asOwner(db,"insert into federation_competitions(id,club_id,season_id,federation,external_competition_id) values($1,$2,$3,'FECAPA','fictici')",[competition,ID.club,ID.season]);
 await asOwner(db,'insert into federation_groups(id,competition_id) values($1,$2)',[group,competition]);
 await asOwner(db,`insert into federation_matches(id,group_id,home_team,away_team,raw_data)
  values(gen_random_uuid(),$1,'Equip fictici','Rival fictici','{"report_status":"verified"}')`,[group]);
 await asUser(db,'manager',"select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:crypto.randomUUID()})]);
 const role=role=>asUser(db,'manager','select public.set_callup_publication_role($1,$2,$3)',[ID.club,ID.team,role]);
 const progress=club=>asUser(db,'manager','select public.read_club_setup_progress($1) data',[club]);
 await role('coach');
 await assert.rejects(progress(ID.club),{code:'42501'});
 await role('admin');
 const result=(await progress(ID.club)).rows[0].data;
 assert.equal(result.venues,1);
 assert.equal(result.staff_assignments,0);
 assert.ok(result.access_assignments>0);
 assert.equal(result.catalogue_fixtures,1);
 assert.equal(result.verified_reports,1);
 await assert.rejects(progress(foreign),{code:'42501'});
});

test('CSV accepts quoted delimiters, BOM and CRLF and rejects malformed files',()=>{
 assert.deepEqual(parseClubCsv('\uFEFFnom;dorsal;posicio\r\n"Cognom; Nom";;porteria\r\n','roster'),
  [{nom:'Cognom; Nom',dorsal:'',posicio:'porteria'}]);
 assert.throws(()=>parseClubCsv('nom\n"Sense tancar','clubs'),/cometes/);
 assert.throws(()=>parseClubCsv('nom,categoria\nNom','teams'),/nombre de camps/);
});

test('CSV checks scope, previews without writes, commits once and rejects stale plans',async t=>{
 const db=await createDatabase();
 t.after(()=>db.close());
 await asOwner(db,`create or replace function app_private.is_platform_superadmin()
  returns boolean language sql stable security definer set search_path='' as
  $$ select auth.uid()='${ID.principal}'::uuid $$`);
 await asOwner(db,'insert into club_memberships values ($1,$2,$3,$4)',[ID.secondary,ID.club,ID.team,'section_coordinator']);
 const access=async user=>(await asUser(db,user,'select public.club_setup_access() as result')).rows[0].result;
 assert.equal((await access('principal')).global_admin,true);
 assert.equal((await access('principal')).teams.filter(team=>team.operational).length,0);
 await asOwner(db,"update pilot_matches set starts_at=now()+interval '1 day' where id=$1",[ID.match]);
 const list=await asUser(db,'principal','select public.read_club_callups() as result');
 assert.deepEqual(list.rows[0].result,[]);
 await assert.rejects(asUser(db,'principal',
  "select public.save_club_callup($1,$2,0,'{}',false)",[ID.match,ID.team]),{code:'42501'});
 await assert.rejects(asUser(db,'alien',
  "select public.save_club_callup($1,$2,0,'{}',false)",[ID.match,ID.team]),{code:'42501'});
 assert.deepEqual((await access('alien')).teams,[]);
 assert.deepEqual((await access('secondary')).teams.map(team=>team.id),[ID.team]);
 const load=async (user,kind,scope,rows,preview=null)=>(await asUser(db,user,
  'select public.import_club_csv($1,$2,$3,$4) as result',[kind,scope,JSON.stringify(rows),preview&&JSON.stringify(preview)])).rows[0].result;
 const rows=[{nom:'A B',dorsal:'15',posicio:'pista'},{nom:' a   b ',posicio:'porteria'}];
 await assert.rejects(load('coach','roster',ID.team,rows),{code:'42501'});
 await assert.rejects(load('secondary','roster',ID.otherTeam,rows),{code:'42501'});
 await assert.rejects(load('manager','clubs',null,[{nom:'Club CSV'}]),{code:'42501'});
 const plan=await load('secondary','roster',ID.team,rows);
 assert.deepEqual(plan.map(row=>row.status),['new','repeated']);
 assert.equal((await asOwner(db,'select count(*)::int n from app_private.callup_roster')).rows[0].n,0);
 await load('secondary','roster',ID.team,rows,plan);
 await assert.rejects(load('secondary','roster',ID.team,rows,plan),{code:'40001'});
 assert.equal((await asOwner(db,'select count(*)::int n from app_private.callup_roster')).rows[0].n,1);
 const teams=[{nom:'Sense partits',categoria:'FEM'},{nom:'Sense partits',categoria:'Aleví'}];
 const teamPlan=await load('manager','teams',ID.season,teams);
 assert.deepEqual(teamPlan.map(row=>row.status),['new','new']);
 await load('manager','teams',ID.season,teams,teamPlan);
 await asOwner(db,'insert into club_memberships values ($1,$2,null,$3)',[ID.manager,ID.club,'general_coordinator']);
 await asUser(db,'manager',"select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:crypto.randomUUID()})]);
 await asUser(db,'manager','select public.set_callup_publication_role($1,$2,$3)',[ID.club,ID.team,'general_coordinator']);
 assert.ok((await access('manager')).teams.some(team=>team.team_name==='Sense partits'&&team.operational));
 const clubs=[{nom:'Club CSV'}];
 await load('principal','clubs',null,clubs,await load('principal','clubs',null,clubs));
 const club=(await asOwner(db,"select id from public.clubs where name='Club CSV'")).rows[0];
 const seasons=[{nom:'2026/27',inici:'2026-09-01',fi:'2027-06-30'}];
 await assert.rejects(load('principal','seasons',club.id,seasons),{code:'42501'});
 assert.deepEqual((await access('principal')).seasons,[]);
});
