import test from 'node:test';
import assert from 'node:assert/strict';
import {asOwner,asUser,createDatabase,ID} from './helpers/stats-db.mjs';

test('verified venue choices persist across teams and isolate ordinary clubs',async()=>{
 const db=await createDatabase();
 const host={id:'61000000-0000-4000-8000-000000000001',group:'61000000-0000-4000-8000-000000000002'};
 const second={club:'62000000-0000-4000-8000-000000000001',season:'62000000-0000-4000-8000-000000000002',
  team:'62000000-0000-4000-8000-000000000003',comp:'62000000-0000-4000-8000-000000000004',
  group:'62000000-0000-4000-8000-000000000005'};
 const fixtures=['63000000-0000-4000-8000-000000000001','63000000-0000-4000-8000-000000000002','63000000-0000-4000-8000-000000000003'];
 const entries=fixtures.map(id=>id.replace('630','640'));
 const read=async(who,id)=>(await asUser(db,who,'select public.read_match_venues($1) data',[id])).rows[0].data;
 const save=async(who,id,name,status,assign,venue=null)=>(await asUser(db,who,
  'select public.save_match_venue($1,$2,$3,$4,$5,$6,$7) data',
  [id,name,'Adreça fictícia','https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(name),status,assign,venue])).rows[0].data;
 try{
  await asOwner(db,"insert into public.clubs(id,name) values($1,'Altre club fictici')",[second.club]);
  await asOwner(db,"insert into public.teams(id,club_id,season_id,name) values($1,$2,$3,'Altre equip fictici')",[second.team,second.club,second.season]);
  await asOwner(db,"insert into public.federation_competitions values($1,$2,$3,'FECAPA','999'),($4,$5,$6,'FECAPA','999')",
   [host.id,ID.club,ID.season,second.comp,second.club,second.season]);
  await asOwner(db,'insert into public.federation_groups values($1,$2),($3,$4)',[host.group,host.id,second.group,second.comp]);
  for(const [i,id] of fixtures.entries()){
   const group=i===2?second.group:host.group,comp=i===2?second.comp:host.id;
   const team=[ID.team,ID.otherTeam,second.team][i];
   await asOwner(db,"insert into public.federation_matches(id,group_id,home_team,raw_data) values($1,$2,'Club amfitrió fictici',$3)",
    [id,group,{home_team_id:String(10+i),home_club_id:'55'}]);
   await asOwner(db,"insert into public.federation_team_entries(id,club_team_id,competition_id,external_team_id) values($1,$2,$3,'10')",[entries[i],team,comp]);
   await asOwner(db,"insert into public.federation_match_teams values($1,$2,'away')",[id,entries[i]]);
  }
  await asOwner(db,"insert into public.club_memberships values($1,$2,$3,'delegate'),($4,$2,$5,'delegate'),($6,$7,$8,'delegate')",
   [ID.delegate,ID.club,ID.team,ID.coach,ID.otherTeam,ID.alien,second.club,second.team]);
  const usual=await save('delegate',fixtures[0],'Habitual fictici','usual',true);
  assert.equal(usual.host_name,'Club amfitrió fictici');
  assert.equal(usual.options[0].selected,true);
  const reuse=await read('coach',fixtures[1]);
  assert.equal(reuse.options[0].id,usual.options[0].id);
  assert.equal(reuse.options[0].selected,false);
  assert.deepEqual((await read('alien',fixtures[2])).options,[]);
  await assert.rejects(read('alien',fixtures[0]),/Partit no autoritzat/);
  await assert.rejects(save('alien',fixtures[2],'Habitual fictici','alternative',true,usual.options[0].id),/Pavelló no autoritzat/);
  const alternative=await save('coach',fixtures[1],'Alternatiu fictici','alternative',true);
  const selected=alternative.options.find(v=>v.selected);
  assert.equal(selected.status,'alternative');
  await save('coach',fixtures[1],'Alternatiu fictici','closed',false,selected.id);
  assert.equal((await read('coach',fixtures[1])).options.find(v=>v.selected).status,'closed');
  assert.equal((await read('delegate',fixtures[0])).options.find(v=>v.selected).status,'usual');
  await assert.rejects(asUser(db,'delegate','select * from app_private.club_venues'),/permission denied/);
  assert.equal((await asOwner(db,"select has_function_privilege('anon','public.read_match_venues(uuid)','EXECUTE') allowed")).rows[0].allowed,false);
 }finally{await db.close();}
});
