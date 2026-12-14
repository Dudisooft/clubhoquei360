import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

test('local coordination reports dependencies and the same contract as the database',()=>{
 const data=JSON.parse(execFileSync(process.execPath,['scripts/coord/status.mjs'],{encoding:'utf8'}));
 assert.equal(data.mode,'checkout');
 assert.deepEqual(data.states.map(x=>x.agent),['codex','antigravity']);
 const frontend=data.tasks.find(t=>t.id==='A02-UI');
 assert.ok(frontend.depends.includes('C04'));
 assert.ok(data.tasks.some(t=>t.id==='C04'&&t.state==='complete'));
 const contract=data.contracts.find(c=>c.id==='roster-v1');
 const sql=readFileSync('supabase/migrations/20261214001209_club_roster_import.sql','utf8');
 for(const name of ['simulate','confirm']){
  const operation=contract[name];
  assert.ok(sql.includes('function public.'+operation.rpc+'('));
  for(const param of operation.params)assert.ok(sql.includes(param+' '));
 }
 for(const reason of contract.reasons)assert.ok(sql.includes("'"+reason+"'"));
});
