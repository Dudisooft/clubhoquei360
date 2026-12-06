import {createHmac,randomBytes} from 'node:crypto';
import {readFile,unlink} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {docker,authName,network,secrets,sql,desktopPilotOrigin,work,mainPilot} from './staging-runtime.mjs';
assert.equal(mainPilot,true);
const suffix=randomBytes(5).toString('hex');
const adminEmail='it-admin-'+suffix+'@example.invalid',email='it-member-'+suffix+'@example.invalid';
const password=randomBytes(24).toString('hex');
const testEmail2='it-expiry-'+suffix+'@example.invalid';
const ids=[];
const drafted=[];
const accessAssignments=[];
const quote=value=>"'"+value.replaceAll("'","''")+"'";
const [club,team,otherClub]=sql("select t.club_id,t.id,c.id from public.teams t join public.clubs c on c.id<>t.club_id limit 1").split('|');
const ip=JSON.parse(docker(['inspect',authName]).stdout)[0].NetworkSettings.Networks[network].IPAddress;
const b64=data=>Buffer.from(JSON.stringify(data)).toString('base64url');
const payload=b64({alg:'HS256',typ:'JWT'})+'.'+b64({role:'service_role',exp:Math.floor(Date.now()/1000)+60});
const service=payload+'.'+createHmac('sha256',secrets.jwtSecret).update(payload).digest('base64url');
const request=(origin,path,method='GET',body,token)=>fetch(origin+path,{
 method,headers:{apikey:secrets.anonKey,...(token?{authorization:'Bearer '+token}:{}),...(body?{'content-type':'application/json'}:{})},
 ...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)
});
async function check(promise,status,label){
 const response=await promise;
 assert.equal(response.status,status,label);
 return response.headers.get('content-type')?.includes('application/json')?response.json():null;
}
const pilot=(path,method,body,token)=>request(desktopPilotOrigin,path,method,body,token);
const rpc=(name,body,token)=>pilot('/rest/v1/rpc/'+name,'POST',body,token);
const sign=(address,pass)=>pilot('/auth/v1/token?grant_type=password','POST',{email:address,password:pass});
try{
 const admin=await check(request('http://'+ip+':9999','/admin/users','POST',{email:adminEmail,password,email_confirm:true},service),200,'Create fictional administrator');
 ids.push(admin.id);
 sql("insert into public.club_memberships(club_id,user_id,role) values("+quote(club)+","+quote(admin.id)+",'admin')");
 const {access_token:adminToken}=await check(sign(adminEmail,password),200,'Admin login');
 await check(rpc('manage_club_invitation_drafts',{p_club:otherClub,p_action:'list'},adminToken),403,'Other club denied');
 const account=async(address,accessUntil=null)=>{
  const result=await check(rpc('manage_club_invitation_drafts',{p_club:club,p_action:'create',p_email:address,p_role:'delegate',p_team:team},adminToken),200,'Draft created');
  const id=result.drafts.find(row=>row.email===address).id;
  drafted.push(id);
  await check(pilot('/pilot/invitations','POST',{id,accessUntil},adminToken),204,'Lab email generated');
  const link=new URL((await readFile(join(work,'lab-mailbox',id+'.txt'),'utf8')).trim());
  const params=new URLSearchParams(link.hash.slice(1));
  assert.equal(link.origin,desktopPilotOrigin);
  await check(pilot(link.pathname),200,'Local acceptance page');
  const token=params.get('token'),emailToken=params.get('emailToken');
  await check(rpc('accept_lab_invitation',{p_token:token},adminToken),403,'Wrong verified account denied');
  const {access_token:recipient,user}=await check(pilot('/auth/v1/verify','POST',{token_hash:emailToken,type:'invite'}),200,'Email verified through GoTrue');
  ids.push(user.id);
  assert.equal(user.email,address);
  assert.ok(user.email_confirmed_at);
  await check(pilot('/auth/v1/user','PUT',{password},recipient),200,'Password saved');
  assert.equal(await check(rpc('accept_lab_invitation',{p_token:token},recipient),200,'Membership activated'),club);
  await check(rpc('accept_lab_invitation',{p_token:token},recipient),403,'Second use denied');
  const session=await check(sign(address,password),200,'Accepted account can sign back in');
  return {id,userId:user.id,token:session.access_token};
 };
 const member=await account(email);
 const assigned=await check(pilot('/rest/v1/club_memberships?select=club_id,team_id,role','GET',null,member.token),200,'Member can read own membership');
 assert.deepEqual(assigned,[{club_id:club,team_id:team,role:'delegate'}]);
 const grant={p_club:club,p_team:team,p_account:member.userId,p_role:'coach',p_reason:'Cobertura fictícia'};
 const assign=(body,token)=>rpc('create_existing_club_access_assignment',body,token);
 await check(assign(grant,member.token),403,'Member cannot grant their own role');
 await check(assign({...grant,p_club:otherClub},adminToken),403,'Cross-club grant denied');
 await check(assign({...grant,p_role:'admin',p_team:null},adminToken),403,'Club admin cannot grant administrator role');
 const assignments=await check(assign(grant,adminToken),200,'Create second affiliation');
 const coachAssignment=assignments.find(row=>row.account===member.userId&&row.role==='coach');
 assert.ok(coachAssignment?.id);
 accessAssignments.push(coachAssignment.id);
 const readRoles=()=>check(pilot('/rest/v1/club_memberships?select=role&order=role','GET',null,member.token),200,'Read current assignments with the original session');
 assert.deepEqual(await readRoles(),[{role:'coach'},{role:'delegate'}]);
 await check(rpc('manage_access_assignments',{p_club:club,p_assignment:coachAssignment.id,
  p_action:'revoke',p_reason:'Fi de la cobertura fictícia'},adminToken),200,'Revoke only the second affiliation');
 assert.deepEqual(await readRoles(),[{role:'delegate'}]);
 const lifecycle=(id,action)=>rpc('manage_lab_invitation',{p_id:id,p_action:action},adminToken);
 const allowed=token=>rpc('lab_session_allowed',{},token);
 await check(lifecycle(member.id,'suspend'),200,'Suspend');
 await check(allowed(member.token),403,'Existing session suspended');
 await check(lifecycle(member.id,'resume'),200,'Resume');
 await check(allowed(member.token),200,'Existing session resumed');
 await check(lifecycle(member.id,'revoke'),200,'Revoke');
 await check(allowed(member.token),403,'Existing session revoked');
 const history=await check(rpc('lab_invitation_history',{p_club:club,p_invitation:member.id},adminToken),200,'Scoped history');
 assert.deepEqual(history.map(entry=>entry.action),['issued','accepted','suspended','resumed','revoked']);
 await check(rpc('lab_invitation_history',{p_club:otherClub,p_invitation:member.id},adminToken),403,'Cross-club history denied');
 const expiring=await account(testEmail2,new Date(Date.now()+60000).toISOString());
 sql("update app_private.club_invitation_drafts set access_until=now() where id="+quote(expiring.id));
 await check(pilot('/rest/v1/club_memberships?select=id','GET',null,expiring.token),403,'Existing session expired');
 await check(pilot('/auth/v1/signup','POST',{email:'uninvited-'+suffix+'@example.invalid',password}),404,'Public signup unavailable');
 console.log('Pilot invitation integration passed: verified email, one-time acceptance, access scope, suspension, revocation and expiry.');
}finally{
 for(const id of drafted)await unlink(join(work,'lab-mailbox',id+'.txt')).catch(()=>{});
 if(drafted.length)sql("delete from app_private.lab_invitation_history where invitation_id in ("+drafted.map(quote).join(',')+");");
 if(accessAssignments.length)sql("delete from app_private.access_assignment_history where assignment_id in ("+accessAssignments.map(quote).join(',')+");");
 sql("delete from app_private.club_invitation_drafts where email in ("+[email,testEmail2].map(quote).join(',')+"); delete from auth.users where email in ("+[adminEmail,email,testEmail2].map(quote).join(',')+");");
}
