import {compareCoordinationObservation} from '../../calendar-coordination.js';
import {googleSheetsReader,manualSheetReader,planCalendarRefresh,readSheetCalendar} from '../../calendar-source-reader.js';

const readScope='https://www.googleapis.com/auth/spreadsheets.readonly';

export class CoordinationAuthorizationError extends Error {}

export async function scheduleCoordinationReview({run,report,wait,signal}){
 while(!signal.aborted){
  let result;
  try{result=await run();}
  catch(error){
   if(error instanceof CoordinationAuthorizationError)throw error;
   await report({state:'retry_pending',next_check_minutes:15});
   await wait(15);
   continue;
  }
  await report(result);
  if(result.state==='disabled'||signal.aborted)return;
  await wait(result.next_check_minutes);
 }
}

export async function inspectCoordinationCalendar({config,fixtures,previousTabs=[],oauth,manual,enabled=false,
 now=new Date(),cadence,fetchImpl=fetch}){
 let reader;
 if(manual){
  reader=manualSheetReader(manual,config);
 }else{
  if(!enabled)return {state:'disabled'};
  if(!oauth?.clientId||!oauth.clientSecret||!oauth.refreshToken)
   throw new CoordinationAuthorizationError('Falten credencials OAuth de servidor.');
  const response=await fetchImpl('https://oauth2.googleapis.com/token',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
   body:new URLSearchParams({client_id:oauth.clientId,client_secret:oauth.clientSecret,
    refresh_token:oauth.refreshToken,grant_type:'refresh_token',scope:readScope})
  });
  if(!response.ok){
   if([400,401,403].includes(response.status))
    throw new CoordinationAuthorizationError('Google ha rebutjat la renovació. Cal revisar el consentiment.');
   throw Error('No s’ha pogut renovar l’accés de lectura de Google.');
  }
  const token=await response.json();
  if(!token.access_token||token.scope!==readScope)
   throw new CoordinationAuthorizationError('Google no ha acreditat únicament la lectura de fulls.');
  reader=googleSheetsReader({allowedDocumentId:config.documentId,getAccessToken:()=>token.access_token,
   fetchImpl:async(url,options)=>{
    const response=await fetchImpl(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000)});
    if([401,403].includes(response.status))throw new CoordinationAuthorizationError('L’accés al full ja no està autoritzat.');
    return response;
   }});
 }
 const result=await readSheetCalendar({config,reader,fixtures,previousTabs,compare:compareCoordinationObservation});
 return {state:'review_required',observed_at:now.toISOString(),next_check_minutes:planCalendarRefresh(now,cadence),
  tab:result.tab??null,observations:result.observations,
  issues:result.issues.map(({kind,teamId,row,column})=>({kind,teamId,row,column}))};
}
