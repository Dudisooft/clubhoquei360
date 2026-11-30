import {test,expect} from '@playwright/test';

test('a mobile delegate can navigate fictitious documents without a public URL',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.route('**/private-document-test.html',route=>route.fulfill({
  contentType:'text/html; charset=utf-8',body:`<main></main><script type="module">
   import {mountCallupDocuments} from './callup-documents.js';
   const players=[{id:'one',name:'Jugador fictici A'},{id:'two',name:'Jugador fictici B'}];
   const db={rpc:async(name,args)=>({data:args.p_player?
     [{...players.find(player=>player.id===args.p_player),pdf:args.p_player==='one'?btoa('%PDF-1.4 fixture'):null}]:players})};
   mountCallupDocuments(document.querySelector('main'),db,{fixture_id:'test-fixture',team_id:'test-team'});
  </script>`
 }));
 await page.goto('/clubhoquei360/private-document-test.html');
 await page.getByRole('button',{name:'Mostra fitxes'}).click();
 const link=page.getByRole('link',{name:'Obre el PDF privat'});
 await expect(link).toHaveAttribute('href',/^blob:http:\/\/127\.0\.0\.1/);
 const first=await link.getAttribute('href');
 await page.getByRole('button',{name:'Següent'}).click();
 await expect(page.getByRole('status')).toContainText('no té cap fitxa');
 await expect(link).toBeHidden();
 await page.getByRole('button',{name:'Anterior'}).click();
 await expect(link).toBeVisible();
 expect(await link.getAttribute('href')).not.toBe(first);
});
