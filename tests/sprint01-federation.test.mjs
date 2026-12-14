import test from 'node:test';
import assert from 'node:assert/strict';
import {importLegacyCalendar, normalizeCalendar, PublicFederation} from '../scripts/lib/public-federation.mjs';

const game={home_id:'12',away_id:'13',home_name:'Equip A',away_name:'Equip B',idp:'125',dia_partido:'14/12/2026'};
const round={dia_partido:'JORNADA',home_name:'Jornada 2'};
const fecapa=(date,venue)=>`<table id="my_calendar_table"><tr><td>Jornada 1</td></tr>
  <tr class="team_12 team_13"><td>${date}</td><td>19:30</td><td>${venue}</td>
  <td class="nombre_junto_logo">Equip A</td><td class="nombre_junto_logo">Equip B</td><td></td></tr></table>`;

test('FECAPA never treats a time as a venue when a date is missing',()=>{
 const match=importLegacyCalendar(fecapa('Pendent',''),'42')[0];
 assert.equal(match.venue,'');
 assert.equal(match.time,'19:30');
 assert.equal(importLegacyCalendar(fecapa('14/12/2026','Pista A'),'42')[0].venue,'Pista A');
});

test('RFEP phase change cannot reuse the preceding round',()=>{
 const secondPhase={dia_partido:'FASE',home_name:'Fase 2'};
 assert.throws(()=>normalizeCalendar('RFEP','42','41',[round,game,secondPhase,{...game,idp:'126'}]),/Jornada/);
});

test('equivalent duplicate rows retain the official match number regardless of order',()=>{
 const pending={...game,idp:''};
 for(const pair of [[pending,game],[game,pending]]){
  const matches=normalizeCalendar('RFEP','42','41',[round,...pair]);
  assert.equal(matches.length,1);
  assert.equal(matches[0].official_match_id,'125');
 }
 assert.throws(()=>normalizeCalendar('RFEP','42','41',[round,game,{...game,idp:'126'}]),/contradictori/);
});

test('FECAPA incomplete refresh preserves last good snapshot',async()=>{
 let time=1000;
 const source=new PublicFederation({now:()=>time,ttl:1,fetcher:async()=>new Response(
   time===1000?fecapa('14/12/2026','Pista A'):fecapa('14/12/2026','Pista A').replace('</table>',
   '<tr class="team_12 team_14"><td></td><td></td><td></td><td></td><td></td><td></td></tr></table>'))});
 const first=await source.calendar('FECAPA','42');
 time+=10;
 const latest=await source.calendar('FECAPA','42');
 assert.equal(latest.stale,true);
 assert.equal(latest.verifiedAt,first.verifiedAt);
 assert.deepEqual(latest.fixtures,first.fixtures);
});
