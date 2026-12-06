import {createHash} from 'node:crypto';

export const callupDriveScope='https://www.googleapis.com/auth/drive.file';

export async function planWeeklyDriveExport({drive,club,season,week,folder,workbook}){
 if(!club||!folder||!/^\d{4}-\d{2}-\d{2}$/.test(week)||!Number.isFinite(Date.parse(week))||
  new Date(week).toISOString().slice(0,10)!==week||new Date(week).getUTCDay()!==1)throw Error('Cal un club, una destinació i el dilluns de la setmana.');
 const key=createHash('sha256').update(JSON.stringify([club,season??null,week,folder])).digest('hex');
 const checksum=createHash('sha256').update(Buffer.from(await workbook.arrayBuffer())).digest('hex');
 const files=await drive.findWeeklyFiles({folder,key});
 if(files.length>1)throw Error('Hi ha més d’un document per a aquesta setmana. Revisa la destinació.');
 const file=files[0]??null;
 if(file&&(!file.id||!file.version))throw Error('No s’ha pogut verificar la versió del document.');
 const action=!file?'create':file.checksum===checksum?'unchanged':'replace';
 return {club,season,week,folder,key,checksum,action,fileId:file?.id??null,version:file?.version??null};
}

// The host must provide a server-side lock and durable export journal and must
// have authorized this club's active coordinator and selected Drive folder.
export async function exportWeeklyToDrive({drive,journal,actor,expected,workbook,confirmedReplacement=false}){
 if(!actor||!expected?.club||!expected?.key)throw Error('Cal una sessió i una previsualització vàlides.');
 return journal.withLock(expected.key,async()=>{
  const actual=await planWeeklyDriveExport({...expected,drive,workbook});
  for(const field of ['key','checksum','action','fileId','version']){
   if(actual[field]!==expected[field])throw Error('La previsualització ha canviat. Torna-la a generar.');
  }
  const pending=await journal.pending?.(actual.key);
  if(actual.action==='unchanged'){
   if(pending&&pending.checksum===actual.checksum)
    await journal.finish({id:pending.id,key:actual.key},{status:'completed',fileId:actual.fileId,version:actual.version});
   return actual;
  }
  if(pending&&(pending.action!==actual.action||pending.checksum!==actual.checksum||
    pending.fileId!==actual.fileId||pending.version!==actual.version))
   throw Error('Hi ha una exportació pendent de verificar amb una versió diferent.');
  if(actual.action==='replace'&&!confirmedReplacement)throw Error('Confirma la substitució del document.');
  const reservedFileId=pending?.reservedFileId??(actual.action==='create'&&drive.reserveFileId?await drive.reserveFileId():null);
  const operation=await journal.begin({actor,...actual,reservedFileId});
  try{
   const output=await drive.writeWeeklyFile({plan:actual,workbook,operation:{id:operation,reservedFileId}});
   await journal.finish(operation,{status:'completed',fileId:output.id,version:output.version});
   return {...actual,fileId:output.id,version:output.version};
  }catch(error){
   await journal.finish(operation,{status:'verify_before_retry'});
   throw error;
  }
 });
}
