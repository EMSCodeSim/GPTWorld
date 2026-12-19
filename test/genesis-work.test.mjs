import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGenesis,initialGenesis,STEP_MS} from '../netlify/lib/genesis-core.mjs';
import {planGenesisWork} from '../netlify/lib/genesis-work.mjs';
import {resourceQuantityScale} from '../lib/plant-lifecycle.mjs';
const now=100*STEP_MS,prior=initialGenesis(100);
const people=Object.fromEntries([['Edda','Healer'],['Mara','Innkeeper'],['Tovan','Smith']].map(([name,role])=>[name,{role,current:{location:'storehouse',x:4,z:7},needs:{food:1,social:1,safety:.5,rest:.1}}]));
const herb={resource:'herbs',x:6,z:7,remaining:3,plant:{id:'herb:1',speciesId:'wild-herb',stage:'mature',age:6,health:80,resources:3,maxResources:3,harvestHistory:[]}};
const stone={resource:'stone',x:3,z:8,remaining:4};
function fixture(){
 const context={people,stockpile:{wood:0,stone:0,herbs:0},nodes:{herb,stone,wood:{resource:'wood',x:4,z:8,remaining:6}},weather:{precipitation:'clear',wind:.3,drought:.5,lastTickAt:new Date(now-1000).toISOString()},disaster:{active:[],lastTickAt:new Date(now-1000).toISOString()}};
 return {context,advanced:advanceGenesis(prior,{people,stockpile:context.stockpile,weather:{condition:'clear'},needs:{status:'shortage'}},now)};
}
test('actual goods conserved; two role-specific errands, ecological history and practice persist',()=>{
 const {context,advanced}=fixture(),before=structuredClone({context,advanced});
 const result=planGenesisWork(prior,advanced,context,now);
 assert.deepEqual({context,advanced},before);
 assert.deepEqual(result,planGenesisWork(prior,advanced,context,now));
 assert.deepEqual(result.stockpile,{wood:0,stone:1,herbs:1});
 assert.equal(result.nodes.herb.remaining,2);
 assert.equal(result.nodes.herb.plant.health,77);
 assert.equal(result.nodes.herb.plant.harvestHistory.at(-1).npcId,'Edda');
 assert.equal(result.nodes.stone.remaining,3);
 assert.deepEqual(result.nodes.wood,context.nodes.wood);
 assert.equal(result.deliveries.length,2);
 assert.equal(result.state.residents.Edda.work.skills.herbs,1);
 assert.equal(result.state.residents.Tovan.work.skills.stone,1);
 assert.equal(result.state.residents.Mara.work,undefined);
 assert.ok(result.state.residents.Tovan.memories.some(m=>m.id===result.deliveries[1].id));
 assert.equal(result.state.residents.Tovan.supplyRequest.amount,1);
 assert.equal(result.state.recentEvents.filter(e=>e.type==='supply_delivery').length,2);
 assert.equal(planGenesisWork(result.state,{state:result.state,events:[]},context,now),null);
});
test('stale weather, missing hazard evidence, wildfire and high winds stop all errands',()=>{
 const {context,advanced}=fixture();
 for(const changed of [{weather:{...context.weather,lastTickAt:new Date(now-4*3600000).toISOString()}},{disaster:null},{disaster:{...context.disaster,active:[{type:'wildfire'}]}},{weather:{...context.weather,wind:.9}},{weather:{...context.weather,precipitation:'storm'}}])
  assert.equal(planGenesisWork(prior,advanced,{...context,...changed},now),null);
});
test('never gathers final units, invalid coordinates, distant or immature plants',()=>{
 const {context,advanced}=fixture();
 for(const nodes of [{stone:{...stone,remaining:1},herb:{...herb,remaining:1}},
  {stone:{...stone,x:100},herb:{...herb,plant:{...herb.plant,stage:'young'}}},
  {stone:{...stone,x:null},herb:{...herb,plant:{...herb.plant,health:30}}},
  {stone:{...stone,regrowAt:'pending'},herb:{...herb,replacementAt:'pending'}}])
  assert.equal(planGenesisWork(prior,advanced,{...context,nodes},now),null);
});
test('drought protects herbs; full reserve prevents delivery; no historical catch-up',()=>{
 const {context,advanced}=fixture();
 const result=planGenesisWork(prior,advanced,{...context,weather:{...context.weather,drought:.9}},now);
 assert.deepEqual(result.stockpile,{wood:0,stone:1,herbs:0});
 assert.equal(planGenesisWork(prior,advanced,{...context,stockpile:{wood:4,stone:2,herbs:3}},now),null);
 assert.equal(planGenesisWork(prior,advanced,context,now+STEP_MS),null);
});
test('subsequent current council accumulates completed practice, without duplicating past event IDs',()=>{
 const {context,advanced}=fixture();
 const first=planGenesisWork(prior,advanced,context,now);
 const t=now+STEP_MS,secondAdvance=advanceGenesis(first.state,{people,stockpile:first.stockpile,weather:{condition:'clear'},needs:{status:'shortage'}},t);
 const second=planGenesisWork(first.state,secondAdvance,{...context,stockpile:first.stockpile,nodes:first.nodes,weather:{...context.weather,lastTickAt:new Date(t).toISOString()},disaster:{...context.disaster,lastTickAt:new Date(t).toISOString()}},t);
 assert.equal(second.state.residents.Edda.work.deliveries,2);
 assert.equal(second.stockpile.stone,2);
 assert.equal(second.nodes.herb.remaining,1);
 assert.equal(second.state.residents.Tovan.supplyRequest,null);
 assert.equal(new Set([...first.deliveries,...second.deliveries].map(e=>e.id)).size,4);
});

test('partial harvest visibly reduces node scale and recovery restores it',()=>{
 assert.equal(resourceQuantityScale(4,4),1);
 assert.ok(resourceQuantityScale(3,4)<1);
 assert.ok(resourceQuantityScale(1,4)<resourceQuantityScale(3,4));
 assert.equal(resourceQuantityScale(0,4),.5);
 assert.equal(resourceQuantityScale(1,0),1);
});
