import assert from 'node:assert/strict';
import test from 'node:test';
import {weeklyCallupRows,weeklyCallupWorkbook} from '../callup-xlsx.js';

test('weekly workbook groups published participants and writes names as literal text',async()=>{
 const fixtures=[
  {team_name:'B',home_team:'B',away_team:'Rival',competition_name:'Lliga A',round:'Jornada 6',venue:'Pavelló fictici',published_players:[
   {full_name:'=Prova & nom',dorsal:'07',reinforcement:true,origin_team:'A'}
  ]},
  {team_name:'A',published_players:[{full_name:'Nom de prova'}]},
  {team_name:'Esborrany',players:[{full_name:'Nom privat'}]},
  {team_name:'Esborrany amb selecció',published:false,published_players:[{full_name:'Nom privat visible per error'}]}
 ];
 const rows=weeklyCallupRows(fixtures);
 assert.deepEqual(rows.slice(1).map(row=>row[0]),['A','B']);
 assert.deepEqual(rows.at(-1).slice(4),['=Prova & nom','07','A','Lliga A','Jornada 6','Pavelló fictici']);
 const workbook=weeklyCallupWorkbook(rows);
 const bytes=new DataView(await workbook.arrayBuffer());
 assert.equal(bytes.getUint32(0,true),0x04034b50);
 assert.equal(bytes.getUint32(bytes.byteLength-22,true),0x06054b50);
 const contents=await workbook.text();
 assert.match(contents,/<c r="E3" t="inlineStr"><is><t xml:space="preserve">=Prova &amp; nom<\/t>/);
 assert.match(contents,/<pane ySplit="1" topLeftCell="A2".*state="frozen"/);
 assert.match(contents,/<autoFilter ref="A1:J3"/);
 assert.match(contents,/<c r="A1" s="1"/);
 assert.doesNotMatch(contents,/Nom privat|<f>/);
});

test('weekly export sorts equivalent-timezone formats chronologically and escapes literal OOXML sequences',async()=>{
 const values=[
  {team_name:'Equip',starts_at:'2026-11-29T11:00:00+01:00',published_players:[{full_name:'Més tard'}]},
  {team_name:'Equip',starts_at:'2026-11-29T10:30:00+02:00',published_players:[{full_name:'Primer _x000D_'}]},
  {team_name:'Equip',starts_at:null,published_players:[{full_name:'Hora pendent'}]}
 ];
 const rows=weeklyCallupRows(values);
 assert.deepEqual(rows.slice(1).map(row=>row[4]),['Primer _x000D_','Més tard','Hora pendent']);
 assert.match(await weeklyCallupWorkbook(rows).text(),/Primer _x005F_x000D_/);
});
