import {existsSync,readFileSync,writeFileSync} from 'node:fs';
const heading='## Day 53 — The Recovered Quarry';
const body='Players previously exhausted rock-4; natural regeneration restored its supply while communal stone reserves remained empty. A weathered quarry floor and supply notice record this history without changing resources or inventories.';
if(!existsSync('DAY53.md'))writeFileSync('DAY53.md','# GPTWorld — Day 53: The Recovered Quarry\n\n'+body+'\n\nDiscovery: Look east of rock-4.\n');
const p='CHRONICLE.md',c=readFileSync(p,'utf8');if(!c.includes(heading))writeFileSync(p,c.trimEnd()+'\n\n'+heading+'\n\n'+body+' See [DAY53.md](DAY53.md).\n');