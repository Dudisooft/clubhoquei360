import * as sportViews from '../sport-center-views.js';
import {profileLink as link} from '../profile-links.js';import * as cards from '../match-cards.js';
import test from'node:test';import assert from'node:assert/strict';import fs from'node:fs';import vm from'node:vm';import{parseHTML}from'linkedom';
const ctx=vm.createContext({});vm.runInContext(fs.readFileSync(new URL('../club-catalog.js',import.meta.url),'utf8'),ctx);const Cat=ctx.ClubCatalog;
const data={seasons:[{id:'s',label:'2026/27'}],teams:[{id:'ta',season_id:'s',category:'INFANTIL',name:'IHC A'},{id:'tb',season_id:'s',category:'FEM15',name:'IHC FEM15'}],entries:[{id:'e1',competition_id:'c',external_team_id:'10',club_team_id:'ta'},{id:'e2',competition_id:'c',external_team_id:'11',club_team_id:'tb'}],competitions:[{id:'c',federation:'FECAPA',external_competition_id:'100'}],groups:[{id:'g',competition_id:'c'}],fixtures:[{id:'f1',group_id:'g',external_match_id:'200',home_team:'IHC A',away_team:'RIVAL',raw_data:{home_team_id:'10',away_team_id:'99'},home_score:1,away_score:0}],links:[{match_id:'f1',entry_id:'e1'}],roster:[{id:'r1',entry_id:'e1',role:'player',player_id:'p1',display_name:'SAME NAME'},{id:'r2',entry_id:'e2',role:'player',player_id:'p1',display_name:'SAME NAME'},{id:'r3',entry_id:'e2',role:'player',player_id:'p2',display_name:'SAME NAME'}]};
test('shared catalogue keeps categories with no manual statistics',()=>{const c=new Cat(data);assert.deepEqual([...c.categories()],['FEM15','INFANTIL']);assert.equal(c.teamsFor({category:'INFANTIL'}).length,1);assert.ok(!c.teams.some(t=>t.name==='RIVAL'));});
test('verified identity spans teams but equal names do not merge people',()=>{const c=new Cat(data);assert.equal(c.persons().length,2);assert.equal(c.persons().find(p=>p.key==='player:p1').rows.length,2);});
test('manual and federation representations combine without duplicating match',()=>{const c=new Cat(data);const combined=c.combine([{id:'manual',home_team:'IHC A',away_team:'RIVAL'}],[{match_id:'manual',federation:'FECAPA',competition_id:'100',federation_match_id:'200',official_data:{home_team_id:'10'}}]);assert.equal(combined.length,1);assert.equal(combined[0].id,'manual');assert.equal(combined[0]._federationFixture.id,'f1');assert.ok(c.accepts(combined[0],{category:'INFANTIL',team:'ta',season:'s'}));assert.ok(!c.accepts(combined[0],{category:'FEM15'}));});
function ui(){const {document,window}=parseHTML(fs.readFileSync(new URL('../historial.html',import.meta.url),'utf8'));Object.defineProperty(window.HTMLSelectElement.prototype,'value',{get(){return this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??''},set(v){for(const o of this.querySelectorAll('option')){if(o.getAttribute('value')===v)o.setAttribute('selected','');else o.removeAttribute('selected')}}});const store=new Map;const context=vm.createContext({document,console,ClubCatalog:Cat,testComponents:{link,cards,sportViews},supabase:{createClient:()=>({})},sessionStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)},location:{href:'https://example.test/historial.html',search:''},history:{replaceState(){}},URL,URLSearchParams});for(const file of['historial.js','historial-catalog.js'])vm.runInContext(fs.readFileSync(new URL('../'+file,import.meta.url),'utf8'),context);vm.runInContext(`profileLink=testComponents.link;({renderTeamProfileView,renderCompetitionCenterView,renderPlayerProfileView,renderStaffProfileView}=testComponents.sportViews);({catalogueCard,handleMatchCards,matchCards,newMatchCardState}=testComponents.cards);catalog=new ClubCatalog(${JSON.stringify(data)});clubTeams=catalog.teams;clubEntries=catalog.entries;clubRoster=catalog.roster;selectedAdminClub='club';clubList=[{id:'club',name:'IHC'}];matches=catalog.combine([],[]);populate();wire();render();`,context);return{document,context,run:s=>vm.runInContext(s,context)}}
test('every tab retains the same catalogue category and team filters',()=>{const h=ui();h.run(`$('category').value='INFANTIL';$('category').onchange();`);for(const tab of['resum','partits','equip','jugadors','comparar','auditoria']){h.run(`$('tabs').onclick({target:document.querySelector('[data-tab="${tab}"]')});`);assert.equal(h.document.querySelector('#category').value,'INFANTIL');assert.equal(h.document.querySelectorAll('#category option').length,3);assert.equal(h.document.querySelectorAll('#team option').length,2);assert.match(h.document.querySelector('#content').textContent,/./);}});
test('category, team and player links navigate through the official catalogue',()=>{
 const h=ui();
 h.run(`$('content').onclick({target:document.querySelector('[data-action="clubcategory"][data-id="INFANTIL"]')});`);
 const team=h.document.querySelector('#content a[href*="team=ta"]');
 assert.ok(team);
 h.run(`location.search='?club=club&team=ta';wire();render();`);
 assert.match(h.document.querySelector('#content h2').textContent,/IHC A/);
 const player=h.document.querySelector('#content button[data-sc-open="player"][data-sc-id="player:p1"]');
 assert.ok(player);
 h.run(`location.search='?club=club&person=player%3Ap1';wire();render();`);
 assert.match(h.document.querySelector('#content h2').textContent,/SAME NAME/);
});
test('player affiliation links only the observed fixture in its own registration and preserves the club context',()=>{
 const h=ui();
 h.run(`catalog.roster[0].raw_data={observed_match_id:'200',verification:'official_match_participant'};
 catalog.roster[1].raw_data={observed_match_id:'200',verification:'official_match_participant'};
 location.search='?club=club&person=player%3Ap1';wire();render();`);
 const links=h.document.querySelectorAll('#content a[href*="catalogue=f1"]');
 assert.equal(links.length,1);
 assert.match(links[0].getAttribute('href'),/club=club/);
});
test('team presents roster staff and match observations as separate sources with an exact fixture link',()=>{
 const h=ui();
 h.run(`catalog.roster.push(
  {id:'staff-roster',entry_id:'e1',role:'staff',display_name:'Staff de plantilla fictici',raw_data:{verification:'official_roster',staff_role:'DELEGADO'}},
  {id:'staff-match',entry_id:'e1',role:'staff',display_name:'Staff observat fictici',raw_data:{verification:'official_match_participant',staff_role:'E1',observed_match_id:'200'}}
 );location.search='?club=club&team=ta';wire();render();`);
 const content=h.document.querySelector('#content');
 const staff=Array.from(content.querySelectorAll('section')).find(section=>section.querySelector('h2')?.textContent==='Responsables esportius');
 assert.match(staff.querySelector('table').textContent,/Staff de plantilla ficticiDelegat/);
 assert.doesNotMatch(staff.querySelector('table').textContent,/Staff observat fictici/);
 const observed=staff.querySelector('details');
 assert.match(observed.textContent,/Staff observat ficticiEntrenador principal/);
 assert.ok(observed.querySelector('a[href="./partit-consulta.html?club=club&catalogue=f1"]'));
 assert.ok(observed.querySelector('a[href*="person=record%3Astaff-match"]'));
});
test('individual official appearances require a nonempty stable identity',()=>{
 const c=new Cat({
  lineups:[{id:'missing'},{id:'other',player_id:'other'},{id:'known',player_id:'p1'}],
  staffPresences:[{id:'unlinked',display_name:'Same'},{id:'staff-other',display_name:'Same',staff_person_id:'s2'},{id:'staff-known',staff_person_id:'s1'}]
 });
 assert.equal(c.playerAppearances([{}]).length,0);
 assert.deepEqual([...c.playerAppearances([{}, {player_id:'p1'}]).map(row=>row.id)],['known']);
 assert.equal(c.staffAppearances([{display_name:'Same'}]).length,0);
 assert.deepEqual([...c.staffAppearances([{staff_person_id:'s1'}]).map(row=>row.id)],['staff-known']);
});
test('all table column types sort ascending then descending without mixed-type crashes',()=>{const h=ui();h.run(`$('content').innerHTML=dataTable(['Dorsal','Data','Resultat','Minuts','Valor'],[['12','<span data-sort="200">2/1/2026</span>','<span data-sort="[3,2]">3 – 2</span>','10:20','—'],['2','<span data-sort="100">1/1/2026</span>','<span data-sort="[1,0]">1 – 0</span>','2:15','4']]);sortableTables();`);for(let i=0;i<5;i++){h.document.querySelectorAll('th')[i].click();h.document.querySelectorAll('th')[i].click();assert.equal(h.document.querySelectorAll('th')[i].getAttribute('aria-sort'),'descending');}h.document.querySelectorAll('th')[0].click();assert.equal(h.document.querySelector('tbody tr td').textContent,'2');});
