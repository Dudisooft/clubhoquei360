import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {chromium,expect} from '@playwright/test';
import {work} from './runtime.mjs';

const read=name=>JSON.parse(fs.readFileSync(join(work,name),'utf8'));
const accounts=read('accounts-private.json');
const scenarios=read('bussi-ramon-fixture.json');
const origin='http://127.0.0.1:57380';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
const detail=(team,club=team.club_id)=>'/dashboard.html?'+new URLSearchParams({vista:'convocatories',club,equip:team.id,partit:team.future});
async function login(page,account){
 await page.locator('#authEmail').fill(account.email);
 await page.locator('#authPassword').fill(account.password);
 await page.locator('#authSubmit').click();
 await expect(page.locator('#authState')).toContainText('Sessió iniciada');
}
async function rpc(page,name,args){
 return page.evaluate(async({name,args})=>{
  const {db}=await import('/app-client.js');
  const {data,error}=await db.rpc(name,args);
  return {data,error:error&&{code:error.code}};
 },{name,args});
}
try{
 for(const [index,{team,coordinator,delegate,other}] of scenarios.entries()){
  const context=await browser.newContext({permissions:['clipboard-read','clipboard-write']});
  let whatsapp=false;
  await context.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.hostname==='127.0.0.1'&&['57380','57321'].includes(url.port))return route.continue();
   if(url.hostname==='wa.me')whatsapp=true;
   return route.abort();
  });
  const changeAssignment=phase=>execFileSync('wsl.exe',['-u','root','--','/root/clubhoquei360-pilot/node-v24.16.0-linux-x64/bin/node',
   'ops/pr53-staging/set-fixture-delegate-revoked.mjs',phase,String(index)],{stdio:'ignore'});
  const page=await context.newPage();
  page.setDefaultTimeout(15000);
  await page.goto(origin+detail(team));
  await login(page,accounts[coordinator]);
  await page.getByRole('checkbox',{name:'Convoca Titular FICTICI'}).check();
  await page.getByRole('checkbox',{name:'Convoca Segon FICTICI'}).check();
  await expect(page.locator('#dorsalWarning')).toContainText('Dorsal repetit');
  await expect(page.locator('#reviewPublication')).toBeDisabled();
  await page.getByText('Edita els dorsals',{exact:true}).click();
  await page.locator('#dorsalPlayer').selectOption({label:'Segon FICTICI'});
  await page.locator('#dorsalValue').fill('12');
  await page.locator('#saveDorsal').click();
  await expect(page.locator('#dorsalStatus')).toContainText('Dorsal desat');
  await page.locator('#saveDraft').click();
  await expect(page.locator('#workspaceStatus')).toContainText('Esborrany desat');
  const state=await rpc(page,'match_calendar_state',{p_match:team.future});
  assert.equal(state.error,null);
  const shifted=new Date(Date.parse(state.data.effective.starts_at)+7*86400000).toISOString();
  const changed=await rpc(page,'match_calendar_correct',{p_match:team.future,p_revision:state.data.revision,
   p_changes:{starts_at:shifted},p_reason:'Reprogramació fictícia de prova'});
  assert.equal(changed.error,null);
  await page.reload();
  await expect(page.getByRole('checkbox',{name:'Convoca Segon FICTICI'})).toBeChecked();
  await page.locator('#reviewPublication').click();
  await page.getByRole('button',{name:'Publica la convocatòria'}).click();
  await expect(page.locator('#workspaceStatus')).toContainText('Convocatòria aprovada i publicada');
  const monday=new Date(shifted);
  monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));
  const week=monday.toISOString().slice(0,10);
  await page.goto(origin+'/dashboard.html?'+new URLSearchParams({vista:'convocatories',club:team.club_id,setmana:week}));
  await expect(page.locator('#downloadCallupWeek')).toBeEnabled();
  const pending=page.waitForEvent('download');
  await page.locator('#downloadCallupWeek').click();
  const download=await pending;
  const parts=[];
  for await(const part of await download.createReadStream())parts.push(part);
  const xlsx=Buffer.concat(parts);
  assert.equal(xlsx.readUInt32LE(0),0x04034b50);
  assert.match(xlsx.toString(),/Segon FICTICI/);
  const updated=await rpc(page,'match_calendar_correct',{p_match:team.future,p_revision:changed.data.revision,
   p_changes:{starts_at:new Date(Date.parse(shifted)+3600000).toISOString()},p_reason:'Avís posterior a la publicació'});
  assert.equal(updated.error,null);
  assert.equal((await rpc(page,'confirm_calendar_reliability',{p_match:team.future,p_revision:updated.data.revision,
   p_reason:'Calendari fictici verificat'})).error,null);
  const activated=await rpc(page,'match_activate_catalogue',{p_catalogue:team.future,p_mode:'base',p_practice:false});
  assert.equal(activated.error,null);
  assert.match(activated.data,/^[a-f0-9-]{36}$/);
  changeAssignment('operator');
  await page.locator('#authSignOut').click();
  await expect(page.locator('#authEmail')).toBeVisible();
  await page.goto(origin+detail(team));
  await login(page,accounts[coordinator]);
  await expect(page.locator('#detail')).toContainText('Convocatòria publicada');
  await page.locator('#authSignOut').click();
  await expect(page.locator('#authEmail')).toBeVisible();
  await page.goto(origin+detail(team));
  await login(page,accounts[delegate]);
  await expect(page.locator('#detail')).toContainText('Convocatòria publicada');
  await expect(page.locator('#detail')).toContainText('Segon FICTICI');
  await expect(page.locator('#detail .profile-shirt').filter({hasText:'12'}).first()).toBeVisible();
  await page.getByRole('button',{name:'He llegit la convocatòria',exact:true}).click();
  await expect(page.locator('#callupWorkflow')).toContainText('Llegida pel delegat');
  await expect(page.locator('[data-message]')).toBeVisible();
  assert.ok(!(await page.locator('[data-message]').inputValue()).includes('Segon FICTICI'));
  await page.getByRole('link',{name:'Consulta la programació i els avisos del partit'}).click();
  await page.getByRole('button',{name:'Confirma que has llegit l’avís'}).click();
  await expect(page.getByRole('button',{name:'Confirma que has llegit l’avís'})).toHaveCount(0);
  await page.locator('#matchWhatsApp').click();
  await page.getByRole('button',{name:'Generar text',exact:true}).click();
  await expect(page.locator('#matchWhatsAppDialog textarea[name="message"]')).toHaveValue(/FICTICI/);
  const external=page.waitForEvent('popup',{timeout:3500}).catch(()=>null);
  await page.getByRole('button',{name:'Obrir WhatsApp',exact:true}).click();
  const popup=await external;
  assert.ok(whatsapp||popup?.url().startsWith('https://wa.me/'));
  await popup?.close();
  await page.getByRole('button',{name:'Tancar',exact:true}).click();
  await page.getByRole('link',{name:'Mode Base',exact:true}).click();
  await expect(page.locator('#openExisting')).toBeVisible();
  await page.locator('#openExisting').click();
  await expect(page.locator('#preparation')).toBeVisible();
  await expect(page.locator('#status')).toContainText('Preparant convocatòries',{timeout:25000});
  await expect(page.locator('#saveRosterDraft')).toBeEnabled();
  await page.getByRole('button',{name:'Selecciona els convocats',exact:true}).click();
  await expect(page.locator('#rosterGrid input:checked')).toHaveCount(2);
  await page.locator('#saveRosterDraft').click();
  await expect(page.locator('#status')).toContainText('Provisional desat');
  await page.reload();
  await expect(page.locator('#rosterGrid input:checked')).toHaveCount(2,{timeout:25000});
  await page.goto(origin+detail(team));
  assert.equal((await rpc(page,'callup_dorsal_workspace',{p_fixture:team.future,p_team:team.id})).error?.code,'42501');
  assert.equal((await rpc(page,'read_callup_workflow',{p_fixture:other.future,p_team:other.id})).error?.code,'42501');

  changeAssignment('revoke');
  try{assert.equal((await rpc(page,'read_callup_workflow',{p_fixture:team.future,p_team:team.id})).error?.code,'42501');}
  finally{changeAssignment('restore');}
  console.log('PASS isolated GoTrue club '+(index+1)+' coordinator draft, reprogramming, dorsal, publish, actual XLSX and delegate denials.');
  await context.close();
 }
}finally{await browser.close();}
