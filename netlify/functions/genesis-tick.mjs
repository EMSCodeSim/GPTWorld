import {appendAspirationMilestones} from '../lib/genesis-aspirations.mjs';
import {neon} from '@neondatabase/serverless';
import {advanceGenesis,initialGenesis,STEP_MS} from '../lib/genesis-core.mjs';
import {npcState} from '../lib/npc-routines.mjs';
import {planEndurance} from '../lib/genesis-endurance.mjs';
import {planGenesisWork} from '../lib/genesis-work.mjs';
export default async function(){
 const url=globalThis.Netlify?.env?.get?.('DATABASE_URL')||process.env.DATABASE_URL;
 if(!url)throw new Error('Genesis database unavailable');
 const sql=neon(url),now=Date.now();
 const rows=await sql`SELECT key,value FROM world_state WHERE key IN ('npc_life','living_weather','settlement_needs','settlement_stockpile','resource_nodes','weather_sim','disaster_sim','town_arrivals')`;
 const w=Object.fromEntries(rows.map(r=>[r.key,r.value]));
 if(!Object.keys(w.npc_life?.people||{}).length){console.log('Genesis waiting for canonical NPC state');return;}
 // Canonical routines previously refreshed only when a traveler opened the
 // living-world screen. Refresh observed residents from the same deterministic
 // routine engine at each actual hour, never invent historical catch-up meals.
 const weatherAt=Date.parse(w.weather_sim?.lastTickAt);
 const actualWeather=Number.isFinite(weatherAt)&&weatherAt<=now&&now-weatherAt<=3*3600000&&typeof w.weather_sim?.precipitation==='string'?{condition:w.weather_sim.precipitation}:null;
 const currentHour=Math.floor(now/3600000);
 if(actualWeather&&Math.floor(Date.parse(w.npc_life.updatedAt)/3600000)!==currentHour){
  const nextNpc=npcState(new Date(now).getUTCHours(),structuredClone(w.npc_life),[],actualWeather,w.settlement_needs||{},w.town_arrivals?.residents||[],now);
  const refreshed=await sql`UPDATE world_state SET value=${JSON.stringify(nextNpc)}::jsonb,updated_at=now() WHERE key='npc_life' AND value=${JSON.stringify(w.npc_life)}::jsonb RETURNING value`;
  if(!refreshed.length)return;
  w.npc_life=refreshed[0].value;
 }
 const seed=initialGenesis(Math.floor(now/STEP_MS));
 await sql`INSERT INTO world_state(key,value,updated_at) VALUES ('genesis_individuals',${JSON.stringify(seed)}::jsonb,now()) ON CONFLICT(key) DO NOTHING`;
 const [row]=await sql`SELECT value FROM world_state WHERE key='genesis_individuals'`;
 const prior=row.value;
 const advanced=advanceGenesis(prior,{people:w.npc_life.people,weather:actualWeather||w.living_weather,needs:w.settlement_needs,stockpile:w.settlement_stockpile,recovery:{weather:w.weather_sim,disaster:w.disaster_sim}},now);
 const {state,events}=advanced;
 if(JSON.stringify(prior)===JSON.stringify(state))return;
 const meal=planEndurance(prior,advanced,{npcLife:w.npc_life,stockpile:w.settlement_stockpile,weather:w.weather_sim,disaster:w.disaster_sim,livingWeather:actualWeather||w.living_weather},now);
 const work=meal?null:planGenesisWork(prior,advanced,{people:w.npc_life.people,weather:w.weather_sim,disaster:w.disaster_sim,stockpile:w.settlement_stockpile,nodes:w.resource_nodes},now);
 const support=events.some(e=>['mutual_support','knowledge_lesson'].includes(e.type));
 if(work||support||meal){
  // Lock in key order, then compare every source to the exact planning snapshot.
  // A concurrent gather, deposit, weather change or tick invalidates the whole
  // proposal. The next hourly invocation retries without double-crediting.
  const expected={...w,genesis_individuals:prior};
  const updates=meal?{genesis_individuals:meal.state,npc_life:meal.npcLife,settlement_stockpile:meal.stockpile}:work?{genesis_individuals:work.state,resource_nodes:work.nodes,settlement_stockpile:work.stockpile}:{genesis_individuals:state};
  const committedState=meal?meal.state:work?work.state:state;
  const committedEvents=appendAspirationMilestones(prior,committedState,meal?meal.events:work?work.events:events,Math.floor(now/STEP_MS));
  const result=await sql`
   WITH locked AS MATERIALIZED (
    SELECT key,value FROM world_state WHERE key IN (SELECT jsonb_object_keys(${JSON.stringify(expected)}::jsonb)) ORDER BY key FOR UPDATE
   ), gate AS (
    SELECT 1 FROM locked HAVING count(*)=${Object.keys(expected).length}::int AND bool_and(value=(${JSON.stringify(expected)}::jsonb)->key)
   ), changed AS (
    UPDATE world_state ws SET value=patch.value,updated_at=now()
    FROM gate CROSS JOIN jsonb_each(${JSON.stringify(updates)}::jsonb) AS patch(key,value)
    WHERE ws.key=patch.key RETURNING ws.key
   ), logged AS (
    INSERT INTO world_events(player_id,event_type,payload)
    SELECT NULL,'genesis_individual_event',e
    FROM jsonb_array_elements(${JSON.stringify(committedEvents)}::jsonb) AS items(e)
    WHERE (SELECT count(*) FROM changed)=${Object.keys(updates).length}::int RETURNING id
   ) SELECT (SELECT count(*) FROM changed) AS updated,(SELECT count(*) FROM logged) AS events`;
  console.log('Genesis committed action tick',result[0]);return;
 }
 // Compare-and-swap the entire snapshot. Event and state commit together.
 const result=await sql`WITH changed AS (UPDATE world_state SET value=${JSON.stringify(state)}::jsonb,updated_at=now() WHERE key='genesis_individuals' AND value=${JSON.stringify(prior)}::jsonb RETURNING key), logged AS (INSERT INTO world_events(player_id,event_type,payload) SELECT NULL,'genesis_individual_event',e FROM changed CROSS JOIN jsonb_array_elements(${JSON.stringify(events)}::jsonb) AS items(e) RETURNING 1) SELECT (SELECT count(*) FROM changed) AS updated,(SELECT count(*) FROM logged) AS events`;
 console.log('Genesis tick',result[0]);
}
export const config={schedule:'@hourly'};
