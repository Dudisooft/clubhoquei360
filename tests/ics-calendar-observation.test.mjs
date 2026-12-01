import assert from 'node:assert/strict';
import test from 'node:test';
import {previewIcsCalendar} from '../scripts/lib/ics-calendar-observation.mjs';

const identity={federation:'FECAPA',season:'41',competition_id:'4786',group:'4920',
 round_label:'JORNADA 13',home_id:'11302',away_id:'12413'};
const catalogue=[{...identity,match_id:'local-fixture',official_match_id:null,starts_at:'2026-12-19T12:45:00Z'}];
const uid='fictional@example.invalid';
const calendar=events=>['BEGIN:VCALENDAR','VERSION:2.0',...events,'END:VCALENDAR'].join('\r\n');
const event=(id,lines)=>['BEGIN:VEVENT','UID:'+id,...lines,'END:VEVENT'];
const preview=events=>previewIcsCalendar({text:calendar(events),bindings:new Map([[uid,identity]]),
 source:'ics-fixture',observedAt:'2026-12-02T00:00:00Z',catalogue});

test('a scoped ICS observation can show a corrected start without promoting its UID or writing',()=>{
 const output=preview([...event(uid,['DTSTART;TZID=Europe/Madrid:20261204T203000','LOCATION:Fictici',
  'BEGIN:VALARM','LOCATION:Ignored','END:VALARM']),...event('other',['DTSTART:20261204T193000Z'])]);
 assert.equal(output.issues[0].reason,'unmapped');
 assert.equal(output.results[0].state,'review_required');
 assert.equal(output.results[0].changes[0].current,'2026-12-04T19:30:00.000Z');
 assert.equal(output.results[0].changes[1].current,'Fictici');
 assert.equal(output.results[0].calendar_rpc,undefined);
 assert.doesNotMatch(JSON.stringify(output),/@example/);
});

test('duplicate UID and ambiguous times fail closed; recurrences stay out of the comparator',()=>{
 assert.throws(()=>preview([...event(uid,[]),...event(uid,[])]),/duplicat/);
 assert.throws(()=>preview(event(uid,['DTSTART:20261204T203000'])),/zona horària/);
 assert.throws(()=>preview(event(uid,['DTSTART;TZID=Europe\/Madrid:20261025T023000'])),/ambigua/);
 assert.equal(preview(event(uid,['RRULE:FREQ=WEEKLY'])).issues[0].reason,'recurrence');
 const cancelled=preview(event(uid,['STATUS:CANCELLED'])).results[0];
 assert.deepEqual(cancelled.changes,[{field:'status',previous:null,current:'cancelled'}]);
});
