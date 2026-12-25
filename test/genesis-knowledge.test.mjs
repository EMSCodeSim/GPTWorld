import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGenesis,initialGenesis,STEP_MS,publicGenesis} from '../netlify/lib/genesis-core.mjs';
import {knowledgeSummary,knowledgeMemoryLine} from '../netlify/lib/genesis-knowledge.mjs';
const now=100*STEP_MS;
function fixture(){
 const people=Object.fromEntries([['Edda','Healer'],['Mara','Innkeeper'],['Tovan','Smith']].map(([name,role])=>[name,{role,updatedAt:new Date(now).toISOString(),current:{location:'storehouse',x:4,z:7},needs:{food:.1,rest:.1,safety:.1,social:1}}]));
 const recovery={weather:{precipitation:'clear',wind:.3,lastTickAt:new Date(now).toISOString()},disaster:{active:[],lastTickAt:new Date(now).toISOString()}};
 const context={people,recovery,weather:{condition:'clear'},needs:{status:'stable'},stockpile:{wood:4,stone:2,herbs:3}};
 const prior=advanceGenesis(initialGenesis(99),context,now-STEP_MS).state;
 prior.residents.Edda.work={skills:{herbs:2},deliveries:2};
 prior.residents.Tovan.work={skills:{stone:3},deliveries:3};
 return {context,prior};
}
const lessons=r=>r.events.filter(e=>e.type==='knowledge_lesson');
test('verified prior work is displayed without inventing historical events or modifying state',()=>{
 const {prior}=fixture(),before=structuredClone(prior);
 assert.deepEqual(knowledgeSummary(prior.residents.Edda),[{resource:'herbs',subject:'sustainable herb gathering',practice:2,lessons:0,teacher:null}]);
 assert.match(knowledgeMemoryLine(prior,'Edda'),/2 sustainable herb gathering errands/);
 assert.equal(knowledgeMemoryLine(prior,'Mara'),'');
 assert.equal(publicGenesis(prior).residents.find(p=>p.name==='Tovan').knowledge[0].practice,3);
 assert.deepEqual(prior,before);
});
test('one safe deterministic lesson, exact named memory, no practice or resource manufacture, no duplicate on repeat',()=>{
 const {context,prior}=fixture(),before=structuredClone({context,prior});
 const result=advanceGenesis(prior,context,now),[lesson]=lessons(result);
 assert.deepEqual({context,prior},before);
 assert.deepEqual(result,advanceGenesis(prior,context,now));
 assert.equal(lessons(result).length,1);
 assert.equal(lesson.teacher,'Edda');assert.equal(lesson.learner,'Mara');
 assert.equal(lesson.resource,'herbs');assert.equal(lesson.experience,2);
 assert.equal(result.state.residents.Mara.work,undefined);
 assert.deepEqual(result.state.residents.Edda.work,prior.residents.Edda.work);
 assert.equal(result.state.residents.Mara.learning.subjects.herbs.lessons,1);
 assert.equal(result.state.residents.Mara.learning.subjects.herbs.teacher,'Edda');
 assert.ok(result.state.residents.Edda.memories.some(m=>m.id===lesson.id));
 assert.ok(result.state.residents.Mara.memories.some(m=>m.id===lesson.id));
 assert.match(knowledgeMemoryLine(result.state,'Mara'),/latest teacher was Edda/);
 assert.deepEqual(advanceGenesis(result.state,context,now),{state:result.state,events:[]});
});
test('stale location or weather, unsafe hunger/rest/safety, different locations, hostile pair and lack of verified practice prevent teaching',()=>{
 const updates=[
  (c,p)=>{for(const n of Object.values(c.people))n.updatedAt=new Date(now-4*3600000).toISOString()},
  c=>{c.recovery.weather.lastTickAt=new Date(now-4*3600000).toISOString()},
  c=>{c.recovery.disaster.active=[{type:'wildfire'}]},
  c=>{c.weather.condition='storm'},
  c=>{for(const n of Object.values(c.people))n.needs.food=1},
  c=>{for(const n of Object.values(c.people))n.needs.rest=.8},
  c=>{for(const n of Object.values(c.people))n.needs.safety=.7},
  c=>{for(const [name,n] of Object.entries(c.people))n.current.location=name},
  c=>{let x=0;for(const n of Object.values(c.people))n.current.x=x+=10},
  (c,p)=>{p.relationships=Object.fromEntries([['Edda','Mara'],['Edda','Tovan'],['Mara','Tovan']].map(pair=>[JSON.stringify(pair),{people:pair,affinity:0,encounters:2}]))},
  (c,p)=>{delete p.residents.Edda.work;delete p.residents.Tovan.work;p.residents.Edda.learning={subjects:{herbs:{lessons:3,teacher:'Mara'}}}}
 ];
 for(const update of updates){const {context,prior}=fixture();update(context,prior);assert.equal(lessons(advanceGenesis(prior,context,now)).length,0,update.toString());}
});
test('no backdated lessons, two-step cooldown, lesson cap and experience ceiling',()=>{
 const {context,prior}=fixture();
 prior.lastBucket=96;
 const result=advanceGenesis(prior,context,now);
 assert.deepEqual(lessons(result).map(e=>e.bucket),[100]);
 const next=now+STEP_MS;
 for(const p of Object.values(context.people))p.updatedAt=new Date(next).toISOString();
 context.recovery.weather.lastTickAt=context.recovery.disaster.lastTickAt=new Date(next).toISOString();
 assert.equal(lessons(advanceGenesis(result.state,context,next)).length,0);
 const {context:c,prior:p}=fixture();
 p.residents.Edda.work.skills.herbs=4;p.residents.Tovan.work.skills.stone=4;
 for(const n of Object.values(p.residents))n.learning={subjects:{herbs:{lessons:3},stone:{lessons:3}}};
 assert.equal(lessons(advanceGenesis(p,c,now)).length,0);
});
