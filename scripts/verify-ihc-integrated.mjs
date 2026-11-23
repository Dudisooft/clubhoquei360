import {chromium,expect} from '@playwright/test';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
const origin='http://127.0.0.1:56382';
if(process.platform!=='win32'&&!process.env.CH360_TEST_ACCOUNTS)throw Error('Indica el fitxer de comptes del banc WSL amb CH360_TEST_ACCOUNTS.');
const accounts=JSON.parse(process.env.CH360_TEST_ACCOUNTS ? fs.readFileSync(process.env.CH360_TEST_ACCOUNTS,'utf8') : execFileSync('wsl.exe',['-u','root','-e','cat','/root/clubhoquei360-pilot/state/accounts-private.json'],{encoding:'utf8'}));
fs.mkdirSync('work',{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const errors=[];
async function open(role, viewport={width:1400,height:1000}){
 const page=await browser.newPage({viewport});
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(origin+'/dashboard.html');
 await page.locator('#authEmail').fill(accounts[role].email);
 await page.locator('#authPassword').fill(accounts[role].password);
 await page.locator('#authSubmit').click();
 await page.waitForFunction(() => !document.getElementById('workspace').hidden, null, {timeout: 20000});
 return page;
}
const take=(page,name)=>page.screenshot({path:'work/'+name+'.png',fullPage:true});
try {
 const admin=await open('root');
 await expect(admin.locator('#inventoryRows tr')).toHaveCount(38);
 await expect(admin.locator('#setupNav')).toBeVisible();
 await expect(admin.locator('#authOpenMatch')).toBeVisible();
 await expect(admin.locator('#clubCrest')).toBeVisible();
 await expect(admin.locator('#navLinks a[href="./partit.html"]')).toBeVisible();
 await expect(admin.locator('#demoBanner')).toHaveCount(0);
 await take(admin,'ihc-superadmin-fosc');
 await admin.locator('#themePicker').selectOption('light');
 await admin.locator('#callupLink').click();
 await expect(admin.locator('#calendarStatus')).toContainText('de 54 partits');
 await expect(admin.locator('#fixtures article')).toHaveCount(0);
 await expect(admin.locator('html')).toHaveAttribute('data-theme','light');
 await take(admin,'ihc-calendari-clar');
 await admin.getByRole('link',{name:'Equips i jugadors'}).click();
 await expect(admin.locator('h1')).toContainText('Centre de dades');
 await expect(admin.locator('#status')).toContainText('0 partits autoritzats');
 await expect(admin.getByRole('button',{name:'Superadministració'})).toBeVisible();
 await expect(admin.locator('html')).toHaveAttribute('data-theme','light');
 await take(admin,'ihc-centre-dades-clar');
 await admin.goto(origin+'/partit.html');
 await expect(admin.locator('h2').first()).toHaveText('Selecciona el partit');
 await expect(admin.locator('html')).toHaveAttribute('data-theme','light');
 await expect(admin.locator('#workspaceIdentity')).toContainText('Igualada Hoquei Club');
 await expect(admin.locator('#selectionStatus')).toContainText('cap temporada accessible');
 await admin.locator('#themePicker').selectOption('dark');
 await take(admin,'ihc-selector-fosc');
 await admin.goto(origin+'/historial.html#resum');
 await expect(admin.getByRole('button',{name:'Resum',exact:true})).toHaveClass('active');
 await expect(admin.locator('html')).toHaveAttribute('data-theme','dark');
 for(const role of ['principal','section','coach','delegate']){
  const page=await open(role,{width:390,height:844});
  await expect(page.locator('#accessPanel')).toBeVisible();
  await expect(page.locator('#pilotOverview')).toBeHidden();
  await expect(page.locator('#rolePanel')).toBeHidden();
  await page.goto(origin+'/dashboard.html?vista=convocatories');
  await expect(page.locator('#pageTitle')).toHaveText('Convocatòries');
  await expect(page.locator('#calendarStatus')).toContainText('de 54 partits');
  await expect(page.locator('#fixtures article')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  if(role==='delegate')await take(page,'ihc-delegat-mobil');
  await page.close();
 }
 expect(errors).toEqual([]);
 console.log('PASS Chrome real: superadministració, coordinació general, secció, entrenador, delegat; inventari 38, calendari 54, historial/selector/tema i mòbil.');
} finally { await browser.close(); }
