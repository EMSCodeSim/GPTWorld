import {practicalAspiration} from './genesis-aspirations.mjs';
import {seedBonds,recordBond,relationshipView,rememberedPartnerScore,bondCount} from './genesis-bonds.mjs';
import {knowledgeSummary,planLesson,applyLesson} from "./genesis-knowledge.mjs";
// Genesis: pure, deterministic social simulation. No player inventory mutations.
export const STEP_MS=6*60*60*1000;
export const MAX_STEPS=28;
// One settlement consumption cycle, matching living-systems.
const supplyTargets={wood:4,stone:2,herbs:3};
const roleSupply={Innkeeper:'wood',Smith:'stone',Healer:'herbs'};
export function supplyDeficits(stockpile){
 if(!stockpile||!Object.keys(supplyTargets).every(k=>Number.isFinite(stockpile[k])&&stockpile[k]>=0))return null;
 return Object.fromEntries(Object.entries(supplyTargets).map(([k,target])=>[k,Math.max(0,target-stockpile[k])]));
}
function requestFor(p,deficits){
 const preferred=roleSupply[p.role];
 const resource=deficits[preferred]>0?preferred:Object.keys(supplyTargets).find(k=>deficits[k]>0);
 return resource?{resource,amount:deficits[resource]}:null;
}
const limit=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const number=(n,f=0)=>Number.isFinite(Number(n))?Number(n):f;
function hash(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0)/4294967296}
const ambitions={Innkeeper:'Build a welcoming community',Smith:'Master the craft of metalworking',Healer:'Deepen knowledge of healing plants'};
const traitsByRole={Innkeeper:'community',Smith:'craft',Healer:'knowledge'};
export function initialGenesis(bucket){return {version:1,lastBucket:bucket-1,residents:{},relationships:{},recentEvents:[]}}
function remember(p,event){p.memories=[...p.memories,{id:event.id,bucket:event.bucket,text:event.text}].slice(-40)}
// Mutual support is a current, co-located decision, not a backdated encounter.
// It does not feed, move, heal or spend materials on a resident.
function supportPair(state,active,people,weather,needs,recovery,now,b){
 if(!['shortage','strained'].includes(needs.status)||weather.condition==='storm')return [];
 const fresh=v=>{const at=Date.parse(v?.lastTickAt);return Number.isFinite(at)&&at<=now&&now-at<=3*3600000};
 const w=recovery?.weather,d=recovery?.disaster;
 if(!fresh(w)||!fresh(d)||!Array.isArray(d.active)||d.active.length||
  typeof w.precipitation!=='string'||w.precipitation==='storm'||!Number.isFinite(w.wind)||w.wind>=.8)return [];
 const eligible=active.filter(name=>{
  const p=state.residents[name],source=people[name],n=source.needs||{},c=source.current;
  return p.mood<=20&&b-(p.support?.lastBucket??-Infinity)>=2&&
   Number.isFinite(n.safety)&&n.safety<=.62&&Number.isFinite(n.rest)&&n.rest<=.78&&
   Number.isFinite(n.social)&&n.social>=.5&&c?.location==='storehouse'&&
   Number.isFinite(c.x)&&Number.isFinite(c.z);
 }).sort((a,c)=>state.residents[a].mood-state.residents[c].mood||
  (state.residents[a].support?.lastBucket??-1)-(state.residents[c].support?.lastBucket??-1)||
  (a<c?-1:a>c?1:0));
 for(let i=0;i<eligible.length;i++){
  const first=eligible[i],a=people[first].current;
  const partners=eligible.slice(i+1).filter(n=>{const c=people[n].current;return Math.hypot(a.x-c.x,a.z-c.z)<=2;})
   .sort((x,y)=>state.residents[x].mood-state.residents[y].mood||
    (state.residents[x].support?.lastBucket??-1)-(state.residents[y].support?.lastBucket??-1)||
    rememberedPartnerScore(state,first,y)-rememberedPartnerScore(state,first,x)||(x<y?-1:x>y?1:0));
  if(partners.length)return [first,partners[0]].sort();
 }
 return [];
}
export function advanceGenesis(previous,{people={},weather={},needs={},stockpile=null,recovery=null}={},now=Date.now()){
 const target=Math.floor(now/STEP_MS);
 const state=structuredClone(previous||initialGenesis(target));
 const events=[];
 const deficits=supplyDeficits(stockpile);
 const names=Object.keys(people).filter(n=>n.length>0&&n.length<=100).sort();
 // Existing canonical NPCs remain the authority on identity and occupation.
 for(const name of names){
  const source=people[name];if(!source||typeof source!=='object')continue;
  if(!Object.hasOwn(state.residents,name)){
   Object.defineProperty(state.residents,name,{enumerable:true,configurable:true,writable:true,value:{id:name,name,role:source.role||'Resident',traits:Array.isArray(source.traits)?source.traits.slice(0,8):[],ambition:ambitions[source.role]||'Build a meaningful life in the settlement',focus:traitsByRole[source.role]||'community',progress:0,mood:65,memories:[],decision:'Observing the settlement',joinedBucket:target}});
  }
  const p=state.residents[name];p.role=source.role||p.role;
 }
 const start=number(state.lastBucket,target-1);
 if(start<target)seedBonds(state);
 // If a long outage occurs, process bounded batches without skipping elapsed time.
 for(let b=start+1;b<=Math.min(target,start+MAX_STEPS);b++){
  const active=names.filter(n=>Object.hasOwn(state.residents,n)&&state.residents[n].joinedBucket<=b);
  const event=(type,participants,text,details={})=>{const e={id:[b,type,...participants].join('|'),bucket:b,type,participants,text,...details};recordBond(state,e);events.push(e);for(const n of participants)remember(state.residents[n],e);};
  const supporters=b===target?supportPair(state,active,people,weather,needs,recovery,now,b):[];
  for(const name of active){
   const p=state.residents[name],n=people[name].needs||{};
   const pressure=['shortage','strained'].includes(needs.status);
   const choices=[['rest',number(n.rest)*90],['seek safety',Math.max(number(n.safety)*100,weather.condition==='storm'?100:0)],['seek food',number(n.food)*85+(pressure?25:0)],['socialize',number(n.social)*65+(p.focus==='community'?24:8)],['pursue ambition',45+(p.focus==='community'?0:12)]];
   // Coordinate only at a verified current location; no backdated councils.
   const request=b===target&&pressure&&deficits&&people[name].current?.location==='storehouse'?requestFor(p,deficits):null;
   if(b===target){
    p.supplyRequest=null;
    if(request&&weather.condition!=='storm'&&number(n.safety)<=.62&&number(n.rest)<=.78)choices.push(['coordinate supplies',125]);
   }
   choices.sort((a,c)=>(c[1]+hash(name+b+c[0])*12)-(a[1]+hash(name+b+a[0])*12));
   p.decision=supporters.includes(name)?'share encouragement':choices[0][0];p.lastDecisionBucket=b;
   if(p.decision==='coordinate supplies')p.supplyRequest=request;
   p.mood=limit(p.mood+(pressure?-2:1)+(p.decision==='rest'?1:0),0,100);

  }
  // Lessons use the social slot and never compete with urgent needs or a real errand.
  // Catch-up cannot invent teaching encounters from present-day locations.
  const lesson=b===target&&!supporters.length&&weather.condition!=='storm'?planLesson(state,active,people,recovery,now,b):null;
  if(lesson){
   const details=applyLesson(state,lesson,b);
   event('knowledge_lesson',[lesson.teacher,lesson.learner],lesson.teacher+' shared their experience of '+lesson.subject+' with '+lesson.learner+' at '+lesson.location+'.',details);
  }
  for(const name of active){
   const p=state.residents[name];
   if(p.decision==='pursue ambition'||(p.decision==='socialize'&&p.focus==='community')){
    const old=p.progress;p.progress=limit(old+1+Math.floor(hash(name+b)*3),0,100);
    for(const milestone of [25,50,75,100])if(old<milestone&&p.progress>=milestone)event('ambition',[name],name+' reached '+milestone+'% of their personal ambition: '+p.ambition+'.');
   }
  }
  // The council records an agreement, not completed errands or goods produced.
  if(b===target){
   const coordinators=active.filter(n=>state.residents[n].decision==='coordinate supplies');
   const requests=coordinators.map(n=>({resident:n,...state.residents[n].supplyRequest}));
   const signature=JSON.stringify(requests.map(({resident,resource})=>[resident,resource]));
   const prior=state.supplyCouncil;
   if(requests.length){
    state.supplyCouncil={location:'storehouse',signature,requests,lastBucket:b};
    if(prior?.signature!==signature){
     event('supply_council',coordinators,coordinators.join(', ')+' coordinated requests for '+[...new Set(requests.map(r=>r.resource))].join(', ')+' at the storehouse.');
    }
   }else state.supplyCouncil=null;
  }
  // A completed support encounter takes the single social slot this step.
  // Pressure still affects everyone; only the two actual participants recover.
  if(supporters.length===2){
   const gains={};
   for(const name of supporters){
    const p=state.residents[name],before=p.mood;
    p.mood=limit(before+8,0,100);gains[name]=p.mood-before;
    p.support={count:(p.support?.count||0)+1,lastBucket:b,partner:supporters.find(n=>n!==name),location:'storehouse',gain:gains[name]};
   }
   const key=JSON.stringify(supporters),old=state.relationships[key]||{people:supporters,affinity:40,encounters:0};
   // A remembered real shared act can help repair tension during an actual
   // current support encounter, not as a separate or backdated action.
   const memory=old.bond?.latest;
   const repair=old.affinity<25&&bondCount(old.bond)>0&&memory?.bucket<b&&typeof memory.id==='string';
   const affinity=limit(old.affinity+4+(repair?2:0),0,100);
   const lastRepair=repair?{bucket:b,memoryId:memory.id,before:old.affinity,after:affinity,reconciled:affinity>=25}:null;
   state.relationships[key]={...old,people:supporters,affinity,encounters:old.encounters+1,lastBucket:b,...(lastRepair?{lastRepair}:{})};
   const repairText=lastRepair?(lastRepair.reconciled?' Remembered shared experience helped them move beyond tension.':' Remembered shared experience helped them begin repairing their strained bond.'):'';
   event('mutual_support',supporters,supporters.join(' and ')+' shared encouragement at the storehouse during the shortage.'+repairText,{location:'storehouse',moraleGains:gains,affinityGain:affinity-old.affinity,...(lastRepair?{relationshipRepair:lastRepair}:{})});
  }
  // One mutually recorded social encounter per step; no imaginary player actions.
  const social=active.filter(n=>['socialize','coordinate supplies'].includes(state.residents[n].decision));
  if(!supporters.length&&!lesson&&social.length&&active.length>1){
   const a=social[Math.floor(hash('a'+b)*social.length)],others=active.filter(n=>n!==a&&(state.residents[a].decision==='coordinate supplies'?state.residents[n].decision==='coordinate supplies':!['seek safety','rest','seek food','coordinate supplies'].includes(state.residents[n].decision)));
   if(others.length){
    const other=others[Math.floor(hash('b'+b)*others.length)],pair=[a,other].sort(),key=JSON.stringify(pair);
    const old=state.relationships[key]||{people:pair,affinity:40,encounters:0};
    const change=pressureDelta(needs,hash(key+b));
    const affinity=limit(old.affinity+change,0,100);
    state.relationships[key]={...old,people:pair,affinity,encounters:old.encounters+1,lastBucket:b};
    if(old.encounters===0)event('meeting',pair,pair.join(' and ')+' spent time getting to know one another.');
    else if(old.affinity<65&&affinity>=65)event('friendship',pair,pair.join(' and ')+' became close friends.');
    else if(old.affinity>=25&&affinity<25)event('tension',pair,pair.join(' and ')+' experienced a disagreement.');
   }
  }
  state.lastBucket=b;
 }
 state.recentEvents=[...state.recentEvents,...events].slice(-100);
 return {state,events};
}
function pressureDelta(needs,r){return needs.status==='shortage'?(r<.6?-5:2):(r<.15?-2:3+Math.floor(r*4))}
export function publicGenesis(state){
 if(!state)return null;
 return {version:state.version,lastBucket:state.lastBucket,residents:Object.values(state.residents).map(p=>({...p,knowledge:knowledgeSummary(p),aspiration:practicalAspiration(p)})),relationships:relationshipView(state),recentEvents:state.recentEvents,supplyCouncil:state.supplyCouncil||null};
}

// Optional conversation recalls only the server-recorded support event.
export function supportMemoryLine(state,name){
 const p=state?.residents?.[name];
 if(!p?.support||!Array.isArray(p.memories))return '';
 const m=[...p.memories].reverse().find(m=>typeof m.id==='string'&&m.id.split('|')[1]==='mutual_support'&&m.bucket===p.support.lastBucket);
 return typeof m?.text==='string'?m.text:'';
}
