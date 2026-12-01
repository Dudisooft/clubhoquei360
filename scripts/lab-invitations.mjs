import {createHash,createHmac,randomBytes} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function serviceToken(secret){
 const payload = encode({alg:'HS256',typ:'JWT'})+'.'+encode({role:'service_role',exp:Math.floor(Date.now()/1000)+60});
 return payload+'.'+createHmac('sha256',secret).update(payload).digest('base64url');
}

async function post(upstream,path,authorization,body){
 return fetch('http://'+upstream.hostname+':'+upstream.port+path,{
  method:'POST',headers:{authorization,'content-type':'application/json'},
  body:JSON.stringify(body),signal:AbortSignal.timeout(10000)
 });
}

export async function localInvitation(req,res,{target,secrets,authName,restName,work,siteUrl}){
 const reply=status=>res.writeHead(status,{'Cache-Control':'no-store'}).end();
 try{
  if(req.headers.apikey!==secrets.anonKey||!/^Bearer [\w.-]+$/.test(req.headers.authorization||''))return reply(401);
  let length=0;
  const chunks=[];
  for await(const chunk of req){
   length+=chunk.length;
   if(length>4096)return reply(413);
   chunks.push(chunk);
  }
  const {id,accessUntil=null}=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!/^[a-f0-9-]{36}$/i.test(id||''))return reply(400);
  const token=randomBytes(32).toString('hex');
  const controlled=await post(target(restName,3000),'/rpc/manage_lab_invitation',req.headers.authorization,
   {p_id:id,p_action:'issue',p_digest:createHash('sha256').update(token).digest('hex'),p_access_until:accessUntil});
  if(!controlled.ok)return reply(controlled.status);
  const email=await controlled.json();
  if(!/^[a-z0-9._+-]+@example\.invalid$/.test(email))return reply(403);
  const generated=await post(target(authName,9999),'/admin/generate_link','Bearer '+serviceToken(secrets.jwtSecret),
   {type:'invite',email,redirect_to:siteUrl});
  if(!generated.ok)return reply(409);
  const {hashed_token:emailToken}=await generated.json();
  if(typeof emailToken!=='string'||!emailToken)return reply(502);
  const mailbox=join(work,'lab-mailbox');
  await mkdir(mailbox,{mode:0o700,recursive:true});
  const fragment=new URLSearchParams({emailToken,token});
  await writeFile(join(mailbox,id+'.txt'),siteUrl+'/accept-lab-invitation.html#'+fragment+'\n',{mode:0o600});
  return reply(204);
 }catch{return reply(502);}
}
