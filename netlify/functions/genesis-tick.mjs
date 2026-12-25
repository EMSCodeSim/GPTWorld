import {neon} from '@neondatabase/serverless';
import {advanceGenesis,initialGenesis,STEP_MS} from '../lib/genesis-core.mjs';
import {planGenesisWork} from '../lib/genesis-work.mjs';
export default async function(){
 const url=globalThis.Netlify?.env?.get?.('DATABASE_URL')||process.env.DATABASE_URL;
 if(!url)throw new Error('Genesis database unavailable');
 const sql=neon(url),now=Date.now();
 const rows=await sql`SELECT key,value FROM world_state WHERE key IN ('npc_life','living_weather','settlement_needs','settlement_stockpile','resource_nodes','weather_sim','disaster_sim')`;
 const w=Object.fromEntries(rows.map(r=>[r.key,r.value]));
 if(!Object.keys(w.npc_life?.people||{}).length){console.log('Genesis waiting for canonical NPC state');return;}
 const seed=initialGenesis(Math.floor(now/STEP_MS));
 await sql`INSERT INTO world_state(key,value,updated_at) VALUES ('genesis_individuals',${JSON.stringify(seed)}::jsonb,now()) ON CONFLICT(key) DO NOTHING`;
 const [row]=await sql`SELECT value FROM world_state WHERE key='genesis_individuals'`;
 const prior=row.value;
 const advanced=advanceGenesis(prior,{people:w.npc_life.people,weather:w.living_weather,needs:w.settlement_needs,stockpile:w.settlement_stockpile,recovery:{weather:w.weather_sim,disaster:w.disaster_sim}},now);
 const {state,events}=advanced;
 if(JSON.stringify(prior)===JSON.stringify(state))return;
 const work=planGenesisWork(prior,advanced,{people:w.npc_life.people,weather:w.weather_sim,disaster:w.disaster_sim,stockpile:w.settlement_stockpile,nodes:w.resource_nodes},now);
 const support=events.some(e=>['mutual_support','knowledge_lesson'].includes(e.type));
 if(work||support){
  // Lock in key order, then compare every source to the exact planning snapshot.
  // A concurrent gather, deposit, weather change or tick invalidates the whole
  // proposal. The next hourly invocation retries without double-crediting.
  const expected={...w,genesis_individuals:prior};
  const updates=work?{genesis_individuals:work.state,resource_nodes:work.nodes,settlement_stockpile:work.stockpile}:{genesis_individuals:state};
  const committedEvents=work?work.events:events;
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
