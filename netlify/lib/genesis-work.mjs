import {harvestPlant} from '../../lib/plant-lifecycle.mjs';
import {STEP_MS,supplyDeficits} from './genesis-core.mjs';

// Short, role-specific errands from the storehouse. Timber is intentionally
// excluded: forestry has its own pressure, votes and harvest accounting.
const roleResource={Healer:'herbs',Smith:'stone'};
const MAX_DISTANCE=8;
const fresh=(value,now)=>{
 const at=Date.parse(value?.lastTickAt);
 return Number.isFinite(at)&&at<=now&&now-at<=3*3600000;
};
function safeWeather(weather,disaster,now){
 return fresh(weather,now)&&fresh(disaster,now)&&
  ['clear','rain','snow','cloudy'].includes(weather.precipitation)&&
  Number.isFinite(weather.wind)&&weather.wind<.8&&
  Array.isArray(disaster.active)&&disaster.active.length===0;
}
function candidate(node,resource,person){
 if(node?.resource!==resource||node.regrowAt||node.replacementAt||
  !Number.isInteger(node.remaining)||node.remaining<2||
  !Number.isFinite(node.x)||!Number.isFinite(node.z)||
  !Number.isFinite(person.current.x)||!Number.isFinite(person.current.z))return false;
 if(Math.hypot(node.x-person.current.x,node.z-person.current.z)>MAX_DISTANCE)return false;
 if(resource==='herbs'){
  const p=node.plant;
  if(!p||p.stage!=='mature'||p.health<60||!Number.isFinite(p.health)||
   !Number.isFinite(p.resources)||Math.floor(p.resources)!==node.remaining||
   p.resources<2||!Number.isFinite(p.maxResources)||p.maxResources<p.resources)return false;
 }
 return true;
}

// Pure plan. Caller must atomically compare all input rows and commit ALL
// resulting resource, stockpile, resident and event changes or none of them.
export function planGenesisWork(previous,advanced,context,now){
 const {people,weather,disaster,stockpile,nodes}=context;
 const bucket=Math.floor(now/STEP_MS);
 if(previous.lastBucket>=bucket||advanced.state.lastBucket!==bucket||
  !safeWeather(weather,disaster,now)||!supplyDeficits(stockpile)||
  !nodes||typeof nodes!=='object'||Array.isArray(nodes))return null;
 const state=structuredClone(advanced.state),nextStock=structuredClone(stockpile),
  nextNodes=structuredClone(nodes),events=[...advanced.events],deliveries=[];
 for(const name of Object.keys(state.residents).sort()){
  const p=state.residents[name],person=people?.[name],resource=roleResource[p.role];
  if(!resource||p.decision!=='coordinate supplies'||p.lastDecisionBucket!==bucket||
   p.supplyRequest?.resource!==resource||person?.current?.location!=='storehouse'||
   !(supplyDeficits(nextStock)[resource]>=1))continue;
  // Never forage stressed herbs during severe drought.
  if(resource==='herbs'&&(!Number.isFinite(weather.drought)||weather.drought>=.8))continue;
  const choices=Object.entries(nextNodes).filter(([,n])=>candidate(n,resource,person))
   .sort(([a,x],[b,y])=>Math.hypot(x.x-person.current.x,x.z-person.current.z)-
    Math.hypot(y.x-person.current.x,y.z-person.current.z)||(a<b?-1:a>b?1:0));
  if(!choices.length)continue;
  const [nodeId,node]=choices[0];
  let next={...node,remaining:node.remaining-1};
  if(resource==='herbs'){
   const harvested=harvestPlant(node.plant,{amount:1,year:node.plant.lastAdvancedYear??0});
   if(!harvested.ok||harvested.plant.resources<1||harvested.plant.stage==='dead')continue;
   const plant=harvested.plant;
   plant.harvestHistory[plant.harvestHistory.length-1].npcId=name;
   next={...next,plant,remaining:Math.floor(plant.resources),lastGrowthAt:new Date(now).toISOString()};
  }
  nextNodes[nodeId]=next;nextStock[resource]+=1;
  const delivery={bucket,resource,amount:1,nodeId,x:node.x,z:node.z,remaining:next.remaining};
  p.work={deliveries:(p.work?.deliveries||0)+1,skills:{...p.work?.skills,[resource]:(p.work?.skills?.[resource]||0)+1},lastDelivery:delivery};
  p.decision='delivered supplies';
  const e={id:[bucket,'supply_delivery',name].join('|'),bucket,type:'supply_delivery',participants:[name],
   text:name+' gathered 1 '+resource+' and delivered it to the storehouse.',...delivery};
  p.memories=[...p.memories,{id:e.id,bucket,text:e.text}].slice(-40);
  events.push(e);deliveries.push(e);
 }
 if(!deliveries.length)return null;
 const deficits=supplyDeficits(nextStock);
 for(const p of Object.values(state.residents)){
  if(p.supplyRequest)p.supplyRequest=deficits[p.supplyRequest.resource]>0?{...p.supplyRequest,amount:deficits[p.supplyRequest.resource]}:null;
 }
 if(state.supplyCouncil){
  const requests=state.supplyCouncil.requests.map(r=>({...r,amount:deficits[r.resource]})).filter(r=>r.amount>0);
  state.supplyCouncil=requests.length?{...state.supplyCouncil,requests,signature:JSON.stringify(requests.map(({resident,resource})=>[resident,resource]))}:null;
 }
 state.recentEvents=[...state.recentEvents,...deliveries].slice(-100);
 return {state,events,nodes:nextNodes,stockpile:nextStock,deliveries};
}
