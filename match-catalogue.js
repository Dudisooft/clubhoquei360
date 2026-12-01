import {excludedCompetitions,excludedMatches,excludePilotClub} from './pilot-visibility.js';

export async function loadMatchCatalogue(db, {operational = false, calendarOnly = false} = {}) {
 const tables={clubs:'clubs',seasons:'seasons',competitions:'federation_competitions',teams:'teams',
  groups:'federation_groups',entries:'federation_team_entries',fixtures:'federation_matches',links:'federation_match_teams'};
 if(operational)Object.assign(tables,{matches:'pilot_matches',sources:'federation_match_sources',contexts:'basic_match_contexts',ownerships:'stats_matches'});
 const fields=calendarOnly?{
  clubs:'id,name',seasons:'id,label',teams:'id,club_id,season_id,name',
  competitions:'id,club_id,season_id,federation,name,external_competition_id',
  groups:'id,competition_id,external_group_id',entries:'id,competition_id,club_team_id,external_team_id',
  fixtures:'id,group_id,home_team,away_team,federation_start_at,external_match_id,round_label,home_id:raw_data->>home_team_id,away_id:raw_data->>away_team_id',
  links:'match_id,entry_id,side'
 }:{};
 const result=Object.fromEntries(await Promise.all(Object.entries(tables).map(async ([name,table])=>{
  const rows=[];
  const key=name==='sources'||name==='links'||name==='ownerships'?'match_id':'id';
  for(let offset=0;;offset+=500){
   let query=db.from(table).select(fields[name]||'*').order(key);
   if(name==='links')query=query.order('entry_id');
   const {data,error}=await query.range(offset,offset+499);
   if(error)throw error;
   rows.push(...data);
   if(data.length<500)return [name,rows];
  }
 })));
 result.teams=result.teams.filter(excludePilotClub);
 result.seasons=result.seasons.filter(excludePilotClub);
 result.competitions=result.competitions.filter(row=>!excludedCompetitions.has(row.id));
 for(const name of ['fixtures','matches']){
  if(result[name])result[name]=result[name].filter(row=>!excludedMatches.has(row.id));
 }
 return result;
}
