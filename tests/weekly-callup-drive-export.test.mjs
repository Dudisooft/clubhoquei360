import assert from 'node:assert/strict';
import test from 'node:test';
import {planWeeklyDriveExport,exportWeeklyToDrive} from '../scripts/lib/weekly-callup-drive-export.mjs';

test('Drive export plans one scoped workbook, protects overwrites and journals uncertain writes',async()=>{
 const workbook=new Blob(['fictici']);
 const entries=[];
 const journal={withLock:(_key,operation)=>operation(),begin:entry=>{entries.push(entry);return entries.length;},
  finish:(_operation,result)=>entries.push(result)};
 let files=[],writes=0,fail=false;
 const drive={findWeeklyFiles:async()=>files,writeWeeklyFile:async({plan})=>{
  writes++;
  if(fail)throw Error('Timeout fictici');
  files=[{id:'one',version:String(writes),checksum:plan.checksum}];
  return files[0];
 }};
 const args={drive,club:'club',week:'2026-11-30',folder:'selected',workbook};
 const initial=await planWeeklyDriveExport(args);
 await exportWeeklyToDrive({...args,journal,actor:'coordinator',expected:initial});
 assert.equal((await planWeeklyDriveExport(args)).action,'unchanged');
 await assert.rejects(exportWeeklyToDrive({...args,journal,actor:'coordinator',expected:initial}),/ha canviat/);
 const changed={...args,workbook:new Blob(['nova versió'])};
 const replacement=await planWeeklyDriveExport(changed);
 await assert.rejects(exportWeeklyToDrive({...changed,journal,actor:'coordinator',expected:replacement}),/Confirma/);
 assert.equal(writes,1);
 fail=true;
 await assert.rejects(exportWeeklyToDrive({...changed,journal,actor:'coordinator',expected:replacement,confirmedReplacement:true}),/Timeout fictici/);
 assert.equal(entries.at(-1).status,'verify_before_retry');
 fail=false;
 await exportWeeklyToDrive({...changed,journal,actor:'coordinator',expected:replacement,confirmedReplacement:true});
 assert.equal(files.length,1);
 assert.equal(files[0].id,'one');
});
