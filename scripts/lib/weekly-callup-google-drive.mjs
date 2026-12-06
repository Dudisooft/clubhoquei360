import {randomUUID} from 'node:crypto';

const origin='https://www.googleapis.com';
const folderMime='application/vnd.google-apps.folder';
const workbookMime='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const fileFields='id,name,version,mimeType,parents,trashed,appProperties,capabilities(canEdit,canAddChildren)';
const driveId=value=>{
 if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,200}$/.test(value))throw Error('Identificador de Drive no vàlid.');
 return value;
};

export function googleWeeklyDrive({accessToken,fetcher=fetch}){
 if(typeof accessToken!=='string'||!accessToken||/[\r\n]/.test(accessToken))throw Error('Cal un token de Drive autoritzat.');
 async function request(path,params={},options={}){
  const url=new URL(path,origin);
  url.search=new URLSearchParams(params);
  const response=await fetcher(url,{...options,headers:{...options.headers,authorization:'Bearer '+accessToken},
   redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Object.assign(Error('La petició a Google Drive ha fallat.'),{status:response.status});
  return {data:await response.json(),etag:response.headers.get('etag')};
 }
 const getFile=id=>request('/drive/v3/files/'+driveId(id),{fields:fileFields,supportsAllDrives:'true'});
 async function validateFolder(folder){
  const {data}=await getFile(folder);
  if(data.id!==folder||data.trashed||data.mimeType!==folderMime||!data.capabilities?.canAddChildren)
   throw Error('La carpeta seleccionada no admet l’exportació.');
  return {id:data.id,name:data.name};
 }
 return {
  validateFolder,
  async findWeeklyFiles({folder,key}){
   if(!/^[a-f0-9]{64}$/.test(key||''))throw Error('Clau d’exportació no vàlida.');
   await validateFolder(folder);
   const q="'"+driveId(folder)+"' in parents and trashed = false and appProperties has { key='ch360_week' and value='"+key+"' }";
   const {data}=await request('/drive/v3/files',{q,fields:'incompleteSearch,nextPageToken,files('+fileFields+')',
    pageSize:'2',supportsAllDrives:'true',includeItemsFromAllDrives:'true'});
   if(data.nextPageToken||data.incompleteSearch)throw Error('Drive no ha pogut comprovar la unicitat de l’exportació.');
   return (data.files||[]).map(file=>{
    if(file.mimeType!==workbookMime||!file.parents?.includes(folder))throw Error('El fitxer de la setmana no correspon a la destinació.');
    return {id:driveId(file.id),version:file.version,checksum:file.appProperties?.ch360_checksum};
   });
  },
  async reserveFileId(){
   const {data}=await request('/drive/v3/files/generateIds',{count:'1',space:'drive',type:'files'});
   return driveId(data.ids?.[0]);
  },
  async writeWeeklyFile({plan,workbook,operation}){
   const {folder,key,checksum,week}=plan;
   if(workbook.type!==workbookMime||workbook.size>5_000_000)throw Error('El fitxer ha de ser un XLSX de fins a 5 MB.');
   const metadata={appProperties:{ch360_week:key,ch360_checksum:checksum}};
   let path='/upload/drive/v3/files',method='POST',guard={};
   if(plan.action==='replace'){
    const {data,etag}=await getFile(plan.fileId);
    if(data.trashed||data.mimeType!==workbookMime||!data.parents?.includes(folder)||!data.capabilities?.canEdit||
      data.appProperties?.ch360_week!==key||data.version!==plan.version||!etag)
     throw Error('Drive no ha pogut garantir la substitució de la versió revisada.');
    path+='/'+driveId(plan.fileId);
    method='PATCH';
    guard={'if-match':etag};
   }else if(plan.action==='create'){
    Object.assign(metadata,{id:driveId(operation?.reservedFileId),name:'convocatories-'+week+'.xlsx',parents:[driveId(folder)]});
   }else throw Error('Operació de Drive no vàlida.');
   const boundary='ch360_'+randomUUID();
   const body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n',JSON.stringify(metadata),
    '\r\n--'+boundary+'\r\nContent-Type: '+workbookMime+'\r\n\r\n',workbook,'\r\n--'+boundary+'--\r\n']);
   const {data}=await request(path,{uploadType:'multipart',supportsAllDrives:'true',fields:fileFields},
    {method,headers:{...guard,'content-type':'multipart/related; boundary='+boundary},body});
   if(data.id!==(plan.fileId||metadata.id)||!data.version||data.appProperties?.ch360_checksum!==checksum)
    throw Error('La resposta de Drive necessita una comprovació abans de repetir l’exportació.');
   return {id:data.id,version:data.version};
  }
 };
}
