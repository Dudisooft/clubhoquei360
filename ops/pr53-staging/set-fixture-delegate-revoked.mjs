import fs from 'node:fs';
import {join} from 'node:path';
import {work,sql} from './runtime.mjs';

const [phase,position]=process.argv.slice(2);
if(!['revoke','restore','operator'].includes(phase)||!['0','1'].includes(position))throw Error('Use a fixture index and explicit action.');
const {team,delegate}=JSON.parse(fs.readFileSync(join(work,'bussi-ramon-fixture.json'),'utf8'))[Number(position)];
const account=JSON.parse(fs.readFileSync(join(work,'accounts-private.json'),'utf8'))[delegate];
if(!account.email.endsWith('@pr53.invalid'))throw Error('Only fictional accounts.');
for(const id of [team.id,team.club_id,team.future,account.id])if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('Invalid fixture identifier.');
if(phase==='operator'){
 const outcome=sql(`insert into public.pilot_members(match_id,user_id,role)
  select b.pilot_match_id,'${account.id}','operator' from public.basic_match_contexts b
  join public.stats_matches s on s.match_id=b.pilot_match_id where b.catalogue_match_id='${team.future}'
   and not b.practice and s.club_id='${team.club_id}' and s.home_team_id='${team.id}'
  returning role;`);
 if(!outcome.includes('operator'))throw Error('Missing isolated match context.');
 process.exit(0);
}
sql(`begin;
 do $$ begin
  if (select project_id from app_private.pr53_identity)<>'clubhoquei360-pr53-local' then raise exception 'Wrong project';end if;
 end $$;
 update public.club_memberships set revoked_at=${phase==='revoke'?'clock_timestamp()':'null'}
 where team_id='${team.id}' and club_id='${team.club_id}' and user_id='${account.id}' and role='delegate';
 commit;`);
