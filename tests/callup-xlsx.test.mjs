import assert from 'node:assert/strict';
import test from 'node:test';
import {weeklyCallupRows,weeklyCallupWorkbook} from '../callup-xlsx.js';

test('weekly workbook groups published participants and writes names as literal text',async()=>{
 const fixtures=[
  {team_name:'B',home_team:'B',away_team:'Rival',published_players:[
   {full_name:'=Prova & nom',dorsal:'07',reinforcement:true,origin_team:'A'}
  ]},
  {team_name:'A',published_players:[{full_name:'Nom de prova'}]},
  {team_name:'Esborrany',players:[{full_name:'Nom privat'}]}
 ];
 const rows=weeklyCallupRows(fixtures);
 assert.deepEqual(rows.slice(1).map(row=>row[0]),['A','B']);
 assert.deepEqual(rows.at(-1).slice(4),['=Prova & nom','07','A']);
 const workbook=weeklyCallupWorkbook(rows);
 const bytes=new DataView(await workbook.arrayBuffer());
 assert.equal(bytes.getUint32(0,true),0x04034b50);
 assert.equal(bytes.getUint32(bytes.byteLength-22,true),0x06054b50);
 const contents=await workbook.text();
 assert.match(contents,/<c r="E3" t="inlineStr"><is><t xml:space="preserve">=Prova &amp; nom<\/t>/);
 assert.doesNotMatch(contents,/Nom privat|<f>/);
});
