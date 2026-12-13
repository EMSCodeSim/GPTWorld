import {neon} from '@neondatabase/serverless';
import {publicGenesis} from '../lib/genesis-core.mjs';
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
export default async function(req){
 if(req.method!=='GET')return json({ok:false,error:'method_not_allowed'},405);
 const url=globalThis.Netlify?.env?.get?.('DATABASE_URL')||process.env.DATABASE_URL;
 if(!url)return json({ok:false,error:'unavailable'},503);
 try{const sql=neon(url);const [row]=await sql`SELECT value FROM world_state WHERE key='genesis_individuals'`;
 return json({ok:true,world:publicGenesis(row?.value)});
 }catch{return json({ok:false,error:'unavailable'},503)}
}
