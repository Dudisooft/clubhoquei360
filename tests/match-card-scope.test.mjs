import test from 'node:test';
import assert from 'node:assert/strict';
import {parseHTML} from 'linkedom';
import {fixtureState,handleMatchCardScope,matchCards,newMatchCardState} from '../match-cards.js';

test('match cards combine status, category and own-team filters',()=>{
  const fixture=(id,category,team,played=false)=>({
    id,category,startsAt:played?'2020-01-01':'2099-01-01',
    home:{name:team,target:{team}},away:{name:'Rival'},
    homeScore:played?2:null,awayScore:played?0:null
  });
  const rows=[fixture('future','Júnior','A'),fixture('past','Júnior','A',true),
    fixture('other','Júnior','B'),fixture('senior','Sènior','C')];
  const state=newMatchCardState();
  state.filter='upcoming';
  state.limit=48;
  const draw=()=>parseHTML(matchCards(rows,{id:'home',state,scope:true})).document;
  const choose=(scope,value)=>{
    const control=draw().querySelector('[data-match-scope="'+scope+'"]');
    handleMatchCardScope({dataset:control.dataset,value},'home',state,()=>{});
  };
  choose('category','Júnior');
  assert.equal(state.limit,12);
  choose('team','A');
  assert.deepEqual([...draw().querySelectorAll('[data-choose-fixture]')].map(b=>b.dataset.chooseFixture),['future']);
  assert.ok(!draw().querySelector('[data-match-scope="team"] option[value="Rival"]'));
  choose('category','Sènior');
  assert.ok(draw().querySelector('[data-choose-fixture="senior"]'));
  assert.equal(state.team,'');
});

test('a retained future date does not make an unavailable fixture upcoming',()=>{
 const row={id:'match',startsAt:'2099-01-01',home:{name:'Local'},away:{name:'Visitant'}};
 for(const scheduleStatus of ['postponed','suspended','cancelled']){
  assert.equal(fixtureState({...row,scheduleStatus}),'pending');
 }
 assert.equal(fixtureState({...row,scheduleStatus:'rescheduled'}),'upcoming');
 const markup=matchCards([{...row,scheduleStatus:'postponed'}],{id:'home',state:newMatchCardState()});
 assert.match(markup,/Ajornat/);
 assert.doesNotMatch(markup,/Resultat pendent/);
});
