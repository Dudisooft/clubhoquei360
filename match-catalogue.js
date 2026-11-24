import {excludedCompetitions,excludedMatches,excludePilotClub} from './pilot-visibility.js';

export async function loadMatchCatalogue(db, {operational = false} = {}) {
 const tables={clubs:'clubs',seasons:'seasons',competitions:'federation_competitions',teams:'teams',
  groups:'federation_groups',entries:'federation_team_entries',fixtures:'federation_matches',links:'federation_match_teams'};
 if(operational)Object.assign(tables,{matches:'pilot_matches',sources:'federation_match_sources',contexts:'basic_match_contexts',ownerships:'stats_matches'});
 const result=Object.fromEntries(await Promise.all(Object.entries(tables).map(async ([name,table])=>{
  const rows=[];
  const key=name==='sources'||name==='links'||name==='ownerships'?'match_id':'id';
  for(let offset=0;;offset+=500){
   let query=db.from(table).select('*').order(key);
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
