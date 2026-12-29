import {recordBond,rememberedPartnerScore} from './genesis-bonds.mjs';
import {craftingRecipe} from './crafting-core.mjs';
const fresh=(at,now)=>{const t=Date.parse(at);return Number.isFinite(t)&&t<=now&&now-t<=3*3600000};
const step=6*3600000;
const safe=n=>n&&Number.isFinite(n.food)&&n.food>=0&&n.food<=1&&Number.isFinite(n.rest)&&n.rest<=.6&&Number.isFinite(n.safety)&&n.safety<=.4;
// Use the existing beginner trail-rations recipe and consume the completed meal
// immediately. No player item, skill award, new food reserve or synthetic harvest.
export function planEndurance(previous,advanced,{npcLife,stockpile,weather,disaster,livingWeather},now){
 const bucket=Math.floor(now/step),recipe=craftingRecipe('trail-rations'),cost=recipe?.inputs?.herbs;
 if(previous.lastBucket>=bucket||advanced.state.lastBucket!==bucket||
  recipe?.minSkill!==0||!Number.isSafeInteger(cost)||cost<=0||recipe.inputs.wood!==0||recipe.inputs.stone!==0||
  !Number.isSafeInteger(stockpile?.herbs)||stockpile.herbs<cost+3||
  livingWeather?.condition==='storm'||!fresh(weather?.lastTickAt,now)||!fresh(disaster?.lastTickAt,now)||
  !['clear','rain','snow','cloudy'].includes(weather.precipitation)||!Number.isFinite(weather.wind)||weather.wind>=.8||
  !Array.isArray(disaster.active)||disaster.active.length)return null;
 const {state,events}=advanced,people=npcLife?.people||{};
 const eligible=Object.keys(people).filter(name=>{
  const p=state.residents[name],s=people[name],c=s.current;
  return p&&p.lastDecisionBucket===bucket&&['seek food','socialize','pursue ambition'].includes(p.decision)&&
   fresh(s.updatedAt,now)&&safe(s.needs)&&c?.location==='storehouse'&&Number.isFinite(c.x)&&Number.isFinite(c.z)&&
   bucket-(p.endurance?.lastBucket??-Infinity)>=2;
 }).sort();
 const meals=[];
 for(const cook of eligible){
  const p=state.residents[cook];
  const practice=p.work?.skills?.herbs;
  // Innkeeping is an established role; the alternative requires real prior
  // herb work and a matching supply-delivery memory, not invented expertise.
  const experienced=Number.isSafeInteger(practice)&&practice>=2&&p.memories.some(m=>m.id?.split('|')[1]==='supply_delivery');
  if(p.role!=='Innkeeper'&&!experienced)continue;
  for(const eater of eligible){
   if(people[eater].needs.food<.78)continue;
   const c=people[cook].current,e=people[eater].current;
   if(Math.hypot(c.x-e.x,c.z-e.z)>2)continue;
   const relation=state.relationships[JSON.stringify([cook,eater].sort())];
   if(cook!==eater&&(!(relation?.affinity>=65)||!(relation.encounters>0)))continue;
   meals.push({cook,eater,food:people[eater].needs.food,basis:p.role==='Innkeeper'?'innkeeping':'recorded herb work'});
  }
 }
 meals.sort((a,b)=>b.food-a.food||rememberedPartnerScore(state,b.cook,b.eater)-rememberedPartnerScore(state,a.cook,a.eater)||(a.cook===a.eater?0:1)-(b.cook===b.eater?0:1)||(a.cook<b.cook?-1:a.cook>b.cook?1:0)||(a.eater<b.eater?-1:a.eater>b.eater?1:0));
 if(!meals.length)return null;
 const {cook,eater,food,basis}=meals[0],next=structuredClone(state),life=structuredClone(npcLife);
 const after=Math.max(0,Math.round((food-.55)*100)/100);
 // Synchronize canonical needs and their public routine projection; leave
 // location, last observation timestamp, travelers and all other needs intact.
 life.people[eater].needs.food=after;
 if(life.routines?.[eater]?.needs)life.routines[eater].needs.food=after;
 const participants=[...new Set([cook,eater])];
 const text=cook===eater?cook+' prepared and ate trail rations at the storehouse.':cook+' prepared trail rations for '+eater+' at the storehouse.';
 const event={id:[bucket,'endurance_meal',...participants].join('|'),bucket,type:'endurance_meal',participants,text,cook,eater,basis,item:recipe.key,herbsUsed:cost,hungerBefore:food,hungerAfter:after,location:'storehouse'};
 for(const name of participants){
  const p=next.residents[name];
  p.decision=name===eater?'eat prepared rations':'prepare rations for a trusted resident';
  p.endurance={count:(p.endurance?.count||0)+1,lastBucket:bucket,lastMeal:event};
  p.memories=[...p.memories,{id:event.id,bucket,text}].slice(-40);
 }
 recordBond(next,event);
 next.recentEvents=[...next.recentEvents,event].slice(-100);
 return {state:next,events:[...events,event],npcLife:life,stockpile:{...stockpile,herbs:stockpile.herbs-cost}};
}
export function enduranceMemoryLine(state,name){
 const m=state?.residents?.[name]?.endurance?.lastMeal;
 return m?.type==='endurance_meal'&&typeof m.text==='string'?m.text:'';
}
