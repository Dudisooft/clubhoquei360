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

test('Drive v3 adapter verifies destination and updates only the reviewed version',async()=>{
 const {googleWeeklyDrive}=await import('../scripts/lib/weekly-callup-google-drive.mjs');
 const key='a'.repeat(64),checksum='b'.repeat(64);
 const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
 const previous={id:'file',version:'8',mimeType:mime,parents:['folder'],capabilities:{canEdit:true},appProperties:{ch360_week:key}};
 const response=(body,headers)=>new Response(JSON.stringify(body),{headers});
 const drive=googleWeeklyDrive({accessToken:'token-fictici',fetcher:async(url,request)=>{
  assert.equal(url.origin,'https://www.googleapis.com');
  assert.equal(request.headers.authorization,'Bearer token-fictici');
  if(url.pathname==='/drive/v3/files/folder')return response({id:'folder',name:'Destí fictici',mimeType:'application/vnd.google-apps.folder',capabilities:{canAddChildren:true}});
  if(url.pathname==='/drive/v3/files')return response({files:[previous]});
  if(url.pathname==='/drive/v3/files/file')return response(previous,{etag:'"versio-8"'});
  assert.equal(url.pathname,'/upload/drive/v3/files/file');
  assert.equal(request.method,'PATCH');
  assert.equal(request.headers['if-match'],'"versio-8"');
  assert.match(await request.body.text(),/contingut fictici/);
  return response({...previous,version:'9',appProperties:{ch360_week:key,ch360_checksum:checksum}});
 }});
 assert.deepEqual(await drive.findWeeklyFiles({folder:'folder',key}),[{id:'file',version:'8',checksum:undefined}]);
 assert.deepEqual(await drive.writeWeeklyFile({plan:{folder:'folder',key,checksum,week:'2026-11-30',action:'replace',fileId:'file',version:'8'},
  workbook:new Blob(['contingut fictici'],{type:mime})}),{id:'file',version:'9'});
});

test('persistent journal retains reserved id after an uncertain connection',async()=>{
 if(process.platform==='win32')return;
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const {weeklyDriveJournal}=await import('../scripts/lib/weekly-callup-drive-journal.mjs');
 const dir=await mkdtemp(join(tmpdir(),'ch360-drive-test-'));
 try{
  const key='a'.repeat(64),operation=await weeklyDriveJournal(dir).begin({key,reservedFileId:'fictici'});
  await weeklyDriveJournal(dir).finish(operation,{status:'verify_before_retry'});
  assert.equal((await weeklyDriveJournal(dir).pending(key)).reservedFileId,'fictici');
 }finally{await rm(dir,{recursive:true,force:true});}
});
