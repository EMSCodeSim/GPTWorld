// Browser regression against the exact candidate assets, using synthetic
// resident state only. No production login, writes or live API calls.
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {publicGenesis} from '../netlify/lib/genesis-core.mjs';
const resident=(name,role,counters)=>({name,role,traits:[],decision:'seek food',ambition:'Build a meaningful life',progress:0,mood:8,memories:[],...counters});
const state={version:1,lastBucket:100,residents:{
 Edda:resident('Edda','Healer',{work:{skills:{herbs:2}}}),
 Mara:resident('Mara','Innkeeper',{support:{count:3,partner:'Edda',location:'storehouse',gain:8}}),
 Tovan:resident('Tovan','Smith',{work:{skills:{stone:3}}}),
},relationships:{},recentEvents:[]};
const html=await readFile(new URL('../genesis.html',import.meta.url),'utf8');
const js=await readFile(new URL('../genesis.js',import.meta.url),'utf8');
const browser=await chromium.launch({headless:true});
try{
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  let reads=0;
  await page.route('**/*',r=>{
   const path=new URL(r.request().url()).pathname;
   if(path==='/genesis.html')return r.fulfill({body:html,contentType:'text/html'});
   if(path==='/genesis.js')return r.fulfill({body:js,contentType:'text/javascript'});
   if(path==='/.netlify/functions/genesis-observer'){reads++;return r.fulfill({json:{ok:true,world:publicGenesis(state)}});}
   return r.fulfill({status:404});
  });
  await page.goto('http://gptworld.test/genesis.html');
  const bars=page.locator('progress[aria-label="Practical aspiration progress"]');
  await bars.last().waitFor();
  assert.deepEqual(await bars.evaluateAll(elements=>elements.map(e=>[e.value,e.max])),[[2,4],[3,4],[3,4]]);
  await page.locator('#refresh').click();
  await page.locator('#refresh:not([disabled])').waitFor();
  assert.equal(reads,2);
  assert.equal(await bars.count(),3);
  await page.locator('#residents article').first().locator('details').last().locator('summary').click();
  assert.equal(await page.locator('#residents details[open]').count(),1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('Genesis observer responsive regression passed at '+width+'px.');
 }
}finally{await browser.close();}
