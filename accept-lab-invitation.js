import {db} from './app-client.js';

const params=new URLSearchParams(location.hash.slice(1));
const token=params.get('token'),emailToken=params.get('emailToken');
history.replaceState(null,'',location.pathname);
const form=document.getElementById('acceptLab');
const status=document.getElementById('labStatus');
if(['http://127.0.0.1:56382','http://127.0.0.1:46382'].includes(location.origin)&&/^[a-f0-9]{64}$/.test(token||'')&&emailToken){
 form.hidden=false;
 status.textContent='';
 let verifiedAccount=null;
 form.onsubmit=async event=>{
  event.preventDefault();
  form.inert=true;
  status.textContent='Verificant l’accés…';
  try{
   if(!verifiedAccount){
    const {data,error}=await db.auth.verifyOtp({token_hash:emailToken,type:'invite'});
    if(error||!data.user?.email?.endsWith('@example.invalid'))throw Error();
    verifiedAccount=data.user.id;
   }
   const {data:session}=await db.auth.getSession();
   if(session.session?.user.id!==verifiedAccount)throw Error();
   const password=document.getElementById('labPassword').value;
   const {error:passwordError}=await db.auth.updateUser({password});
   if(passwordError)throw Error();
   const {error}=await db.rpc('accept_lab_invitation',{p_token:token});
   if(error)throw Error();
   location.replace('./');
  }catch{
   status.textContent='No s’ha pogut activar l’accés. Comprova l’enllaç i la contrasenya.';
  }finally{form.inert=false;}
 };
}
