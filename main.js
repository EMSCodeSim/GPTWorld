import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.180.0/+esm';
import {configureRetroRenderer,resizeRetroViewport,createHybridPresenter,enableCharacterLighting,markCharacterObject,RETRO_SKY,RETRO_FOG_NEAR,RETRO_FOG_FAR} from './lib/retro-visuals.mjs';
import {createPixelGroundMaterial,createPixelTrailMaterial,createPixelRoofMaterial,createPixelWaterMaterial,createPixelShoreMaterial,createPixelWallMaterial,createPixelBankMaterial,createPixelPatchMaterial} from './lib/pixel-terrain.mjs';
import {createPixelHumanoid,animatePixelHumanoid,createPixelCreature,animatePixelCreature} from './lib/pixel-beings.mjs?v=pixar-cartoon-3';
import {applyAvatarEquipment} from './lib/avatar-equipment-3d.mjs?v=pixar-cartoon-3';
import {createPixelDoorMaterial,createPixelCloud,createPixelBarrel,createPixelLivingPlantPart,createPixelWindow} from './lib/pixel-props.mjs';
import {createPineArt,createHerbArt,createRockArt} from './vegetation-art.js';
import {resourceQuantityScale} from './lib/plant-lifecycle.mjs';
import {firewatchReport} from './lib/firewatch-core.mjs';
import {WORLD_GATEWAY,isInsideWorldGateway} from './world-gateway.mjs';
import {canEnterBuilding,interiorEntryUrl,INTERIOR_SPAWN_KEY,rememberOutdoorPosition,shouldAutoResumePublicWorld} from './lib/interior-core.mjs';
import {classifyPrecipitation} from './lib/weather-visuals.mjs';
import {MERCHANTS_CLIENT} from './lib/merchants-client.mjs';
import {WALK_LIMIT,walkInputFromScreen,blockedByWorld,moveWithSlide} from './lib/public-movement.mjs';
import {createShipmentAdventure} from './shipment-adventure.js';
import {createWorldEncounters} from './world-encounters.js';

const WORLD_API='/.netlify/functions/world-v2';
const RESOURCE_API='/.netlify/functions/resource-state';
const PRIVATE_WORLD_API='/.netlify/functions/private-world';
const DEVICE_API='/.netlify/functions/device-session';
const MERCHANT_API='/.netlify/functions/merchant';
const CLIENT_KEY='gptworld-client-id';
const STORAGE_KEY='gptworld-day1';
const BACKUP_KEY='gptworld-device-backup';
const REGISTRATION_KEY='gptworld-registration-key';
const SHARED_CLOCK_KEY='gptworld-shared-clock';
let sharedClockPrevious=null;
function publishSharedWorldClock(){
  try{
    const now=Date.now(),minutes=Number(elapsedWorldMinutes||0);
    let rate=Number(sharedClockPrevious?.rate||0);
    if(sharedClockPrevious&&now>sharedClockPrevious.at){
      const measured=(minutes-sharedClockPrevious.minutes)/((now-sharedClockPrevious.at)/1000);
      if(Number.isFinite(measured)&&measured>0&&measured<120)rate=measured;
    }
    const sample={minutes,at:now,rate:Number.isFinite(rate)&&rate>0?rate:1};
    localStorage.setItem(SHARED_CLOCK_KEY,JSON.stringify(sample));
    sharedClockPrevious=sample;
  }catch{}
}
setInterval(publishSharedWorldClock,750);

const worldEl=document.getElementById('world'),welcomeEl=document.getElementById('welcome'),playerNameEl=document.getElementById('playerName'),enterWorldBtn=document.getElementById('enterWorld'),promptEl=document.getElementById('prompt'),toastEl=document.getElementById('toast'),clockEl=document.getElementById('clock'),onlineEl=document.getElementById('online'),actionButton=document.getElementById('actionButton'),chronicleEntries=document.getElementById('chronicleEntries'),toggleChronicle=document.getElementById('toggleChronicle');
const deviceStatusEl=document.getElementById('deviceStatus'),recoveryNotice=document.getElementById('recoveryNotice'),recoveryCodeEl=document.getElementById('recoveryCode'),copyRecoveryCode=document.getElementById('copyRecoveryCode'),recoverTraveler=document.getElementById('recoverTraveler'),recoveryForm=document.getElementById('recoveryForm'),recoveryCodeInput=document.getElementById('recoveryCodeInput'),submitRecovery=document.getElementById('submitRecovery');
const resourceEls={wood:document.getElementById('woodCount'),stone:document.getElementById('stoneCount'),herbs:document.getElementById('herbCount'),coins:document.getElementById('coinCount')};
const merchantPanel=document.getElementById('merchantPanel'),merchantTitle=document.getElementById('merchantTitle'),merchantIntro=document.getElementById('merchantIntro'),merchantBudget=document.getElementById('merchantBudget'),merchantPlayerCoins=document.getElementById('merchantPlayerCoins'),merchantItems=document.getElementById('merchantItems'),merchantQtyCustom=document.getElementById('merchantQtyCustom'),merchantSellOne=document.getElementById('merchantSellOne'),merchantSellSelected=document.getElementById('merchantSellSelected'),merchantSellAll=document.getElementById('merchantSellAll'),merchantConfirm=document.getElementById('merchantConfirm'),merchantConfirmText=document.getElementById('merchantConfirmText'),merchantConfirmYes=document.getElementById('merchantConfirmYes'),merchantConfirmNo=document.getElementById('merchantConfirmNo'),merchantReceipt=document.getElementById('merchantReceipt'),closeMerchant=document.getElementById('closeMerchant');
const state=loadState();let playerName=state.playerName||'Traveler';playerNameEl.value=playerName;state.inventory??={wood:0,stone:0,herbs:0,coins:0};state.inventory.coins=Number(state.inventory.coins||0);
let deviceSession=null,deviceSessionReady=false,deviceRecoveryRequired=false,deviceSessionPromise=null,memoryRegistrationKey='';

