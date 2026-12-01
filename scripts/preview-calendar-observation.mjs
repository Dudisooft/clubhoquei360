import {readFile} from 'node:fs/promises';
import {planCalendarObservation} from './lib/calendar-observation.mjs';

try{
 const [path]=process.argv.slice(2);
 if(!path)throw Error('Ús: node scripts/preview-calendar-observation.mjs <fitxer JSON local>');
 const input=JSON.parse(await readFile(path,'utf8'));
 console.log(JSON.stringify(planCalendarObservation(input),null,2));
}catch(error){
 console.error(error.message);
 process.exitCode=1;
}
