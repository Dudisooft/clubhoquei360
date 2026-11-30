const encoder = new TextEncoder();
const ns = 'http://schemas.openxmlformats.org';
const office = ns + '/officeDocument/2006/relationships';
const sheet = ns + '/spreadsheetml/2006/main';
const xml = body => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + body;
const escape = value => String(value ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')
 .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const columns = ['Equip','Data i hora (Madrid)','Local','Visitant','Jugador/a','Dorsal','Reforç de'];
const formatDate = new Intl.DateTimeFormat('ca-ES',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Madrid'});

export function weeklyCallupRows(fixtures) {
 const ordered = fixtures.slice().sort((a,b)=>
  String(a.team_name??'').localeCompare(String(b.team_name??''),'ca') ||
  String(a.starts_at??'').localeCompare(String(b.starts_at??'')));
 return [columns,...ordered.flatMap(fixture=>{
  const at=Date.parse(fixture.starts_at);
  const match=[fixture.team_name,Number.isFinite(at)?formatDate.format(at):'',fixture.home_team,fixture.away_team];
  if(!fixture.published_players?.length)return [];
  return fixture.published_players.map(player=>[...match,player.full_name,player.dorsal,
   player.reinforcement ? player.origin_team : '']);
 })];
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

export function weeklyCallupWorkbook(rows) {
 const cells=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((value,j)=>
  '<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+escape(value)+'</t></is></c>'
 ).join('')+'</row>').join('');
 return zip({
  '[Content_Types].xml':'<Types xmlns="'+ns+'/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  '_rels/.rels':'<Relationships xmlns="'+ns+'/package/2006/relationships"><Relationship Id="rId1" Type="'+office+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
  'xl/workbook.xml':'<workbook xmlns="'+sheet+'" xmlns:r="'+office+'"><sheets><sheet name="Convocatòries" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':'<Relationships xmlns="'+ns+'/package/2006/relationships"><Relationship Id="rId1" Type="'+office+'/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
  'xl/worksheets/sheet1.xml':'<worksheet xmlns="'+sheet+'"><cols><col min="1" max="5" width="26" customWidth="1"/><col min="6" max="6" width="10" customWidth="1"/><col min="7" max="7" width="26" customWidth="1"/></cols><sheetData>'+cells+'</sheetData><autoFilter ref="A1:G'+rows.length+'"/></worksheet>'
 });
}
