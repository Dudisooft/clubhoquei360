import {calendarSources} from './calendar-coordination-defaults.js';

const templates=new Map(calendarSources.map(source=>[source.clubId,{
 blocks:[source.teams.slice(0,17),source.teams.slice(17)],
 slots:10
}]));
const format=new Intl.DateTimeFormat('ca-ES',{
 timeZone:'Europe/Madrid',weekday:'short',day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'
});
const participantText=p=>[p.dorsal==null?'':'#'+p.dorsal,p.full_name,
 p.reinforcement?'(reforç'+(p.origin_team?' · '+p.origin_team:'')+')':''].filter(Boolean).join(' ');

export function clubWeeklyCallupLayout(club,week,fixtures,authorizedTeamIds){
 const template=templates.get(club);
 if(!template)return null;
 const authorized=new Set(authorizedTeamIds);
 const groups=new Map();
 for(const f of fixtures){
  if(f.club_id!==club||!authorized.has(f.team_id)||f.published!==true||!f.published_players?.length)continue;
  if(!groups.has(f.team_id))groups.set(f.team_id,[]);
  groups.get(f.team_id).push(f);
 }
 const configured=template.blocks.flat();
 const extra=[...groups].filter(([id])=>!configured.some(team=>team.teamId===id))
  .map(([teamId,matches])=>({teamId,header:matches[0].team_name}));
 const rows=[['Convocatòries · setmana del '+week],[]],headers=[0],labels=[];
 for(const raw of [...template.blocks,extra]){
  const block=raw.filter(t=>authorized.has(t.teamId));
  if(!block.length)continue;
  const columns=block.map(t=>[...groups.get(t.teamId)||[]].sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)));
  const rounds=Math.max(1,...columns.map(matches=>matches.length));
  for(let i=0;i<rounds;i++){
   const games=columns.map(matches=>matches[i]);
   const line=(label,select)=>{labels.push(rows.length);rows.push([label,...games.map(game=>game?select(game):'')]);};
   headers.push(rows.length);
   rows.push(['',...block.map(t=>t.header)]);
   line('Partit',f=>[f.home_team,f.away_team].filter(Boolean).join(' – '));
   line('Hora',f=>Number.isFinite(Date.parse(f.starts_at))?format.format(new Date(f.starts_at)):'');
   const count=Math.max(template.slots,...games.map(f=>f?.published_players.length||0));
   for(let j=0;j<count;j++){
    line(String(j+1),f=>f.published_players[j]?participantText(f.published_players[j]):'');
   }
   line('E',f=>(f.published_staff?.coaches||[]).join(' · '));
   line('D',f=>(f.published_staff?.delegates||[]).join(' · '));
   line('Info',f=>[f.venue,f.competition_name,f.round].filter(Boolean).join(' · '));
   rows.push([],[]);
  }
 }
 return {rows,headers,labels,matrix:true};
}

export function clubWeeklyDraftCallupLayout(club,week,fixtures,authorizedTeamIds){
 const template=templates.get(club);
 if(!template)return null;
 const authorized=new Set(authorizedTeamIds);
 const groups=new Map();
 for(const f of fixtures){
  if(f.club_id!==club||!authorized.has(f.team_id)||f.published!==false||!f.draft_players?.length)continue;
  if(!groups.has(f.team_id))groups.set(f.team_id,[]);
  groups.get(f.team_id).push(f);
 }
 if(!groups.size)return null;
 const configured=template.blocks.flat();
 const extra=[...groups].filter(([id])=>!configured.some(team=>team.teamId===id))
  .map(([teamId,matches])=>({teamId,header:matches[0].team_name}));
 const rows=[
  ['ESBORRANY — Convocatòries · setmana del '+week+' (NO PUBLICAT)'],
  ['ESBORRANY: Document de treball intern. No publicat ni notificat als delegats.'],
  []
 ],headers=[],labels=[];
 for(const raw of [...template.blocks,extra]){
  const block=raw.filter(t=>authorized.has(t.teamId));
  if(!block.length)continue;
  const columns=block.map(t=>[...groups.get(t.teamId)||[]].sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at)));
  const rounds=Math.max(1,...columns.map(matches=>matches.length));
  for(let i=0;i<rounds;i++){
   const games=columns.map(matches=>matches[i]);
   const line=(label,select)=>{labels.push(rows.length);rows.push([label,...games.map(game=>game?select(game):'')]);};
   headers.push(rows.length);
   rows.push(['',...block.map(t=>t.header)]);
   line('Estat',()=>'ESBORRANY');
   line('Partit',f=>[f.home_team,f.away_team].filter(Boolean).join(' – '));
   line('Hora',f=>Number.isFinite(Date.parse(f.starts_at))?format.format(new Date(f.starts_at)):'');
   const count=Math.max(template.slots,...games.map(f=>f?.draft_players.length||0));
   for(let j=0;j<count;j++){
    line(String(j+1),f=>f.draft_players[j]?participantText(f.draft_players[j]):'');
   }
   line('E',f=>(f.draft_staff?.coaches||[]).join(' · '));
   line('D',f=>(f.draft_staff?.delegates||[]).join(' · '));
   line('Info',f=>[f.venue,f.competition_name,f.round].filter(Boolean).join(' · '));
   rows.push([],[]);
  }
 }
 return {rows,headers,labels,draftBannerRows:[0,1],sheetName:'ESBORRANY '+week,matrix:true};
}
