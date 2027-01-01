// Only completed, server-recorded shared acts contribute to a relationship's
// memory. Historic evidence is indexed, never replayed as a new encounter.
const kinds={mutual_support:'support',knowledge_lesson:'lesson',endurance_meal:'meal'};
const gains={support:0,lesson:3,meal:6}; // Support already changes affinity.
const names=(e)=>Array.isArray(e?.participants)&&e.participants.length===2&&e.participants.every(n=>typeof n==='string'&&n.length>0)&&e.participants[0]!==e.participants[1]?[...e.participants].sort():null;
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
export const bondCount=b=>count(b?.support)+count(b?.lesson)+count(b?.meal);
export function pairBond(state,a,b){return state.relationships[JSON.stringify([a,b].sort())]?.bond;}
function record(state,e,live){
 const kind=Object.hasOwn(kinds,e?.type)?kinds[e.type]:null,pair=names(e);
 if(!kind||!pair||!Number.isSafeInteger(e.bucket)||typeof e.id!=='string'||typeof e.text!=='string'||
  !pair.every(n=>Object.hasOwn(state.residents,n)&&state.residents[n].joinedBucket<=e.bucket))return;
 if(kind==='meal'&&(!pair.includes(e.cook)||!pair.includes(e.eater)||e.cook===e.eater))return;
 if(kind==='lesson'&&(!pair.includes(e.teacher)||!pair.includes(e.learner)||e.teacher===e.learner))return;
 const key=JSON.stringify(pair),old=state.relationships[key];
 const relation=old||{people:pair,affinity:40,encounters:0};
 const bond=relation.bond||{support:0,lesson:0,meal:0,lastByKind:{}};
 // The scheduler executes at most one encounter of each kind per pair / step.
 // A per-kind high water mark persists even after old events leave recentEvents.
 if(e.bucket<=(bond.lastByKind?.[kind]??-Infinity))return;
 const last={id:e.id,bucket:e.bucket,type:e.type,text:e.text};
 const next={...bond,[kind]:count(bond[kind])+1,lastByKind:{...bond.lastByKind,[kind]:e.bucket}};
 if(!bond.latest||e.bucket>=bond.latest.bucket)next.latest=last;
 const delta=live?gains[kind]:0;
 let affinity=relation.affinity,encounters=relation.encounters;
 if(live&&kind!=='support'){affinity=Math.min(100,affinity+delta);encounters=count(encounters)+1;}
 // Seed historic evidence without altering affinity or encounter tallies.
 state.relationships[key]={...relation,bond:next,affinity,encounters,...(live?{lastBucket:e.bucket}:{})};
 if(live&&kind!=='support')e.bondAffinityGain=affinity-relation.affinity;
}
// Only seed once from the retained, persisted event window. Future events are
// indexed when the corresponding action commits; no synthetic history events.
export function seedBonds(state){
 if(state.bondVersion===2)return;
 const events=[...(state.recentEvents||[])].sort((a,b)=>a.bucket-b.bucket);
 if(state.bondVersion===1){
  // Older routine encounters could overwrite a bond. Recover only evidence
  // still present in the persisted event window. Max, never sum, because
  // retained evidence may overlap an existing count.
  const evidence={residents:state.residents,relationships:{}};
  for(const e of events)record(evidence,e,false);
  for(const [key,known] of Object.entries(evidence.relationships)){
   const old=state.relationships[key];
   if(!old||!known.bond)continue;
   if(!old.bond){state.relationships[key]={...old,bond:known.bond};continue;}
   const bond={...old.bond,lastByKind:{...old.bond.lastByKind}};
   for(const kind of Object.values(kinds)){
    bond[kind]=Math.max(count(bond[kind]),count(known.bond[kind]));
    const bucket=known.bond.lastByKind[kind];
    if(Number.isSafeInteger(bucket)&&bucket>(bond.lastByKind[kind]??-Infinity))bond.lastByKind[kind]=bucket;
   }
   if(!bond.latest||known.bond.latest.bucket>bond.latest.bucket)bond.latest=known.bond.latest;
   state.relationships[key]={...old,bond};
  }
 }else for(const e of events)record(state,e,false);
 state.bondVersion=2;
}
export function recordBond(state,event){record(state,event,true);}
export function relationshipView(state){
 const copy={...state,relationships:structuredClone(state.relationships)};
 seedBonds(copy);
 return Object.values(copy.relationships);
}
// A deterministic preference among otherwise equally urgent candidates. The
// existing morale/cooldown ordering is still authoritative; memory cannot
// force someone to help, travel through a hazard, or neglect urgent needs.
export function rememberedPartnerScore(state,a,b){
 return Math.min(5,bondCount(pairBond(state,a,b)));
}
export function bondMemoryLine(state,name){
 if(!state?.residents||!Object.hasOwn(state.residents,name))return '';
 const r=relationshipView(state).filter(r=>r.people.includes(name)&&bondCount(r.bond)>0)
  .sort((a,b)=>bondCount(b.bond)-bondCount(a.bond)||b.bond.latest.bucket-a.bond.latest.bucket||a.people.join('|').localeCompare(b.people.join('|')))[0];
 if(!r)return '';
 const other=r.people.find(n=>n!==name),n=bondCount(r.bond);
 return 'I remember '+n+' recorded shared '+(n===1?'experience':'experiences')+' with '+other+'.'+(r.affinity<25?' We disagree, but our shared history is not forgotten.':'');
}