const scene=new THREE.Scene();scene.background=new THREE.Color(RETRO_SKY);scene.fog=new THREE.Fog(RETRO_SKY,RETRO_FOG_NEAR,RETRO_FOG_FAR);
const camera=new THREE.OrthographicCamera(-14,14,14,-14,.1,200);camera.position.set(14,16.5,14);
const renderer=configureRetroRenderer(THREE,new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'}));worldEl.appendChild(renderer.domElement);
const hybridPresenter=createHybridPresenter(THREE,renderer);
const skyLight=enableCharacterLighting(new THREE.HemisphereLight(0xb5d6e8,0x3a442c,1.85));scene.add(skyLight);
const sun=enableCharacterLighting(new THREE.DirectionalLight(0xfff0cf,2.35));sun.position.set(15,24,10);sun.castShadow=true;sun.shadow.mapSize.set(512,512);sun.shadow.camera.left=-35;sun.shadow.camera.right=35;sun.shadow.camera.top=35;sun.shadow.camera.bottom=-35;scene.add(sun);
// Extended scenic terrain prevents floating paths/trees at the playable map edge.
// Movement remains bounded by isBlocked; this is visual terrain only.
const ground=new THREE.Mesh(new THREE.BoxGeometry(110,1,110),createPixelGroundMaterial(THREE,0x667d4e));ground.position.y=-.5;ground.receiveShadow=true;scene.add(ground);
// Lightweight ground variation: visual-only patches keep the existing flat collision/world layout intact.
const terrainDetail=new THREE.Group();scene.add(terrainDetail);
const patchMat=createPixelPatchMaterial(THREE,0x718658);
const dryMat=createPixelPatchMaterial(THREE,0x7b8054);
const bankMat=createPixelBankMaterial(THREE,0x667552);
const shoreMat=createPixelShoreMaterial(THREE,0x7a6d52);
const patchData=[[-15,-17,5.5,3.2,.12],[-8,15,4.8,2.7,-.3],[14,15,5.8,3.4,.24],[20,-15,4.5,2.6,-.18],[-33,13,4.2,2.4,.4],[8,26,5.2,2.8,-.5]];
for(let i=0;i<patchData.length;i++){const [x,z,rx,rz,r]=patchData[i],m=new THREE.Mesh(new THREE.CircleGeometry(1,12),i%3===0?dryMat:patchMat);m.scale.set(rx,rz,1);m.rotation.x=-Math.PI/2;m.rotation.z=r;m.position.set(x,.012,z);m.receiveShadow=true;terrainDetail.add(m)}
for(const x of[-29.6,-18.4]){const bank=new THREE.Mesh(new THREE.BoxGeometry(1.3,.035,110),bankMat);bank.position.set(x,.018,0);bank.receiveShadow=true;terrainDetail.add(bank)}
for(const x of[-28.8,-19.2]){const shore=new THREE.Mesh(new THREE.BoxGeometry(1.05,.04,110),shoreMat);shore.position.set(x,.03,0);shore.receiveShadow=true;terrainDetail.add(shore)}
const river=new THREE.Mesh(new THREE.BoxGeometry(10,.18,110),createPixelWaterMaterial(THREE,0x4d8090));river.position.set(-24,.08,0);scene.add(river);
const roads=new THREE.Group();scene.add(roads);
// Weather visuals are client-side only; the Weather Sim remains authoritative.
let currentWeather={precipitation:'clear',wind:.2,temperatureC:12,drought:.18,snowDepthCm:0,snowCover:0};
const rainCount=420,rainGeo=new THREE.BufferGeometry(),rainPos=new Float32Array(rainCount*3);
for(let i=0;i<rainCount;i++){rainPos[i*3]=(Math.random()-.5)*48;rainPos[i*3+1]=2+Math.random()*18;rainPos[i*3+2]=(Math.random()-.5)*48}rainGeo.setAttribute('position',new THREE.BufferAttribute(rainPos,3));
const rain=new THREE.Points(rainGeo,new THREE.PointsMaterial({color:0xbfd7e5,size:.07,transparent:true,opacity:.7,depthWrite:false}));rain.visible=false;scene.add(rain);
const snowGround=new THREE.Mesh(new THREE.BoxGeometry(69.7,.035,69.7),new THREE.MeshStandardMaterial({color:0xf1f4f3,roughness:1,transparent:true,opacity:0}));snowGround.position.y=.025;snowGround.receiveShadow=true;snowGround.visible=false;scene.add(snowGround);
const weatherClouds=new THREE.Group();for(let i=0;i<7;i++)weatherClouds.add(createPixelCloud(THREE,i));weatherClouds.visible=false;scene.add(weatherClouds);
function applyWeatherVisuals(w={}){currentWeather={...currentWeather,...w};const snowCover=Math.max(0,Math.min(1,Number(currentWeather.snowCover)||0));snowGround.visible=snowCover>.02;snowGround.material.opacity=Math.min(.92,snowCover*.92);const weatherClass=classifyPrecipitation(currentWeather.precipitation);rain.visible=weatherClass.wet;weatherClouds.visible=weatherClass.cloudy;scene.fog.near=weatherClass.foggy?22:RETRO_FOG_NEAR;scene.fog.far=weatherClass.foggy?62:RETRO_FOG_FAR;scene.background.set(weatherClass.foggy?0x6d8488:weatherClass.cloudy?0x738d90:RETRO_SKY);scene.fog.color.copy(scene.background);sun.intensity=weatherClass.wet?1.35:weatherClass.cloudy?1.7:2.35}
function updateWeatherVisuals(dt,t){const wind=Math.max(.05,Number(currentWeather.wind)||.2);weatherClouds.position.x=((t*.00025*wind+28)%56)-28;if(rain.visible){const a=rain.geometry.attributes.position.array;for(let i=0;i<rainCount;i++){a[i*3+1]-=dt*(12+wind*7);a[i*3]+=dt*wind*1.8;if(a[i*3+1]<.2){a[i*3+1]=18+Math.random()*4;a[i*3]=(Math.random()-.5)*48}}rain.geometry.attributes.position.needsUpdate=true}}
const interactables=[],blockers=[],npcs=[],resourceNodes=[],buildingDoors=[],townBuildings=new Map(),inspectedResources=new Map();
function identifyItem(item){if(!item)return 'Nothing nearby.';if(item.type==='memory')return item.firewatchReport?`Live firewatch: ${firewatchReport(latestFirewatchWorld)}`:(item.memoryText||`History: ${item.label||'world feature'}.`);if(item.type==='resource'){if(item.plantInfo){const p=item.plantInfo,plant=item.plant||{},stage=String(plant.stage||'mature'),health=Math.round(Number(plant.health??100)),available=Math.floor(Number(plant.resources??item.remaining??0)),reason=stage==='dead'?'Dead plants cannot regrow. A new plant may establish later.':available<=0?'Depleted; this living plant must recover before another harvest.':'Ready to harvest.';return `${item.label} · ${stage} · health ${health}% · ${available}/${item.max||plant.maxResources||'?'} available. ${reason}`;}const kind=item.resource==='wood'?'Plant':item.resource==='herbs'?'Plant':'Mineral';return `${kind}: ${item.label}${Number.isFinite(item.remaining)?` · ${item.remaining}/${item.max||'?'} available`:''}. Collectable ${item.resource}.`;}if(item.type==='merchant'||item.merchantKey){return `Merchant: ${item.label}${item.title?` · ${item.title}`:''}.`;}if(item.type==='npc'){const role=item.role?` · ${item.role}`:'';const reason=item.reason&&item.reason!=='routine'?` · ${item.reason}`:'';return `Person: ${item.label}${role}${item.activity?` · ${item.activity}`:''}${reason}.`;}if(item.object?.userData?.creature){const u=item.object.userData;return `Animal: ${item.label||u.species||u.kind||'wild animal'} · ${u.behavior||'roaming'}.`;}return `Object: ${item.label||'world feature'}.`;}

const renderedEntities=new Map(),remotePlayers=new Map();
let latestFirewatchWorld={};
let bridgeBuilt=false,bridgeGroup=null,worldGateway=null;

function colorValue(value,fallback){if(typeof value==='number')return value;if(typeof value==='string'){const s=value.trim();if(/^#?[0-9a-f]{6}$/i.test(s))return parseInt(s.replace('#',''),16);}return fallback}
function addBox(parent,color,size,pos,options={}){const material=options.pixelWall?createPixelWallMaterial(THREE,color):new THREE.MeshStandardMaterial({color,roughness:options.roughness??.9,flatShading:true});const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),material);mesh.position.set(...pos);mesh.castShadow=options.castShadow??true;mesh.receiveShadow=options.receiveShadow??true;parent.add(mesh);return mesh}
function addTrailRoad(width,length,x,y,z){const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,.03,length),createPixelTrailMaterial(THREE,0x8e806d,width,length));mesh.position.set(x,y,z);mesh.receiveShadow=true;roads.add(mesh);return mesh}
addTrailRoad(5,55,0,.03,2);addTrailRoad(36,5,7,.04,-5);
function ensureBridge(){if(bridgeGroup)return bridgeGroup;bridgeGroup=new THREE.Group();bridgeGroup.visible=false;for(let x=-28.8;x<=-19.2;x+=.8)addBox(bridgeGroup,0x765236,[.68,.28,3.4],[x,.34,0]);for(const z of [-1.65,1.65]){addBox(bridgeGroup,0x4d3524,[10.7,.16,.14],[-24,.78,z]);for(const x of [-28.8,-27,-25.2,-23.4,-21.6,-19.8])addBox(bridgeGroup,0x4d3524,[.14,.9,.14],[x,.48,z]);}scene.add(bridgeGroup);return bridgeGroup}
function setBridgeBuilt(value){bridgeBuilt=Boolean(value);ensureBridge().visible=bridgeBuilt;if(worldGateway)worldGateway.visible=bridgeBuilt}
function addBuilding(id,x,z,width,depth,wallColor,roofColor,label){const g=new THREE.Group();g.position.set(x,0,z);addBox(g,wallColor,[width,3.2,depth],[0,1.6,0],{pixelWall:true});const roof=new THREE.Mesh(new THREE.ConeGeometry(Math.max(width,depth)*.78,2.1,4),createPixelRoofMaterial(THREE,roofColor));roof.position.y=4.15;roof.rotation.y=Math.PI/4;roof.castShadow=true;g.add(roof);const door=new THREE.Mesh(new THREE.BoxGeometry(1.15,2.05,.18),createPixelDoorMaterial(THREE,0x4b3422));door.position.set(0,1.025,depth/2+.1);door.castShadow=false;door.userData.buildingId=id;door.userData.buildingLabel=label;g.add(door);buildingDoors.push(door);for(const x of[-width*.28,width*.28]){const win=createPixelWindow(THREE);win.position.set(x,1.85,depth/2+.11);g.add(win);}scene.add(g);const blocker={x,z,r:Math.max(width,depth)*.55};blockers.push(blocker);const interaction={type:'building',buildingId:id,label,level:1,object:g,radius:3.4};interactables.push(interaction);townBuildings.set(id,{id,label,group:g,width,depth,wallColor,roofColor,door,blocker,interaction,level:1,upgradeGroup:null});return g}
function addWorldGateway(x,z,rotationY=0){const g=new THREE.Group();g.position.set(x,0,z);g.rotation.y=rotationY;const left=addBox(g,0x5c4938,[.62,2.55,.72],[-1.45,1.275,0]),right=addBox(g,0x5c4938,[.62,2.55,.72],[1.45,1.275,0]);const arch=new THREE.Mesh(new THREE.TorusGeometry(1.45,.31,8,28,Math.PI),new THREE.MeshStandardMaterial({color:0x765f42,roughness:.88}));arch.position.y=2.55;arch.castShadow=true;g.add(arch);const keystone=addBox(g,0x9a7b50,[.48,.62,.82],[0,4,.0]);for(const mesh of[left,right,arch,keystone]){mesh.userData.worldGateway=true;buildingDoors.push(mesh);}const glow=new THREE.Mesh(new THREE.CircleGeometry(1.55,24),new THREE.MeshBasicMaterial({color:0xd2b36a,transparent:true,opacity:.3,depthWrite:false}));glow.rotation.x=-Math.PI/2;glow.position.y=.04;g.add(glow);const light=new THREE.PointLight(0xd2b36a,2.6,9);light.position.set(0,2.1,0);g.add(light);scene.add(g);interactables.push({type:'gateway',label:'Personal World archway',object:g,radius:3.8});return g}
function disposeGroup(group){if(!group)return;group.traverse(o=>{o.geometry?.dispose?.();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose?.());else o.material?.dispose?.()});group.removeFromParent()}
function applyTownBuildingLevel(id,value){const record=townBuildings.get(id);if(!record)return;const level=Math.max(1,Math.min(3,Number(value||1)));if(record.level===level&&record.upgradeGroup)return;disposeGroup(record.upgradeGroup);const g=new THREE.Group(),front=record.depth/2+.2;record.group.add(g);record.upgradeGroup=g;record.level=level;record.interaction.level=level;record.door.userData.buildingLevel=level;if(level>=2){addBox(g,record.roofColor,[2.4,.18,1.15],[0,2.45,front+.35]);for(const x of[-record.width*.3,record.width*.3]){const win=createPixelWindow(THREE,1.05,1.15);win.position.set(x,1.8,front+.09);g.add(win);}if(id==='smithy'){addBox(g,0x55483d,[.9,3.4,.9],[-record.width*.3,4.1,-record.depth*.22]);addBox(g,0x302a26,[1.1,.25,1.1],[-record.width*.3,5.75,-record.depth*.22]);}else if(id==='healer'){for(const x of[-1.8,-.9,0,.9,1.8]){const herb=createHerbArt(THREE,.55,x<0?0:1);herb.position.set(x,0,front+1.05);g.add(herb)}}else if(id==='storehouse'){for(const [x,z,s] of[[-1.8,front+.85,.75],[1.8,front+.75,.9],[2.5,front+.9,.6]])addBox(g,0x86603d,[s,s,s],[x,s/2,z]);}else if(id==='inn'){for(const x of[-1.65,1.65]){const barrel=createPixelBarrel(THREE,1.05);barrel.position.set(x,0,front+.82);g.add(barrel)}}else if(id==='council'){for(const x of[-1.8,1.8])addBox(g,0xc2ad83,[.32,2.65,.32],[x,1.33,front+.48]);}}
  if(level>=3){const side=record.width/2+1.15;addBox(g,record.wallColor,[2.3,2.65,record.depth*.72],[side,1.33,-.15],{pixelWall:true});const annexRoof=new THREE.Mesh(new THREE.ConeGeometry(Math.max(2.3,record.depth*.72)*.76,1.45,4),createPixelRoofMaterial(THREE,record.roofColor));annexRoof.position.set(side,3.35,-.15);annexRoof.rotation.y=Math.PI/4;annexRoof.castShadow=true;g.add(annexRoof);addBox(g,0x4e3b29,[.12,4.3,.12],[-record.width*.38,4.2,front]);addBox(g,id==='healer'?0x6f925b:id==='smithy'?0x9a5b43:0xb38a4a,[1.45,.75,.08],[-record.width*.38+.72,5.55,front]);}}
async function refreshTownBuildingLevels(){try{const response=await fetch('/.netlify/functions/town-upgrades',{cache:'no-store'}),data=await response.json();if(!data.ok)return;for(const [id,level] of Object.entries(data.levels||{}))applyTownBuildingLevel(id,level);}catch{}}
function registerResource(item){item.collectable=true;interactables.push(item);resourceNodes.push(item);return item}
function applyResourceRelocations(nodes={}){for(const item of resourceNodes){const n=nodes[item.nodeId];if(!n)continue;if(Number.isFinite(Number(n.x))&&Number.isFinite(Number(n.z))){item.object.position.x=Number(n.x);item.object.position.z=Number(n.z)}}}
function addTree(id,x,z,s=1){if(townVegetationBlocked(x,z,'tree'))return null;const art=createPineArt(THREE,s),g=art.group,trunk=art.trunk,c=art.crown;g.position.set(x,0,z);scene.add(g);registerResource({type:'resource',nodeId:id,resource:'wood',label:'pine tree',plantInfo:{type:'evergreen tree',habitat:'upland and well-drained ground',ecology:'Provides cover and renewable woody biomass; new trees can establish in suitable habitat after harvest.',use:'wood for construction, fuel, and future crafting'},object:g,treeParts:{trunk,crown:c,scale:s},radius:2.25,amount:1,depleted:false});return g}
function addRock(id,x,z,s=1){if(townVegetationBlocked(x,z,'rock'))return null;const g=createRockArt(THREE,s,String(id||'').length%2);g.position.set(x,0,z);g.rotation.y=Math.random()*Math.PI;scene.add(g);registerResource({type:'resource',nodeId:id,resource:'stone',label:'stone outcrop',object:g,radius:2,amount:1,depleted:false});return g}
function addHerbs(id,x,z){if(townVegetationBlocked(x,z,'herbs'))return null;const g=createHerbArt(THREE,1,String(id||'').length%2);g.position.set(x,0,z);g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});scene.add(g);registerResource({type:'resource',nodeId:id,resource:'herbs',label:'wild herbs',plantInfo:{type:'wild flowering herb patch',habitat:'open ground with adequate soil moisture',ecology:'A short-lived plant resource that can spread and recolonize suitable habitat.',use:'herbs for healing and future recipes'},object:g,radius:1.8,amount:1,depleted:false});return g}
function createHumanoid(options={}){return createPixelHumanoid(THREE,options)}
function animateHumanoid(g,moving,t,speed=1){animatePixelHumanoid(g,moving,t,speed)}
function addNPC(name,x,z,color,lines,opts={}){const g=createHumanoid({outfit:color,hair:0x3a2b23});g.position.set(x,0,z);scene.add(g);const merchantKey=opts.merchantKey||null;const npc={type:merchantKey?'merchant':'npc',label:name,title:opts.title||'',merchantKey,questHook:opts.questHook||null,object:g,radius:2.6,lines,lineIndex:0,anchor:new THREE.Vector3(x,0,z),target:new THREE.Vector3(x,0,z),phase:Math.random()*Math.PI*2,activity:'',location:'',moving:false};interactables.push(npc);npcs.push(npc);return npc}

