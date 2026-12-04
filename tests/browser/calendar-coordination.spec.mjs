import {test,expect} from '@playwright/test';
import {weeklyCallupWorkbook} from '../../callup-xlsx.js';
// Calendar-only fixtures; no Google identity or productive request is used.
for(const format of ['JSON','XLSX'])test('manual '+format+' calendar review saves only an identified own-club observation',async({page})=>{
 await page.route('**/coordination-fixture.html',r=>r.fulfill({contentType:'text/html',body:'<main id="root"></main><script type="module">'+
 "import {mountCoordinationCalendar} from './calendar-coordination.js';"+
 "const config={clubId:'club-fictici',seasonId:'season',documentId:'document-fictici',seasonStartYear:2026,calendarBlocks:[3,21],lastColumn:'T',teams:[{header:'Infantil FICTICI',teamId:'team'}],ownLabels:['IHC']};"+
 "localStorage.setItem('ch360-coordination-calendar:club-fictici',JSON.stringify(config));window.commands=[];"+
 "const tables={clubs:[{id:'club-fictici',name:'Club FICTICI'}],seasons:[{id:'season',label:'2026/27'}],teams:[{id:'team',club_id:'club-fictici',season_id:'season',name:'Infantil FICTICI'}],federation_competitions:[{id:'comp',club_id:'club-fictici',season_id:'season',name:'Competició FICTÍCIA'}],federation_groups:[{id:'group',competition_id:'comp'}],federation_team_entries:[{id:'entry',club_team_id:'team',competition_id:'comp'}],federation_match_teams:[{match_id:'fixture',entry_id:'entry',side:'away'}],federation_matches:[{id:'fixture',group_id:'group',home_team:'Rival FICTICI',away_team:'Equip FICTICI',federation_start_at:'2026-12-19T12:45:00Z'}]};"+
 "const db={from(table){const q={select(){return q},order(){return q},range:async()=>({data:tables[table]||[]})};return q;},rpc:async(name,args)=>{if(name==='match_calendar_state')return {data:{can_correct:true,revision:0}};window.commands.push({name,args});return {data:{status:'discrepancy'}};}};"+
 "mountCoordinationCalendar(document.getElementById('root'),{db,clubId:'club-fictici'});</script>"}));
 await page.goto('/clubhoquei360/coordination-fixture.html');
 await page.getByText('Revisa el calendari de coordinació',{exact:true}).click();
 const pack={clubId:'club-fictici',seasonId:'season',documentId:'document-fictici',tab:{id:123,title:'5-6 Des',index:0},
  blocks:[{firstRow:3,rows:[[],['Partit'],['Hora']]},{firstRow:21,rows:[['','Infantil FICTICI'],['Partit','Rival FICTICI - IHC'],['Hora','Div 20,30h']]}]};
 if(format==='XLSX'){
  const rows=Array(24);
  for(const block of pack.blocks)block.rows.forEach((row,index)=>{
   if(row.length)rows[block.firstRow-1+index]=row;
  });
  const workbook=weeklyCallupWorkbook(rows,{sheetName:pack.tab.title});
  await page.getByLabel('Full XLSX de calendari').setInputFiles({
   name:'calendar.xlsx',mimeType:workbook.type,buffer:Buffer.from(await workbook.arrayBuffer())
  });
  await page.getByLabel('Pestanya del calendari XLSX').selectOption({label:'5-6 Des'});
  await page.getByRole('button',{name:'Previsualitza el calendari XLSX'}).click();
 }else{
  await page.getByLabel('Importa només les files de calendari').setInputFiles({name:'calendar-only.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});
 }
 await expect(page.getByRole('status')).toContainText('Font interna del club');
 await expect(page.locator('main')).toContainText('4/12/2026');
 expect(await page.evaluate(()=>window.commands)).toEqual([]);
 await page.getByRole('button',{name:'Desa l’evidència revisada'}).click();
 await expect(page.getByRole('status')).toContainText('no s’ha canviat automàticament');
 const commands=await page.evaluate(()=>window.commands);
 expect(commands).toHaveLength(1);expect(commands[0].name).toBe('record_club_calendar_evidence');
 expect(commands[0].args.p_values.starts_at).toBe('2026-12-04T19:30:00.000Z');
 expect(commands[0].args.p_source_ref.range).toBe('B21:B23');
 expect(JSON.stringify(commands)).not.toContain('players');
 pack.clubId='foreign';
 await page.getByLabel('Importa només les files de calendari').setInputFiles({name:'foreign.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});
 await expect(page.getByRole('status')).toContainText('fora de club');
 expect(await page.evaluate(()=>window.commands.length)).toBe(1);
});
