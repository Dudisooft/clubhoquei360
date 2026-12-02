import {compareCoordinationObservation} from '../../calendar-coordination.js';
import {googleSheetsReader,manualSheetReader,planCalendarRefresh,readSheetCalendar} from '../../calendar-source-reader.js';

const readScope='https://www.googleapis.com/auth/spreadsheets.readonly';

export async function inspectCoordinationCalendar({config,fixtures,previousTabs=[],oauth,manual,enabled=false,
 now=new Date(),cadence,fetchImpl=fetch}){
 let reader;
 if(manual){
  reader=manualSheetReader(manual,config);
 }else{
  if(!enabled)return {state:'disabled'};
  if(!oauth?.clientId||!oauth.clientSecret||!oauth.refreshToken)throw Error('Falten credencials OAuth de servidor.');
  const response=await fetchImpl('https://oauth2.googleapis.com/token',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
   body:new URLSearchParams({client_id:oauth.clientId,client_secret:oauth.clientSecret,
    refresh_token:oauth.refreshToken,grant_type:'refresh_token',scope:readScope})
  });
  if(!response.ok)throw Error('No s’ha pogut renovar l’accés de lectura de Google.');
  const token=await response.json();
  if(!token.access_token||token.scope!==readScope)throw Error('Google no ha acreditat únicament la lectura de fulls.');
  reader=googleSheetsReader({allowedDocumentId:config.documentId,getAccessToken:()=>token.access_token,
   fetchImpl:(url,options)=>fetchImpl(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000)})});
 }
 const result=await readSheetCalendar({config,reader,fixtures,previousTabs,compare:compareCoordinationObservation});
 return {state:'review_required',observed_at:now.toISOString(),next_check_minutes:planCalendarRefresh(now,cadence),
  tab:result.tab??null,observations:result.observations,
  issues:result.issues.map(({kind,teamId,row,column})=>({kind,teamId,row,column}))};
}