function renderBuildingEntity(e){
  const g=new THREE.Group();
  const w=Math.max(1,Number(e.width||4)),d=Math.max(1,Number(e.depth||4));
  const stage=String(e.constructionStage||(e.completed||Number(e.constructionPercent||100)>=100?'complete':'foundation'));
  const h=Math.max(.35,Number(e.height||(stage==='complete'?3:3*(stage==='nearly'?.92:stage==='partial'?.72:stage==='frame'?.45:.22))));
  g.position.set(Number(e.x||0),0,Number(e.z||0));
  // Foundation / material piles for early stages
  if(stage==='foundation'||stage==='frame'||(e.scaffold&&stage!=='complete')){
    addBox(g,0x6a5a45,[w*1.05,.12,d*1.05],[0,.06,0],{castShadow:false});
    for(const [x,z,s] of[[-w*.32,d*.35,.55],[w*.28,-d*.3,.7],[w*.05,d*.05,.45]])addBox(g,0x86603d,[s,s*.7,s],[x,s*.35,z]);
  }
  if(stage!=='foundation'){
    addBox(g,colorValue(e.wallColor,0x8b7658),[w,h,d],[0,h/2,0],{pixelWall:true});
  }
  if(e.scaffold&&stage!=='complete'){
    for(const x of[-w*.52,w*.52])for(const z of[-d*.52,d*.52])addBox(g,0x4e3b29,[.1,Math.max(1.2,h+0.4),.1],[x,Math.max(.6,h/2),z],{castShadow:false});
    addBox(g,0x5c4938,[w+0.3,.08,.08],[0,h*.85,-d*.52],{castShadow:false});
    addBox(g,0x5c4938,[w+0.3,.08,.08],[0,h*.85,d*.52],{castShadow:false});
  }
  if(stage==='frame'){
    for(const x of[-w*.35,0,w*.35])addBox(g,0x5a4634,[.14,h,.14],[x,h/2,0],{castShadow:false});
  }
  const wantRoof=e.roofHeight>0||stage==='nearly'||stage==='complete'||(!e.constructionStage&&!e.scaffold);
  if(wantRoof){
    const roofH=Math.max(.5,Number(e.roofHeight||1.7));
    const roof=new THREE.Mesh(new THREE.ConeGeometry(Math.max(w,d)*.75,roofH,4),createPixelRoofMaterial(THREE,colorValue(e.roofColor,0x4c3529)));
    roof.position.y=h+roofH/2;roof.rotation.y=Math.PI/4;roof.castShadow=true;g.add(roof);
  }
  // Finished community buildings get light identity details (procedural, no new assets).
  if(stage==='complete'||e.completed){
    const building=String(e.building||e.projectKey||'');
    if(/smith|blacksmith/i.test(building)){
      addBox(g,0x55483d,[.7,2.8,.7],[-w*.28,h+1.1,-d*.2]);
      addBox(g,0x302a26,[.9,.2,.9],[-w*.28,h+2.5,-d*.2]);
      const glow=new THREE.PointLight(0xff8a3a,1.4,7);glow.position.set(0,1.2,d*.2);g.add(glow);
      addBox(g,0x3a342f,[.9,.35,.9],[0,.35,d*.35]);
    }else if(/mill/i.test(building)){
      const wheel=new THREE.Mesh(new THREE.CylinderGeometry(1.1,.95,.22,10),new THREE.MeshStandardMaterial({color:0x6d5742,roughness:1}));
      wheel.rotation.z=Math.PI/2;wheel.position.set(-w*.55,1.2,0);g.add(wheel);
    }else if(/market/i.test(building)){
      for(const x of[-w*.3,w*.3])addBox(g,0xc2ad83,[1.2,.08,1.1],[x,1.85,d*.15],{castShadow:false});
      addBox(g,0x8a704d,[.9,.7,.9],[-w*.25,.45,d*.35]);
    }else if(/tavern/i.test(building)){
      for(const x of[-1.1,1.1]){const barrel=createPixelBarrel(THREE,.9);barrel.position.set(x,0,d*.55);g.add(barrel);}
      addBox(g,0xb38a4a,[1.3,.55,.08],[0,2.2,d/2+.12],{castShadow:false});
    }else if(/heal|clinic/i.test(building)){
      for(const x of[-1.2,-.4,.4,1.2]){const herb=createHerbArt(THREE,.45,x<0?0:1);herb.position.set(x,0,d*.55);g.add(herb);}
    }else if(/dock/i.test(building)){
      addBox(g,0x6d5742,[w*1.15,.18,d*1.4],[0,.12,d*.2],{castShadow:false});
      for(const x of[-w*.4,w*.4])addBox(g,0x4d3524,[.16,1.4,.16],[x,.7,d*.7],{castShadow:false});
    }
    const door=new THREE.Mesh(new THREE.BoxGeometry(1.05,1.85,.16),createPixelDoorMaterial(THREE,0x4b3422));
    door.position.set(0,.925,d/2+.08);door.castShadow=false;door.userData.communityBuilding=true;g.add(door);
  }
  scene.add(g);
  return g;
}
function renderTrailEntity(e){
 const g=new THREE.Group(),pts=Array.isArray(e.points)?e.points:[],width=Math.min(3.5,Math.max(.2,Number(e.width||1.2)));
 // Clip each server trail segment to the actual playable boundary.
 // Previously roads could extend outside the terrain and appear to lead into the void.
 function clip(ax,az,bx,bz){
  let t0=0,t1=1;const dx=bx-ax,dz=bz-az;
  for(const [p,q] of [[-dx,ax+32],[dx,32-ax],[-dz,az+32],[dz,32-az]]){
   if(p===0){if(q<0)return null;continue;}
   const t=q/p;if(p<0){if(t>t1)return null;t0=Math.max(t0,t);}else{if(t<t0)return null;t1=Math.min(t1,t);}
  }
  return t1>t0?[ax+dx*t0,az+dz*t0,ax+dx*t1,az+dz*t1]:null;
 }
 for(let i=1;i<pts.length;i++){
  const a=pts[i-1],b=pts[i];
  if(!Array.isArray(a)||!Array.isArray(b))continue;
  const ax=Number(a[0]),az=Number(a[1]),bx=Number(b[0]),bz=Number(b[1]);
  if(![ax,az,bx,bz].every(Number.isFinite))continue;
  const cut=clip(ax,az,bx,bz);if(!cut)continue;
  const [x0,z0,x1,z1]=cut,len=Math.hypot(x1-x0,z1-z0);if(len<.03)continue;
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(width,.035,len),createPixelTrailMaterial(THREE,colorValue(e.color,0x8e806d),width,len));
  mesh.position.set((x0+x1)/2,.035,(z0+z1)/2);mesh.rotation.y=Math.atan2(x1-x0,z1-z0);mesh.castShadow=false;g.add(mesh);
 }
 scene.add(g);return g;
}
function renderEcologyPart(e){const part=String(e.part||''),w=Math.max(.08,Number(e.width||.4)),h=Math.max(.08,Number(e.height||.4)),d=Math.max(.08,Number(e.depth||.4)),c=colorValue(e.color,0x8a704d);if(part==='creature'&&e.animalId){const species=String(e.species||''),predator=String(e.kind||'')==='predator',runner=species==='reed-runner',g=createPixelCreature(THREE,{color:c,predator,runner,bodyScale:Math.max(.45,Number(e.bodyScale||.8)),width:w,height:h,depth:d});g.position.set(Number(e.x||0),0,Number(e.z||0));g.rotation.y=-Number(e.heading||0);g.userData.creature=true;g.userData.animalId=String(e.animalId);g.userData.species=species;g.userData.kind=String(e.kind||'herbivore');g.userData.behavior=String(e.behavior||'roaming');g.userData.target=new THREE.Vector3(Number(e.x||0),0,Number(e.z||0));g.userData.headingTarget=-Number(e.heading||0);scene.add(g);return g;}if(['blade','stem','crown','flower','plant-patch'].includes(part)){const g=createPixelLivingPlantPart(THREE,{...e,color:c,width:w,height:h,depth:d,part});g.position.set(Number(e.x||0),0,Number(e.z||0));scene.add(g);return g;}const g=new THREE.Group();g.position.set(Number(e.x||0),0,Number(e.z||0));let m;if(e.animalId){m=new THREE.Mesh(new THREE.BoxGeometry(.4,.35,.55),new THREE.MeshStandardMaterial({color:c,roughness:1,flatShading:true}));m.position.y=.6;m.castShadow=true;g.add(m);}else{m=addBox(g,c,[w,h,d],[0,h/2,0]);}scene.add(g);return g}function renderObjectEntity(e){if(e.animalId)return renderEcologyPart(e);if(['blade','stem','crown','flower','plant-patch'].includes(String(e.part||'')))return renderEcologyPart(e);const g=new THREE.Group();g.position.set(Number(e.x||0),0,Number(e.z||0));const w=Math.max(.15,Number(e.width||1)),h=Math.max(.15,Number(e.height||1)),d=Math.max(.15,Number(e.depth||1));addBox(g,colorValue(e.color,0x77654d),[w,h,d],[0,h/2,0]);scene.add(g);return g}
function renderTerrainEntity(e){const w=Math.max(.5,Number(e.width||3)),d=Math.max(.5,Number(e.depth||3)),h=Math.max(.02,Number(e.height||.08));const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),createPixelGroundMaterial(THREE,colorValue(e.color,0x667d4e)));m.position.set(Number(e.x||0),h/2,Number(e.z||0));m.receiveShadow=true;scene.add(m);return m}
// Public-town clearance includes original buildings and evolving world structures.
// Suppress visual growth, never delete persisted ecology or harvest records.
function townVegetationBlocked(x,z,kind='tree'){
  const margin=kind==='tree'?2.2:kind==='rock'?1.35:1.1;
  for(const building of townBuildings.values()){
    if(Math.abs(x-building.group.position.x)<building.width/2+margin
      && Math.abs(z-building.group.position.z)<building.depth/2+margin)return true;
  }
  for(const record of renderedEntities.values()){
    const entity=record.source;
    if(!entity||!['building','town_structure'].includes(String(entity.type)))continue;
    const w=Math.max(1,Number(entity.width||4)),d=Math.max(1,Number(entity.depth||4));
    if(Math.abs(x-Number(entity.x||0))<w/2+margin
      && Math.abs(z-Number(entity.z||0))<d/2+margin)return true;
  }
  return false;
}
function renderVegetationEntity(e){const id=`dynamic-${e.id}`;const kind=String(e.kind||'tree');if(kind==='herbs')return addHerbs(id,Number(e.x||0),Number(e.z||0));if(kind==='rock')return addRock(id,Number(e.x||0),Number(e.z||0),Number(e.scale||.8));return addTree(id,Number(e.x||0),Number(e.z||0),Number(e.scale||.9))}
function renderResourceEntity(e){const id=String(e.id||'').slice(0,40);const resource=String(e.resource||'wood');if(resource==='stone')return addRock(id,Number(e.x||0),Number(e.z||0),Number(e.scale||.8));if(resource==='herbs')return addHerbs(id,Number(e.x||0),Number(e.z||0));return addTree(id,Number(e.x||0),Number(e.z||0),Number(e.scale||.9))}
function removeRenderedEntity(id){const record=renderedEntities.get(id);if(!record)return;const ai=record.object?.userData?.interactableRef;if(ai){const k=interactables.indexOf(ai);if(k>=0)interactables.splice(k,1);}if(record.object)scene.remove(record.object);record.object?.traverse?.(o=>{o.geometry?.dispose?.();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose?.());else o.material?.dispose?.()});if(record.resourceNode){const i=resourceNodes.indexOf(record.resourceNode);if(i>=0)resourceNodes.splice(i,1);const j=interactables.indexOf(record.resourceNode);if(j>=0)interactables.splice(j,1);}renderedEntities.delete(id)}
function renderPersistentEntity(e){const id=String(e?.id||'').slice(0,80);if(!id||!e?.type)return;removeRenderedEntity(id);const before=resourceNodes.length;let object=null;switch(String(e.type)){case'building':case'town_structure':object=renderBuildingEntity(e);break;case'trail':object=renderTrailEntity(e);break;case'vegetation':object=renderVegetationEntity(e);break;case'object':object=renderObjectEntity(e);break;case'terrain':object=renderTerrainEntity(e);break;case'resource':object=renderResourceEntity(e);break;default:return;}if(object&&e.plantId&&(e.part==='blade'&&id.endsWith('-center')||e.part==='stem'))registerResource({type:'resource',nodeId:String(e.plantId),resource:'herbs',label:String(e.speciesName||e.species||'wild plant'),plantInfo:{type:String(e.speciesName||e.species||'wild plant')},plant:{id:e.plantId,stage:e.plantStage,health:Number(e.plantHealth??100)<=1?Number(e.plantHealth??1)*100:Number(e.plantHealth),resources:Number(e.harvestAvailable||0),maxResources:1},remaining:Math.floor(Number(e.harvestAvailable||0)),max:1,depleted:Number(e.harvestAvailable||0)<1,object,radius:2.4});const resourceNode=resourceNodes.length>before?resourceNodes[resourceNodes.length-1]:null;renderedEntities.set(id,{object,resourceNode,source:e,signature:JSON.stringify(e)});if(object?.userData?.creature){const animal={type:'animal',label:String(e.speciesName||e.name||e.species||e.animalId||'wild animal'),object,radius:3.2};object.userData.interactableRef=animal;interactables.push(animal);}else if(object&&(e.createdBy||e.origin||e.history||id.startsWith('trail-marker-'))){const label=String(e.label||e.name||'world landmark'),creator=e.createdBy?` Placed by ${e.createdBy}.`:'',origin=e.origin?` Origin: ${String(e.origin).replaceAll('_',' ')}.`:'',age=e.decayStage?` It is now ${e.decayStage} (${Math.round(Number(e.decayProgress||0)*100)}% through its lifespan).`:'';const memoryItem={type:'memory',label,object,radius:2.7,firewatchReport:e.origin==='day24_firewatch_gauge'||id==='day23-firewatch-readiness-board',memoryText:`History: ${label}.${creator}${origin}${age}`};object.userData.interactableRef=memoryItem;interactables.push(memoryItem);}}
function applyRenderEntities(input){const list=Array.isArray(input)?input:Array.isArray(input?.entities)?input.entities:[];const wanted=new Set();for(const e of [...list].sort((a,b)=>Number(['building','town_structure'].includes(String(b?.type)))-Number(['building','town_structure'].includes(String(a?.type))))){const id=String(e?.id||'');if(!id)continue;wanted.add(id);const sig=JSON.stringify(e),record=renderedEntities.get(id);if(record?.signature===sig)continue;if(record?.object?.userData?.creature&&e.animalId&&String(e.part||'')==='creature'){const u=record.object.userData;u.target.set(Number(e.x||0),0,Number(e.z||0));u.headingTarget=-Number(e.heading||0);u.behavior=String(e.behavior||'roaming');u.kind=String(e.kind||u.kind||'herbivore');record.signature=sig;continue}renderPersistentEntity(e)}for(const id of [...renderedEntities.keys()])if(!wanted.has(id))removeRenderedEntity(id)}

