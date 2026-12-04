import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {searchVisibleSportsRows} from '../sport-ui-integration.js';
import {coordinationReviewLinks} from '../import-coordination-integration.js';
import {StatsStore} from '../stats-store.js';

test('sports search finds accents and multi-field terms in the supplied catalogue',()=>{
 const entries=[{name:'Equip Sènior',category:'Mixt'},{name:'Sènior',category:'Femení'}];
 assert.deepEqual(searchVisibleSportsRows(entries,'senior',row=>[row.name,row.category]),[entries[1],entries[0]]);
 assert.deepEqual(searchVisibleSportsRows(entries,'mixt sènior',row=>[row.name,row.category]),[entries[0]]);
 assert.deepEqual(searchVisibleSportsRows(entries,'infantil',row=>[row.name,row.category]),[]);
});

test('bookmark validation runs before the existing persistence RPC with its revision',async()=>{
 const writes=[];
 const store=new StatsStore({rpc:async(name,args)=>{
  writes.push({name,args});
  return {data:{revision:8,state:args.p_state}};
 }},{storage:{setItem(){}}});
 store.match='fixture';store.uid='actor';store.session={revision:7};
 const state={period:2,ms:123,mode:'video',videoBookmarks:[{period:2,ms:123}]};
 await assert.rejects(store.saveSession({...state,videoBookmarks:[...state.videoBookmarks,...state.videoBookmarks]}),{code:'22023'});
 assert.deepEqual(writes,[]);
 await store.saveSession(state);
 assert.deepEqual(writes,[{name:'stats_save_session',args:{p_match:'fixture',p_expected:7,p_state:state}}]);
});

test('coordination links keep the reconciled scope and point to manual review',()=>{
 const fixture={id:'fixture',clubId:'club',teamId:'team'};
 const observation={matchId:'fixture',teamId:'team',comparison:{changes:[{field:'starts_at'}]}};
 assert.equal(coordinationReviewLinks('other-club',fixture,observation),null);
 assert.equal(coordinationReviewLinks('club',fixture,{...observation,teamId:'other-team'}),null);
 assert.deepEqual(coordinationReviewLinks('club',fixture,observation),{
  match:'./partit-consulta.html?club=club&catalogue=fixture',
  callup:'./dashboard.html?vista=convocatories&club=club&partit=fixture&equip=team'
 });
 assert.equal(coordinationReviewLinks('club',fixture,{...observation,comparison:{changes:[]}}).callup,null);
});

test('integrated slices are wired into the production entry points without demo dependencies',()=>{
 for(const [entry,module] of [['historial.js','sport-ui-integration.js'],
  ['stats-store.js','video-stats-integration.js'],['calendar-coordination.js','import-coordination-integration.js']]){
  for(const file of [entry,module]){
   const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
   assert.doesNotMatch(source,/['"]\.\/demo-/);
   if(file===entry)assert.ok(source.includes('./'+module));
  }
 }
});
