export function mountCallupDocuments(root,db,fixture,{buttonLabel='Mostra fitxes'}={}) {
 const button=document.createElement('button');
 button.type='button';
 button.textContent=buttonLabel;
 root.append(button);
 const dialog=document.createElement('dialog');
 dialog.setAttribute('aria-label','Fitxes federatives');
 dialog.style.width='min(44rem, calc(100% - 1rem))';
 root.append(dialog);
 const picker=document.createElement('select');
 picker.setAttribute('aria-label','Jugador convocat');
 const status=document.createElement('p');
 status.setAttribute('role','status');
 const link=document.createElement('a');
 link.target='_blank';
 link.rel='noopener noreferrer';
 link.textContent='Obre el PDF privat';
 link.hidden=true;
 const action=(text,handler)=>{
  const control=document.createElement('button');
  control.type='button';
  control.textContent=text;
  control.onclick=handler;
  return control;
 };
 let request=0,url=null;
 function clear(){
  request++;
  link.hidden=true;
  link.removeAttribute('href');
  if(url){URL.revokeObjectURL(url);url=null;}
 }
 dialog.onclose=clear;
 const api=async player=>{
  const {data,error}=await db.rpc('callup_federation_documents',{
   p_fixture:fixture.fixture_id,p_team:fixture.team_id,p_player:player
  });
  if(error)throw error;
  return data;
 };
 async function select(){
  clear();
  if(!picker.value)return;
  const version=request;
  status.textContent='Carregant la fitxa…';
  try{
   const [player]=await api(picker.value);
   if(version!==request||!dialog.open||!root.isConnected)return;
   if(!player?.pdf){status.textContent='Aquest jugador no té cap fitxa disponible.';return;}
   const bytes=Uint8Array.from(atob(player.pdf),value=>value.charCodeAt(0));
   url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));
   link.href=url;
   link.hidden=false;
   status.textContent='';
  }catch{if(version===request)status.textContent='No s’ha pogut obrir la fitxa.';}
 }
 const move=delta=>{
  if(picker.options.length<2)return;
  picker.selectedIndex=(picker.selectedIndex+delta+picker.options.length)%picker.options.length;
  void select();
 };
 picker.onchange=select;
 dialog.append(picker,action('Anterior',()=>move(-1)),action('Següent',()=>move(1)),status,link,action('Tanca',()=>dialog.close()));
 button.onclick=async()=>{
  dialog.showModal();
  picker.replaceChildren();
  status.textContent='Carregant els convocats…';
  const version=++request;
  try{
   const players=await api(null);
   if(version!==request||!dialog.open||!root.isConnected)return;
   for(const player of players)picker.add(new Option(player.name||'Jugador convocat',player.id));
   if(players.length)await select();
   else status.textContent='Cap fitxa disponible.';
  }catch{if(version===request)status.textContent='El llibre de fitxes encara no està disponible.';}
 };
}