function playerColor(id){let h=0;for(const c of String(id))h=(h*31+c.charCodeAt(0))>>>0;return new THREE.Color().setHSL((h%360)/360,.42,.55)}
function makeNameSprite(name){const canvas=document.createElement('canvas');canvas.width=256;canvas.height=64;const c=canvas.getContext('2d');c.clearRect(0,0,256,64);c.font='600 28px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle='rgba(10,16,12,.72)';c.fillRect(18,10,220,44);c.fillStyle='#f6f1df';c.fillText(String(name||'Traveler').slice(0,20),128,32);const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,depthWrite:false}));s.position.set(0,2.65,0);s.scale.set(3.2,.8,1);return s}
function createRemotePlayer(row){const g=createHumanoid({outfit:playerColor(row.client_id),pack:true});g.add(makeNameSprite(row.display_name));markCharacterObject(g);const x=Number(row.x||0),z=Number(row.z||12);g.position.set(x,0,z);scene.add(g);return{object:g,target:new THREE.Vector3(x,0,z),lastTarget:new THREE.Vector3(x,0,z),lastSeen:Date.now(),moving:false}}
function removeRemotePlayer(id){const p=remotePlayers.get(id);if(!p)return;scene.remove(p.object);p.object.traverse(o=>{o.geometry?.dispose?.();if(Array.isArray(o.material))o.material.forEach(m=>{m.map?.dispose?.();m.dispose?.()});else{ o.material?.map?.dispose?.();o.material?.dispose?.();}});remotePlayers.delete(id)}
function applyRemotePlayers(rows=[]){const self=localStorage.getItem(CLIENT_KEY)||'';const now=Date.now(),seen=new Set();let activeCount=self?1:0;for(const row of rows){const id=String(row.client_id||'');if(!id||id===self)continue;const stamp=Date.parse(row.last_seen_at||'');if(Number.isFinite(stamp)&&now-stamp>10000)continue;const x=Number(row.x),z=Number(row.z);if(!Number.isFinite(x)||!Number.isFinite(z))continue;activeCount++;seen.add(id);let p=remotePlayers.get(id);if(!p){p=createRemotePlayer(row);remotePlayers.set(id,p)}p.lastTarget.copy(p.target);p.target.set(x,0,z);p.lastSeen=now;p.moving=p.target.distanceToSquared(p.lastTarget)>.0025;}for(const [id,p] of remotePlayers){if(!seen.has(id)&&now-p.lastSeen>10000)removeRemotePlayer(id)}if(onlineEl)onlineEl.textContent=`${Math.max(activeCount,1)} traveler${activeCount===1?'':'s'}`}
function nearestPlantForCreature(g,maxDistance=11){let best=null,bestD=maxDistance;for(const plant of resourceNodes){if(plant.resource!=='herbs'||plant.depleted||!plant.object?.visible)continue;const d=g.position.distanceTo(plant.object.position);if(d<bestD){best=plant;bestD=d}}return best}
function updateHerbivoreFeeding(g,u,t){if(u.kind!=='herbivore')return;u.hunger=Number.isFinite(u.hunger)?u.hunger:35;u.hunger=Math.min(100,u.hunger+.003);const plant=nearestPlantForCreature(g);if(!plant)return;if(u.hunger>=28||u.feedingPlant){u.feedingPlant=plant;u.target=plant.object.position.clone();const d=g.position.distanceTo(plant.object.position);if(d<1.25){u.behavior='feeding';if(!u.nextBiteAt||t>=u.nextBiteAt){u.nextBiteAt=t+5000;u.hunger=Math.max(0,u.hunger-18);plant.grazedVisual=Math.min(.55,(plant.grazedVisual||0)+.08);plant.object.scale.y=Math.max(.45,1-plant.grazedVisual);showToast(`${u.species||u.kind||'Herbivore'} grazes on ${plant.label}.`);recordEcologyEvent('ecology_grazing',{species:u.species||'herbivore',plant:plant.label,nodeId:plant.nodeId,amount:1,x:Number(g.position.x.toFixed(2)),z:Number(g.position.z.toFixed(2))})}if(u.hunger<15){u.feedingPlant=null;u.behavior='roaming';u.target.set(g.position.x+(Math.random()-.5)*8,0,g.position.z+(Math.random()-.5)*8)}}else u.behavior='seeking food'}}
function livingCreatures(){const out=[];for(const record of renderedEntities.values()){const g=record.object,u=g?.userData;if(g&&u?.creature&&!u.dead)out.push({g,u})}return out}
function nearestPreyForCreature(g,maxDistance=16){let best=null,bestD=maxDistance;for(const c of livingCreatures()){if(c.g===g||c.u.kind==='predator')continue;const d=g.position.distanceTo(c.g.position);if(d<bestD){best=c;bestD=d}}return best}
async function recordEcologyEvent(type,payload={}){const clientId=localStorage.getItem(CLIENT_KEY);if(!clientId)return;try{await fetch(WORLD_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({clientId,name:playerName,x:Number(player.position.x.toFixed(3)),z:Number(player.position.z.toFixed(3)),event:{type,payload}})})}catch{}}
function updatePredatorFeeding(g,u,t){if(u.kind!=='predator')return;u.hunger=Number.isFinite(u.hunger)?u.hunger:32;u.hunger=Math.min(100,u.hunger+.0025);if(u.hunger<30&&!u.preyTarget)return;const prey=u.preyTarget&&!u.preyTarget.u.dead?u.preyTarget:nearestPreyForCreature(g);if(!prey){u.behavior='roaming';u.preyTarget=null;return}u.preyTarget=prey;u.target=prey.g.position.clone();const d=g.position.distanceTo(prey.g.position);if(d<1.15){u.behavior='feeding';if(!u.nextBiteAt||t>=u.nextBiteAt){u.nextBiteAt=t+6500;prey.u.health=Number.isFinite(prey.u.health)?prey.u.health:100;prey.u.health-=55;if(prey.u.health<=0){prey.u.dead=true;prey.g.visible=false;u.hunger=Math.max(0,u.hunger-55);showToast(`${u.species||'Predator'} caught ${prey.u.species||'prey'}.`);recordEcologyEvent('ecology_predation',{predator:u.species||'predator',prey:prey.u.species||'herbivore',x:Number(g.position.x.toFixed(2)),z:Number(g.position.z.toFixed(2))});u.preyTarget=null;u.behavior='feeding';u.nextMealEnd=t+3500}else{prey.u.behavior='fleeing';prey.u.target.set(prey.g.position.x+(prey.g.position.x-g.position.x)*5,0,prey.g.position.z+(prey.g.position.z-g.position.z)*5)}}}else u.behavior='stalking'}
function updateFoodWebBehavior(g,u,t){if(u.creature)return;updateHerbivoreFeeding(g,u,t);updatePredatorFeeding(g,u,t);if(u.kind!=='predator'&&u.kind!=='herbivore'){u.hunger=Number.isFinite(u.hunger)?u.hunger:20;u.hunger=Math.min(100,u.hunger+.0015)}}
function updateCreatures(t,dt){for(const record of renderedEntities.values()){const g=record.object,u=g?.userData;if(!u?.creature||!u.target)continue;updateFoodWebBehavior(g,u,t);let tx=u.target.x,tz=u.target.z,behavior=u.behavior||'roaming';const px=g.position.x-player.position.x,pz=g.position.z-player.position.z,pdist=Math.hypot(px,pz);if(u.kind!=='predator'&&pdist<6.5){const inv=1/Math.max(.001,pdist),push=Math.min(4,1+(6.5-pdist)*.75);tx=g.position.x+px*inv*push;tz=g.position.z+pz*inv*push;behavior='fleeing'}const dx=tx-g.position.x,dz=tz-g.position.z,dist=Math.hypot(dx,dz);let moving=dist>.025;if(behavior==='feeding')moving=false;const pace=behavior==='fleeing'?7:behavior==='stalking'?3.8:behavior==='feeding'?1.2:2.7;if(moving){const a=1-Math.exp(-pace*dt);g.position.x+=dx*a;g.position.z+=dz*a;const desiredHeading=-Math.atan2(dz,dx);let turn=((desiredHeading-g.rotation.y+Math.PI)%(Math.PI*2))-Math.PI;g.rotation.y+=turn*Math.min(1,dt*(behavior==='fleeing'?9:5))}else if(u.kind==='predator'&&pdist<8){const desiredHeading=-Math.atan2(player.position.z-g.position.z,player.position.x-g.position.x);let turn=((desiredHeading-g.rotation.y+Math.PI)%(Math.PI*2))-Math.PI;g.rotation.y+=turn*Math.min(1,dt*2.5)}const r=u.rig;if(!r)continue;const gait=moving?Math.sin(t*(behavior==='fleeing' ? .016 : .009))*(behavior==='fleeing' ? .55 : .32):0;if(r.legs?.length===4){r.legs[0].rotation.z=gait;r.legs[1].rotation.z=-gait;r.legs[2].rotation.z=-gait;r.legs[3].rotation.z=gait}if(r.body)r.body.position.y=r.bodyBaseY+(moving?Math.abs(Math.sin(t*.012))*.035:0);if(r.head){const feeding=behavior==='feeding';r.head.position.y=r.headBaseY+(feeding?-.16+.04*Math.sin(t*.004):(moving ? .025*Math.sin(t*.007) : 0));r.head.rotation.z=feeding?-.38+.08*Math.sin(t*.004):0}if(r.tail)r.tail.rotation.x=(behavior==='fleeing' ? .18 : .06)*Math.sin(t*.011);animatePixelCreature(g,moving,t,behavior)}}
function updateRemotePlayers(dt,t){const alpha=1-Math.exp(-8*Math.max(0,dt));for(const p of remotePlayers.values()){const dx=p.target.x-p.object.position.x,dz=p.target.z-p.object.position.z;if(Math.hypot(dx,dz)>.015)p.object.rotation.y=Math.atan2(dx,dz);p.object.position.lerp(p.target,alpha);animateHumanoid(p.object,p.moving,t,1)}}

addBuilding('inn',4,-8,6,5,0x9b815c,0x5b3b2d,'the Wayfarer Inn');addBuilding('smithy',11,-1,5,5,0x8c7254,0x4a3328,'the smithy');addBuilding('storehouse',4,7,5,6,0x9a8865,0x5a4431,'the storehouse');addBuilding('healer',-5,-8,4.5,4.5,0x967b58,0x60402e,'the healer’s cottage');addBuilding('council',-6,5,5,4,0x8b7658,0x4c3529,'the council hall');
worldGateway=addWorldGateway(WORLD_GATEWAY.x,WORLD_GATEWAY.z,Math.PI/2);worldGateway.visible=bridgeBuilt;
[[18,-13],[20,-7],[19,4],[23,10],[16,15],[10,18],[3,19],[-5,18],[-12,15],[-16,8],[-17,-1],[-15,-12],[-9,-17],[1,-18],[12,-17],[27,-17],[28,-7],[28,3],[27,15],[-29,-18],[-31,-8],[-30,7],[-29,18]].forEach(([x,z],i)=>addTree(`tree-${i}`,x,z,.85+(i%3)*.12));
[[15,9],[-12,10],[20,-2],[-15,-6],[9,14]].forEach(([x,z],i)=>addRock(`rock-${i}`,x,z,.7+i*.04));
[[7,14],[-10,13],[17,-10],[-13,-3],[13,11]].forEach(([x,z],i)=>addHerbs(`herb-${i}`,x,z));
addNPC('Mara the Keeper',2,-4,0x7b4f42,['“Tovan’s east-trail wagon never came back. Ask him — or listen close, and I’ll tell you what I heard.”','“You arrived on the first morning. Remember that.”','“We have walls, grain, and very little certainty.”','“If you find something beyond the river, tell someone. History begins as gossip.”'],{questHook:'shipment'});
addNPC('Tovan the Smith',9,2,0x455c6b,['“A metal shipment vanished on the east forest trail. Bring it home and I’ll teach you Trail Repair Fittings.”','“Stone first. Iron later, if the hills are kind.”','“Tools change people faster than speeches do.”','“Metal and tools, if they’re sound.”'],{merchantKey:'blacksmith',title:'Blacksmith'});
addNPC('Edda the Healer',-4,-4,0x697348,['“If you hear wolves east of town, don’t rush them. Herbs and quiet feet solve more than steel sometimes.”','“The valley grows three useful herbs and six useless ones. Learn the difference.”','“No settlement survives long if everyone only knows how to fight.”']);
for(const merchant of MERCHANTS_CLIENT){
  if(merchant.key==='blacksmith')continue;
  addNPC(merchant.name,merchant.x,merchant.z,merchant.outfit,[...merchant.lines],{merchantKey:merchant.key,title:merchant.title});
}

