import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const cwd=fileURLToPath(new URL('../../',import.meta.url));
const readJSON=path=>JSON.parse(readFileSync(new URL('../../docs/coord/'+path,import.meta.url),'utf8'));
const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8',maxBuffer:512*1024,
 env:{...process.env,GIT_TERMINAL_PROMPT:'0'},stdio:['ignore','pipe','inherit']}).trim();
const board=readJSON('agent-tasks.json');
const owners=['codex','antigravity'];
const remote=process.argv.includes('--fetch');
const branches=[board.candidate,...owners.map(owner=>board.agents[owner])];
for(const branch of branches){
 if(!/^(integration|codex|antigravity)\/sprint[0-9]+-[a-z0-9-]+$/.test(branch))throw Error('Branca no admesa');
}
const refs=new Map();
if(remote){
 const lines=git('ls-remote','--heads','origin',...branches.map(b=>'refs/heads/'+b));
 for(const line of lines.split('\n').filter(Boolean)){
  const [sha,ref]=line.split(/\s+/);
  const branch=ref.slice('refs/heads/'.length);
  if(!branches.includes(branch)||!/^([0-9a-f]{40}|[0-9a-f]{64})$/.test(sha))throw Error('Referència no vàlida');
  git('fetch','--no-tags','--no-recurse-submodules','--no-write-fetch-head','origin',ref+':refs/remotes/origin/'+branch);
  if(git('rev-parse','refs/remotes/origin/'+branch)!==sha)throw Error('Branca actualitzada durant la consulta. Torna a sincronitzar.');
  refs.set(branch,sha);
 }
}
const states=[];
const reservations=[];
for(const owner of owners){
 const file=owner+'-status.json';
 const sha=refs.get(board.agents[owner]);
 if(remote&&!sha){
  states.push({agent:owner,published:false});
  continue;
 }
 if(sha&&!git('ls-tree','--name-only',sha,'--','docs/coord/'+file)){
  const report=git('ls-tree','--name-only',sha,'--','docs/coord/'+owner.toUpperCase()+'_STATUS.md');
  states.push({agent:owner,published:true,sha,report,structured:false});
  continue;
 }
 const status=sha ? JSON.parse(git('show',sha+':docs/coord/'+file)) : readJSON(file);
 if(status.agent!==owner||status.sprint!==board.sprint)throw Error('Estat aliè o fora de sprint');
 for(const key of ['reserved','active','completed','commits','contracts','blockers','review','tests']){
  if(!Array.isArray(status[key])||status[key].some(x=>typeof x!=='string'))throw Error('Estat invàlid: '+key);
 }
 for(const id of [...status.active,...status.completed]){
  if(!board.tasks.some(t=>t.id===id&&t.owner===owner))throw Error('Tasca aliena: '+id);
 }
 for(const file of status.reserved){
  if(!/^[a-z0-9._/-]+$/i.test(file)||file.startsWith('/')||file.split('/').includes('..'))throw Error('Ruta no vàlida');
  const path=file.toLowerCase().replace(/\/$/,'')+'/';
  for(const previous of reservations){
   if(previous.owner!==owner&&(path.startsWith(previous.path)||previous.path.startsWith(path))){
    throw Error('Reserva en conflicte: '+file);
   }
  }
  reservations.push({path,owner});
 }
 states.push({...status,sha});
}
const complete=new Set(states.flatMap(s=>s.completed??[]));
const active=new Set(states.flatMap(s=>s.active??[]));
const tasks=board.tasks.map(task=>({...task,state:complete.has(task.id)?'complete':active.has(task.id)?'active':
 states.find(s=>s.agent===task.owner)?.structured===false?'report-only':
 task.depends.every(id=>complete.has(id))?'available':'waiting'}));
console.log(JSON.stringify({sprint:board.sprint,mode:remote?'origin':'checkout',
 candidate:refs.get(board.candidate),tasks,states,contracts:[readJSON('contracts/roster-v1.json')]},null,2));
