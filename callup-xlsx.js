const encoder = new TextEncoder();
const ns = 'http://schemas.openxmlformats.org';
const office = ns + '/officeDocument/2006/relationships';
const sheet = ns + '/spreadsheetml/2006/main';
const xml = body => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + body;
const escape = value => String(value ?? '').toWellFormed().replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'')
 .replace(/_x[\da-f]{4}_/gi,match=>'_x005F_'+match.slice(1))
 .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const columns = ['Equip','Data i hora (Madrid)','Local','Visitant','Jugador/a','Dorsal','Reforç de','Competició','Jornada','Pista'];
const draftColumns = ['Estat','Equip','Data i hora (Madrid)','Local','Visitant','Jugador/a','Dorsal','Reforç de','Competició','Jornada','Pista'];
const formatDate = new Intl.DateTimeFormat('ca-ES',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Madrid'});
const startOrder = fixture => Number.isFinite(Date.parse(fixture.starts_at)) ? Date.parse(fixture.starts_at) : Number.MAX_SAFE_INTEGER;

export function weeklyCallupRows(fixtures) {
 const ordered = fixtures.slice().sort((a,b)=>
  String(a.team_name??'').localeCompare(String(b.team_name??''),'ca') ||
  startOrder(a)-startOrder(b));
 return [columns,...ordered.flatMap(fixture=>{
  const at=Date.parse(fixture.starts_at);
  const match=[fixture.team_name,Number.isFinite(at)?formatDate.format(at):'',fixture.home_team,fixture.away_team];
  if(fixture.published===false||!fixture.published_players?.length)return [];
  return fixture.published_players.map(player=>[...match,player.full_name,player.dorsal,
   player.reinforcement ? player.origin_team : '',fixture.competition_name,fixture.round,fixture.venue]);
 })];
}

export function weeklyDraftFilename(week) {
 return 'convocatories-ESBORRANY-'+String(week||'setmana')+'.xlsx';
}

export function weeklyDraftCallupRows(fixtures) {
 const ordered = fixtures.slice().sort((a,b)=>
  String(a.team_name??'').localeCompare(String(b.team_name??''),'ca') ||
  startOrder(a)-startOrder(b));
 const body = ordered.flatMap(fixture=>{
  const at=Date.parse(fixture.starts_at);
  const match=['ESBORRANY',fixture.team_name,Number.isFinite(at)?formatDate.format(at):'',fixture.home_team,fixture.away_team];
  if(fixture.published!==false||!fixture.draft_players?.length)return [];
  return fixture.draft_players.map(player=>[...match,player.full_name,player.dorsal,
   player.reinforcement ? player.origin_team : '',fixture.competition_name,fixture.round,fixture.venue]);
 });
 return [['ESBORRANY — CONVOCATÒRIA NO PUBLICADA (ÚS INTERN DE COORDINACIÓ)'],draftColumns,...body];
}

function crc32(bytes) {
 let crc=0xffffffff;
 for(const byte of bytes){
  crc^=byte;
  for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
 }
 return (crc^0xffffffff)>>>0;
}

function header(size,fields) {
 const bytes=new Uint8Array(size), view=new DataView(bytes.buffer);
 for(const [offset,width,value] of fields)view['setUint'+width](offset,value,true);
 return bytes;
}

// Office Open XML is a ZIP package. Store the small XML parts without compression.
function zip(parts) {
 const files=[],directory=[];
 let offset=0,directorySize=0;
 for(const [path,content] of Object.entries(parts)){
  const name=encoder.encode(path),data=encoder.encode(xml(content)),checksum=crc32(data);
  const common=(start)=>[[start,32,checksum],[start+4,32,data.length],[start+8,32,data.length],[start+12,16,name.length]];
  const local=header(30,[[0,32,0x04034b50],[4,16,20],...common(14)]);
  const index=header(46,[[0,32,0x02014b50],[4,16,20],[6,16,20],...common(16),[42,32,offset]]);
  files.push(local,name,data);
  directory.push(index,name);
  offset+=local.length+name.length+data.length;
  directorySize+=index.length+name.length;
 }
 const count=Object.keys(parts).length;
 const end=header(22,[[0,32,0x06054b50],[8,16,count],[10,16,count],[12,32,directorySize],[16,32,offset]]);
 return new Blob([...files,...directory,end],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}

function columnName(index){
 let name='';
 for(let n=index+1;n>0;n=Math.floor((n-1)/26))name=String.fromCharCode(65+(n-1)%26)+name;
 return name;
}

export function weeklyCallupWorkbook(rows,{sheetName='Convocatòries',headers=[0],labels=[],matrix=false,draftBannerRows=[]}={}) {
 const headingRows=new Set(headers),labelRows=new Set(labels),bannerRows=new Set(draftBannerRows);
 const isDraftTable=draftBannerRows.length>0&&!matrix;
 const cols=matrix?'<col min="1" max="1" width="12" customWidth="1"/><col min="2" max="'+Math.max(2,...rows.map(row=>row.length))+'" width="25" customWidth="1"/>':
  isDraftTable?'<col min="1" max="1" width="14" customWidth="1"/><col min="2" max="6" width="26" customWidth="1"/><col min="7" max="7" width="10" customWidth="1"/><col min="8" max="9" width="26" customWidth="1"/><col min="10" max="10" width="16" customWidth="1"/><col min="11" max="11" width="28" customWidth="1"/>':
  '<col min="1" max="5" width="26" customWidth="1"/><col min="6" max="6" width="10" customWidth="1"/><col min="7" max="8" width="26" customWidth="1"/><col min="9" max="9" width="16" customWidth="1"/><col min="10" max="10" width="28" customWidth="1"/>';
 const pane=matrix?'':isDraftTable?'<pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A3" sqref="A3"/>':'<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/>';
 const filter=matrix?'':isDraftTable?'<autoFilter ref="A2:K'+rows.length+'"/>':'<autoFilter ref="A1:J'+rows.length+'"/>';
 const cells=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((value,j)=>
  '<c r="'+columnName(j)+(i+1)+'"'+(bannerRows.has(i)?' s="3"':headingRows.has(i)?' s="1"':matrix&&j===0&&labelRows.has(i)?' s="2"':'')+' t="inlineStr"><is><t xml:space="preserve">'+escape(value)+'</t></is></c>'
 ).join('')+'</row>').join('');
 return zip({
  '[Content_Types].xml':'<Types xmlns="'+ns+'/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
  '_rels/.rels':'<Relationships xmlns="'+ns+'/package/2006/relationships"><Relationship Id="rId1" Type="'+office+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  'xl/workbook.xml':'<workbook xmlns="'+sheet+'" xmlns:r="'+office+'"><bookViews><workbookView/></bookViews><sheets><sheet name="'+escape(sheetName)+'" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':'<Relationships xmlns="'+ns+'/package/2006/relationships"><Relationship Id="rId1" Type="'+office+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+office+'/styles" Target="styles.xml"/></Relationships>',
  'xl/styles.xml':'<styleSheet xmlns="'+sheet+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'+
   '<fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF112F64"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9EAD3"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFB45309"/><bgColor indexed="64"/></patternFill></fill></fills>'+
   '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
   '<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/><xf numFmtId="0" fontId="1" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>'+
   '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+sheet+'"><sheetViews><sheetView workbookViewId="0"'+(matrix?' showGridLines="0"':'')+'>'+pane+'</sheetView></sheetViews>'+
   '<cols>'+cols+'</cols><sheetData>'+cells+'</sheetData>'+filter+'</worksheet>'
 });
}