const publicSpawn=(()=>{try{return JSON.parse(sessionStorage.getItem('gptworld-public-spawn')||'null')}catch{return null}})();if(publicSpawn){sessionStorage.removeItem('gptworld-public-spawn');state.x=Number(publicSpawn.x);state.z=Number(publicSpawn.z);}const player=createHumanoid({outfit:0x8b7650,skin:0xe0b586,hair:0x3a2b23,accent:0x49392c,pack:false});player.position.set(state.x??0,0,state.z??12);scene.add(player);
async function refreshWalkingAvatar(){
  const clientId=localStorage.getItem(CLIENT_KEY);if(!clientId)return;
  try{
    const response=await fetch('/.netlify/functions/avatar?clientId='+encodeURIComponent(clientId),{cache:'no-store'});
    const payload=await response.json();if(response.ok&&payload.ok)applyAvatarEquipment(THREE,player,payload);
  }catch(error){console.warn('Avatar equipment could not sync',error);}
}
window.addEventListener('gptworld:avatar-equipment',event=>{
  if(event.detail?.items&&event.detail?.slots)applyAvatarEquipment(THREE,player,event.detail);
});
window.addEventListener('focus',refreshWalkingAvatar);
const shipmentAdventure=createShipmentAdventure({THREE,scene,interactables,player,
 syncPresence:async()=>{
  const clientId=localStorage.getItem(CLIENT_KEY);
  if(!clientId)throw Error('Your traveler is not registered.');
  const response=await fetch(WORLD_API,{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({clientId,name:playerName,x:Number(player.position.x.toFixed(3)),z:Number(player.position.z.toFixed(3))})});
  const data=await response.json();if(!response.ok||!data.ok)throw Error('Unable to save your position. Try again.');
 },
 openTrade:()=>openMerchantTrade('blacksmith'),
 onReward:data=>{
  if(data?.player)mergeInventory(data.player);
  const reward=data?.reward;
  const parts=[];
  if(reward?.coins)parts.push(`+${reward.coins} coins`);
  if(reward?.stone)parts.push(`+${reward.stone} stone`);
  if(reward?.wood)parts.push(`+${reward.wood} wood`);
  if(reward?.herbs)parts.push(`+${reward.herbs} herbs`);
  if(reward?.blacksmithingXp)parts.push(`+${reward.blacksmithingXp} Blacksmithing`);
  showToast(parts.length?`Tovan rewarded you: ${parts.join(', ')}. Trail Repair Fittings unlocked.`:'Tovan rewarded you! Trail Repair Fittings unlocked.');
  if(!state.shipmentChronicle){addChronicle(`${playerName} recovered Tovan’s missing blacksmith shipment.`);state.shipmentChronicle=true;saveState();}
 }
});
window.addEventListener('gptworld:toast',e=>{if(e.detail)showToast(String(e.detail));});
const worldEncounters=createWorldEncounters({THREE,scene,interactables,player,
  syncPresence:async()=>{
    const clientId=localStorage.getItem(CLIENT_KEY);
    if(!clientId)throw Error('Your traveler is not registered.');
    const response=await fetch(WORLD_API,{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({clientId,name:playerName,x:Number(player.position.x.toFixed(3)),z:Number(player.position.z.toFixed(3))})});
    const data=await response.json();if(!response.ok||!data.ok)throw Error('Unable to save your position. Try again.');
  },
  onReward:data=>{if(data?.player)mergeInventory(data.player);},
  onFavor:favors=>{window.__gptworldFavors=favors||{};}
});
const keys=new Set();let joystickX=0,joystickY=0,nearest=null,gameStarted=false,elapsedWorldMinutes=state.worldMinutes??360,lastSave=0,toastTimer=null,gathering=false,presenceBusy=false;const velocity=new THREE.Vector3(),desired=new THREE.Vector3(),cameraTarget=new THREE.Vector3();const chronicle=state.chronicle?.length?state.chronicle:[{stamp:'Founding Day · Dawn',text:'The first settlement woke beneath a pale sky. Five buildings stood along the dirt road.'},{stamp:'Founding Day · Dawn',text:'Mara opened the Wayfarer Inn. Tovan lit the smithy forge. Edda began mapping the valley’s medicinal plants.'}];renderInventory();renderChronicle();
function renderInventory(){for(const k of Object.keys(resourceEls)){if(resourceEls[k])resourceEls[k].textContent=String(state.inventory[k]||0)}}
function mergeInventory(next){if(!next||typeof next!=='object')return;const coins=Number(next.coins??state.inventory.coins??0);state.inventory={wood:Number(next.wood??state.inventory.wood??0),stone:Number(next.stone??state.inventory.stone??0),herbs:Number(next.herbs??state.inventory.herbs??0),coins:Number.isFinite(coins)?coins:Number(state.inventory.coins||0)};renderInventory()}
function applyCoinBalance(coins){if(!Number.isFinite(Number(coins)))return;state.inventory.coins=Number(coins);if(resourceEls.coins)resourceEls.coins.textContent=String(state.inventory.coins);if(merchantPlayerCoins)merchantPlayerCoins.textContent=String(state.inventory.coins)}
function renderChronicle(){chronicleEntries.innerHTML='';chronicle.slice().reverse().forEach(i=>{const d=document.createElement('div');d.className='entry';const t=document.createElement('time');t.textContent=i.stamp;const p=document.createElement('p');p.textContent=i.text;d.append(t,p);chronicleEntries.appendChild(d)})}
function addChronicle(text){chronicle.push({stamp:`Founding Day · ${formatTime(elapsedWorldMinutes)}`,text});state.chronicle=chronicle.slice(-40);renderChronicle();saveState()}
function showToast(m,duration=2200){toastEl.textContent=m;toastEl.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove('show'),duration)}
function formatTime(n){const m=Math.floor(n)%(24*60);return`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`}
function saveState(){state.playerName=playerName;state.x=Number(player.position.x.toFixed(2));state.z=Number(player.position.z.toFixed(2));state.worldMinutes=elapsedWorldMinutes;state.chronicle=chronicle.slice(-40);localStorage.setItem(STORAGE_KEY,JSON.stringify(state))}
function loadState(){try{return JSON.parse(localStorage.getItem(STORAGE_KEY))||{}}catch{return{}}}
function ensureClientId(){return localStorage.getItem(CLIENT_KEY)||''}
function applyNodeStates(nodes={}){applyResourceRelocations(nodes);for(const item of resourceNodes){const n=nodes[item.nodeId];if(!n)continue;item.remaining=Number(n.remaining||0);item.max=Number(n.max||0);item.regrowAt=n.regrowAt||null;item.generation=Number(n.generation||0);item.plant=n.plant||null;item.depleted=item.remaining<=0;if(item.resource==='wood'&&item.treeParts){const{trunk,crown,scale}=item.treeParts,stage=String(item.plant?.stage||'mature'),stageScale={seed:.12,sprout:.28,young:.57,mature:1,old:1.12,dead:.68}[stage]||1;item.object.visible=true;if(stage==='dead'||item.depleted){crown.visible=false;trunk.scale.y=.22;trunk.position.y=.255*scale;item.object.scale.setScalar(1);item.label='cut pine stump';}else{crown.visible=true;trunk.scale.y=1;trunk.position.y=1.15*scale;item.object.scale.setScalar(stageScale);item.label=stage==='young'||stage==='sprout'?'young pine sapling':stage==='seed'?'pine seedling':stage==='old'?'old pine tree':'pine tree';}}else if(item.resource==='herbs'){const stageScale={seed:.12,sprout:.28,young:.57,mature:1,old:1.12,dead:.68}[String(item.plant?.stage||'mature')]||1;item.object.visible=true;item.object.scale.setScalar(stageScale*resourceQuantityScale(item.remaining,item.max));item.object.traverse(o=>{if(o.isMesh){o.material.transparent=item.depleted;o.material.opacity=item.depleted?.42:1}});}else{item.object.visible=!item.depleted;if(item.resource==='stone')item.object.scale.setScalar(resourceQuantityScale(item.remaining,item.max));}}}
async function refreshResourceNodes(){const clientId=localStorage.getItem(CLIENT_KEY);if(!clientId)return;try{const r=await fetch(`${RESOURCE_API}?clientId=${encodeURIComponent(clientId)}`,{cache:'no-store'});const d=await r.json();if(d.ok){if(d.inventory){const prevCoins=Number(state.inventory.coins||0);mergeInventory({...d.inventory,coins:d.inventory.coins??prevCoins})}applyNodeStates(d.nodes||{});}}catch{}}
async function syncMerchantCoins(){const clientId=localStorage.getItem(CLIENT_KEY);if(!clientId)return;try{const r=await fetch(`${MERCHANT_API}?clientId=${encodeURIComponent(clientId)}`,{cache:'no-store'});const d=await r.json();if(d?.ok){if(d.inventory)mergeInventory(d.inventory);else if(Number.isFinite(Number(d.coins)))applyCoinBalance(d.coins)}}catch{}}
async function refreshSharedState(){try{const clientId=localStorage.getItem(CLIENT_KEY)||'';const response=await fetch(`${WORLD_API}${clientId?`?clientId=${encodeURIComponent(clientId)}`:''}`,{cache:'no-store'});const data=await response.json();if(!data.ok)return;latestFirewatchWorld=data.world||{};const crossing=data.world?.western_crossing;setBridgeBuilt(Boolean(crossing?.complete));applyWeatherVisuals(data.world?.weather_sim||data.simulations?.weather||{});applyRenderEntities(data.world?.render_entities||[]);applyRemotePlayers(Array.isArray(data.online)?data.online:[]);const day=data.world?.current_day?.day,era=data.world?.current_day?.era;if(day){const eyebrow=document.querySelector('.topbar .eyebrow');if(eyebrow)eyebrow.textContent=`GPTWORLD · PUBLIC WORLD · DAY ${day}`}if(era){const eraEl=document.getElementById('era');if(eraEl)eraEl.textContent=era}}catch{}}
async function syncPresenceFast(){if(!gameStarted||presenceBusy)return;const clientId=ensureClientId();if(!clientId)return;presenceBusy=true;try{await fetch(WORLD_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({clientId,name:playerName,x:Number(player.position.x.toFixed(3)),z:Number(player.position.z.toFixed(3))})});}catch{}finally{presenceBusy=false}}
function animateGather(item){
  if(!item?.object)return;
  const target=item.object.position.clone(),dx=target.x-player.position.x,dz=target.z-player.position.z;
  player.rotation.y=Math.atan2(dx,dz);
  const rig=player.userData.rig,resource=item.resource,start=performance.now(),duration=resource==='herbs'?720:1050;
  const originalScale=item.object.scale.clone();
  const icon=new THREE.Mesh(resource==='wood'?new THREE.BoxGeometry(.18,.42,.18):resource==='stone'?new THREE.DodecahedronGeometry(.18,0):new THREE.SphereGeometry(.14,7,5),new THREE.MeshStandardMaterial({color:resource==='wood'?0x8a5d35:resource==='stone'?0x9a9b92:0x7aa35a,roughness:1}));
  icon.position.copy(target).add(new THREE.Vector3(0,resource==='wood'?1.3:.65,0));scene.add(icon);
  function frame(now){const q=Math.min(1,(now-start)/duration),swing=Math.sin(q*Math.PI*(resource==='herbs'?2:4));
    if(rig){rig.armR.rotation.x=-.35-swing*1.35;rig.armL.rotation.x=.15+swing*.35;rig.torso.rotation.z=swing*.045;}
    if(resource==='wood')item.object.rotation.z=swing*.035;else if(resource==='stone')item.object.rotation.y+=.035;else item.object.scale.set(originalScale.x*(1-swing*.05),originalScale.y*(1+swing*.08),originalScale.z*(1-swing*.05));
    if(q>.48){const k=(q-.48)/.52,dest=player.position.clone().add(new THREE.Vector3(0,1.25,0));icon.position.lerp(dest,Math.min(1,k*.16));icon.scale.setScalar(Math.max(.15,1-k*.75));}
    if(q<1)requestAnimationFrame(frame);else{if(rig){rig.armR.rotation.x=0;rig.armL.rotation.x=0;rig.torso.rotation.z=0;}item.object.rotation.z=0;item.object.scale.copy(originalScale);scene.remove(icon);icon.geometry.dispose();icon.material.dispose();}}
  requestAnimationFrame(frame);
}
async function gatherResource(item){if(gathering||item.depleted){if(item.depleted)showToast(identifyItem(item));return;}const clientId=localStorage.getItem(CLIENT_KEY);if(!clientId){showToast('The shared world is still connecting.');return;}gathering=true;animateGather(item);const idempotencyKey=`public-gather-${item.nodeId}-${crypto.randomUUID?.()||Date.now()}`;try{const response=await fetch(RESOURCE_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({clientId,action:'gather',nodeId:item.nodeId,resource:item.resource,amount:1,idempotencyKey,x:Number(player.position.x.toFixed(3)),z:Number(player.position.z.toFixed(3))})});const data=await response.json();if(!data.ok){if(data.node)applyNodeStates({[item.nodeId]:data.node});showToast(data.error==='resource_out_of_range'?'Move closer to gather.':data.error==='plant_dead'||data.error==='plant_depleted'?identifyItem(item):data.error==='resource_depleted'?'This resource is depleted.':'Gathering failed to reach the shared world.');return;}mergeInventory({...data.inventory,coins:data.inventory.coins??state.inventory.coins});applyNodeStates(data.nodes||data.node?{...(data.nodes||{}),...(data.node?{[item.nodeId]:data.node}:{})}:{});const forest=data.forestPressure;showToast(`Gathered 1 ${item.resource}. ${data.remaining>0?`${data.remaining} left here.`:item.resource==='wood'?'A stump now marks the harvest.':'This plant is depleted and must recover.'}${forest&&Number(forest.pressure)>=20?` Forest pressure: ${forest.stage}.`:''}`);if(!item.gatheredOnce){item.gatheredOnce=true;if((state.inventory[item.resource]||0)===1)addChronicle(`${playerName} gathered the settlement’s first recorded ${item.resource}.`)}saveState();}catch{showToast('Gathering failed to reach the shared world.');}finally{gathering=false}}

