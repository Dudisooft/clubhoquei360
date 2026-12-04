import test from 'node:test';
import assert from 'node:assert/strict';
import {weeklyCallupWorkbook} from '../callup-xlsx.js';
import {readBrowserXlsxFile,readXlsxRange} from '../coordination-xlsx.js';
import {manualSheetReader} from '../calendar-source-reader.js';

test('XLSX calendar ranges preserve leading, intermediate and trailing empty rows',async()=>{
 const rowsWithGaps=Array(5);
 rowsWithGaps[1]=['Equip fictici'];
 rowsWithGaps[3]=['Partit fictici','20:30'];
 const file=weeklyCallupWorkbook(rowsWithGaps);
 const {sheets:[sheet]}=await readBrowserXlsxFile(await file.arrayBuffer());
 assert.deepEqual(readXlsxRange(sheet,1,7,'B'),[
  ['',''],['Equip fictici',''],['',''],['Partit fictici','20:30'],['',''],['',''],['','']
 ]);
 const rows=readXlsxRange(sheet,3,5,'B');
 assert.deepEqual(rows,[['',''],['Partit fictici','20:30'],['','']]);
 const config={clubId:'club',seasonId:'season',documentId:'document',calendarBlocks:[3],lastColumn:'B'};
 const tab={id:1,title:'5-6 Des',index:0};
 const reader=manualSheetReader({clubId:'club',seasonId:'season',documentId:'document',tab,
  blocks:[{firstRow:3,rows}]},config);
 assert.deepEqual(await reader.readRows('document',tab.title,'A3:B5'),rows);
 await assert.rejects(reader.readRows('document',tab.title,'A4:B6'),/Rang absent/);
});
