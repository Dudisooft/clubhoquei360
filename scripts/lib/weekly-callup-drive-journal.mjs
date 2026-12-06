import {randomUUID} from 'node:crypto';
import {mkdir,open,readFile,stat} from 'node:fs/promises';
import {join} from 'node:path';

export function weeklyDriveJournal(directory){
 const locks=new Map();
 function filename(key){
  if(!/^[a-f0-9]{64}$/.test(key||''))throw Error('Clau de registre no vàlida.');
  return join(directory,key+'.jsonl');
 }
 async function events(key){
  const source=await readFile(filename(key),'utf8').catch(error=>{
   if(error.code==='ENOENT')return '';
   throw error;
  });
  return source.trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
 }
 async function record(key,event){
  await mkdir(directory,{mode:0o700,recursive:true});
  if(((await stat(directory)).mode&0o077)!==0)throw Error('El registre de Drive ha de ser privat.');
  const handle=await open(filename(key),'a',0o600);
  try{await handle.appendFile(JSON.stringify({...event,at:new Date().toISOString()})+'\n');await handle.sync();}
  finally{await handle.close();}
 }
 return {
  events,
  async withLock(key,callback){
   filename(key);
   const previous=locks.get(key)||Promise.resolve();
   let done;
   const current=new Promise(resolve=>{done=resolve;});
   locks.set(key,current);
   await previous;
   try{return await callback();}
   finally{done();if(locks.get(key)===current)locks.delete(key);}
  },
  async pending(key){
   const log=await events(key);
   const last=log.at(-1);
   if(last?.status==='completed')return null;
   return log.findLast(event=>event.status==='started'&&event.id===last?.id)||null;
  },
  async begin(input){
   const {actor,key,club,season,week,folder,action,checksum,fileId,version,reservedFileId}=input;
   const id=randomUUID();
   await record(key,{id,actor,club,season,week,folder,action,checksum,fileId,version,reservedFileId,status:'started'});
   return {id,key};
  },
  finish(operation,{status,fileId,version}){
   return record(operation.key,{id:operation.id,status,fileId,version});
  }
 };
}

