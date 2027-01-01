import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGenesis,initialGenesis,publicGenesis,STEP_MS} from '../netlify/lib/genesis-core.mjs';
import {planEndurance} from '../netlify/lib/genesis-endurance.mjs';
import {bondCount,recordBond,seedBonds,bondMemoryLine} from '../netlify/lib/genesis-bonds.mjs';
const now=100*STEP_MS;
const key=(a,b)=>JSON.stringify([a,b].sort());
const ctx=()=>({people:Object.fromEntries([['Edda','Healer'],['Mara','Innkeeper'],['Tovan','Smith']].map(([name,role])=>[name,{role,updatedAt:new Date(now).toISOString(),current:{location:'storehouse',x:4,z:7},needs:{food:1,rest:.1,safety:.1,social:1}}])),weather:{condition:'clear'},needs:{status:'shortage'},stockpile:{wood:10,stone:10,herbs:15},recovery:{weather:{precipitation:'clear',wind:.3,lastTickAt:new Date(now).toISOString()},disaster:{active:[],lastTickAt:new Date(now).toISOString()}}});
function prior(c){
 const state=advanceGenesis(initialGenesis(97),c,97*STEP_MS).state;
 state.lastBucket=99;delete state.bondVersion;
 state.relationships={};state.recentEvents=[];
 for(const p of Object.values(state.residents)){p.mood=1;p.memories=[];delete p.support;}
 return state;
}
const support=(a,b,bucket=98)=>({id:[bucket,'mutual_support',a,b].join('|'),bucket,type:'mutual_support',participants:[a,b],text:a+' and '+b+' shared encouragement.'});
test('retained evidence is indexed once, without historical affinity, events, or source mutation',()=>{
 const c=ctx(),s=prior(c);s.relationships[key('Edda','Mara')]={people:['Edda','Mara'],affinity:44,encounters:7};
 s.recentEvents=[support('Edda','Mara'),support('Edda','Mara'),{...support('Edda','Mara',99),type:'meeting'}, {...support('Edda','Mara',99),type:'endurance_meal',participants:['Edda'],cook:'Edda',eater:'Edda'}];
 const before=structuredClone(s),view=publicGenesis(s),r=view.relationships[0];
 assert.equal(r.affinity,44);assert.equal(r.encounters,7);assert.equal(bondCount(r.bond),1);
 assert.match(bondMemoryLine(s,'Edda'),/1 recorded shared experience with Mara/);
 assert.deepEqual(s,before);
 seedBonds(s);const seeded=structuredClone(s);seedBonds(s);assert.deepEqual(s,seeded);
 s.recentEvents=[];assert.equal(bondCount(publicGenesis(s).relationships[0].bond),1);
});
test('remembered acts prefer an equally urgent eligible support partner, but cannot override lower morale or hazards',()=>{
 const c=ctx(),s=prior(c);s.recentEvents=[support('Edda','Tovan')];
 s.relationships[key('Edda','Tovan')]={people:['Edda','Tovan'],affinity:44,encounters:1};
 const out=advanceGenesis(s,c,now),event=out.events.find(e=>e.type==='mutual_support');
 assert.deepEqual(event.participants,['Edda','Tovan']);
 const r=out.state.relationships[key('Edda','Tovan')];assert.equal(r.affinity,48);assert.equal(bondCount(r.bond),2);
 assert.deepEqual(advanceGenesis(out.state,c,now),{state:out.state,events:[]});
 const urgent=structuredClone(s);urgent.residents.Mara.mood=0;
 assert.deepEqual(advanceGenesis(urgent,c,now).events.find(e=>e.type==='mutual_support').participants,['Edda','Mara']);
 c.people.Tovan.needs.rest=.9;
 assert.deepEqual(advanceGenesis(s,c,now).events.find(e=>e.type==='mutual_support').participants,['Edda','Mara']);
 c.recovery.disaster.active=[{type:'wildfire'}];assert.ok(!advanceGenesis(s,c,now).events.some(e=>e.type==='mutual_support'));
});
test('only real new shared events grant bounded affinity, are idempotent and never count solo meals',()=>{
 const s=prior(ctx());seedBonds(s);
 const k=key('Mara','Tovan');s.relationships[k]={people:['Mara','Tovan'],affinity:98,encounters:3};
 const lesson={id:'99|knowledge_lesson|Mara|Tovan',type:'knowledge_lesson',bucket:99,participants:['Mara','Tovan'],teacher:'Mara',learner:'Tovan',text:'Mara shared experience with Tovan.'};
 recordBond(s,lesson);assert.equal(lesson.bondAffinityGain,2);assert.equal(s.relationships[k].affinity,100);
 const after=structuredClone(s);recordBond(s,lesson);assert.deepEqual(s,after);
 recordBond(s,{id:'100|endurance_meal|Mara',type:'endurance_meal',bucket:100,participants:['Mara'],cook:'Mara',eater:'Mara',text:'Mara ate.'});assert.deepEqual(s,after);
});
test('real lesson and meal plans record shared bonds and preserve existing hunger, safety and stock gates',()=>{
 const c=ctx();c.needs.status='stable';for(const p of Object.values(c.people))p.needs.food=.1;
 const s=prior(c);s.residents.Edda.work={skills:{herbs:2}};for(const p of Object.values(s.residents))p.mood=65;
 const learned=advanceGenesis(s,c,now),lesson=learned.events.find(e=>e.type==='knowledge_lesson');
 assert.ok(lesson);assert.equal(lesson.bondAffinityGain,3);assert.equal(learned.state.relationships[key(lesson.teacher,lesson.learner)].bond.lesson,1);
 const mealContext=ctx();mealContext.needs.status='stable';for(const p of Object.values(mealContext.people))p.needs.social=.1;
 const base=prior(mealContext);
 base.relationships[key('Mara','Tovan')]={people:['Mara','Tovan'],affinity:65,encounters:3};
 base.recentEvents=[support('Mara','Tovan')];
 const advanced=advanceGenesis(base,mealContext,now);
 const m={npcLife:{people:mealContext.people},stockpile:mealContext.stockpile,...mealContext.recovery,livingWeather:mealContext.weather};
 const result=planEndurance(base,advanced,m,now),e=result.events.at(-1);
 assert.equal(e.cook,'Mara');assert.equal(e.eater,'Tovan');assert.equal(e.bondAffinityGain,6);
 assert.equal(result.state.relationships[key('Mara','Tovan')].affinity,71);
 assert.equal(result.state.relationships[key('Mara','Tovan')].bond.meal,1);
 assert.equal(result.stockpile.herbs,11);assert.equal(result.npcLife.people.Tovan.needs.food,.45);
 m.stockpile={...m.stockpile,herbs:6};assert.equal(planEndurance(base,advanced,m,now),null);
});
test('version two recovers only retained evidence, never duplicates counts or awards historical affinity',()=>{
 const s=prior(ctx()),a=key('Edda','Mara'),b=key('Edda','Tovan');
 s.bondVersion=1;
 s.relationships[a]={people:['Edda','Mara'],affinity:18,encounters:12};
 s.relationships[b]={people:['Edda','Tovan'],affinity:37,encounters:5,bond:{support:3,lesson:0,meal:0,lastByKind:{support:98},latest:support('Edda','Tovan',98)}};
 s.recentEvents=[support('Edda','Mara',97),support('Edda','Mara',98),support('Edda','Mara',98),support('Edda','Tovan',98),support('Edda','Tovan',99)];
 const before=structuredClone(s),view=publicGenesis(s);
 assert.deepEqual(s,before);
 assert.equal(view.relationships[0].bond.support,2);
 assert.equal(view.relationships[0].affinity,18);assert.equal(view.relationships[0].encounters,12);
 assert.equal(view.relationships[1].bond.support,3);assert.equal(view.relationships[1].bond.lastByKind.support,99);
 seedBonds(s);const after=structuredClone(s);seedBonds(s);assert.deepEqual(s,after);
 assert.deepEqual(s.recentEvents,before.recentEvents);
});
test('ordinary encounters retain durable memories and the last actual repair',()=>{
 const c=ctx(),s=prior(c);c.stockpile={wood:0,stone:0,herbs:0};
 for(const person of Object.values(s.residents))person.mood=65;
 for(const a of ['Edda','Mara','Tovan'])for(const b of ['Edda','Mara','Tovan'])if(a<b){
  s.relationships[key(a,b)]={people:[a,b],affinity:30,encounters:2,
   bond:{support:1,lesson:0,meal:0,lastByKind:{support:98},latest:support(a,b,98)},
   lastRepair:{bucket:98,before:20,after:26,memoryId:'prior',reconciled:true}};
 }
 s.bondVersion=2;
 const out=advanceGenesis(s,c,now);
 assert.ok(Object.values(out.state.relationships).some(r=>r.encounters===3));
 for(const [k,r] of Object.entries(out.state.relationships)){
  assert.deepEqual(r.bond,s.relationships[k].bond);assert.deepEqual(r.lastRepair,s.relationships[k].lastRepair);
 }
});
test('a current eligible support encounter can repair tension using remembered evidence, no extra act or replay',()=>{
 const c=ctx(),s=prior(c),k=key('Edda','Tovan'),memory=support('Edda','Tovan',98);
 s.bondVersion=1;s.relationships[k]={people:['Edda','Tovan'],affinity:19,encounters:5};s.recentEvents=[memory];
 const out=advanceGenesis(s,c,now),e=out.events.find(e=>e.type==='mutual_support'),r=out.state.relationships[k];
 assert.deepEqual(e.participants,['Edda','Tovan']);assert.equal(e.affinityGain,6);
 assert.deepEqual(e.relationshipRepair,{bucket:100,memoryId:memory.id,before:19,after:25,reconciled:true});
 assert.deepEqual(r.lastRepair,e.relationshipRepair);assert.equal(r.affinity,25);assert.equal(r.encounters,6);assert.equal(r.bond.support,2);
 assert.match(e.text,/move beyond tension/);assert.equal(out.events.filter(e=>e.type==='mutual_support').length,1);
 assert.deepEqual(advanceGenesis(out.state,c,now),{state:out.state,events:[]});
 const noHistory=structuredClone(s);noHistory.recentEvents=[];delete noHistory.relationships[k].bond;
 const plain=advanceGenesis(noHistory,c,now).events.find(e=>e.type==='mutual_support');assert.equal(plain.affinityGain,4);assert.equal(plain.relationshipRepair,undefined);
 c.recovery.disaster.active=[{type:'wildfire'}];
 const unsafe=advanceGenesis(s,c,now);assert.ok(!unsafe.events.some(e=>e.relationshipRepair));assert.equal(unsafe.state.relationships[k].lastRepair,undefined);
});
