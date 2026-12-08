import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
const revision=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const target=path.resolve('work','shared-pilot-'+revision.slice(0,12));
const tracked=execFileSync('git',['ls-tree','--name-only','HEAD'],{encoding:'utf8'}).trim().split(/\r?\n/);
const files=new Map();
const client="supabase.createClient(location.origin,window.CH360_PILOT_PUBLIC_KEY,{auth:{storageKey:'ch360-shared-pilot-auth',detectSessionInUrl:false}})";
for(const name of tracked.filter(name=>/\.(html|js|css|png)$/.test(name)&&!/^accept-lab-invitation\./.test(name))){
 const committed=execFileSync('git',['show','HEAD:'+name]);
 if(name.endsWith('.png')){files.set(name,committed);continue;}
 let source=committed.toString('utf8');
 if(name==='calendar-coordination-defaults.js')source='export const calendarSources=[];\n';
 if(name==='app-client.js')source='export const db=window.'+client+';\n';
 if(name==='historial.js')source=source.replace(/^const db=supabase\.createClient[^\r\n]+/m,'const db='+client+';');
 if(name.endsWith('.html'))source=source.replace(/<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js[^"]*"><\/script>/g,
  '<script src="./pilot-config.js"></script><script src="./pilot-supabase.js"></script>');
 if(/\.supabase\.co\b|oevprbchlhyglhvopnvy|sb_secret_|BEGIN [A-Z ]*PRIVATE KEY|eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/.test(source))
  throw Error('Endpoint o credencial no esperats a '+name);
 files.set(name,source);
}
files.set('pilot-config.js','// El desplegament privat ha de proporcionar la clau pública del backend fictici.\n');
files.set('pilot-supabase.js',fs.readFileSync('node_modules/@supabase/supabase-js/dist/umd/supabase.js'));
files.set('REVISION.txt',revision+'\n');
fs.mkdirSync(target,{recursive:true});
for(const name of fs.readdirSync(target))if(!files.has(name))throw Error('Fitxer inesperat a la destinació: '+name);
for(const [name,content] of files)fs.writeFileSync(path.join(target,name),content);
console.log('Artefacte privat sense configurar: '+target);
