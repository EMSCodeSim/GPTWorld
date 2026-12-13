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
