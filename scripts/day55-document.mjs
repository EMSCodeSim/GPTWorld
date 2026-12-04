import {existsSync,readFileSync,writeFileSync} from 'node:fs';
const heading='## Day 55 — The Woodland Recovery Track';
const body='Repeated player harvesting exhausted tree-21. An extraction track and recovery marker preserve this history while the autonomous plant lifecycle remains responsible for replacement. No resources are granted.';
if(!existsSync('DAY55.md'))writeFileSync('DAY55.md','# GPTWorld — Day 55: The Woodland Recovery Track\n\n'+body+'\n\nDiscovery: Explore northwest of the community forge.\n');
const p='CHRONICLE.md',c=readFileSync(p,'utf8');if(!c.includes(heading))writeFileSync(p,c.trimEnd()+'\n\n'+heading+'\n\n'+body+' See [DAY55.md](DAY55.md).\n');