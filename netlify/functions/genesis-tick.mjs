import {neon} from '@neondatabase/serverless';
import {advanceGenesis,initialGenesis,STEP_MS} from '../lib/genesis-core.mjs';
export default async function(){
 const url=globalThis.Netlify?.env?.get?.('DATABASE_URL')||process.env.DATABASE_URL;
 if(!url)throw new Error('Genesis database unavailable');
 const sql=neon(url),now=Date.now();
 const rows=await sql`SELECT key,value FROM world_state WHERE key IN ('npc_life','living_weather','settlement_needs','settlement_stockpile')`;
 const w=Object.fromEntries(rows.map(r=>[r.key,r.value]));
 if(!Object.keys(w.npc_life?.people||{}).length){console.log('Genesis waiting for canonical NPC state');return;}
 const seed=initialGenesis(Math.floor(now/STEP_MS));
 await sql`INSERT INTO world_state(key,value,updated_at) VALUES ('genesis_individuals',${JSON.stringify(seed)}::jsonb,now()) ON CONFLICT(key) DO NOTHING`;
 const [row]=await sql`SELECT value FROM world_state WHERE key='genesis_individuals'`;
 const prior=row.value;
 const {state,events}=advanceGenesis(prior,{people:w.npc_life.people,weather:w.living_weather,needs:w.settlement_needs,stockpile:w.settlement_stockpile},now);
 if(JSON.stringify(prior)===JSON.stringify(state))return;
 // Compare-and-swap the entire snapshot. Event and state commit together.
 const result=await sql`WITH changed AS (UPDATE world_state SET value=${JSON.stringify(state)}::jsonb,updated_at=now() WHERE key='genesis_individuals' AND value=${JSON.stringify(prior)}::jsonb RETURNING key), logged AS (INSERT INTO world_events(player_id,event_type,payload) SELECT NULL,'genesis_individual_event',e FROM changed CROSS JOIN jsonb_array_elements(${JSON.stringify(events)}::jsonb) AS items(e) RETURNING 1) SELECT (SELECT count(*) FROM changed) AS updated,(SELECT count(*) FROM logged) AS events`;
 console.log('Genesis tick',result[0]);
}
export const config={schedule:'@hourly'};
