import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {deliver,read,local,safeId,validateReply} from '../scripts/coord/mailbox.mjs';

function environment(t){
 const dir=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'ch360-mail-')));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 return dir;
}

test('recovery after interruption replays a complete message once and rejects collisions',t=>{
 const dir=environment(t);
 const id=safeId('S02-REPORT-01');
 const from=local(local(dir,'codex/outbox',true),id+'.json');
 const to=local(local(dir,'antigravity/inbox',true),id+'.json');
 const msg={id,depends:['C04'],reserved:[]};
 assert.equal(deliver(from,msg),true);
 assert.equal(deliver(to,read(from)),true);
 assert.equal(deliver(to,read(from)),false);
 assert.throws(()=>deliver(to,{...msg,depends:[]}),/collision/);
 assert.deepEqual(read(to),msg);
});

test('rejects paths outside mailboxes, links and reserved filenames',t=>{
 const dir=environment(t);
 for(const id of ['../review','C:\\other','NUL','A/B','CON',''])assert.throws(()=>safeId(id));
 for(const name of ['../other','A/../B','C:/other','/tmp','a:b'])assert.throws(()=>local(dir,name,true));
 const box=local(dir,'box',true);
 fs.symlinkSync(box,path.join(dir,'alias'),'junction');
 assert.throws(()=>local(dir,'alias/other',true),/link/);
 assert.deepEqual(fs.readdirSync(box),[]);
});

test('reply validates owner task, state and commit ancestry without running returned commands',()=>{
 const id='S02-REVIEW-01',base={id,state:'blocked',summary:'Dependency',tests:[],commits:['abcdef1']};
 const verify=c=>c==='abcdef1';
 assert.deepEqual(validateReply({...base,command:'not an action'},id,verify),base);
 for(const patch of [{id:'FOREIGN'},{state:'ok'},{commits:['main']},{commits:['ddddddd']},{summary:''}])
  assert.throws(()=>validateReply({...base,...patch},id,verify));
});
