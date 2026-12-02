import {readFile} from 'node:fs/promises';
import {calendarSources} from '../calendar-coordination-defaults.js';
import {coordinationFixtures} from '../calendar-coordination.js';
import {inspectCoordinationCalendar} from './lib/coordination-calendar-worker.mjs';
import {compareCalendarSources} from './lib/calendar-source-conflicts.mjs';

try{
 const [path]=process.argv.slice(2);
 if(!path)throw Error();
 const input=JSON.parse(await readFile(path,'utf8'));
 const config=calendarSources.find(source=>source.clubId===input.clubId&&source.seasonId===input.seasonId);
 if(!config)throw Error();
 const fixtures=coordinationFixtures(input.catalogue,config);
 const result=await inspectCoordinationCalendar({config,fixtures,manual:input.manual,
  previousTabs:input.previousTabs,cadence:input.cadence,enabled:process.env.CH360_COORDINATION_READ==='1',
  oauth:{clientId:process.env.CH360_GOOGLE_CLIENT_ID,clientSecret:process.env.CH360_GOOGLE_CLIENT_SECRET,
   refreshToken:process.env.CH360_GOOGLE_REFRESH_TOKEN}});
 if(result.observations)result.conflicts=compareCalendarSources([
  ...(input.priorObservations??[]),...result.observations.map(row=>({matchId:row.matchId,source:'club_sheet',values:row.values}))
 ]);
 console.log(JSON.stringify(result,null,2));
}catch{
 console.error('Revisió incompleta. Comprova l’entrada local, el club i l’autorització de lectura.');
 process.exitCode=1;
}
