const el=id=>document.getElementById(id);
function add(parent,tag,text,cls){const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;parent.append(n);return n}
function draw(world){
 for(const id of ['residents','relationships','events','council'])el(id).replaceChildren();
 if(!world){el('status').textContent='Genesis is awaiting its first scheduled simulation tick.';return}
 el('status').textContent=world.residents.length+' inhabitants · Last completed simulation step: '+new Date(world.lastBucket*21600000).toLocaleString();
 for(const p of world.residents){
  const card=add(el('residents'),'article','','card');
  add(card,'h3',p.name);add(card,'p',p.role+' · '+p.traits.join(', '),'muted');
  add(card,'p','Current decision: '+p.decision);
  if(p.work?.lastDelivery){
   const d=p.work.lastDelivery;
   add(card,'p','Completed errands: '+p.work.deliveries+' · '+Object.entries(p.work.skills).map(([r,n])=>r+' practice '+n).join(' · '));
   add(card,'p','Last delivery: '+d.amount+' '+d.resource+' from '+d.nodeId+' (remaining at harvest: '+d.remaining+').','muted');
  }else add(card,'p','No completed supply errands recorded.','muted');
  const knowledge=add(card,'details','');add(knowledge,'summary','Knowledge & learning ('+(p.knowledge?.length||0)+' subjects)');
  if(!p.knowledge?.length)add(knowledge,'p','No verified practice or lessons yet.','muted');
  for(const k of p.knowledge||[]){
   add(knowledge,'p',k.subject+' — '+k.practice+' completed practice errands · '+k.lessons+' lessons');
   if(k.teacher)add(knowledge,'p','Latest teacher: '+k.teacher,'muted');
  }
  if(p.learning?.lastLesson){
   const l=p.learning.lastLesson;
   add(knowledge,'p','Last lesson: '+l.teacher+' → '+l.learner+' · '+l.subject,'muted');
  }
  if(p.endurance?.lastMeal){
   const m=p.endurance.lastMeal;add(card,'p','Endurance · '+p.endurance.count+' recorded meals');
   add(card,'p',m.text+' '+m.herbsUsed+' herbs used; hunger '+Math.round(m.hungerBefore*100)+'% → '+Math.round(m.hungerAfter*100)+'% at the time.','muted');
  }else add(card,'p','No completed resident meals recorded.','muted');
  if(p.support)add(card,'p','Mutual support: '+p.support.count+' completed encounters · Last with '+p.support.partner+' at '+p.support.location+' (+'+p.support.gain+' morale before subsequent needs changes).','muted');
  else add(card,'p','No mutual support encounters recorded.','muted');
  if(p.supplyRequest)add(card,'p','Storehouse request: '+p.supplyRequest.amount+' '+p.supplyRequest.resource);add(card,'p','Ambition: '+p.ambition);
  const bar=document.createElement('progress');bar.max=100;bar.value=p.progress;bar.setAttribute('aria-label','Ambition progress');card.append(bar);
  add(card,'p',p.progress+'% progress · Morale '+p.mood+'%','muted');
  if(p.aspiration){
   const a=p.aspiration;add(card,'h4','Practical aspiration');add(card,'p',a.title);
   add(card,'p',a.completed+' verified '+a.unit+(a.target?' · Next goal: '+a.target:' · All current milestones reached'),'muted');
   if(a.target){const gauge=document.createElement('progress');gauge.max=a.target;gauge.value=a.completed;gauge.setAttribute('aria-label','Practical aspiration progress');card.append(gauge);}
  }
  const details=add(card,'details','');add(details,'summary','Personal memories ('+p.memories.length+')');
  if(!p.memories.length)add(details,'p','No significant memories recorded yet.');
  for(const m of [...p.memories].reverse())add(details,'p',m.text);
 }
 const council=world.supplyCouncil;
 if(council?.requests?.length){
  add(el('council'),'p','Requests reflect the last simulation step. Shared resource targets overlap; they are not additive. Actual supplies may have changed.');
  for(const request of council.requests)add(el('council'),'p',request.resident+': '+request.amount+' '+request.resource);
  const link=add(el('council'),'a','Enter the world to gather and deposit supplies at the storehouse');link.href='./index.html';
 }else add(el('council'),'p','No active supply council.');
 for(const r of world.relationships){
  const item=add(el('relationships'),'li',r.people.join(' & ')+' — '+(r.affinity>=65?'Close friends':r.affinity<25?'Tension':'Acquaintances')+' · Affinity '+r.affinity+'% · '+r.encounters+' encounters');
  const b=r.bond;
  if(b&&(b.support+b.lesson+b.meal)>0){
   const history=add(item,'details','');add(history,'summary','Shared experiences ('+(b.support+b.lesson+b.meal)+')');
   add(history,'p',b.support+' support · '+b.lesson+' lessons · '+b.meal+' shared meals','muted');
   if(b.latest)add(history,'p','Latest: '+b.latest.text);
   if(r.affinity<25)add(history,'p','Strained bond: a future eligible support encounter can draw on remembered shared experiences.','muted');
   if(r.lastRepair)add(history,'p','Last repair: '+r.lastRepair.before+'% → '+r.lastRepair.after+'% affinity. '+(r.lastRepair.reconciled?'Moved beyond tension at that encounter.':'Tension remained at that encounter.'));

  }
 }
 if(!world.relationships.length)add(el('relationships'),'li','No recorded social encounters yet.');
 for(const e of [...world.recentEvents].reverse())add(el('events'),'li',e.text);
 if(!world.recentEvents.length)add(el('events'),'li','No significant events yet.');
}
async function load(){el('refresh').disabled=true;try{const res=await fetch('/.netlify/functions/genesis-observer',{cache:'no-store'});if(!res.ok)throw Error();const data=await res.json();if(!data.ok)throw Error();draw(data.world)}catch{el('status').textContent='The observer service is unavailable. Existing world data has not been changed.'}finally{el('refresh').disabled=false}}
el('refresh').addEventListener('click',load);load();
