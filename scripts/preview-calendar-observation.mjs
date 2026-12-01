import {readFile} from 'node:fs/promises';
import {planCalendarBatch,planCalendarObservation} from './lib/calendar-observation.mjs';

try{
 const [path]=process.argv.slice(2);
 if(!path)throw Error('Ús: node scripts/preview-calendar-observation.mjs <fitxer JSON local>');
 const input=JSON.parse(await readFile(path,'utf8'));
 console.log(JSON.stringify(Object.hasOwn(input,'observations')?planCalendarBatch(input):planCalendarObservation(input),null,2));
}catch(error){
 console.error(error.message);
 process.exitCode=1;
}
