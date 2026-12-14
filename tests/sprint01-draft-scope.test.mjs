import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {asOwner, asUser, createDatabase, ID} from './helpers/stats-db.mjs';
import {seedCallups, callupIds} from './helpers/callup-db.mjs';

test('draft export checks the selected role and current club grant on every request', async t=>{
 const db=await createDatabase();
 t.after(()=>db.close());
 await seedCallups(db);
 await asOwner(db,`create or replace function app_private.is_platform_superadmin()
  returns boolean language sql stable security definer set search_path='' as
  $$ select auth.uid()='${ID.principal}'::uuid $$`);
 const monday=(await asOwner(db,"select date_trunc('week',starts_at at time zone 'Europe/Madrid')::date as monday from public.pilot_matches where id=$1",[ID.match])).rows[0].monday;
 const read=user=>asUser(db,user,'select public.read_callup_week_draft_export($1,$2) as items',[monday,ID.club]);
 await asUser(db,'secondary','select public.save_club_callup_with_staff($1,$2,0,$3,false,$4)',
  [ID.match,ID.team,[callupIds.starter],JSON.stringify({delegates:['Test']})]);
 for(const user of ['manager','principal','external','coach','delegate','alien']){
  await assert.rejects(read(user),{code:'42501'});
 }
 await asOwner(db,"insert into club_memberships(user_id,club_id,team_id,role) values($1,$2,$3,'delegate')",
  [ID.secondary,ID.club,ID.team]);
 await asUser(db,'secondary',"select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:crypto.randomUUID()})]);
 const choose=role=>asUser(db,'secondary','select public.set_callup_publication_role($1,null,$2)',[ID.club,role]);
 await assert.rejects(read('secondary'),{code:'42501'});
 await choose('delegate');
 await assert.rejects(read('secondary'),{code:'42501'});
 await choose('general_coordinator');
 assert.equal((await read('secondary')).rows[0].items.length,1);
 await asOwner(db,"update club_memberships set revoked_at=now() where user_id=$1 and role='general_coordinator'",[ID.secondary]);
 await assert.rejects(read('secondary'),{code:'42501'});
 await choose('delegate');
 await asUser(db,'secondary','select public.read_callup_team_roster($1)',[ID.team]);
 await asOwner(db,'select 1');
 await db.exec(readFileSync(new URL('../ops/sprint01/rollback-weekly-draft.sql',import.meta.url),'utf8'));
 assert.equal((await db.query("select count(*)::int as n from pg_proc where proname='read_callup_week_draft_export'")).rows[0].n,0);
 assert.equal((await db.query('select published from app_private.club_callups where fixture_id=$1',[ID.match])).rows[0].published,false);
 await db.exec(readFileSync(new URL('../supabase/migrations/20261208153000_weekly_draft_xlsx_export.sql',import.meta.url),'utf8'));
 await assert.rejects(read('secondary'),{code:'42501'});
});
