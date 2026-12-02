import assert from 'node:assert/strict';
import test from 'node:test';
import {inspectCoordinationCalendar,scheduleCoordinationReview,CoordinationAuthorizationError} from '../scripts/lib/coordination-calendar-worker.mjs';
import {compareCalendarSources} from '../scripts/lib/calendar-source-conflicts.mjs';

const config={clubId:'fictional-club',seasonId:'fictional-season',documentId:'fictional-document',
 seasonStartYear:2026,calendarBlocks:[3],lastColumn:'B',teams:[{header:'Equip',teamId:'fictional-team'}]};
const tab={id:1,title:'5-6 Des',index:0};
const rows=[[null,'Equip'],['Partit','Rival - Equip'],['Hora','Div 20.30']];
const fixtures=[{id:'m1',match_id:'m1',clubId:config.clubId,seasonId:config.seasonId,teamId:'fictional-team',
 federation:'FECAPA',season:'41',competition_id:'123',group:'456',round_label:'J1',home_id:'11',away_id:'12',
 acceptedLabels:['Rival - Equip'],starts_at:'2026-12-19T13:45:00+01:00'}];
const oauth={clientId:'fictional-client',clientSecret:'fictional-secret',refreshToken:'fictional-refresh'};
const scope='https://www.googleapis.com/auth/spreadsheets.readonly';
const now=new Date('2026-12-02T18:00:00Z');

test('scheduler retries a temporary failure and stops on revoked authorization',async()=>{
 const attempts=[Error('temporary'),{state:'review_required',next_check_minutes:60},
  new CoordinationAuthorizationError('revoked')];
 const waits=[],reports=[];
 await assert.rejects(scheduleCoordinationReview({
  signal:new AbortController().signal,
  run:async()=>{const value=attempts.shift();if(value instanceof Error)throw value;return value;},
  report:result=>reports.push(result.state),wait:minutes=>waits.push(minutes)
 }),/revoked/);
 assert.deepEqual(waits,[15,60]);
 assert.deepEqual(reports,['retry_pending','review_required']);
 const response=await inspectCoordinationCalendar({config,fetchImpl:()=>assert.fail('network disabled')});
 await scheduleCoordinationReview({run:()=>response,signal:new AbortController().signal,
  report:result=>assert.equal(result.state,'disabled'),wait:()=>assert.fail('disabled job must exit')});
});

test('default invokes no network and the enclosed calendar export works without OAuth',async()=>{
 const forbidden=()=>{throw Error('Network disabled for the test');};
 assert.deepEqual(await inspectCoordinationCalendar({config,fetchImpl:forbidden}),{state:'disabled'});
 const manual={clubId:config.clubId,seasonId:config.seasonId,documentId:config.documentId,tab,blocks:[{firstRow:3,rows}]};
 const report=await inspectCoordinationCalendar({config,manual,fixtures,now,fetchImpl:forbidden});
 assert.equal(report.next_check_minutes,60);
 assert.equal(report.observations[0].values.starts_at,'2026-12-04T19:30:00.000Z');
 assert.equal(report.observations[0].comparison.calendar_rpc,undefined);
 assert.equal(Object.hasOwn(report,'blocks'),false);
});

test('offline refresh reads only the approved Sheets ranges and rejects broader scope',async()=>{
 const seen=[];
 const transport=granted=>async(url,options)=>{
  const parsed=new URL(url);
  seen.push([parsed.hostname,options.method??'GET',decodeURIComponent(parsed.pathname)]);
  assert.equal(options.redirect,'error');
  if(parsed.hostname==='oauth2.googleapis.com'){
   assert.equal(options.body.get('grant_type'),'refresh_token');
   return Response.json({scope:granted,access_token:'fictional-access'});
  }
  assert.equal(options.headers.Authorization,'Bearer fictional-access');
  return parsed.pathname.includes('/values/')?Response.json({values:rows})
   :Response.json({sheets:[{properties:{sheetId:tab.id,title:tab.title,index:tab.index}}]});
 };
 const params={config,fixtures,oauth,enabled:true,now};
 await assert.rejects(inspectCoordinationCalendar({...params,fetchImpl:transport(scope+' other')}),/lectura/);
 assert.equal(seen.length,1);
 const report=await inspectCoordinationCalendar({...params,fetchImpl:transport(scope)});
 assert.equal(report.observations.length,1);
 assert.deepEqual(seen.slice(1).map(item=>item[1]),['POST','GET','GET']);
 assert.match(seen.at(-1)[2],/fictional-document\/values\/'5-6 Des'!A3:B5$/);
 assert.doesNotMatch(JSON.stringify(report),/fictional-(secret|refresh|access)/);
});

test('equivalent times and venue formatting agree; conflicting fields retain provenance',()=>{
 const result=compareCalendarSources([
  {matchId:'m1',source:'drive',values:{starts_at:'2026-12-04T20:30:00+01:00',venue:'Pavelló  Municipal'}},
  {matchId:'m1',source:'ics',values:{starts_at:'2026-12-04T19:30:00Z',venue:' pavelló municipal '}},
  {matchId:'m1',source:'federation',values:{starts_at:'2026-12-19T12:45:00Z',venue:null}},
  {matchId:'m2',source:'drive',values:{starts_at:'2026-12-18T19:30:00Z'}}
 ]);
 assert.equal(result.length,1);
 assert.equal(result[0].field,'starts_at');
 assert.deepEqual(result[0].alternatives.map(entry=>entry.sources),[['drive','ics'],['federation']]);
});
