import {readFile} from 'node:fs/promises';
import {planCalendarBatch,planCalendarObservation} from './lib/calendar-observation.mjs';
import {previewIcsCalendar} from './lib/ics-calendar-observation.mjs';
import {compareCalendarSources} from './lib/calendar-source-conflicts.mjs';

try{
 const [path,icsPath,previousIcsPath]=process.argv.slice(2);
 if(!path)throw Error('Ús: node scripts/preview-calendar-observation.mjs <fitxer JSON local>');
 const input=JSON.parse(await readFile(path,'utf8'));
 const preview=icsPath
  ? previewIcsCalendar({...input,text:await readFile(icsPath,'utf8'),bindings:new Map(Object.entries(input.bindings||{})),
   ...(previousIcsPath?{previousText:await readFile(previousIcsPath,'utf8')}:{})})
  : Object.hasOwn(input,'observations')?planCalendarBatch(input):planCalendarObservation(input);
 if(icsPath&&input.priorObservations)
  preview.conflicts=compareCalendarSources([...input.priorObservations,...preview.evidence]);
 console.log(JSON.stringify(preview,null,2));
}catch(error){
 console.error(error.message);
 process.exitCode=1;
}
