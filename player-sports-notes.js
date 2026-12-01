const time = new Intl.DateTimeFormat('ca-ES', {dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Madrid'});

function append(parent,tag,text){
 const node = document.createElement(tag);
 if(text)node.textContent=text;
 parent.append(node);
 return node;
}

export async function mountPlayerSportsNotes(root,db,player,teams){
 const args = team => ({p_club:team.club_id,p_team:team.id,p_player:player});
 const visible = (await Promise.all(teams.map(async team=>{
  const {data,error}=await db.rpc('read_player_sports_notes',args(team),{get:true});
  return error||!Array.isArray(data)?null:{team,notes:data};
 }))).filter(Boolean);
 if(!root.isConnected||!visible.length)return;
 root.hidden=false;
 append(root,'h2','Anotacions esportives privades');
 for(const {team,notes} of visible){
  const area=append(root,'section');
  append(area,'h3',team.name);
  const list=append(area,'ul');
  list.setAttribute('aria-label','Historial d’anotacions');
  function show(items){
   list.replaceChildren();
   for(const note of items){
    const item=append(list,'li');
    append(item,'strong',note.author_label+' · '+time.format(new Date(note.created_at)));
    const body=append(item,'p',note.body);
    body.style.whiteSpace='pre-wrap';
   }
  }
  show(notes);
  const form=append(area,'form');
  const input=append(append(form,'label','Nova anotació esportiva'),'textarea');
  input.required=true;
  input.maxLength=2000;
  input.rows=4;
  const submit=append(form,'button','Desa l’anotació');
  const status=append(form,'p');
  status.setAttribute('role','status');
  let pending=null;
  form.onsubmit=async event=>{
   event.preventDefault();
   const body=input.value.trim();
   if(!body)return;
   if(!pending||pending.body!==body)pending={body,id:crypto.randomUUID()};
   submit.disabled=true;
   input.disabled=true;
   try{
    const {error}=await db.rpc('add_player_sports_note',{...args(team),p_id:pending.id,p_body:body});
    if(error)throw error;
    pending=null;
    input.value='';
    const result=await db.rpc('read_player_sports_notes',args(team),{get:true});
    if(result.error||!Array.isArray(result.data)){
     list.replaceChildren();
     status.textContent='Anotació desada. Torna a obrir la fitxa per actualitzar l’historial.';
    }else{
     show(result.data);
     status.textContent='Anotació desada.';
    }
   }catch(error){
    if(error?.code==='42501'){
     area.remove();
     if(!root.querySelector('section')){root.hidden=true;root.replaceChildren();}
    }else status.textContent='No s’ha pogut confirmar el desament. Torna-ho a provar.';
   }finally{
    submit.disabled=false;
    input.disabled=false;
   }
  };
 }
}
