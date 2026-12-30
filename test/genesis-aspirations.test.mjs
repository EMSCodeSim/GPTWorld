import test from 'node:test';
import assert from 'node:assert/strict';
import {practicalAspiration,appendAspirationMilestones,aspirationLine} from '../netlify/lib/genesis-aspirations.mjs';
import {publicGenesis} from '../netlify/lib/genesis-core.mjs';
import {planLesson} from '../netlify/lib/genesis-knowledge.mjs';
const person=(role,extra={})=>({role,memories:[],progress:12,...extra});
const state=residents=>({version:1,lastBucket:99,residents,relationships:{},recentEvents:[]});
test('existing durable counters give role-specific practical goals without modifying original ambitions or inventing events',()=>{
 const s=state({Mara:person('Innkeeper',{support:{count:3}}),Edda:person('Healer',{work:{skills:{herbs:8}}}),Tovan:person('Smith',{work:{skills:{stone:16,herbs:20}}})});
 const before=structuredClone(s),view=publicGenesis(s);
 assert.deepEqual(view.residents.map(p=>[p.aspiration.completed,p.aspiration.target,p.progress]),[[3,4,12],[8,16,12],[16,null,12]]);
 assert.deepEqual(s,before);assert.match(aspirationLine(s,'Mara'),/3 recorded support encounters/);assert.equal(aspirationLine(s,'unknown'),'');
 assert.equal(practicalAspiration(person('Resident')),null);
 assert.equal(practicalAspiration(person('Healer',{work:{skills:{herbs:-4}}})).completed,0);
});
test('only verified current completed actions crossing a tier add one linked milestone and memory',()=>{
 const prior=state({Mara:person('Innkeeper',{support:{count:3}}),Edda:person('Healer',{work:{skills:{herbs:3}}}),Tovan:person('Smith',{work:{skills:{stone:3}}})});
 const next=structuredClone(prior);
 next.residents.Mara.support.count=4;next.residents.Edda.work.skills.herbs=4;next.residents.Tovan.work.skills.stone=4;
 const support={id:'100|mutual_support|Mara|Tovan',type:'mutual_support',bucket:100,participants:['Mara','Tovan']};
 const herb={id:'100|supply_delivery|Edda',type:'supply_delivery',bucket:100,participants:['Edda'],resource:'herbs'};
 const oldStone={id:'99|supply_delivery|Tovan',type:'supply_delivery',bucket:99,participants:['Tovan'],resource:'stone'};
 const events=[support,herb,oldStone],result=appendAspirationMilestones(prior,next,events,100);
 assert.deepEqual(result.slice(3).map(e=>e.sourceEventId),[support.id,herb.id]);
 assert.equal(next.recentEvents.length,2);assert.equal(next.residents.Mara.memories.length,1);assert.equal(next.residents.Tovan.memories.length,0);
 assert.equal(appendAspirationMilestones(prior,next,events,100).length,3);
 assert.equal(next.residents.Mara.progress,12);assert.equal(prior.residents.Mara.support.count,3);
});
test('role-aligned lessons rank first only when actual teacher and learner qualify',()=>{
 const now=100*21600000, at=new Date(now).toISOString();
 const s=state({A:person('Healer',{work:{skills:{herbs:2}},decision:'socialize'}),B:person('Innkeeper',{decision:'socialize'}),C:person('Healer',{decision:'socialize'})});
 const people=Object.fromEntries(Object.keys(s.residents).map(n=>[n,{updatedAt:at,needs:{food:.1,rest:.1,safety:.1},current:{location:'storehouse',x:1,z:1}}]));
 const recovery={weather:{lastTickAt:at,precipitation:'clear',wind:.1},disaster:{lastTickAt:at,active:[]}};
 const lesson=()=>planLesson(s,Object.keys(people),people,recovery,now,100);
 assert.equal(lesson().learner,'C');people.C.needs.food=1;assert.equal(lesson().learner,'B');
 recovery.disaster.active.push({type:'flood'});assert.equal(lesson(),null);
});
