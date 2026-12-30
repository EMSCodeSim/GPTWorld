import {practicalAspiration} from './genesis-aspirations.mjs';
// Learning is separate from hands-on practice: only completed supply deliveries
// count as practice. A lesson never awards goods, practice, or a new recipe.
const subjects={herbs:'sustainable herb gathering',stone:'careful stone gathering'};
const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const fresh=(at,now)=>{const t=Date.parse(at);return Number.isFinite(t)&&t<=now&&now-t<=3*3600000};
export function knowledgeSummary(resident){
 return Object.entries(subjects).map(([resource,subject])=>({
  resource,subject,practice:count(resident?.work?.skills?.[resource]),
  lessons:count(resident?.learning?.subjects?.[resource]?.lessons),
  teacher:resident?.learning?.subjects?.[resource]?.teacher||null
 })).filter(k=>k.practice||k.lessons);
}
export function planLesson(state,active,people,recovery,now,b){
 const w=recovery?.weather,d=recovery?.disaster;
 if(!fresh(w?.lastTickAt,now)||!fresh(d?.lastTickAt,now)||!['clear','rain','snow','cloudy'].includes(w.precipitation)||!Number.isFinite(w.wind)||w.wind>=.8||!Array.isArray(d.active)||d.active.length)return null;
 const eligible=active.filter(name=>{
  const p=state.residents[name],source=people[name],n=source?.needs,c=source?.current;
  return ['socialize','pursue ambition'].includes(p.decision)&&
   b-(p.learning?.lastBucket??-Infinity)>=2&&fresh(source?.updatedAt,now)&&
   n&&Number.isFinite(n.food)&&n.food<=.65&&Number.isFinite(n.rest)&&n.rest<=.6&&Number.isFinite(n.safety)&&n.safety<=.4&&
   typeof c?.location==='string'&&c.location.length>0&&Number.isFinite(c.x)&&Number.isFinite(c.z);
 }).sort();
 const candidates=[];
 for(const teacher of eligible)for(const learner of eligible){
  if(teacher===learner)continue;
  const t=people[teacher].current,l=people[learner].current;
  if(t.location!==l.location||Math.hypot(t.x-l.x,t.z-l.z)>2)continue;
  const relation=state.relationships[JSON.stringify([teacher,learner].sort())];
  if(relation&&relation.affinity<25)continue;
  for(const [resource,subject] of Object.entries(subjects)){
   const experience=count(state.residents[teacher].work?.skills?.[resource]);
   const p=state.residents[learner],prior=count(p.learning?.subjects?.[resource]?.lessons);
   if(experience<2||prior>=3||count(p.work?.skills?.[resource])+prior>=experience)continue;
   candidates.push({teacher,learner,resource,subject,location:t.location,experience,lesson:prior+1});
  }
 }
 // Prefer a lesson that fits the learner’s practical aspiration, only after
 // all existing need, trust, ability, location and cooldown gates pass.
 const fit=c=>practicalAspiration(state.residents[c.learner])?.id===c.resource?1:0;
 return candidates.sort((a,b)=>fit(b)-fit(a))[0]||null;
}
// The caller uses the same atomic source-snapshot comparison as support/errands.
export function applyLesson(state,lesson,b){
 const {teacher,learner,resource,subject,location,experience}=lesson;
 const t=state.residents[teacher],p=state.residents[learner];
 t.decision='share knowledge';p.decision='learn from a resident';
 t.learning={...t.learning,taught:count(t.learning?.taught)+1,lastBucket:b,lastLesson:{...lesson,bucket:b}};
 p.learning={...p.learning,lastBucket:b,subjects:{...p.learning?.subjects,[resource]:{lessons:lesson.lesson,teacher,lastBucket:b}},lastLesson:{...lesson,bucket:b}};
 return {teacher,learner,resource,subject,location,experience,lesson:lesson.lesson};
}
export function knowledgeMemoryLine(state,name){
 const p=state?.residents?.[name],summary=knowledgeSummary(p);
 if(!summary.length&&!p?.learning?.lastLesson)return '';
 const lines=summary.map(k=>[k.practice?('I have completed '+k.practice+' '+k.subject+' '+(k.practice===1?'errand':'errands')+'.'):null,k.lessons?('I have learned about '+k.subject+' in '+k.lessons+' recorded '+(k.lessons===1?'lesson':'lessons')+'; the latest teacher was '+k.teacher+'.'):null].filter(Boolean).join(' '));
 const last=p?.learning?.lastLesson;
 if(last?.teacher===name)lines.push('I last shared what I know about '+last.subject+' with '+last.learner+'.');
 return lines.join(' ');
}
