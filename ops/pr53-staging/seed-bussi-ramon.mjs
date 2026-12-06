import fs from 'node:fs';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {sql,work} from './runtime.mjs';

const path=join(work,'bussi-ramon-fixture.json');
const alreadySeeded=fs.existsSync(path);
const f=JSON.parse(fs.readFileSync(join(work,'fixture.json'),'utf8'));
const accounts=JSON.parse(fs.readFileSync(join(work,'accounts-private.json'),'utf8'));
const scenarios=[
 {team:f.teams[0],source:f.teams[1],coordinator:'coordinator',delegate:'delegate',other:f.teams[2]},
 {team:f.teams[3],source:null,coordinator:'ordinary',delegate:'otherclub',other:f.teams[0]}
];
const statements=[];
for(const scenario of scenarios){
 const {team,source}=scenario;
 const original=team.future;
 team.future=randomUUID();
 statements.push(`insert into public.federation_matches(id,group_id,external_match_id,home_team,away_team,federation_start_at,venue,raw_data,match_fingerprint)
  select '${team.future}',group_id,'${team.future}',home_team,away_team,date_trunc('hour',now())+interval '2 days','Pavelló FICTICI',raw_data||'{"data_layer":"public_federation","source_url":"https://www.hoqueipatins.fecapa.cat/?fixture=FICTICI"}','FECAPA:2026:${team.future}:'||(raw_data->>'home_team_id')||':'||(raw_data->>'away_team_id')
  from public.federation_matches where id='${original}';
  insert into public.federation_match_teams(match_id,entry_id,side)
  select '${team.future}',entry_id,side from public.federation_match_teams where match_id='${original}';`);
 if(alreadySeeded)continue;
 const first=randomUUID(),second=randomUUID();
 statements.push(`update public.teams set age_group='youth',age_group_source='Escenari fictici GoTrue' where id='${team.id}';
  update public.federation_matches set venue='Pavelló FICTICI' where id='${team.future}';
  insert into app_private.callup_roster(id,team_id,full_name,dorsal,position)
  values('${first}','${team.id}','Titular FICTICI','7','field'),
        ('${second}','${source?.id||team.id}','Segon FICTICI','07','field');`);
 if(source)statements.push(`insert into app_private.callup_eligibility(team_id,player_id) values('${team.id}','${second}');`);
 if(scenario.coordinator==='ordinary')statements.push(`insert into public.club_memberships(club_id,user_id,role)
  values('${team.club_id}','${accounts.ordinary.id}','general_coordinator');`);
}
sql('begin;'+statements.join('\n')+'commit;');
fs.writeFileSync(path,JSON.stringify(scenarios),{mode:0o600});
console.log('Two isolated fictional club scenarios seeded.');
