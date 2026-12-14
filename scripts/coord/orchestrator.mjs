import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {check,hash,safeId,local,read,deliver,validateReply} from './mailbox.mjs';

const root=fs.realpathSync.native(fileURLToPath(new URL('../../',import.meta.url)));
const cmd=process.argv[2]||'status',arg=process.argv[3]||undefined;
const run=(bin,args,cwd=root)=>execFileSync(bin,args,{cwd,windowsHide:true,encoding:'utf8',
 timeout:12000,stdio:['ignore','pipe','pipe']}).trim();
const git=(dir,...args)=>run('git',['--no-optional-locks',...args],dir);
const config=read(local(root,'docs/coord/agent-tasks.json'));
const branches=config.agents;
const commands=['init','agents','start','prompt','sent','status','resume','stop','collect','logs','retry','open','check','watch','candidate'];
const name=commands.includes(cmd)?cmd:'unknown';
let store,taskId;
function event(result,detail={}){
 if(!store)return;
 fs.appendFileSync(local(store,'events.jsonl'),JSON.stringify({time:new Date().toISOString(),command:name,taskId,result,...detail})+'\n');
}
function validate(dir,owner){
 check(new RegExp('^'+owner+'/sprint[0-9]+-[a-z0-9-]+$').test(branches[owner]),'branch');
 check(git(dir,'branch','--show-current')===branches[owner]&&
  fs.realpathSync.native(git(dir,'rev-parse','--show-toplevel'))===dir,'checkout');
 check(/^https:\/\/github\.com\/Dudisooft\/clubhoquei360(?:\.git)?$/i.test(git(dir,'remote','get-url','origin')),'origin');
 check(git(dir,'check-ignore','work/coord/test')==='work/coord/test','ignore');
}
function targetFolder(p){
 check(typeof p==='string'&&/^[A-Za-z]:[\\/]/.test(p)&&!p.includes('..'),'folder');
 const dir=path.normalize(p);
 check(path.basename(path.dirname(dir))==='.worktrees'&&
  path.basename(path.dirname(path.dirname(dir)))==='clubhoquei360-antigravity-clone'&&
  path.basename(dir)===branches.antigravity.split('/')[1]&&
  fs.realpathSync.native(dir)===dir,'folder');
 return dir;
}
const exe=path.join(process.env.LOCALAPPDATA||'','Programs','antigravity','Antigravity.exe');
function agents(){
 const output=run('powershell.exe',['-NoProfile','-NonInteractive','-Command',
  "$a=@(Get-Process -Name Antigravity -ErrorAction SilentlyContinue | Where-Object {$_.Path -eq (Join-Path $env:LOCALAPPDATA 'Programs/antigravity/Antigravity.exe')}); [pscustomobject]@{codex=[bool](Get-Process -Name Codex -ErrorAction SilentlyContinue);antigravity=[bool]$a;projectWindow=[bool]($a | Where-Object {$_.MainWindowTitle -like 'ClubHoquei360*'})}|ConvertTo-Json -Compress"]);
 return JSON.parse(output);
}
function openDesktop(){
 check(fs.existsSync(exe),'app');
 run('powershell.exe',['-NoProfile','-NonInteractive','-Command',
  "Start-Process -FilePath (Join-Path $env:LOCALAPPDATA 'Programs/antigravity/Antigravity.exe') -WindowStyle Hidden"]);
 return {started:true,projectSelection:'Verify project in desktop before sending'};
}
function main(){
 validate(root,'codex');
 store=local(root,'work/coord',true);
 check(name!=='unknown','command');
 check(/^\d+$/.test(config.sprint),'sprint');
 const cfg=local(store,'config-'+config.sprint+'.json');
 if(cmd==='logs'){
  const file=local(store,'events.jsonl');
  return fs.existsSync(file)?fs.readFileSync(file,'utf8').trim().split('\n').slice(-30).map(s=>JSON.parse(s)):[];
 }
 if(cmd==='agents')return agents();
 if(cmd==='stop'){
  deliver(local(store,'paused.json'),{paused:true});return {paused:true};
 }
 if(cmd==='init'){
  const target=targetFolder(arg);
  validate(target,'antigravity');
  deliver(cfg,{target,sprint:config.sprint});return {configured:true};
 }
 const {target,sprint}=read(cfg);
 check(sprint===config.sprint&&targetFolder(target)===target&&target!==root,'target');
 validate(target,'antigravity');
 const pause=local(store,'paused.json');
 if(cmd==='resume'&&fs.existsSync(pause))fs.unlinkSync(pause);
 const paused=fs.existsSync(pause);
 check(!paused||cmd==='status','paused');
 if(cmd==='open'){
  const active=agents();
  if(active.antigravity)return active;
  return openDesktop();
 }
 const box=(side,folder)=>local(side==='codex'?root:target,'work/coord/'+side+'/'+folder,true);
 const out=box('codex','outbox'),incoming=box('codex','inbox');
 const inbox=box('antigravity','inbox'),reply=box('antigravity','outbox');
 const inspect=id=>{
  const task=read(local(out,id+'.json'));
  const sent=fs.existsSync(local(store,id+'.sent'));
  const file=local(reply,id+'.json');
  let state=sent?'sent':fs.existsSync(local(store,id+'.dispatch'))?'verify-delivery':fs.existsSync(local(inbox,id+'.json'))?'queued':'partial';
  if(fs.existsSync(file)){
   const r=validateReply(read(file),id,c=>{
    git(target,'merge-base','--is-ancestor',c,'HEAD');return true;
   });
   state=r.state;
   if(!paused)deliver(local(incoming,id+'-'+hash(JSON.stringify(r)).slice(0,16)+'.json'),r);
   return {id,state,sent,commits:r.commits,tests:r.tests.length,base:task.base};
  }
  return {id,state,sent,base:task.base};
 };
 if(cmd==='status'||cmd==='resume'||cmd==='collect'){
  const tasks=fs.readdirSync(out).filter(f=>f.endsWith('.json')&&read(local(out,f)).branch===branches.antigravity).map(f=>{
   const id=safeId(f.slice(0,-5));
   if(cmd==='resume')deliver(local(inbox,f),read(local(out,f)));
   return inspect(id);
  });
  return {paused,branches,heads:[root,target].map(d=>git(d,'rev-parse','--short','HEAD')),tasks,
   ...(cmd!=='collect'?agents():{})};
 }
 if(cmd==='check'){
  const head=git(root,'rev-parse','HEAD');
  check(!git(root,'status','--porcelain'),'dirty');
  execFileSync(process.execPath,['--test','tests/club-roster-import.test.mjs','tests/sprint02-frontend.test.mjs','tests/coordination-protocol.test.mjs','tests/coord-mailbox.test.mjs'],{cwd:root,stdio:'inherit',windowsHide:true});
  check(head===git(root,'rev-parse','HEAD')&&!git(root,'status','--porcelain'),'dirty');
  deliver(local(store,head+'.tested'),{head});
  return {jointTests:'passed',head};
 }
 if(cmd==='start'){
  const plan=arg||'review-sprint02';
  check(/^[a-z0-9-]+$/.test(plan),'plan');
  const spec=read(local(root,'docs/coord/'+plan+'.json'));
  taskId=safeId(spec.id);
  check(spec.target==='antigravity'&&['review','development'].includes(spec.kind)&&/^[a-f0-9]{7,40}$/.test(spec.base),'scope');
  check(spec.kind==='review'?spec.reserved.length===0:spec.reserved.length>0,'scope');
  check(/^[a-z0-9-]+$/.test(spec.contract),'contract');
  git(target,'merge-base','--is-ancestor',spec.base,'HEAD');
  const status=read(local(root,'docs/coord/codex-status.json'));
  check(spec.depends.every(d=>status.completed.includes(d)),'dependency');
  for(const p of spec.reserved){
   check(typeof p==='string'&&/^(?:[a-z0-9_-]+\.(?:js|html|css)|(?:tests|scripts|docs)\/[a-z0-9_./-]+\.(?:mjs|js|md|json|css|html))$/i.test(p)&&
    !p.split('/').some(s=>s.startsWith('.')||!s)&&
    !/^docs\/coord\/(?!antigravity[-_])/i.test(p)&&
    !status.reserved.some(s=>p.toLowerCase().startsWith(s.toLowerCase())||s.toLowerCase().startsWith(p.toLowerCase())),'reserved');
   local(target,p);
  }
  const request={...spec,branch:branches.antigravity,contractData:read(local(root,'docs/coord/contracts/'+spec.contract+'.json')),
   reply:'work/coord/antigravity/outbox/'+taskId+'.json',format:{id:taskId,state:'done',summary:'...',commits:[],tests:[]}};
  const file=taskId+'.json';
  check(request.contractData.id===spec.contract,'contract');
  check(typeof spec.instructions==='string'&&spec.instructions.trim()&&
   !/(BEGIN [A-Z ]*PRIVATE KEY|Bearer\s+\S+|eyJ[a-zA-Z0-9_-]{20,}\.|[A-Z]:[\\/]|[\w.+-]+@[\w.-]+\.[a-z]{2,})/i.test(JSON.stringify(request)),'private_content');
  deliver(local(out,file),request);
  deliver(local(inbox,file),request);
  const state=inspect(taskId),active=agents();
  if(state.state==='queued'&&!active.antigravity)return {...state,...openDesktop()};
  return {...state,...active};
 }
 taskId=safeId(arg);
 const source=local(out,taskId+'.json');
 check(read(source).branch===branches.antigravity,'scope');
 check(fs.readFileSync(source).equals(fs.readFileSync(local(inbox,taskId+'.json'))),'message_changed');
 if(cmd==='watch'){
  let last;
  for(let n=0;n<120;n++){
   if(fs.existsSync(pause))return {paused:true};
   check(git(target,'branch','--show-current')===branches.antigravity,'branch');
   const current=inspect(taskId);
   if(current.state!==last){
    last=current.state;event('observed',{state:last});
   }
   if(['blocked','done','verify-delivery'].includes(last))return current;
   Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,5000);
  }
  return {state:last,timeout:true};
 }
 const task=inspect(taskId);
 if(cmd==='candidate'){
  check(task.state==='done'&&/^integration\/sprint\d+-candidate$/.test(config.candidate),'pending');
  const head=git(root,'rev-parse','HEAD');
  check(!git(root,'status','--porcelain')&&read(local(store,head+'.tested')).head===head,'untested');
  const base=git(root,'rev-parse','refs/heads/'+config.candidate);
  git(root,'merge-base','--is-ancestor',base,head);
  git(root,'diff','--check',base,head);
  const log=git(root,'log','-200','--format=%H%n%B',head);
  const sources=task.commits.map(c=>git(target,'rev-parse','--verify',c+'^{commit}'));
  check(sources.every(c=>log.includes('(cherry picked from commit '+c+')')||log.split('\n').includes(c)),'review_required');
  const manifest={id:taskId,branch:config.candidate,base,head,sources,tests:'directed',deployed:false};
  deliver(local(store,taskId+'-'+head+'-'+base+'.candidate'),manifest);
  return manifest;
 }
 check(agents().projectWindow,'window');
 if(cmd==='sent'){
  check(fs.existsSync(local(store,taskId+'.dispatch')),'dispatch');
  deliver(local(store,taskId+'.sent'),{id:taskId});return inspect(taskId);
 }
 if(cmd==='retry'){
  check(['sent','verify-delivery'].includes(task.state),'already_sent');
  const marker=local(store,taskId+'.retry');
  const stamp=local(store,taskId+(task.sent?'.sent':'.dispatch'));
  check(!fs.existsSync(marker)&&Date.now()-fs.statSync(stamp).mtimeMs>=300000,'retry_limit');
  check(deliver(marker,{id:taskId}),'retry_limit');
 }else{
  check(task.state==='queued','already_sent');
  check(deliver(local(store,taskId+'.dispatch'),{id:taskId}),'already_sent');
 }
 return {prompt:'ClubHoquei360 '+taskId+' · '+branches.antigravity+'. Revisa la tasca de Codex al teu worktree .worktrees/'+path.basename(target)+'/work/coord/antigravity/inbox/'+taskId+'.json. Si ja està feta no la repeteixis. Confirma la recepció i escriu el resultat en JSON al fitxer reply indicat (state running, blocked o done). Respecta els límits del projecte. Cap secret, dada real, push, desplegament ni canvi de permisos. Si hi ha bloqueig, indica’l al xat.'};
}
try{
 const result=main();event('allowed',result.tasks?{states:result.tasks.map(t=>[t.id,t.state])}:{});
 console.log(JSON.stringify(result,null,2));
}catch(e){
 const reason=/^[a-z_]{2,32}$/.test(e.message)?e.message:e.code||'invalid';
 event('denied',{reason});console.error('Coordination blocked:',reason);process.exitCode=1;
}
