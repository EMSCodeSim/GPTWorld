const hourMs=3600000;
export function npcState(hour,existing={},recent=[],weather={},needs={},extraResidents=[],now=Date.now()){
  const period=hour<6?'night':hour<10?'morning':hour<17?'day':hour<21?'evening':'night';
  const profiles={
    'Mara the Keeper':{role:'Innkeeper',home:'Wayfarer Inn',traits:['social','observant'],plans:{morning:['Wayfarer Inn',2,-4,'preparing the common room'],day:['Wayfarer Inn',2,-4,'serving travelers and collecting rumors'],evening:['storehouse',4,7,'checking settlement supplies'],night:['Wayfarer Inn',2,-4,'resting at the inn']}},
    'Tovan the Smith':{role:'Smith',home:'smithy',traits:['practical','steady'],plans:{morning:['smithy',9,2,'lighting the forge'],day:['smithy',9,2,'working metal and repairing tools'],evening:['council hall',-6,5,'discussing materials and repairs'],night:['smithy',9,2,'banking the forge']}},
    'Edda the Healer':{role:'Healer',home:'healer’s cottage',traits:['careful','curious'],plans:{morning:['healer’s cottage',-4,-4,'sorting herbs and remedies'],day:['herb plots',-10,13,'gathering and studying plants'],evening:['healer’s cottage',-4,-4,'tending patients and recording remedies'],night:['healer’s cottage',-4,-4,'resting at the cottage']}}
  };
  for(const resident of extraResidents||[]){
    if(!resident?.npcKey||profiles[resident.npcKey])continue;
    const day=resident.routine?.day||[resident.role||'town',0,0,'working in town'];
    const night=resident.routine?.night||['Wayfarer Inn',2,-4,'resting'];
    profiles[resident.npcKey]={
      role:resident.role||'Resident',
      home:day[0],
      traits:['newcomer','helpful'],
      plans:{morning:day,day,evening:day,night},
      arrivalValue:resident.value||''
    };
  }
  const memoriesByNpc={...(existing.memories||{})},people={...(existing.people||{})};
  for(const [name,profile] of Object.entries(profiles)){
    const old=Array.isArray(memoriesByNpc[name])?memoriesByNpc[name]:[],seen=new Set(old.map(m=>m.event_id));
    const person=people[name]||{name,role:profile.role,home:profile.home,traits:profile.traits,relationships:{},needs:{food:.18,rest:.12,safety:.08,social:.18},knownTravelers:{}};
    person.role=profile.role;person.home=profile.home;person.traits=profile.traits;
    for(const ev of recent){if(seen.has(ev.id))continue;const type=String(ev.event_type||''),p=ev.payload||{};const relevant=name.startsWith('Mara')||(name.startsWith('Tovan')&&['bridge_contribution','western_crossing_completed','stockpile_deposit','world_aging_milestone','forest_response_chosen','town_project_contribution','town_project_completed','living_world_event'].includes(type))||(name.startsWith('Edda')&&['resource_gathered','gather','stockpile_deposit','ecosystem_year_advanced','weather_changed','world_aging_milestone','forest_pressure_changed','forest_response_chosen','living_world_event','town_project_completed'].includes(type))||['town_project_completed','living_world_event'].includes(type);if(!relevant)continue;
      let text=type.replaceAll('_',' ');if(type==='stockpile_deposit')text=`${ev.display_name||'A traveler'} deposited ${p.amount||1} ${p.resource||'supplies'} into the storehouse.`;else if(type==='western_crossing_completed')text='The Western Crossing was completed by the settlement.';else if(type==='bridge_contribution')text=`${ev.display_name||'A traveler'} helped build the Western Crossing.`;else if(type==='resource_gathered'||type==='gather')text=`${ev.display_name||'A traveler'} gathered ${p.resource||'resources'} nearby.`;else if(type==='forest_pressure_changed')text=`The forest is now ${p.stage||'under pressure'} after repeated harvesting; animals have begun shifting toward refuge.`;else if(type==='forest_response_chosen')text=`${ev.display_name||'A traveler'} supported ${String(p.label||p.choice||'a response').toLowerCase()} for the pressured forest.`;else if(type==='ecosystem_year_advanced')text=`The valley ecosystem advanced to Eco Year ${p.simulatedYear||'?'}.`;else if(type==='weather_changed')text=`The weather changed to ${p.condition||'new conditions'}.`;else if(type==='world_aging_milestone')text=`The settlement shows new signs of age: ${p.note||'time has left a mark'}.`;else if(type==='town_project_completed')text=`Travelers completed the ${p.projectKey||'community'} project.`;else if(type==='town_project_contribution')text=`${ev.display_name||'A traveler'} contributed ${p.amount||1} ${p.resource||'materials'} to ${p.projectKey||'a town project'}.`;else if(type==='living_world_event')text=p.summary||p.name||'A living event changed the valley.';
      old.push({event_id:ev.id,type,text,traveler:ev.display_name||null,at:ev.created_at});seen.add(ev.id);if(ev.display_name){const k=ev.display_name,rel=person.knownTravelers[k]||{familiarity:0,helpfulActs:0};rel.familiarity=Math.min(100,rel.familiarity+8);if(['stockpile_deposit','bridge_contribution','resource_gathered','gather','town_project_contribution'].includes(type))rel.helpfulActs+=1;person.knownTravelers[k]=rel;}}
    memoriesByNpc[name]=old.slice(-12);
    const n=person.needs||{},needBucket=Math.floor(now/hourMs),lastNeedBucket=person.lastNeedBucket??Math.floor(Date.parse(person.updatedAt)/hourMs);if(!Number.isFinite(lastNeedBucket)||needBucket>lastNeedBucket){person.lastNeedBucket=needBucket;n.food=Math.min(1,Number(n.food||0)+.025);n.rest=period==='night'?Math.max(.04,Number(n.rest||0)-.12):Math.min(1,Number(n.rest||0)+.018);n.social=Math.min(1,Number(n.social||0)+(period==='night'?.005:.012));n.safety=Math.max(.04,Number(n.safety||0)-.01);
    const badWeather=['storm'].includes(String(weather.condition||''));if(badWeather)n.safety=Math.min(1,n.safety+.42);if(String(needs.status||'')==='shortage'||String(needs.status||'')==='strained')n.food=Math.min(1,n.food+.16);}person.needs=n;
    const base=profile.plans[period];let row=base,reason='routine';if(n.safety>.62){row=[profile.home,base[1],base[2],`sheltering from ${weather.condition||'dangerous conditions'}`];reason='safety';}else if(n.rest>.78){row=[profile.home,base[1],base[2],'resting after a long day'];reason='rest';}else if(n.food>.78){row=['storehouse',4,7,'looking for food and checking supplies'];reason='food';}
    person.current={period,location:row[0],x:row[1],z:row[2],activity:row[3],reason};person.updatedAt=new Date(now).toISOString();people[name]=person;
  }
  const routines={};for(const [name,p] of Object.entries(people)){const c=p.current;routines[name]={period:c.period,location:c.location,x:c.x,z:c.z,activity:c.activity,reason:c.reason,role:p.role,needs:p.needs,memoryCount:(memoriesByNpc[name]||[]).length};}
  return {version:2,period,updatedAt:new Date(now).toISOString(),routines,memories:memoriesByNpc,people};
}
