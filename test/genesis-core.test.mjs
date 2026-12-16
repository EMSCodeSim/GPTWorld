import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGenesis,initialGenesis,STEP_MS,MAX_STEPS,publicGenesis} from '../netlify/lib/genesis-core.mjs';
const people={Mara:{role:'Innkeeper',traits:['social'],needs:{social:.8},knownTravelers:{privateName:{}}},Tovan:{role:'Smith',needs:{social:.8}}};
test('canonical identities, immutable input, deterministic and same-bucket idempotent',()=>{
 const t=100*STEP_MS,s=initialGenesis(100);
 const a=advanceGenesis(s,{people},t),b=advanceGenesis(s,{people},t);
 assert.deepEqual(a,b);assert.equal(Object.keys(s.residents).length,0);
 assert.deepEqual(advanceGenesis(a.state,{people},t),{state:a.state,events:[]});
 assert.equal(a.state.residents.Mara.role,'Innkeeper');
 assert.ok(!JSON.stringify(publicGenesis(a.state)).includes('privateName'));
});
test('bounded catch-up, no skipped time, no repeated events',()=>{
 const s=advanceGenesis(null,{people},STEP_MS).state;
 const a=advanceGenesis(s,{people},1000*STEP_MS);
 assert.equal(a.state.lastBucket,1+MAX_STEPS);
 const b=advanceGenesis(a.state,{people},1000*STEP_MS);
 assert.equal(b.state.lastBucket,1+2*MAX_STEPS);
 assert.equal(new Set([...a.events,...b.events].map(e=>e.id)).size,a.events.length+b.events.length);
});
test('needs drive decisions; storms take precedence',()=>{
 const a=advanceGenesis(null,{people,weather:{condition:'storm'}},STEP_MS);
 assert.equal(a.state.residents.Mara.decision,'seek safety');
 assert.equal(a.events.length,0);
});
test('long-term ambition progress and social ties persist',()=>{
 const p={Tovan:{role:'Smith',needs:{}},Mara:{role:'Innkeeper',needs:{social:1}}};
 let s=null;
 for(let i=1;i<=150;i++)s=advanceGenesis(s,{people:p},i*STEP_MS).state;
 assert.ok(s.residents.Tovan.progress>0);
 assert.ok(Object.values(s.relationships).some(r=>r.encounters>0));
 assert.ok(s.residents.Mara.memories.length<=40);
});
test('new arrivals do not acquire fictional past decisions during catch-up',()=>{
 let s=advanceGenesis(null,{people},STEP_MS).state;
 const a=advanceGenesis(s,{people:{...people,Edda:{role:'Healer'}}},100*STEP_MS);
 assert.equal(a.state.residents.Edda.progress,0);
 assert.equal(a.state.residents.Edda.joinedBucket,100);
});

const shortage={status:'shortage'};
const empty={wood:0,stone:0,herbs:0};
const residents=Object.fromEntries([['Mara','Innkeeper'],['Tovan','Smith'],['Edda','Healer']].map(([name,role])=>[name,{role,current:{location:'storehouse'},needs:{food:1,rest:.05,safety:.56,social:1}}]));
test('empty stockpile creates role requests without changing goods or hunger',()=>{
 const context={people:residents,weather:{condition:'clear'},needs:shortage,stockpile:empty};
 const before=structuredClone(context);
 const a=advanceGenesis(null,context,STEP_MS);
 assert.deepEqual(context,before);
 assert.deepEqual(a.state.supplyCouncil.requests.map(r=>[r.resident,r.resource,r.amount]),[['Edda','herbs',3],['Mara','wood',4],['Tovan','stone',2]]);
 for(const p of Object.values(a.state.residents)){assert.equal(p.decision,'coordinate supplies');assert.equal(p.progress,0);assert.ok(p.memories.some(m=>m.text.includes('coordinated requests')));}
 assert.equal(a.events.filter(e=>e.type==='supply_council').length,1);
 assert.equal(Object.keys(a.state.relationships).length,1);
 assert.deepEqual(advanceGenesis(a.state,context,STEP_MS),{state:a.state,events:[]});
 const b=advanceGenesis(a.state,context,2*STEP_MS);
 assert.equal(b.events.filter(e=>e.type==='supply_council').length,0);
 assert.ok(Object.values(publicGenesis(b.state).residents).every(p=>p.supplyRequest));
});
test('actual stockpile changes update requests; sufficient reserves close council',()=>{
 const context={people:residents,weather:{condition:'clear'},needs:shortage,stockpile:empty};
 const a=advanceGenesis(null,context,STEP_MS);
 const b=advanceGenesis(a.state,{...context,stockpile:{wood:4,stone:2,herbs:2}},2*STEP_MS);
 assert.ok(b.state.supplyCouncil.requests.every(r=>r.resource==='herbs'&&r.amount===1));
 const c=advanceGenesis(b.state,{...context,stockpile:{wood:4,stone:2,herbs:3}},3*STEP_MS);
 assert.equal(c.state.supplyCouncil,null);assert.ok(Object.values(c.state.residents).every(p=>!p.supplyRequest));
});
test('no council for unknown reserves, residents elsewhere, storms or severe safety/rest needs',()=>{
 const context={people:residents,weather:{condition:'clear'},needs:shortage,stockpile:empty};
 const away=Object.fromEntries(Object.entries(residents).map(([k,p])=>[k,{...p,current:{location:'home'}}]));
 const unsafe=Object.fromEntries(Object.entries(residents).map(([k,p])=>[k,{...p,needs:{...p.needs,safety:.9,rest:.9}}]));
 for(const override of [{stockpile:null},{stockpile:{wood:0,stone:0}},{people:away},{weather:{condition:'storm'}},{people:unsafe}]){
  const a=advanceGenesis(null,{...context,...override},STEP_MS);
  assert.ok(!a.state.supplyCouncil);assert.ok(!a.events.some(e=>e.type==='supply_council'));
 }
});
test('persistent identities survive upgrade; no backdated council in catch-up',()=>{
 const old=advanceGenesis(null,{people:residents},STEP_MS).state;
 const a=advanceGenesis(old,{people:residents,needs:shortage,stockpile:empty},100*STEP_MS);
 assert.equal(a.state.residents.Mara.joinedBucket,1);
 assert.equal(a.state.residents.Mara.id,old.residents.Mara.id);
 assert.ok(!a.events.some(e=>e.type==='supply_council'));
});
