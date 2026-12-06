import http from 'node:http';import {secrets,docker,network,apiPort,siteUrl,authName,restName,mainPilot,work,desktopPilotOrigin} from './staging-runtime.mjs';
import {localInvitation} from './lab-invitations.mjs';
import {weeklyDriveHandler} from './lib/weekly-callup-drive-handler.mjs';

function target(name,port){const i=JSON.parse(docker(['inspect',name]).stdout)[0];if(i.Config.Labels?.['ch360.staging']!==secrets.projectId)throw Error('Gateway target is not staging.');const ip=i.NetworkSettings.Networks[network]?.IPAddress;if(!ip)throw Error('Missing isolated target IP.');return {hostname:ip,port};}
const exportWeekly=weeklyDriveHandler({target,secrets,authName,restName,work});
const server=http.createServer(async(req,res)=>{
 const origin=req.headers.origin;if(origin&&origin!==siteUrl&&!(mainPilot&&origin===desktopPilotOrigin)){res.writeHead(403);res.end();return;}
 res.setHeader('Access-Control-Allow-Origin',origin||siteUrl);res.setHeader('Access-Control-Allow-Headers','authorization,apikey,content-type,x-client-info,x-supabase-api-version,prefer,range,range-unit');res.setHeader('Access-Control-Allow-Methods','GET,POST,PATCH,DELETE,OPTIONS');res.setHeader('Access-Control-Expose-Headers','content-range');
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 if(req.url==='/.well-known/ch360-staging'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({projectId:secrets.projectId,isolation:'local-only',auth:'Supabase GoTrue',database:'PostgreSQL',rest:'PostgREST'}));return;}
 if(mainPilot&&req.url==='/pilot/weekly-drive'&&req.method==='POST')return exportWeekly(req,res);
 if(mainPilot&&req.url==='/pilot/invitations'&&req.method==='POST'){
  await localInvitation(req,res,{target,secrets,authName,restName,work,siteUrl:desktopPilotOrigin});
  return;
 }
 const auth=req.url?.startsWith('/auth/v1/'),rest=req.url?.startsWith('/rest/v1/');if((!auth&&!rest)||req.url.includes('oevprbchlhyglhvopnvy')){res.writeHead(404);res.end();return;}
 if(req.headers.apikey!==secrets.anonKey&&req.url!=='/auth/v1/health'){res.writeHead(401);res.end();return;}
 let upstream;try{upstream=target(auth?authName:restName,auth?9999:3000);}catch{res.writeHead(503);res.end();return;}
 const headers={...req.headers,host:'127.0.0.1'};delete headers.origin;const proxy=http.request({...upstream,path:req.url.replace(auth?'/auth/v1':'/rest/v1',''),method:req.method,headers},up=>{res.writeHead(up.statusCode,Object.fromEntries(Object.entries(up.headers).filter(([k])=>!k.startsWith('access-control'))));up.pipe(res);});proxy.on('error',()=>{if(!res.headersSent)res.writeHead(503);res.end();});req.pipe(proxy);
});server.listen(apiPort,'127.0.0.1',()=>console.log('Isolated gateway ready on loopback; forwards to real Auth and PostgREST.'));
