import {adaptMatchHubData,renderMatchHubView} from './match-hub-views.js';

// Adapted from the C4 club search. The caller supplies its authorized catalogue.
const normalized=value=>String(value??'').normalize('NFD')
 .replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();

export function searchVisibleSportsRows(rows,query,describe){
 const term=normalized(query);
 if(!term)return rows;
 const tokens=term.split(' ');
 return rows.map(row=>{
  const [name,...context]=describe(row);
  const title=normalized(name);
  const text=normalized([name,...context].join(' '));
  const score=!tokens.every(token=>text.includes(token))?0:
   title===term?100:title.startsWith(term)?75:title.includes(term)?50:25;
  return {row,score};
 }).filter(entry=>entry.score>0).sort((a,b)=>b.score-a.score).map(entry=>entry.row);
}

export async function mountAuthorizedMatchHub(root,{db,fixture,club,access,relations=[]}){
 if(!access?.read||access.catalogue_id!==fixture.id||!club?.club_id||access.club_id!==club.club_id)return;
 const verified=fixture.raw_data?.report_status==='verified';
 const report=verified?fixture.raw_data.report_data:null;
 const sides={home:[],away:[]};
 if(verified){
  const {data,error}=await db.from('federation_match_lineups')
   .select('side,display_name,shirt_number').eq('match_id',fixture.id);
  if(!error&&Array.isArray(data))for(const row of data){
   if(Object.hasOwn(sides,row.side)&&row.display_name)sides[row.side].push({
    fullName:row.display_name,dorsal:row.shirt_number
   });
  }
 }
 const teamIds=relations.map(row=>row.federation_team_entries?.club_team_id).filter(Boolean);
 const owned=teamIds.length?await db.from('teams').select('id').eq('club_id',club.club_id).in('id',teamIds):{data:[]};
 const accessible=new Set(owned.error?[]:owned.data?.map(row=>row.id));
 const side=key=>{
  const id=relations.find(row=>row.side===key)?.federation_team_entries?.club_team_id;
  return {id:accessible.has(id)?id:null,clubId:accessible.has(id)?club.club_id:null,
   name:fixture[key+'_team'],crest:fixture.raw_data?.[key+'_crest']};
 };
 const timeline=(Array.isArray(report?.incidents)?report.incidents:[]).map(row=>({
  period:row.period_label,eventType:row.event_type,side:row.side,playerName:row.player_name,
  title:row.label||row.event_type,detail:[row.clock_label,row.outcome||row.score_label].filter(Boolean).join(' · ')
 }));
 const model=adaptMatchHubData({
  id:fixture.id,clubId:club.club_id,homeTeam:side('home'),awayTeam:side('away'),
  competition:{name:club.name},startsAt:fixture.federation_start_at,venue:fixture.venue,
  homeScore:fixture.home_score,awayScore:fixture.away_score,lineups:sides,timeline
 },{clubId:club.club_id,canReadMatchIds:[fixture.id],canReadInternalAnalytics:false,canReadStaff:false});
 if(!model.authorized)return;
 const view={};
 const filters={mhTimelineFilter:'timelineFilter',mhSide:'sideFilter',mhOriginFilter:'originFilter',mhPeriodFilter:'periodFilter'};
 const render=()=>{root.innerHTML=renderMatchHubView(model,view);};
 root.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button)return;
  for(const [attribute,key] of Object.entries(filters)){
   if(!button.dataset[attribute])continue;
   view[key]=button.dataset[attribute];render();
   [...root.querySelectorAll('button')].find(item=>item.dataset[attribute]===view[key])?.focus();
   break;
  }
 });
 render();
 root.closest('details').hidden=false;
}