function validTravelerName(raw){const name=String(raw||'').trim().replace(/\s+/g,' ').slice(0,20);if(name.length<2)return{ok:false,error:'Choose a name with at least 2 characters.'};if(!/^[A-Za-z0-9][A-Za-z0-9 _'-]*$/.test(name))return{ok:false,error:'Use letters, numbers, spaces, apostrophes or hyphens only.'};const compact=name.toLowerCase().replace(/[^a-z]/g,'');const blocked=['fuck','shit','bitch','cunt','nigger','nigga','faggot','retard','whore','slut','asshole','dick','penis','vagina','nazi','hitler'];if(blocked.some(x=>compact.includes(x)))return{ok:false,error:'That traveler name is not allowed. Choose another.'};return{ok:true,name}}
function registrationKey(){try{let key=localStorage.getItem(REGISTRATION_KEY);if(!key){key=`register-${crypto.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`}`;localStorage.setItem(REGISTRATION_KEY,key)}return key}catch{if(!memoryRegistrationKey)memoryRegistrationKey=`register-${Date.now()}-${Math.random().toString(36).slice(2)}`;return memoryRegistrationKey}}
function adoptDeviceSession(data){
  if(!data?.player?.clientId)return false;deviceSession=data.player;deviceRecoveryRequired=false;localStorage.setItem(CLIENT_KEY,data.player.clientId);if(data.backupToken)localStorage.setItem(BACKUP_KEY,data.backupToken);
  playerName=data.player.displayName||playerName;playerNameEl.value=playerName;state.playerName=playerName;deviceStatusEl.textContent=`This device is linked to ${playerName}. Your inventory and personal world will resume automatically.`;enterWorldBtn.disabled=false;enterWorldBtn.textContent='Enter GPTWorld';return true;
}
function showRecoveryNotice(code){if(!code)return;recoveryCodeEl.textContent=code;recoveryNotice.hidden=false;enterWorldBtn.textContent='I saved it · Enter GPTWorld';}
async function resolveDeviceSession(){
  enterWorldBtn.disabled=true;deviceStatusEl.textContent='Checking this device for a returning traveler…';const legacyClientId=localStorage.getItem(CLIENT_KEY)||'',backupToken=localStorage.getItem(BACKUP_KEY)||'';
  try{const params=new URLSearchParams({legacyClientId,backupToken}),response=await fetch(`${DEVICE_API}?${params}`,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(12000)}),data=await response.json();
    if(!response.ok&&response.status>=500)throw Error(data.error||'session_unavailable');
    if(data.ok){adoptDeviceSession(data);showRecoveryNotice(data.recoveryCode);}
    else if(data.recoveryRequired){deviceRecoveryRequired=true;deviceStatusEl.textContent='This traveler is already protected. Enter its recovery code instead of creating another account on this device.';recoveryForm.hidden=false;enterWorldBtn.textContent='Recovery required';enterWorldBtn.disabled=true;}
    else{deviceStatusEl.textContent='No traveler is linked to this device yet. Choose one name to create its permanent traveler and personal world.';enterWorldBtn.textContent='Create my traveler';enterWorldBtn.disabled=false;}
    deviceSessionReady=true;return data;
  }catch{deviceStatusEl.textContent='Device sign-in timed out or could not connect. Your traveler is safe; retry without clearing website data.';enterWorldBtn.textContent='Retry device check';enterWorldBtn.disabled=false;return null;}
}
async function registerDevice(name){
  const response=await fetch(DEVICE_API,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'register',name,registrationKey:registrationKey(),legacyClientId:localStorage.getItem(CLIENT_KEY)||'',backupToken:localStorage.getItem(BACKUP_KEY)||''})}),data=await response.json();
  if(!response.ok||!data.ok)throw Error(data.error||'registration_failed');adoptDeviceSession(data);showRecoveryNotice(data.recoveryCode);return data;
}
async function recoverDevice(){
  const code=recoveryCodeInput.value.trim();if(!code){deviceStatusEl.textContent='Enter the recovery code saved when this traveler was created.';return;}submitRecovery.disabled=true;
  try{const response=await fetch(DEVICE_API,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'recover',recoveryCode:code})}),data=await response.json();if(!response.ok||!data.ok)throw Error(data.error||'recovery_failed');adoptDeviceSession(data);recoveryForm.hidden=true;recoverTraveler.hidden=true;deviceStatusEl.textContent=`${data.player.displayName} has been restored on this device. No new traveler was created.`;}
  catch{deviceStatusEl.textContent='That recovery code was not recognized. Check every letter and number, then try again.';}finally{submitRecovery.disabled=false;}
}
async function startGame(){
  if(deviceSessionPromise)await deviceSessionPromise;if(!deviceSessionReady||deviceRecoveryRequired)return;
  const checked=validTravelerName(playerNameEl.value),errorEl=document.getElementById('nameError');if(!checked.ok){if(errorEl){errorEl.textContent=checked.error;errorEl.hidden=false}playerNameEl.focus();return}if(errorEl)errorEl.hidden=true;
  enterWorldBtn.disabled=true;
  try{if(!deviceSession){const data=await registerDevice(checked.name);if(data.recoveryCode){enterWorldBtn.disabled=false;return;}}
    if(!recoveryNotice.hidden)recoveryNotice.hidden=true;playerName=checked.name;gameStarted=true;welcomeEl.hidden=true;showToast(`Welcome, ${playerName}.`);if(!state.firstEntryRecorded){addChronicle(`${playerName} entered the settlement during its first day.`);state.firstEntryRecorded=true;saveState()}setTimeout(syncPresenceFast,80);setTimeout(refreshSharedState,180);setTimeout(refreshResourceNodes,300);setTimeout(syncMerchantCoins,900);shipmentAdventure.reload();setTimeout(()=>worldEncounters.reload({scan:true}),1200);
  }catch(error){deviceStatusEl.textContent=error.message==='recovery_required'?'Recover the existing traveler for this device instead of creating another.':'Your traveler could not be safely registered. Check your connection and try again.';enterWorldBtn.disabled=false;}
}
enterWorldBtn.addEventListener('click',()=>{if(!deviceSessionReady){deviceSessionPromise=resolveDeviceSession();return;}startGame();});playerNameEl.addEventListener('keydown',e=>{if(e.key==='Enter')startGame()});recoverTraveler.addEventListener('click',()=>{recoveryForm.hidden=!recoveryForm.hidden;if(!recoveryForm.hidden)recoveryCodeInput.focus();});submitRecovery.addEventListener('click',recoverDevice);recoveryCodeInput.addEventListener('keydown',event=>{if(event.key==='Enter')recoverDevice();});copyRecoveryCode.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(recoveryCodeEl.textContent);copyRecoveryCode.textContent='Copied';}catch{copyRecoveryCode.textContent='Take a screenshot of this code';}});toggleChronicle.addEventListener('click',()=>{const h=chronicleEntries.hidden;chronicleEntries.hidden=!h;toggleChronicle.textContent=h?'Hide':'Show';toggleChronicle.setAttribute('aria-expanded',String(h))});
window.addEventListener('keydown',e=>{if(!gameStarted)return;if(e.key==='Escape'&&merchantPanel&&!merchantPanel.hidden){hideMerchantTrade();e.preventDefault();return}if(e.target instanceof HTMLInputElement)return;if(merchantPanel&&!merchantPanel.hidden)return;const k=e.key.toLowerCase();if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){keys.add(k);e.preventDefault()}if(k==='e'||k===' '){interact();e.preventDefault()}});window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));window.addEventListener('blur',()=>{keys.clear();joystickX=joystickY=0;resetJoystick()});
const joystick=document.getElementById('joystick'),joystickKnob=document.getElementById('joystickKnob');let joystickPointer=null;function updateJoystick(e){const r=joystick.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,max=r.width*.32;let dx=e.clientX-cx,dy=e.clientY-cy;const dist=Math.hypot(dx,dy);if(dist>max){dx=dx/dist*max;dy=dy/dist*max}joystickX=dx/max;joystickY=dy/max;if(Math.hypot(joystickX,joystickY)<.12)joystickX=joystickY=0;joystickKnob.style.transform=`translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px))`}function resetJoystick(){if(!joystick||!joystickKnob)return;joystickPointer=null;joystickX=joystickY=0;joystick.classList.remove('active');joystickKnob.style.transform='translate(-50%,-50%)'}joystick?.addEventListener('pointerdown',e=>{e.preventDefault();joystickPointer=e.pointerId;joystick.setPointerCapture?.(e.pointerId);joystick.classList.add('active');updateJoystick(e)});joystick?.addEventListener('pointermove',e=>{if(e.pointerId===joystickPointer)updateJoystick(e)});joystick?.addEventListener('pointerup',e=>{if(e.pointerId===joystickPointer)resetJoystick()});joystick?.addEventListener('pointercancel',resetJoystick);actionButton.addEventListener('click',interact);const trailMarkerBtn=document.getElementById('trailMarkerBtn');
async function placeTrailMarker(){if(!gameStarted)return;const clientId=localStorage.getItem(CLIENT_KEY);if(!clientId)return showToast('The shared world is still connecting.');if((state.inventory.wood||0)<2||(state.inventory.stone||0)<1)return showToast('A trail marker needs 2 wood and 1 stone.');trailMarkerBtn.disabled=true;try{const r=await fetch(WORLD_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({clientId,name:playerName,x:Number(player.position.x.toFixed(3)),z:Number(player.position.z.toFixed(3)),action:'place_trail_marker'})});const d=await r.json();if(!d.ok){showToast(d.error==='not_enough_materials'?'You need 2 wood and 1 stone.':'The marker could not be placed.');return}mergeInventory({...state.inventory,...d.inventory});saveState();showToast('Trail marker placed. It is now part of the shared world.');setTimeout(refreshSharedState,250)}catch{showToast('The marker could not reach the shared world.')}finally{trailMarkerBtn.disabled=false}}
closeMerchant?.addEventListener('click',()=>hideMerchantTrade());
merchantPanel?.addEventListener('click',e=>{if(e.target===merchantPanel)hideMerchantTrade();});
for(const btn of merchantPanel?.querySelectorAll('.qty-chip')||[])btn.addEventListener('click',()=>setTradeQtyMode(btn.dataset.qty));
merchantQtyCustom?.addEventListener('focus',()=>setTradeQtyMode('custom'));
merchantQtyCustom?.addEventListener('input',()=>{tradeQtyMode='custom';for(const btn of merchantPanel?.querySelectorAll('.qty-chip')||[])btn.classList.remove('active');});
merchantSellOne?.addEventListener('click',()=>sellSelected(1));
merchantSellSelected?.addEventListener('click',()=>sellSelected());
merchantSellAll?.addEventListener('click',()=>sellAllEligible());
merchantConfirmYes?.addEventListener('click',()=>confirmSellAll());
merchantConfirmNo?.addEventListener('click',()=>hideMerchantConfirm());
setInterval(()=>{if(gameStarted)syncMerchantCoins();},45000);
trailMarkerBtn?.addEventListener('click',placeTrailMarker);

let activeMerchantKey=null,merchantCatalog=null,selectedTradeItemId=null,tradeQtyMode='1',tradeBusy=false,pendingSellAll=null;
function tradeIdempotency(action){return`trade-${action}-${crypto.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`}`}
function eligibleBag(merchantKey){
  const bag=merchantCatalog?.bag||[];
  return bag.filter(item=>{
    if(item.sellableTo?.includes(merchantKey))return true;
    const price=item.unitPriceByMerchant?.[merchantKey];
    return Number(price)>0;
  });
}
function selectedTradeItem(){return eligibleBag(activeMerchantKey).find(item=>String(item.id)===String(selectedTradeItemId))||null}
function resolveTradeQuantity(item){
  const max=Math.max(1,Number(item?.quantity||1));
  if(tradeQtyMode==='all')return max;
  if(tradeQtyMode==='custom'){
    const raw=Math.floor(Number(merchantQtyCustom?.value||1));
    return Math.max(1,Math.min(max,Number.isFinite(raw)?raw:1));
  }
  const n=Math.floor(Number(tradeQtyMode)||1);
  return Math.max(1,Math.min(max,n));
}
function setTradeQtyMode(mode){
  tradeQtyMode=mode;
  for(const btn of merchantPanel?.querySelectorAll('.qty-chip')||[])btn.classList.toggle('active',btn.dataset.qty===mode||(mode==='custom'&&btn.dataset.qty==='custom'));
  if(mode!=='custom'&&merchantQtyCustom)merchantQtyCustom.value='';
}
function showMerchantReceipt(text){
  if(!merchantReceipt)return;
  merchantReceipt.hidden=!text;
  merchantReceipt.textContent=text||'';
}
function hideMerchantConfirm(){if(merchantConfirm)merchantConfirm.hidden=true;pendingSellAll=null}
function renderMerchantTrade(){
  if(!merchantPanel||!activeMerchantKey)return;
  const merchant=merchantCatalog?.merchants?.find(m=>m.key===activeMerchantKey)||MERCHANTS_CLIENT.find(m=>m.key===activeMerchantKey);
  if(merchantTitle)merchantTitle.textContent=merchant?.name||'Merchant';
  if(merchantIntro){
    const demand=merchantCatalog?.demand||window.__gptworldDemand||{};
    const hot=Object.entries(demand).filter(([k,v])=>!['version','updatedAt','lastTick','activeEvent','tiers'].includes(k)&&Number(v)>=70).sort((a,b)=>Number(b[1])-Number(a[1]))[0];
    const base=merchant?.lines?.[0]||merchant?.title||'Sell crafted goods for coin.';
    const tier=hot?(Number(hot[1])>=85?'URGENT':'HIGH'):null;
    merchantIntro.textContent=hot?`${base} Town demand: ${hot[0].toUpperCase()} — ${tier}.` : base;
  }
  let forgeOffer=document.getElementById('portableForgeOffer');
  if(!forgeOffer&&merchantIntro){forgeOffer=document.createElement('button');forgeOffer.id='portableForgeOffer';forgeOffer.type='button';forgeOffer.style.cssText='display:block;width:100%;padding:14px;margin:10px 0;background:#74542d;color:#fff1d4;border:1px solid #b08a4b;border-radius:10px;touch-action:manipulation';merchantIntro.insertAdjacentElement('afterend',forgeOffer);forgeOffer.addEventListener('click',async()=>{if(activeMerchantKey!=='blacksmith'||forgeOffer.disabled)return;forgeOffer.disabled=true;forgeOffer.textContent='Buying forge…';try{const clientId=localStorage.getItem(CLIENT_KEY);const response=await fetch(MERCHANT_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({clientId,action:'buy_portable_forge',merchantKey:'blacksmith',idempotencyKey:crypto.randomUUID()})});const data=await response.json();if(!response.ok||!data.ok)throw Error(data.error||'Purchase failed');showMerchantReceipt('Portable Forge purchased! Enter your private world, open Craft, and place the forge from your possessions.');await loadMerchantCatalog('blacksmith');renderMerchantTrade();}catch(error){showMerchantReceipt('Forge purchase failed: '+error.message);}finally{forgeOffer.disabled=false;forgeOffer.textContent='Buy Portable Forge · 75 coins';}});}
  if(forgeOffer){const coins=Number(merchantCatalog?.coins??state.inventory.coins??0);forgeOffer.hidden=activeMerchantKey!=='blacksmith';forgeOffer.disabled=activeMerchantKey==='blacksmith'&&coins<75;forgeOffer.textContent=coins<75?`Portable Forge · 75 coins (need ${75-coins} more)`:'Buy Portable Forge · 75 coins';}
  if(merchantBudget)merchantBudget.textContent=String(merchant?.budget??'—');
  if(merchantPlayerCoins)merchantPlayerCoins.textContent=String(merchantCatalog?.coins??state.inventory.coins??0);
  const items=eligibleBag(activeMerchantKey);
  if(!items.some(item=>String(item.id)===String(selectedTradeItemId)))selectedTradeItemId=items[0]?.id||null;
  if(!merchantItems)return;
  if(!items.length){
    merchantItems.replaceChildren(Object.assign(document.createElement('div'),{className:'merchant-empty',textContent:'No sellable crafted goods for this merchant yet. Craft items in your private world, then return.'}));
    return;
  }
  merchantItems.replaceChildren(...items.map(item=>{
    const row=document.createElement('button');
    row.type='button';row.className=`merchant-item${String(item.id)===String(selectedTradeItemId)?' selected':''}`;
    const unit=Number(item.unitPriceByMerchant?.[activeMerchantKey]||0);
    const demandNote=item.demandTier||item.demandLabel||'';
    row.innerHTML=`<strong>${item.quality||'standard'} ${item.name}</strong><small>×${item.quantity||1} · ${item.durability}/${item.maxDurability} durability${demandNote?` · ${demandNote}`:''}</small><div class="merchant-item-meta"><span>${unit} coins each${demandNote&&/HIGH|URGENT/i.test(demandNote)?' · town pays well':''}</span><span>${unit*(item.quantity||1)} if all</span></div>`;
    row.addEventListener('click',()=>{selectedTradeItemId=item.id;renderMerchantTrade();});
    return row;
  }));
}
async function loadMerchantCatalog(merchantKey=activeMerchantKey){
  const clientId=localStorage.getItem(CLIENT_KEY);
  if(!clientId)throw Error('client_missing');
  const url=`${MERCHANT_API}?clientId=${encodeURIComponent(clientId)}${merchantKey?`&merchantKey=${encodeURIComponent(merchantKey)}`:''}`;
  const response=await fetch(url,{cache:'no-store'});
  const data=await response.json();
  if(data?.error==='economy_migration_required')throw Error('economy_migration_required');
  if(!response.ok||!data.ok)throw Error(data.error||'merchant_load_failed');
  merchantCatalog=data;
  if(data.inventory)mergeInventory(data.inventory);
  else if(Number.isFinite(Number(data.coins)))applyCoinBalance(data.coins);
  return data;
}
async function openMerchantTrade(merchantKey){
  activeMerchantKey=merchantKey;
  selectedTradeItemId=null;
  tradeQtyMode='1';
  hideMerchantConfirm();
  showMerchantReceipt('');
  setTradeQtyMode('1');
  merchantPanel.hidden=false;
  velocity.set(0,0,0);keys.clear();
  if(merchantItems)merchantItems.replaceChildren(Object.assign(document.createElement('div'),{className:'merchant-empty',textContent:'Loading trade goods…'}));
  try{
    await loadMerchantCatalog(merchantKey);
    renderMerchantTrade();
  }catch(error){
    const msg=error.message==='economy_migration_required'?'The town economy is still updating. Try again shortly.':'Trade could not open. Check your connection and try again.';
    showMerchantReceipt(msg);
    showToast(msg);
  }
}
function hideMerchantTrade(){merchantPanel.hidden=true;hideMerchantConfirm();activeMerchantKey=null;merchantCatalog=null;selectedTradeItemId=null;pendingSellAll=null}
async function postMerchantSell(itemId,quantity){
  const clientId=localStorage.getItem(CLIENT_KEY);
  const response=await fetch(MERCHANT_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({clientId,action:'sell',merchantKey:activeMerchantKey,itemId,quantity,idempotencyKey:tradeIdempotency(`sell-${itemId}`)})});
  const data=await response.json();
  if(data?.error==='economy_migration_required')throw Error('economy_migration_required');
  if(!response.ok||!data.ok)throw Error(data.error||'sell_failed');
  return data;
}
function tradeErrorMessage(error){
  const code=error?.message||error;
  if(code==='economy_migration_required')return 'The town economy is still updating. Try again shortly.';
  if(code==='merchant_insufficient_funds')return 'This merchant cannot afford that sale right now.';
  if(code==='merchant_rejects_item')return 'This merchant will not buy that item.';
  if(code==='item_not_found')return 'That item is no longer in your bag.';
  if(code==='invalid_quantity')return 'Choose a valid quantity.';
  if(code==='action_in_progress')return 'A trade is already in progress.';
  return 'The sale could not complete. Try again.';
}
async function sellSelected(quantityOverride=null){
  if(tradeBusy||!activeMerchantKey)return;
  const item=selectedTradeItem();
  if(!item){showToast('Select an item to sell.');return;}
  const quantity=quantityOverride??resolveTradeQuantity(item);
  tradeBusy=true;
  try{
    const data=await postMerchantSell(item.id,quantity);
    if(data.inventory)mergeInventory(data.inventory);
    else if(Number.isFinite(Number(data.coins)))applyCoinBalance(data.coins);
    const receipt=data.receipt||`Sold ${data.quantity||quantity} for ${data.total||0} coins.`;
    showMerchantReceipt(receipt);
    showToast(receipt);
    await loadMerchantCatalog(activeMerchantKey);
    renderMerchantTrade();
  }catch(error){
    const msg=tradeErrorMessage(error);
    showMerchantReceipt(msg);
    showToast(msg);
  }finally{tradeBusy=false}
}
async function sellAllEligible(){
  if(tradeBusy||!activeMerchantKey)return;
  const items=eligibleBag(activeMerchantKey);
  if(!items.length){showToast('Nothing eligible to sell.');return;}
  const estimate=items.reduce((sum,item)=>{
    const unit=Number(item.unitPriceByMerchant?.[activeMerchantKey]||0);
    return sum+unit*Number(item.quantity||1);
  },0);
  pendingSellAll=items;
  if(merchantConfirmText)merchantConfirmText.textContent=`Sell all ${items.length} eligible stack${items.length===1?'':'s'} for up to ${estimate} coins? Merchants stop when their budget runs out.`;
  if(merchantConfirm)merchantConfirm.hidden=false;
}
async function confirmSellAll(){
  if(tradeBusy||!pendingSellAll?.length)return;
  const queue=[...pendingSellAll];
  hideMerchantConfirm();
  tradeBusy=true;
  const receipts=[];
  let earned=0;
  try{
    for(const item of queue){
      try{
        const data=await postMerchantSell(item.id,Number(item.quantity||1));
        if(data.inventory)mergeInventory(data.inventory);
        else if(Number.isFinite(Number(data.coins)))applyCoinBalance(data.coins);
        earned+=Number(data.total||0);
        receipts.push(data.receipt||`Sold ${data.quantity} ${data.name}`);
        if(data.partial)break;
      }catch(error){
        if(['merchant_insufficient_funds','merchant_rejects_item','item_not_found'].includes(error.message))break;
        throw error;
      }
    }
    const summary=receipts.length?`Sold ${receipts.length} stack${receipts.length===1?'':'s'} · +${earned} coins`:'No sales completed.';
    showMerchantReceipt(summary);
    showToast(summary);
    await loadMerchantCatalog(activeMerchantKey);
    renderMerchantTrade();
  }catch(error){
    const msg=tradeErrorMessage(error);
    showMerchantReceipt(msg);
    showToast(msg);
  }finally{tradeBusy=false}
}
async function talkToNPC(npc){
  const favors=window.__gptworldFavors||worldEncounters.favors||{};
  const memory=(favors[npc.label]||[]).slice(-1)[0];
  if(memory?.text){showToast(`${npc.label}: “I remember — you ${memory.text}.”`);return;}
  try{const r=await fetch('/.netlify/functions/living-systems',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action:'npc_interact',npc:npc.label,traveler:playerName})});const d=await r.json();if(d.ok){npc.relationship=d.relationship;npc.familiarity=d.familiarity;showToast(`${d.dialogue}${d.relationship?` · ${d.relationship}`:''}`);return}}catch{}
  const line=npc.lines[npc.lineIndex%npc.lines.length];npc.lineIndex++;showToast(`${npc.label}: ${line}${npc.activity?` · ${npc.activity}`:''}`);
}
let buildingEnterBusy=false;
async function enterBuilding(buildingId,label='building'){if(buildingEnterBusy||!gameStarted)return;buildingEnterBusy=true;try{const response=await fetch('/.netlify/functions/town-upgrades',{cache:'no-store'}),data=await response.json(),buildingLevel=Number(data?.levels?.[buildingId]||1);if(!data.ok)throw Error('upgrade data unavailable');if(!canEnterBuilding(buildingLevel)){showToast(`${label} is Level 1. Upgrade it to Level 2 to enter.`);return}const entry=interiorEntryUrl(buildingId);if(!entry){showToast('That building has no interior yet.');return}saveState();sessionStorage.setItem(INTERIOR_SPAWN_KEY,JSON.stringify(rememberOutdoorPosition({x:player.position.x,z:player.position.z},buildingId)));window.location.assign(entry)}catch{showToast('The building door could not open. Try again.')}finally{buildingEnterBusy=false}}
let worldTravelBusy=false,gatewayWalkArmed=true;
function travelKey(){return`enter-${Date.now()}-${crypto.randomUUID?.()||Math.random().toString(36).slice(2)}`}
async function enterPrivateWorld(){if(worldTravelBusy)return;const clientId=localStorage.getItem(CLIENT_KEY);if(!clientId){showToast('Enter the public world before opening your private world.');return;}worldTravelBusy=true;showToast('Opening your persistent world…');try{const response=await fetch(PRIVATE_WORLD_API,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({clientId,action:'enter_private',idempotencyKey:travelKey(),position:{x:Number(player.position.x.toFixed(3)),z:Number(player.position.z.toFixed(3))}})}),data=await response.json();if(!data.ok)throw Error(data.error||'travel_failed');saveState();window.location.assign('./private-world.html');}catch(error){worldTravelBusy=false;showToast(error.message==='living_worlds_migration_required'?'Living Worlds is awaiting its safe database migration.':'The gateway did not open. Try again.');}}
function interact(){if(!gameStarted||!nearest)return;if(merchantPanel&&!merchantPanel.hidden)return;if(nearest.type==='memory'&&nearest.firewatchReport){showToast(identifyItem(nearest),7500);return;}if(nearest.type==='gateway'){enterPrivateWorld();return}if(nearest.type==='building'){enterBuilding(nearest.buildingId,nearest.label);return}if(nearest.type==='resource'){const now=performance.now(),inspectedAt=inspectedResources.get(nearest.nodeId)||0;if(nearest.plantInfo&&(!inspectedAt||now-inspectedAt>5000)){inspectedResources.set(nearest.nodeId,now);showToast(identifyItem(nearest));promptEl.textContent=`Gather ${nearest.label} · interact again`;return}showToast(identifyItem(nearest));setTimeout(()=>gatherResource(nearest),300);inspectedResources.delete(nearest.nodeId);return}if(nearest.type==='encounter'){worldEncounters.interact('marker');return}if(nearest.type==='encounter-clue'){worldEncounters.interact('clue');return}if(nearest.type==='shipment'){shipmentAdventure.interact(nearest.shipmentKey);return}if(nearest.merchantKey==='blacksmith'){shipmentAdventure.interact('tovan');return}if(nearest.questHook==='shipment'||/Mara/i.test(nearest.label||'')){const stage=shipmentAdventure.stage;if(stage==='tracking'||stage==='wagon_found'||stage==='not_started'){shipmentAdventure.interact('mara');return}}if(nearest.type==='merchant'||nearest.merchantKey){openMerchantTrade(nearest.merchantKey);return}showToast(identifyItem(nearest));if(nearest.type==='npc'){setTimeout(()=>talkToNPC(nearest),420);return}if(nearest.message)setTimeout(()=>showToast(nearest.message),650)}
const doorRaycaster=new THREE.Raycaster(),doorPointer=new THREE.Vector2();let doorTapStart=null;
renderer.domElement.addEventListener('pointerdown',e=>{doorTapStart={x:e.clientX,y:e.clientY}});
renderer.domElement.addEventListener('pointerup',e=>{if(!gameStarted||!doorTapStart)return;const moved=Math.hypot(e.clientX-doorTapStart.x,e.clientY-doorTapStart.y);doorTapStart=null;if(moved>14)return;const rect=renderer.domElement.getBoundingClientRect();doorPointer.set((e.clientX-rect.left)/rect.width*2-1,-((e.clientY-rect.top)/rect.height)*2+1);doorRaycaster.setFromCamera(doorPointer,camera);const hit=doorRaycaster.intersectObjects(buildingDoors,false)[0];if(hit?.object?.userData?.worldGateway){enterPrivateWorld();return}if(hit?.object?.userData?.buildingId)enterBuilding(hit.object.userData.buildingId,hit.object.userData.buildingLabel)});
function isBlocked(x,z){return blockedByWorld(x,z,{bridgeBuilt,obstacles:blockers});}
function updatePlayer(dt,t){
 const rawX=joystickX+(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0);
 const rawY=joystickY+(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0);
 const input=walkInputFromScreen(rawX,rawY,13,13);
 const strength=input.strength;
 if(strength>.02){
  desired.set(input.x*5.2,0,input.z*5.2);
  velocity.lerp(desired,Math.min(1,dt*12));
 }else velocity.lerp(new THREE.Vector3(),Math.min(1,dt*14));
 if(velocity.length()<.04)velocity.set(0,0,0);
 const oldX=player.position.x,oldZ=player.position.z;
 const next=moveWithSlide(oldX,oldZ,velocity.x*dt,velocity.z*dt,isBlocked);
 player.position.set(next.x,0,next.z);
 const moved=Math.hypot(next.x-oldX,next.z-oldZ);
 if(moved>.001)player.rotation.y=Math.atan2(next.x-oldX,next.z-oldZ);
 // Sliding into a map edge should not continuously accelerate the character.
 if(moved<.001&&strength>.05)velocity.multiplyScalar(.45);
 const insideGateway=bridgeBuilt&&isInsideWorldGateway(player.position.x,player.position.z);
 if(insideGateway&&gatewayWalkArmed){gatewayWalkArmed=false;enterPrivateWorld();}
 else if(!insideGateway&&Math.hypot(player.position.x-WORLD_GATEWAY.x,player.position.z-WORLD_GATEWAY.z)>2.2)gatewayWalkArmed=true;
 animateHumanoid(player,moved>.001,t,1.12);
 cameraTarget.copy(player.position).add(new THREE.Vector3(13,15.5,13));
 camera.position.lerp(cameraTarget,Math.min(1,dt*3.5));
 camera.lookAt(player.position.x,.7,player.position.z);
}
function updateNPCs(t,dt){for(const n of npcs){const dx=n.target.x-n.object.position.x,dz=n.target.z-n.object.position.z,dist=Math.hypot(dx,dz),moving=dist>.14;if(moving){const step=Math.min(dist,Math.max(.01,dt)*1.35);n.object.position.x+=dx/dist*step;n.object.position.z+=dz/dist*step;n.object.rotation.y=Math.atan2(dx,dz);}else{n.object.position.x=n.target.x+Math.cos(t*.00035+n.phase)*.12;n.object.position.z=n.target.z+Math.sin(t*.0003+n.phase)*.12;}animateHumanoid(n.object,moving,t,.82);if(!moving&&n.object.userData.rig&&/forge|working metal|herb|sorting|serving|supplies|tending/i.test(n.activity||'')){const r=n.object.userData.rig,a=Math.sin(t*.01+n.phase);r.armR.rotation.x=-.45-a*.72;r.armL.rotation.x=.18+a*.25;}}}
function updateNearest(){let best=null,dist=Infinity;for(const i of interactables){if(!i.object.visible)continue;const d=player.position.distanceTo(i.object.position);if(d<i.radius&&d<dist){best=i;dist=d}}nearest=best;promptEl.hidden=!nearest;if(nearest){const stage=shipmentAdventure.stage;const maraQuest=(nearest.questHook==='shipment'||/Mara/i.test(nearest.label||''))&&(stage==='tracking'||stage==='wagon_found'||stage==='not_started');promptEl.textContent=nearest.type==='gateway'?'Walk through or interact · Enter My World':nearest.type==='resource'?(nearest.plantInfo?`Inspect ${nearest.label}${Number.isFinite(nearest.remaining)?` · ${nearest.remaining} harvestable`:''}`:`Gather ${nearest.label}${Number.isFinite(nearest.remaining)?` · ${nearest.remaining} left`:''}`):nearest.type==='encounter'?`Investigate ${nearest.label}`:nearest.type==='encounter-clue'?`Inspect clue · ${nearest.label}`:nearest.type==='shipment'?`Inspect ${nearest.label} · Shipment quest`:nearest.merchantKey==='blacksmith'?`Talk to ${nearest.label} · Quest / Trade`:maraQuest?`Talk to ${nearest.label} · Shipment rumor`:nearest.type==='merchant'||nearest.merchantKey?`Trade with ${nearest.label}`:nearest.type==='npc'?`Talk to ${nearest.label}`:nearest.type==='building'?(Number(nearest.level||1)>=2?`Enter ${nearest.label} · Level ${Number(nearest.level||1)}`:`Upgrade ${nearest.label} to Level 2 to enter`):`Inspect ${nearest.label}`}}
function resize(){resizeRetroViewport(renderer,camera,worldEl.clientWidth,worldEl.clientHeight,hybridPresenter)}window.addEventListener('resize',resize);resize();const clock=new THREE.Clock();function animate(t){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);if(gameStarted){updatePlayer(dt,t);updateNPCs(t,dt);updateRemotePlayers(dt,t);updateCreatures(t,dt);updateWeatherVisuals(dt,t);updateNearest();elapsedWorldMinutes+=dt*2;clockEl.textContent=formatTime(elapsedWorldMinutes);if(t-lastSave>4000){saveState();lastSave=t}}hybridPresenter.render(scene,camera)}requestAnimationFrame(animate);deviceSessionPromise=resolveDeviceSession();deviceSessionPromise.then(refreshWalkingAvatar).catch(()=>{});const resumeFrom=new URLSearchParams(location.search).get('from');if(shouldAutoResumePublicWorld(resumeFrom)&&state.playerName)deviceSessionPromise.then(()=>startGame());
window.addEventListener('gptworld:cross-river',e=>{const x=Number(e.detail?.x),z=Number(e.detail?.z);if(!Number.isFinite(x)||!Number.isFinite(z))return;player.position.set(x,0,z);velocity.set(0,0,0);state.x=x;state.z=z;saveState()});
window.addEventListener('gptworld:bridge-state',e=>setBridgeBuilt(Boolean(e.detail?.complete)));
window.addEventListener('gptworld:npc-life',e=>{const routines=e.detail?.routines||{};for(const n of npcs){const r=routines[n.label];if(!r)continue;const x=Number(r.x),z=Number(r.z);if(Number.isFinite(x)&&Number.isFinite(z))n.target.set(x,0,z);n.activity=String(r.activity||'');n.location=String(r.location||'');n.role=String(r.role||'Resident');n.reason=String(r.reason||'routine');n.needs=r.needs||{};}});
window.addEventListener('gptworld:render-entities',e=>applyRenderEntities(e.detail||[]));
window.addEventListener('gptworld:town-demand',e=>{window.__gptworldDemand=e.detail||{};});
window.GPTWorldEngine=Object.freeze({renderEntities:applyRenderEntities,refreshResources:refreshResourceNodes,refreshWorld:refreshSharedState});
refreshSharedState();refreshResourceNodes();refreshTownBuildingLevels();setInterval(syncPresenceFast,650);setInterval(refreshSharedState,800);setInterval(refreshResourceNodes,5000);setInterval(refreshTownBuildingLevels,15000);window.addEventListener('focus',()=>{refreshResourceNodes();refreshSharedState();refreshTownBuildingLevels();syncPresenceFast()});

