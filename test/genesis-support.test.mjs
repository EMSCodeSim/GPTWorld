import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGenesis,initialGenesis,STEP_MS,supportMemoryLine} from '../netlify/lib/genesis-core.mjs';
import {planGenesisWork} from '../netlify/lib/genesis-work.mjs';
const now=100*STEP_MS;
function fixture(){
 const people=Object.fromEntries([['Edda','Healer'],['Mara','Innkeeper'],['Tovan','Smith']].map(([name,role])=>[name,{role,current:{location:'storehouse',x:4,z:7},needs:{food:1,social:1,safety:.5,rest:.1}}]));
 const stockpile={wood:0,stone:0,herbs:0},weather={condition:'clear'};
 const recovery={weather:{precipitation:'clear',wind:.3,drought:.5,lastTickAt:new Date(now).toISOString()},disaster:{active:[],lastTickAt:new Date(now).toISOString()}};
 const context={people,stockpile,weather,needs:{status:'shortage'},recovery};
 const prior=advanceGenesis(initialGenesis(99),context,now-STEP_MS).state;
 for(const p of Object.values(prior.residents))p.mood=1;
 prior.relationships={'["Edda","Mara"]':{people:['Edda','Mara'],affinity:0,encounters:10}};
 return {context,prior};
}
const support=r=>r.events.filter(e=>e.type==='mutual_support');
test('one recorded encounter, bounded morale and affinity, current decision and memory; inputs unchanged',()=>{
 const {context,prior}=fixture(),before=structuredClone({context,prior});
 const result=advanceGenesis(prior,context,now),[event]=support(result);
 assert.deepEqual({context,prior},before);
 assert.deepEqual(result,advanceGenesis(prior,context,now));
 assert.equal(support(result).length,1);
 assert.deepEqual(event.participants,['Edda','Mara']);
 assert.deepEqual(event.moraleGains,{Edda:8,Mara:8});
 assert.equal(result.state.residents.Edda.mood,8);
 assert.equal(result.state.residents.Mara.mood,8);
 assert.equal(result.state.residents.Tovan.mood,0);
 assert.equal(result.state.residents.Tovan.decision,'coordinate supplies');
 assert.equal(result.state.residents.Edda.decision,'share encouragement');
 assert.deepEqual(result.state.residents.Edda.support,{count:1,lastBucket:100,partner:'Mara',location:'storehouse',gain:8});
 assert.equal(result.state.relationships['["Edda","Mara"]'].affinity,4);
 assert.equal(result.state.relationships['["Edda","Mara"]'].encounters,11);
 assert.equal(Object.keys(result.state.relationships).length,1);
 assert.equal(supportMemoryLine(result.state,'Edda'),event.text);
 assert.equal(supportMemoryLine(result.state,'Mara'),event.text);
 assert.equal(supportMemoryLine(result.state,'Tovan'),'');
 assert.equal(supportMemoryLine(null,'Edda'),'');
 assert.deepEqual(advanceGenesis(result.state,context,now),{state:result.state,events:[]});
});
test('cooldown and catch-up never create backdated encounters',()=>{
 const {context,prior}=fixture();
 const first=advanceGenesis(prior,context,now);
 const t=now+STEP_MS,refresh=time=>({...context,recovery:{weather:{...context.recovery.weather,lastTickAt:new Date(time).toISOString()},disaster:{...context.recovery.disaster,lastTickAt:new Date(time).toISOString()}}});
 assert.equal(support(advanceGenesis(first.state,refresh(t),t)).length,0);
 const later=now+3*STEP_MS;
 const events=support(advanceGenesis(first.state,refresh(later),later));
 assert.equal(events.length,1);assert.equal(events[0].bucket,103);
});
test('requires adequate safety, social need, co-location, current hazard evidence and shortage',()=>{
 const cases=[
 c=>{c.recovery=null},c=>{c.recovery.weather.lastTickAt=new Date(now-4*3600000).toISOString()},c=>{c.recovery.disaster.active=[{type:'wildfire'}]},c=>{c.recovery.disaster.lastTickAt=new Date(now+1).toISOString()},c=>{c.recovery.weather.wind=.8},c=>{c.recovery.weather.precipitation='storm'},c=>{c.weather.condition='storm'},c=>{c.needs.status='adequate'},
 c=>{for(const p of Object.values(c.people))p.needs.safety=.7},c=>{for(const p of Object.values(c.people))p.needs.rest=.8},c=>{for(const p of Object.values(c.people))p.needs.social=.4},c=>{c.people.Edda.current.x=10;c.people.Mara.current.x=20},c=>{c.people.Edda.current.location='inn';c.people.Mara.current.location='forge'}
 ];
 for(const change of cases){const {context,prior}=fixture();change(context);assert.equal(support(advanceGenesis(prior,context,now)).length,0,change.toString());}
 const {context,prior}=fixture();for(const p of Object.values(prior.residents))p.mood=65;
 assert.equal(support(advanceGenesis(prior,context,now)).length,0);
});
test('encouragement creates no supplies; remaining coordinator can complete a real delivery',()=>{
 const {context,prior}=fixture(),advanced=advanceGenesis(prior,context,now);
 const nodes={stone:{resource:'stone',x:3,z:8,remaining:4}};
 const workContext={people:context.people,stockpile:context.stockpile,nodes,...context.recovery};
 const work=planGenesisWork(prior,advanced,workContext,now);
 assert.deepEqual(work.stockpile,{wood:0,stone:1,herbs:0});
 assert.equal(work.nodes.stone.remaining,3);
 assert.equal(work.deliveries.length,1);
 assert.equal(work.state.residents.Tovan.work.deliveries,1);
 assert.equal(work.events.filter(e=>e.type==='mutual_support').length,1);
 assert.equal(work.state.residents.Edda.support.count,1);
 assert.equal(context.stockpile.stone,0);
 assert.equal(nodes.stone.remaining,4);
});
test('dialogue does not invent support where the underlying memory is absent',()=>{
 const {context,prior}=fixture(),result=advanceGenesis(prior,context,now);
 result.state.residents.Edda.memories=[];
 assert.equal(supportMemoryLine(result.state,'Edda'),'');
});
