import {existsSync,readFileSync,writeFileSync} from 'node:fs';
const heading='## Day 54 — Timber for the Forge';
const body='A player contributed five wood to the community blacksmith. A timber stack and staging trestle preserve this contribution without granting resources or unlocking unfinished construction.';
if(!existsSync('DAY54.md'))writeFileSync('DAY54.md','# GPTWorld — Day 54: Timber for the Forge\n\n'+body+'\n\nDiscovery: Visit the blacksmith material yard.\n');
const p='CHRONICLE.md',c=readFileSync(p,'utf8');if(!c.includes(heading))writeFileSync(p,c.trimEnd()+'\n\n'+heading+'\n\n'+body+' See [DAY54.md](DAY54.md).\n');