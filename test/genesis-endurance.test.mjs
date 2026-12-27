import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGenesis,initialGenesis,STEP_MS} from '../netlify/lib/genesis-core.mjs';
import {planEndurance,enduranceMemoryLine} from '../netlify/lib/genesis-endurance.mjs';
const now=100*STEP_MS;
function fixture(){
 const people=Object.fromEntries([['Edda','Healer'],['Mara','Innkeeper'],['Tovan','Smith']].map(([name,role])=>[name,{role,updatedAt:new Date(now).toISOString(),current:{location:'storehouse',x:4,z:7},needs:{food:1,rest:.1,safety:.1,social:.1}}]));
 const prior=advanceGenesis(initialGenesis(99),{people},now-STEP_MS).state;
 const context={npcLife:{people,routines:{Mara:{needs:{...people.Mara.needs}},Edda:{needs:{...people.Edda.needs}},Tovan:{needs:{...people.Tovan.needs}}}},stockpile:{wood:24,stone:26,herbs:19},weather:{precipitation:'clear',wind:.3,lastTickAt:new Date(now).toISOString()},disaster:{active:[],lastTickAt:new Date(now).toISOString()},livingWeather:{condition:'clear'}};
 const advanced=advanceGenesis(prior,{people,needs:{status:'stable'},stockpile:context.stockpile},now);
 return {prior,advanced,context};
}
test('one completed recipe, actual cost, canonical food relief and exact recorded memory; pure and repeatable',()=>{
 const {prior,advanced,context}=fixture(),before=structuredClone({prior,advanced,context});
 const result=planEndurance(prior,advanced,context,now);
 assert.ok(result);
 assert.deepEqual(result.stockpile,{wood:24,stone:26,herbs:15});
 assert.equal(result.npcLife.people.Mara.needs.food,.45);
 assert.equal(result.npcLife.routines.Mara.needs.food,.45);
 assert.deepEqual(result.npcLife.people.Edda,context.npcLife.people.Edda);
 assert.equal(result.npcLife.people.Mara.updatedAt,context.npcLife.people.Mara.updatedAt);
 const event=result.events.at(-1);
 assert.equal(event.type,'endurance_meal');assert.equal(event.herbsUsed,4);assert.equal(event.item,'trail-rations');
 assert.equal(result.state.residents.Mara.decision,'eat prepared rations');
 assert.match(enduranceMemoryLine(result.state,'Mara'),/prepared and ate/);
 assert.ok(result.state.residents.Mara.memories.some(m=>m.id===event.id));
 assert.deepEqual({prior,advanced,context},before);
 assert.deepEqual(planEndurance(prior,advanced,context,now),result);
 assert.equal(planEndurance(result.state,{state:result.state,events:[]},context,now),null);
});
test('never spends protected reserve, uses stale inputs, cooks in unsafe conditions or backdates',()=>{
 const updates=[
  c=>c.stockpile.herbs=6,
  c=>c.weather.lastTickAt=new Date(now-4*3600000).toISOString(),
  c=>c.disaster.active=[{type:'wildfire'}],
  c=>c.livingWeather.condition='storm',
  c=>{for(const p of Object.values(c.npcLife.people))p.updatedAt=new Date(now-4*3600000).toISOString()},
  c=>{for(const p of Object.values(c.npcLife.people))p.needs.safety=.5},
  c=>{for(const p of Object.values(c.npcLife.people))p.needs.rest=.8},
  c=>{for(const p of Object.values(c.npcLife.people))p.needs.food=.5},
  c=>{for(const p of Object.values(c.npcLife.people))p.current.location='elsewhere'}
 ];
 for(const update of updates){const {prior,advanced,context}=fixture();update(context);assert.equal(planEndurance(prior,advanced,context,now),null,update.toString());}
 const {prior,advanced,context}=fixture();
 assert.equal(planEndurance(prior,advanced,context,now+STEP_MS),null);
 advanced.state.residents.Mara.endurance={lastBucket:99};
 assert.equal(planEndurance(prior,advanced,context,now),null);
});
test('only trusted co-located neighbors may receive food from another resident; recorded practice supports a second cook',()=>{
 const {prior,advanced,context}=fixture();
 context.npcLife.people.Mara.needs.food=.5;
 assert.equal(planEndurance(prior,advanced,context,now),null);
 advanced.state.relationships[JSON.stringify(['Mara','Tovan'])]={people:['Mara','Tovan'],affinity:65,encounters:4};
 let result=planEndurance(prior,advanced,context,now);
 assert.equal(result.events.at(-1).eater,'Tovan');
 assert.equal(result.state.residents.Mara.decision,'prepare rations for a trusted resident');
 assert.equal(result.npcLife.people.Tovan.needs.food,.45);
 context.npcLife.people.Tovan.current.x=12;
 assert.equal(planEndurance(prior,advanced,context,now),null);
 advanced.state.residents.Edda.work={skills:{herbs:2}};
 advanced.state.residents.Edda.memories.push({id:'98|supply_delivery|Edda',bucket:98,text:'Edda delivered herbs.'});
 result=planEndurance(prior,advanced,context,now);
 assert.equal(result.events.at(-1).cook,'Edda');
 assert.equal(result.events.at(-1).basis,'recorded herb work');
});

import {npcState} from '../netlify/lib/npc-routines.mjs';
test('canonical routine engine refreshes on the actual hour; visits cannot multiply hunger or overwrite memories',()=>{
 const t=Date.UTC(2026,11,27,12),first=npcState(12,{},[],{condition:'clear'},{status:'stable'},[],t);
 const resident=first.people['Mara the Keeper'];
 resident.needs.food=.45;resident.knownTravelers.Existing={familiarity:25,helpfulActs:1};
 const same=npcState(12,structuredClone(first),[],{condition:'clear'},{status:'stable'},[],t+60000);
 assert.equal(same.people['Mara the Keeper'].needs.food,.45);
 assert.deepEqual(same.people['Mara the Keeper'].knownTravelers,resident.knownTravelers);
 const next=npcState(13,structuredClone(same),[],{condition:'clear'},{status:'stable'},[],t+3600000);
 assert.ok(Math.abs(next.people['Mara the Keeper'].needs.food-.475)<.000001);
 assert.equal(next.people['Mara the Keeper'].updatedAt,new Date(t+3600000).toISOString());
});
