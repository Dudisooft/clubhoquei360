import test from 'node:test';
import assert from 'node:assert/strict';
import {coordinationFixtures,calendarSourceReference,compareCoordinationObservation} from '../calendar-coordination.js';
import {loadMatchCatalogue} from '../match-catalogue.js';
const config={clubId:'club-fictici',seasonId:'season',teams:[{teamId:'team'}],ownLabels:['IHC'],aliases:[]};
const catalogue={teams:[{id:'team',club_id:'club-fictici',season_id:'season'}],
 competitions:[{id:'comp',club_id:'club-fictici',season_id:'season'}],groups:[{id:'group',competition_id:'comp'}],
 entries:[{id:'entry',club_team_id:'team',competition_id:'comp'}],links:[{match_id:'fixture',entry_id:'entry',side:'away'}],
 fixtures:[{id:'fixture',group_id:'group',home_team:'Rival FICTICI',away_team:'Equip FICTICI',federation_start_at:'2026-12-19T12:45:00Z'}]};
test('calendar identity uses exact club, season, registration and side; no opponent fuzzy matching',()=>{
 const rows=coordinationFixtures(catalogue,config);
 assert.deepEqual(rows[0].acceptedLabels,['Rival FICTICI - Equip FICTICI','Rival FICTICI - IHC']);
 assert.ok(!rows[0].acceptedLabels.includes('Rival - IHC'));
 for(const scope of [{...config,clubId:'other'},{...config,seasonId:'other'}])assert.equal(coordinationFixtures(catalogue,scope).length,0);
 const wrong=structuredClone(catalogue);wrong.entries[0].competition_id='other';
 assert.equal(coordinationFixtures(wrong,config).length,0);
 const foreign=structuredClone(catalogue);foreign.teams[0].club_id='other';
 assert.equal(coordinationFixtures(foreign,config).length,0);
});
test('reviewed aliases are scoped to one team and fixture; observation reference is calendar-only',()=>{
 const rows=coordinationFixtures(catalogue,{...config,aliases:[{teamId:'team',matchId:'fixture',label:'Alias revisat - IHC'},{teamId:'foreign',matchId:'fixture',label:'No autoritzat'}]});
 assert.ok(rows[0].acceptedLabels.includes('Alias revisat - IHC'));assert.ok(!rows[0].acceptedLabels.includes('No autoritzat'));
 const ref=calendarSourceReference({source:{documentId:'document-fictici',tabId:123,column:2,rows:[21,22,23]}});
 assert.equal(ref.range,'B21:B23');assert.equal(ref.tab_id,'123');assert.equal(ref.kind,'club_sheet');assert.ok(!('players' in ref));
});
test('coordination catalogue requests only calendar columns, never raw report data or participants',async()=>{
 const reads=[];
 const db={from(table){const q={select(fields){reads.push({table,fields});return q;},order(){return q;},range:async()=>({data:[]})};return q;}};
 await loadMatchCatalogue(db,{calendarOnly:true});
 assert.equal(reads.length,8);
 assert.ok(reads.every(r=>r.fields!=='*'&&!/player|birth|license|email/.test(r.fields)&&!r.fields.split(',').includes('raw_data')));
});

test('the existing comparator reports review required without inventing an acta identifier',()=>{
 const fixture={id:'known',match_id:'known',federation:'FECAPA',season:'season-uuid',competition_id:'4786',competition_uuid:'comp',
  group:'4920',round_label:'JORNADA 13',home_id:'11302',away_id:'12413',official_match_id:null,starts_at:'2026-12-19T12:45:00Z'};
 const result=compareCoordinationObservation(fixture,{values:{starts_at:'2026-12-04T19:30:00Z'}});
 assert.equal(result.state,'review_required');assert.equal(result.match_id,'known');assert.equal(result.calendar_rpc,undefined);
 assert.equal(compareCoordinationObservation({...fixture,away_id:null},{values:{starts_at:'2026-12-04T19:30:00Z'}}).state,'identity_incomplete');
});
