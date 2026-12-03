import {readFile} from 'node:fs/promises';
import {planCalendarBatch,planCalendarObservation} from './lib/calendar-observation.mjs';
import {previewIcsCalendar} from './lib/ics-calendar-observation.mjs';
import {previewCsvCalendar} from './lib/csv-calendar-observation.mjs';
import {compareCalendarSources} from './lib/calendar-source-conflicts.mjs';

try{
 const [path,capturePath,previousPath]=process.argv.slice(2);
 if(!path)throw Error('Ús: node scripts/preview-calendar-observation.mjs <fitxer JSON local> [captura ICS, CSV o TSV] [captura anterior]');
 const input=JSON.parse(await readFile(path,'utf8'));
 const readCapture=/\.(?:csv|tsv)$/i.test(capturePath??'')?previewCsvCalendar:previewIcsCalendar;
 const preview=capturePath
  ? readCapture({...input,text:await readFile(capturePath,'utf8'),bindings:new Map(Object.entries(input.bindings||{})),
   ...(previousPath?{previousText:await readFile(previousPath,'utf8')}:{})})
  : Object.hasOwn(input,'observations')?planCalendarBatch(input):planCalendarObservation(input);
 if(capturePath&&input.priorObservations)
  preview.conflicts=compareCalendarSources([...input.priorObservations,...preview.evidence]);
 console.log(JSON.stringify(preview,null,2));
}catch(error){
 console.error(error.message);
 process.exitCode=1;
}
