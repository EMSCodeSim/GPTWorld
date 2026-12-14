// Genesis: pure, deterministic social simulation. No player inventory mutations.
export const STEP_MS=6*60*60*1000;
export const MAX_STEPS=28;
const limit=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const number=(n,f=0)=>Number.isFinite(Number(n))?Number(n):f;
function hash(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return (h>>>0)/4294967296}
const ambitions={Innkeeper:'Build a welcoming community',Smith:'Master the craft of metalworking',Healer:'Deepen knowledge of healing plants'};
const traitsByRole={Innkeeper:'community',Smith:'craft',Healer:'knowledge'};
export function initialGenesis(bucket){return {version:1,lastBucket:bucket-1,residents:{},relationships:{},recentEvents:[]}}
function remember(p,event){p.memories=[...p.memories,{id:event.id,bucket:event.bucket,text:event.text}].slice(-40)}
export function advanceGenesis(previous,{people={},weather={},needs={}}={},now=Date.now()){
 const target=Math.floor(now/STEP_MS);
 const state=structuredClone(previous||initialGenesis(target));
 const events=[];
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
 // If a long outage occurs, process bounded batches without skipping elapsed time.
 for(let b=start+1;b<=Math.min(target,start+MAX_STEPS);b++){
  const active=names.filter(n=>Object.hasOwn(state.residents,n)&&state.residents[n].joinedBucket<=b);
  const event=(type,participants,text)=>{const e={id:[b,type,...participants].join('|'),bucket:b,type,participants,text};events.push(e);for(const n of participants)remember(state.residents[n],e);};
  for(const name of active){
   const p=state.residents[name],n=people[name].needs||{};
   const pressure=['shortage','strained'].includes(needs.status);
   const choices=[['rest',number(n.rest)*90],['seek safety',Math.max(number(n.safety)*100,weather.condition==='storm'?100:0)],['seek food',number(n.food)*85+(pressure?25:0)],['socialize',number(n.social)*65+(p.focus==='community'?24:8)],['pursue ambition',45+(p.focus==='community'?0:12)]];
   choices.sort((a,c)=>(c[1]+hash(name+b+c[0])*12)-(a[1]+hash(name+b+a[0])*12));
   p.decision=choices[0][0];p.lastDecisionBucket=b;
   p.mood=limit(p.mood+(pressure?-2:1)+(p.decision==='rest'?1:0),0,100);
   if(p.decision==='pursue ambition'||(p.decision==='socialize'&&p.focus==='community')){
    const old=p.progress;p.progress=limit(old+1+Math.floor(hash(name+b)*3),0,100);
    for(const milestone of [25,50,75,100])if(old<milestone&&p.progress>=milestone)event('ambition',[name],name+' reached '+milestone+'% of their personal ambition: '+p.ambition+'.');
   }
  }
  // One mutually recorded social encounter per step; no imaginary player actions.
  const social=active.filter(n=>state.residents[n].decision==='socialize');
  if(social.length&&active.length>1){
   const a=social[Math.floor(hash('a'+b)*social.length)],others=active.filter(n=>n!==a&&!['seek safety','rest','seek food'].includes(state.residents[n].decision));
   if(others.length){
    const other=others[Math.floor(hash('b'+b)*others.length)],pair=[a,other].sort(),key=JSON.stringify(pair);
    const old=state.relationships[key]||{people:pair,affinity:40,encounters:0};
    const change=pressureDelta(needs,hash(key+b));
    const affinity=limit(old.affinity+change,0,100);
    state.relationships[key]={people:pair,affinity,encounters:old.encounters+1,lastBucket:b};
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
 return {version:state.version,lastBucket:state.lastBucket,residents:Object.values(state.residents),relationships:Object.values(state.relationships),recentEvents:state.recentEvents};
}
