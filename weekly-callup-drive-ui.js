export function mountWeeklyDrive(root,{db,club,season,week}){
 root.replaceChildren();
 const element=(tag,label)=>Object.assign(document.createElement(tag),{textContent:label});
 const open=element('button','Exporta a Google Drive');
 open.type='button';
 const status=element('p','');
 status.setAttribute('role','status');
 const panel=element('div','');
 panel.hidden=true;
 const label=element('label','Carpeta autoritzada ');
 const folder=element('select','');
 label.append(folder);
 const preview=element('button','Previsualitza');
 const submit=element('button','Confirma l’exportació');
 const replacement=element('label',' Confirma que vols substituir el document existent ');
 const confirm=element('input','');
 confirm.type='checkbox';
 replacement.prepend(confirm);
 const history=element('button','Mostra l’historial');
 const events=element('ul','');
 for(const button of [preview,submit,history])button.type='button';
 replacement.hidden=submit.hidden=true;
 panel.append(label,preview,replacement,submit,history,events);
 root.append(open,panel,status);
 const context={club,season,week};
 let expected;
 async function call(action,extra){
  const {data}=await db.auth.getSession();
  const token=data.session?.access_token;
  if(!token)throw Error('Cal iniciar sessió.');
  const response=await fetch('/pilot/weekly-drive',{method:'POST',
   headers:{authorization:'Bearer '+token,apikey:db.supabaseKey,'content-type':'application/json'},
   body:JSON.stringify({action,...context,...extra})});
  const result=await response.json();
  if(!response.ok)throw Error(result.message||'El rol actiu no autoritza l’exportació.');
  return result;
 }
 function reset(){
  expected=null;
  confirm.checked=false;
  replacement.hidden=submit.hidden=true;
 }
 function run(button,operation){
  return async()=>{
   button.disabled=true;
   status.textContent='';
   try{await operation();}
   catch(error){status.textContent=error.message;}
   finally{button.disabled=false;}
  };
 }
 folder.onchange=()=>{reset();events.replaceChildren();};
 open.onclick=run(open,async()=>{
  const {folders}=await call('destinations');
  folder.replaceChildren(...folders.map(item=>new Option(item.name,item.id)));
  panel.hidden=!folders.length;
  if(panel.hidden)status.textContent='Encara no hi ha cap carpeta autoritzada.';
  reset();
 });
 preview.onclick=run(preview,async()=>{
  reset();
  expected=await call('plan',{folder:folder.value});
  replacement.hidden=expected.action!=='replace';
  submit.hidden=expected.action==='unchanged';
  status.textContent=expected.action==='unchanged'?'El document ja conté aquesta versió.':
   expected.action==='replace'?'Ja hi ha un document per a aquesta setmana.':'Es crearà un document per a aquesta setmana.';
 });
 submit.onclick=run(submit,async()=>{
  if(!expected)return;
  if(expected.action==='replace'&&!confirm.checked)throw Error('Confirma que vols substituir el document.');
  try{
   await call('export',{folder:folder.value,expected,confirmedReplacement:confirm.checked});
   status.textContent='Exportació completada.';
  }finally{reset();}
 });
 history.onclick=run(history,async()=>{
  const result=await call('history',{folder:folder.value});
  const labels={started:'Iniciada',completed:'Completada',verify_before_retry:'Cal verificar el resultat'};
  events.replaceChildren(...result.events.map(event=>element('li',new Date(event.at).toLocaleString('ca-ES')+' · '+labels[event.status])));
 });
}
