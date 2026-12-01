import assert from 'node:assert/strict';
import test from 'node:test';
import {planCalendarBatch,planCalendarObservation} from '../scripts/lib/calendar-observation.mjs';

const tuple={federation:'FECAPA',season:'41',competition_id:'4786',group:'4920',
 round_label:'JORNADA 13',home_id:'11302',away_id:'12413'};
const baseline={...tuple,match_id:'local-fixture',official_match_id:null,competition_uuid:'competition-uuid',
 starts_at:'2026-12-19T13:45:00+01:00',venue:null,status:'scheduled'};
const observation={...tuple,starts_at:'2026-12-04T20:30:00+01:00',venue:'Pista Manlleu',status:'rescheduled'};
const plan=(row=observation,catalogue=[baseline])=>planCalendarObservation({
 source:'fixture-test',observedAt:'2026-11-30T15:00:00Z',observation:row,catalogue
});

test('batch emits a single compatible observation and quarantines conflicting schedule values',()=>{
 const row={...observation,official_match_id:'913'};
 const input={source:'fixture-test',observedAt:'2026-11-30T15:00:00Z',catalogue:[{...baseline,official_match_id:'913'}]};
 const duplicate=planCalendarBatch({...input,observations:[row,{...row}]});
 assert.deepEqual(duplicate.map(item=>item.state),['identified','duplicate_observation']);
 assert.equal(duplicate.filter(item=>item.calendar_rpc).length,1);
 const conflict=planCalendarBatch({...input,observations:[row,{...row,venue:'Altre pavelló'}]});
 assert.deepEqual(conflict.map(item=>item.state),['batch_conflict','batch_conflict']);
 assert.ok(conflict.every(item=>!item.calendar_rpc));
});

test('Infantil D scenario matches by scoped identity and never promotes an unverified identifier',()=>{
 const output=plan();
 assert.equal(output.state,'review_required');
 assert.equal(output.match_id,'local-fixture');
 assert.equal(output.changes[0].current,'2026-12-04T19:30:00.000Z');
 assert.equal(output.calendar_rpc,undefined);
 assert.equal(plan({...observation,official_match_id:'94335'}).calendar_rpc,undefined);
});

test('only an exact official identity prepares the existing guarded calendar RPC',()=>{
 const row={...observation,official_match_id:'913',score:[2,1]};
 const known={...baseline,official_match_id:'913'};
 const output=plan(row,[known]);
 assert.equal(output.state,'identified');
 assert.equal(output.calendar_rpc.p_external_match,'913');
 assert.equal(output.calendar_rpc.p_values.score,undefined);
 assert.equal(output.changes.at(-1).field,'score');
 assert.equal(plan({...row,away_id:'999'},[known]).state,'identity_conflict');
 assert.equal(plan(row,[known,{...known,match_id:'other'}]).state,'ambiguous');
 assert.equal(plan(row,[{...known,competition_id:'999'}]).state,'unmatched');
 assert.throws(()=>plan({...row,starts_at:'2026-12-04T20:30'},[known]),/zona horària/);
});

test('a third-party reference remains traceable and cannot generate a calendar update in review mode',()=>{
 const known={...baseline,official_match_id:'913'};
 const row={...observation,official_match_id:'913',source_match_reference:'94335',review_only:true};
 const output=plan(row,[known]);
 assert.equal(output.state,'review_required');
 assert.equal(output.match_id,'local-fixture');
 assert.equal(output.source_match_reference,'94335');
 assert.equal(output.calendar_rpc,undefined);
 assert.throws(()=>plan({...row,review_only:'true'},[known]),/mode de revisió/);
});
