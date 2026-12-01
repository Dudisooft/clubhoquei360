import test from 'node:test';
import {readFileSync} from 'node:fs';
// Callback regression with explicit DOM/RPC doubles. Not production Auth or a real browser.

function client(source,db){
 const fields=new Map();
 function input(name){if(!fields.has(name))fields.set(name,{value:'',checked:false,options:[],add(o){this.options.push(o);if(!this.value)this.value=o.value;},replaceChildren(...o){this.options=o;this.value=o[0]?.value||'';},get selectedOptions(){return this.options.filter(o=>o.value===this.value);},checkValidity:()=>true,reportValidity:()=>true,matches:()=>false,addEventListener(){},select(){}});return fields.get(name);}
 const controls=new Map();const control=s=>{if(!controls.has(s))controls.set(s,{textContent:'',disabled:false,hidden:false,append(){}});return controls.get(s);};
 const dialog={querySelector:s=>s.startsWith('[name=')?input(s.slice(7,-2)):control(s),showModal(){},close(){}};
 const button={};const document={getElementById:id=>id==='matchWhatsApp'?button:dialog,createElement:()=>({dataset:{},setAttribute(){}})};
 const storage=new Map();
 const create=new Function('document','Option','FormData','localStorage','window','meetingTime','verifiedMaps','whatsappFixtureMessage','attachCalendarGuard','matchesCalendarFields','messageMatchesCalendar',
 source.replace(/^import .*;\r?\n/gm,'').replace('export function','function')+';return mountMatchWhatsApp;');
 const mount=create(document,class {constructor(text,value){this.textContent=text;this.value=value;}},
 class {constructor(){} *[Symbol.iterator](){for(const [k,v] of fields)yield [k,v.value];}},
 {getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},{open(){}},
 ()=> '10:00',v=>v.maps_verified?v.maps_url:null,v=>v.maps||'',()=>({refresh:async()=>true,invalidate(){}}),()=>true,()=>true);
 mount({db,fixture:{id:'fixture',home_team:'Local FICTICI',away_team:'Visitant FICTICI',venue:'Pavelló FICTICI',raw_data:{},federation_start_at:'2026-12-04T10:00:00Z'},
 competition:'FICTICIA',teams:[{id:'team',club_id:'club',name:'Equip FICTICI'}],userId:'fictici'});
 return {button,input,control};
}
async function crossClient(source){
 let venue={id:'shared',name:'Pavelló FICTICI',maps_url:'https://www.google.com/maps/search/?api=1&query=FICTICI',status:'verified',selected:true};
 const db={rpc:async(name,args)=>{if(name==='save_match_venue')venue={...venue,maps_url:args.p_maps_url};return {data:{host_name:'Local FICTICI',options:[{...venue}]}};}};
 const a=client(source,db),b=client(source,db);
 await a.button.onclick();await b.button.onclick();
 const next='https://www.google.com/maps/search/?api=1&query=FICTICI-SEGON';
 b.input('maps').value=next;b.input('mapsVerified').checked=true;
 await b.control('[data-save-maps]').onclick();
 await a.button.onclick();
 if(a.input('maps').value!==next)throw Error('An already-open client kept stale Maps after the second client saved.');
 return true;
}


async function recovery(source){
 let fail=true;
 const db={rpc:async()=>fail?{error:{code:'42501'}}:{data:{host_name:'Local FICTICI',options:[]}}};
 const c=client(source,db);await c.button.onclick();
 if(!c.control('[data-save-maps]').disabled||!c.control('[role=status]').textContent.includes('No s’ha pogut actualitzar'))throw Error('Read failure was hidden or saving stayed enabled.');
 fail=false;await c.button.onclick();
 if(c.control('[data-save-maps]').disabled)throw Error('Opening again did not recover after the failed read.');
 return true;
}

const source=readFileSync(new URL('../match-whatsapp.js',import.meta.url),'utf8');
test('an existing Maps client refreshes after a second client saves',()=>crossClient(source));
test('shared venue read failure is visible, blocks saving and recovers on reopen',()=>recovery(source));

function calendarSourceLabel(source){
 const element=()=>({children:[],textContent:'',append(...items){this.children.push(...items);},replaceChildren(){this.children=[];}});
 const root=element();
 const render=new Function('document',source.replaceAll('export function','function')+';return renderCalendarChanges;')({createElement:element});
 render(root,{changes:[{source:'federation',reason:'FICTICI',previous:{},current:{}}],can_correct:false});
 const texts=node=>[node.textContent,...node.children.flatMap(texts)];
 if(!texts(root).some(t=>t.startsWith('Federació ·')))throw Error('An official federation change was labelled as a generic verified change.');
}

test('official federation history retains its source label',()=>calendarSourceLabel(readFileSync(new URL('../match-calendar-changes.js',import.meta.url),'utf8')));
