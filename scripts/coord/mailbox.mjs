import fs from 'node:fs';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';

export function check(value,why='denied'){
 if(!value)throw new Error(why);
}
export const hash=s=>createHash('sha256').update(s).digest('hex');
export function safeId(id){
 check(/^[A-Z][A-Z0-9-]{2,56}$/.test(id)&&!/^(AUX|CON|NUL|PRN|COM\d|LPT\d)$/.test(id),'id');
 return id;
}
export function local(root,name,create=false){
 check(!path.isAbsolute(name)&&name.split('/').every(s=>/^[a-z0-9_.-]+$/i.test(s)&&!s.endsWith('.')),'path');
 let p=root;
 for(const part of name.split('/')){
  p=path.join(p,part);
  let st=fs.lstatSync(p,{throwIfNoEntry:false});
  // Windows can retain the transient second hard link after atomic delivery.
  for(let n=0;process.platform==='win32'&&st?.isFile()&&st.nlink>1&&n<4;n++){
   Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,50);
   st=fs.lstatSync(p,{throwIfNoEntry:false});
  }
  if(st)check(!st.isSymbolicLink()&&fs.realpathSync.native(p)===p&&(st.isDirectory()||st.isFile()&&st.nlink===1),'link');
  else if(create){
   try{fs.mkdirSync(p);}catch(e){if(e.code!=='EEXIST')throw e;}
   check(fs.realpathSync.native(p)===p&&fs.lstatSync(p).isDirectory(),'folder');
  }
 }
 return p;
}
export function read(file){
 check(fs.statSync(file).size<=65536,'size');
 return JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
}
// Publish complete files only. A second writer cannot replace an existing message.
export function deliver(file,object){
 const data=JSON.stringify(object,null,2)+'\n';
 check(Buffer.byteLength(data)<=65536,'size');
 const tmp=file+'.'+randomUUID()+'.tmp';
 fs.writeFileSync(tmp,data,{flag:'wx',mode:0o600});
 try{fs.linkSync(tmp,file);return true;}
 catch(e){
  if(e.code!=='EEXIST')throw e;
  check(fs.readFileSync(file,'utf8')===data,'collision');
  return false;
 }finally{fs.unlinkSync(tmp);}
}
export function validateReply(o,id,verify){
 check(o.id===id&&['running','blocked','done'].includes(o.state),'reply');
 check(typeof o.summary==='string'&&o.summary.trim()&&o.summary.length<=4096,'summary');
 check(Array.isArray(o.tests)&&o.tests.every(s=>typeof s==='string'&&s.length<512),'tests');
 check(Array.isArray(o.commits)&&o.commits.length<=32&&o.commits.every(c=>/^[a-f0-9]{7,40}$/.test(c)&&verify(c)),'commit');
 return {id,state:o.state,summary:o.summary,tests:o.tests,commits:o.commits,
  ...(Array.isArray(o.findings)?{findings:o.findings}:{}),
  ...(o.contract_check?{contract_check:o.contract_check}:{})};
}
