// Practical aspirations are backed by the durable, completed-action counters.
// The original long-term ambition and its progress remain unchanged.
const targets=[4,8,16];
const roles={
 Innkeeper:{id:'community',title:'Become someone the community can lean on',unit:'support encounters',count:p=>p.support?.count},
 Smith:{id:'stone',title:'Build practical experience as a stone gatherer',unit:'stone deliveries',count:p=>p.work?.skills?.stone},
 Healer:{id:'herbs',title:'Become a reliable gatherer of healing plants',unit:'herb deliveries',count:p=>p.work?.skills?.herbs},
};
export function practicalAspiration(p){
 const role=Object.hasOwn(roles,p?.role)?roles[p.role]:null;
 if(!role)return null;
 const raw=role.count(p),completed=Number.isSafeInteger(raw)&&raw>=0?raw:0;
 return {id:role.id,title:role.title,unit:role.unit,completed,target:targets.find(n=>n>completed)??null};
}
// Only an actual newly committed action crossing a milestone can create history.
// Existing counters initialize the view without manufacturing historical events.
export function appendAspirationMilestones(prior,state,events,bucket){
 const milestones=[];
 const actual=[...events];
 for(const [name,p] of Object.entries(state.residents)){
  const before=practicalAspiration(prior.residents?.[name]),after=practicalAspiration(p);
  if(!before||!after||before.id!==after.id||after.completed!==before.completed+1)continue;
  const source=actual.find(e=>e.bucket===bucket&&e.participants?.includes(name)&&
   (after.id==='community'?e.type==='mutual_support':e.type==='supply_delivery'&&e.resource===after.id));
  if(!source||!targets.includes(after.completed))continue;
  const event={id:[bucket,'aspiration_milestone',name,after.id,after.completed].join('|'),bucket,type:'aspiration_milestone',participants:[name],aspiration:after.id,completed:after.completed,sourceEventId:source.id,
   text:name+' reached a practical milestone: '+after.completed+' completed '+after.unit+'.'};
  if(state.recentEvents.some(e=>e.id===event.id))continue;
  p.memories=[...p.memories,{id:event.id,bucket,text:event.text}].slice(-40);milestones.push(event);
 }
 state.recentEvents=[...state.recentEvents,...milestones].slice(-100);
 return [...events,...milestones];
}
export function aspirationLine(state,name){
 const a=practicalAspiration(state?.residents?.[name]);
 if(!a)return '';
 return 'My aim is to '+a.title[0].toLowerCase()+a.title.slice(1)+'. I have '+a.completed+' recorded '+a.unit+'.'+(a.target?' My next milestone is '+a.target+'.':'');
}
