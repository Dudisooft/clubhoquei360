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

test('stable UID reconciles reprogramming and venue changes by value, independently of revision metadata',()=>{
 const params={bindings:new Map([[uid,identity]]),source:'ics-fixture',observedAt:'2026-12-02T00:00:00Z',
  feedTeamId:'12413',catalogue:[{...catalogue[0],venue:'Pavelló municipal',geo:{latitude:41,longitude:2}}]};
 const before=calendar(event(uid,['DTSTART:20261219T124500Z','LOCATION:Pavelló municipal','GEO:41;2','SEQUENCE:2']));
 const after=calendar(event(uid,['DTSTART;TZID=Europe/Madrid:20261204T203000','LOCATION:Pavelló alter',
  ' natiu','GEO:41.5;2.1','SEQUENCE:2','LAST-MODIFIED:20261101T100000Z']));
 const result=previewIcsCalendar({...params,text:after,previousText:before});
 assert.throws(()=>previewIcsCalendar({...params,text:after,feedTeamId:'999'}),/fora de l’equip/);
 assert.deepEqual(result.issues,[]);
 assert.equal(result.results[0].match_id,'local-fixture');
 assert.deepEqual(result.results[0].changes.map(change=>change.field),['starts_at','venue','geo']);
 assert.equal(result.results[0].changes[1].current,'Pavelló alternatiu');
 const same=calendar(event(uid,['DTSTART;TZID=Europe/Madrid:20261219T134500','LOCATION: Pavelló   municipal',
  'GEO:41.00;+2.0','SEQUENCE:99','LAST-MODIFIED:20261202T100000Z']));
 assert.deepEqual(previewIcsCalendar({...params,text:same}).results[0].changes,[]);
});

test('only a previously seen future fixture is flagged missing; played matches retain their status',()=>{
 const seen=calendar(event(uid,['DTSTART:20261219T124500Z']));
 const params={bindings:new Map([[uid,identity]]),source:'ics-fixture',observedAt:'2026-12-02T00:00:00Z'};
 const missing=previewIcsCalendar({...params,catalogue,text:calendar([]),previousText:seen});
 assert.equal(missing.issues[0].reason,'missing_future_fixture');
 assert.deepEqual(missing.results,[]);
 const played=[{...catalogue[0],score:[1,0]}];
 assert.deepEqual(previewIcsCalendar({...params,catalogue:played,text:calendar([]),previousText:seen}).issues,[]);
 assert.equal(previewIcsCalendar({...params,catalogue:played,text:seen}).results[0].fixture_state,'played');
});

test('configured postponements and cancellation stay proposals and conflicting external references are quarantined',()=>{
 const second='second@example.invalid';
 const params={bindings:new Map([[uid,identity],[second,identity]]),source:'ics-fixture',
  observedAt:'2026-12-02T00:00:00Z',catalogue,statusMap:{POSTPONED:'postponed'}};
 const postponed=event(uid,['STATUS:POSTPONED']);
 const proposal=previewIcsCalendar({...params,text:calendar(postponed)}).results[0];
 assert.equal(proposal.changes[0].current,'postponed');
 assert.equal(proposal.calendar_rpc,undefined);
 assert.deepEqual(previewIcsCalendar({...params,text:calendar([...postponed,...event(second,['STATUS:CANCELLED'])])})
  .results.map(row=>row.state),['batch_conflict','batch_conflict']);
});

test('reviewed feed registration rejects a different club, duplicate registration or renamed calendar',()=>{
 const registration={club_id:'own',season_id:'season',club_team_id:'team',federation:'FECAPA',
  competition_id:'4786',external_team_id:'12413',expected_cal_name:'Equip D'};
 const own={...catalogue[0],club_id:'own',season_id:'season'},other={...own,club_id:'other',match_id:'other'};
 const options={text:calendar(['X-WR-CALNAME:Equip D',...event(uid,['DTSTART:20261204T193000Z'])]),
  bindings:new Map([[uid,identity]]),source:'ics-fixture',observedAt:'2026-12-02T00:00:00Z',
  catalogue:[own,other],registration,teamEntries:[registration,{...registration,club_id:'other'}]};
 assert.equal(previewIcsCalendar(options).results[0].match_id,'local-fixture');
 assert.throws(()=>previewIcsCalendar({...options,teamEntries:[registration,registration]}),/única/);
 assert.throws(()=>previewIcsCalendar({...options,text:options.text.replace('Equip D','Equip A')}),/nom/);
 assert.throws(()=>previewIcsCalendar({...options,previousText:calendar([])}),/nom/);
});
