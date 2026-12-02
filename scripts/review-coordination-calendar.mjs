import {readFile} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {calendarSources} from '../calendar-coordination-defaults.js';
import {coordinationFixtures} from '../calendar-coordination.js';
import {inspectCoordinationCalendar,scheduleCoordinationReview,CoordinationAuthorizationError} from './lib/coordination-calendar-worker.mjs';
import {compareCalendarSources} from './lib/calendar-source-conflicts.mjs';

try{
 const [path,mode]=process.argv.slice(2);
 if(!path)throw Error();
 if(mode!==undefined&&mode!=='--scheduled')throw Error();
 const run=async()=>{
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
 return result;
 };
 if(mode==='--scheduled'){
  const stop=new AbortController();
  for(const name of ['SIGINT','SIGTERM'])process.once(name,()=>stop.abort());
  await scheduleCoordinationReview({run,signal:stop.signal,report:result=>console.log(JSON.stringify(result)),
   wait:minutes=>delay(minutes*60000,undefined,{signal:stop.signal}).catch(error=>{
    if(error.name!=='AbortError')throw error;
   })});
 }else console.log(JSON.stringify(await run(),null,2));
}catch(error){
 console.error(error instanceof CoordinationAuthorizationError?error.message:
  'Revisió incompleta. Comprova l’entrada local, el club i l’autorització de lectura.');
 process.exitCode=1;
}
