import assert from 'node:assert/strict';
import test from 'node:test';
import {previewCsvCalendar} from '../scripts/lib/csv-calendar-observation.mjs';

const identity={federation:'FECAPA',season:'2026/27',competition_id:'1',group:'D',
 round_label:'13',home_id:'11',away_id:'12'};
const fixture={...identity,match_id:'synthetic-fixture',starts_at:'2026-12-04T19:30:00Z',status:'scheduled'};
const bindings=new Map([['stable-reference',identity]]);
const preview=(text,previousText,catalogue=[fixture])=>previewCsvCalendar({
 text,previousText,catalogue,bindings,source:'authorized-test',observedAt:'2026-12-03T20:00:00Z'
});
const previous='external_ref,date,time,venue\nstable-reference,2026-12-04,20:30,Pista fictícia';

test('CSV and TSV use the existing comparator and preserve fixture identity during rescheduling',()=>{
 const moved=preview('external_ref\tstarts_at\tvenue\tstatus\nstable-reference\t2026-12-05T20:00:00+01:00\t"Pista B"\trescheduled',previous);
 assert.equal(moved.results[0].match_id,fixture.match_id);
 assert.equal(moved.results[0].state,'review_required');
 assert.equal(moved.results[0].calendar_rpc,undefined);
 assert.deepEqual(moved.changes.map(change=>change.field),['starts_at','venue']);
 const unchanged=preview('external_ref,starts_at,venue\nstable-reference,2026-12-04T19:30:00Z,Pista fictícia',previous);
 assert.deepEqual(unchanged.changes,[]);
});

test('disappearances, conflicting rows and ambiguous fixtures never produce writable plans',()=>{
 const missing=preview('external_ref,date,time',previous);
 assert.deepEqual(missing.results,[]);
 assert.equal(missing.issues[0].reason,'missing_future_fixture');
 const invalid=preview('external_ref,status,score\nstable-reference,postponed,2-1',previous);
 assert.deepEqual(invalid.issues.map(issue=>issue.reason),['invalid_record']);
 const duplicate=preview(previous+'\nstable-reference,2026-12-04,21:30,Pista B');
 assert.deepEqual(duplicate.issues.map(issue=>issue.reason),['ambiguous_reference']);
 assert.deepEqual(duplicate.results,[]);
 const ambiguous=preview(previous,undefined,[fixture,{...fixture,match_id:'ambiguous-fixture'}]);
 assert.equal(ambiguous.results[0].state,'ambiguous');
 assert.deepEqual(ambiguous.evidence,[]);
});
