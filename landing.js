/* V117: fictional board-game landing rules. Ownership is live, not historical. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.__V116_LANDING__=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
const origin=c=>c?.initialOriginalOwner||c?.originalOwner;
const other=s=>s==='red'?'blue':'red';
function contact(cells,neighbors){return window.__GRID178__.scan(cells,neighbors).front.red.length!==0;}
function plan({cells,neighbors,coast,mainland,distance,red,blue,preferred,hasContact,disabled,random,autoPaused,skipGate=false,eligible,allowRegion,detached214=false,local214}){
 if(disabled)return null;
 const mandatory=!hasContact||detached214;
 if(!mandatory&&!skipGate&&random()>=.035)return null;
 const sides=mandatory?[preferred,other(preferred)]:[preferred];
 for(const side of sides){if(autoPaused?.[side])continue;const own=side==='red'?red:blue,foe=other(side);
  if(!(own.activeTroops>0)||!Object.values(cells).some(c=>c.owner===foe))continue;
  const sources=[],targets=[];
  for(const id of coast){const c=cells[id];if(c?.owner===side&&(!local214||local214.live(side,id)))sources.push(id);else if(c?.owner===foe)targets.push(id);}
  if(!sources.length||!targets.length)continue;
  const occupied=sources.filter(id=>origin(cells[id])===foe),main=mainland(foe),front=hasContact?targets.filter(id=>neighbors(id).some(n=>cells[n]?.owner===side)):[];
  const sampled=ids=>{const step=Math.max(1,Math.ceil(ids.length/120));return ids.filter((_,i)=>i%step===0);};
  const src=sampled(sources),occ=sampled(occupied),fr=sampled(front);
  const near=(id,ids)=>ids.reduce((best,n)=>Math.min(best,distance(id,n)),Infinity);
  let best=null;
  for(const id of targets){if(eligible&&!eligible(id,side)||neighbors(id).some(n=>cells[n]?.owner===side))continue;
   const d=near(id,src);if(!Number.isFinite(d))continue;
   let category=mandatory?'required':null;
   if(!mandatory){if(near(id,occ)<=260)category='occupied';else if(!main.has(id)&&d<=900)category='island';else if(near(id,fr)<=260&&d<=900)category='support';else if(allowRegion?.(id,side)&&d<=900)category='region';if(!category)continue;}
   const rank=(category==='occupied'?0:category==='island'?1:category==='support'?2:category==='region'?3:0),score=d;
   if(!best||rank<best.rank||rank===best.rank&&(score<best.score||score===best.score&&id<best.id))best={id,side,category,rank,score,mainland:main.has(id)};
  }
  if(best){
   best.from214=src.reduce((a,b)=>distance(best.id,a)<=distance(best.id,b)?a:b);
   return best;
  }
 }
 return null;
}
// Game-board concurrency and pacing. Regions use only original tile ownership
// and adjacency; there are no country-specific entries or external data.
const limits=Object.freeze({newPerTurn:2,activePerSide:4,cellsPerTurn:6,groupSize:3});
function boardRegions(cells,neighbors){
 const regions=new Map(),seen=new Set();
 for(const seed of Object.keys(cells)){const side=origin(cells[seed])||cells[seed].owner;if(!['red','blue'].includes(side)||seen.has(seed))continue;
  const ids=[seed];seen.add(seed);let remaining=0,contacted=false,hasEntry=false;
  for(let i=0;i<ids.length;i++){const id=ids[i],c=cells[id];if(c.owner===side){remaining++;if(neighbors(id).some(n=>cells[n]?.owner===other(side)))contacted=true;}else if(c.owner===other(side)&&c.landingOwner===c.owner)hasEntry=true;
   for(const n of neighbors(id)){if(cells[n]&&(origin(cells[n])||cells[n].owner)===side&&!seen.has(n)){seen.add(n);ids.push(n);}}}
  const info={key:seed,side,size:ids.length,remaining,contacted,hasEntry};for(const id of ids)regions.set(id,info);
 }
 return regions;
}
function activeGroups(cells,neighbors,side){
 const seen=new Set();let count=0;
 for(const seed of Object.keys(cells)){if(cells[seed].owner!==side||seen.has(seed))continue;const ids=[seed];seen.add(seed);let entry=false,home=false,front=false;
  for(let i=0;i<ids.length;i++){const id=ids[i],c=cells[id];entry||=c.landingOwner===side&&(c.isLandingCell||c._landingGroup);home||=origin(c)===side;for(const n of neighbors(id)){const o=cells[n]?.owner;if(o===other(side))front=true;else if(o===side&&!seen.has(n)){seen.add(n);ids.push(n);}}}
  if(entry&&!home&&front)count++;
 }
 return count;
}
// User-selected entry tiles use the same board eligibility and shared limits as automatic entries.
function manualEntries(args){
 const {cells,neighbors,coast,manualOrders,disabled}=args;if(disabled||!manualOrders)return [];
 const out=[],used=new Set();
 for(const side of ['red','blue']){
  const team=side==='red'?args.red:args.blue,orders=Array.isArray(manualOrders[side])?manualOrders[side]:manualOrders[side]?[manualOrders[side]]:[];
  if(!(team?.activeTroops>0))continue;
  const units=Array.isArray(team.units)?team.units.filter(u=>u.status!=='destroyed'&&u.strength>0&&!(cells[u.cellId]?.landingOwner===side&&cells[u.cellId]?.owner===side)).length:limits.newPerTurn;
  let available=Math.min(limits.activePerSide-activeGroups(cells,neighbors,side),Math.max(1,units));
  for(const order of orders){if(available<=0||out.length>=limits.newPerTurn)break;const id=order?.landingEntry;
   if(!id||used.has(id)||order.ids?.[0]!==id||cells[id]?.owner!==other(side)||!coast.has(id))continue;
   const available214=[...coast].filter(k=>cells[k]?.owner===side&&(!args.local214||args.local214.live(side,k)));
   if(!available214.length)continue;
   const from214=available214.includes(order.from214)?order.from214:available214.reduce((a,b)=>args.distance(id,a)<=args.distance(id,b)?a:b);
   const candidate={id,side,from214,category:'manual',mainland:args.mainland(other(side)).has(id)};
   if(candidate){candidate.manual190=true;out.push(candidate);used.add(id);available--;}
  }
 }
 return out;
}
function planBatch(args){
 const {cells,neighbors,preferred,hasContact,disabled,random,autoPaused}=args;if(disabled)return [];
 const manual=manualEntries(args);if(manual.length||args.allowAutomatic===false)return manual;
 // A land frontier on one island must not suppress other untouched map components.
 const turn=args.turn||0,scheduled=turn%4===0,roll=hasContact?random():0;
 if(hasContact&&!scheduled&&roll>=.08)return [];
 const sides=[preferred,other(preferred)],footholds={red:[],blue:[]};
 for(const id of args.coast){const k=cells[id]?.owner;if(footholds[k])footholds[k].push(id)}
 if(!footholds.red.length||!footholds.blue.length)return [];
 const regions=boardRegions(cells,neighbors);
 const selected=[],used=new Set();
 for(const side of sides){
  const team=args[side],enemy=other(side);
  if(!(team?.activeTroops>0)||autoPaused?.[side])continue;
  const since=turn+1-(team.lastLanding212??-100);
  if(hasContact&&since<5)continue;
  const free=Math.min(limits.activePerSide-activeGroups(cells,neighbors,side),limits.newPerTurn);
  if(free<=0)continue;
  const options={...args,preferred:side,skipGate:true,autoPaused:{...autoPaused,[enemy]:true}};
  const target=id=>{
   const r=regions.get(id);
   return r&&r.side===enemy&&!r.contacted&&r.remaining>0&&!used.has(r.key);
  };
  // Disconnected components do not depend on a visual unit slot or a chance roll.
  if(!hasContact||scheduled){
   const big=Math.max(4,Math.min(30,Math.ceil((args[enemy].controlledCells||1)*.01)));
   const sizes=[big,2,1];
   for(const size of sizes){
    if(hasContact&&size===1&&turn<8)continue;
    const eligible=id=>target(id)&&regions.get(id).remaining>=size;
    if(!footholds[enemy].some(eligible))continue;
    const p=plan({...options,detached214:true,eligible});
    if(!p)continue;
    p.detached214=true;used.add(regions.get(p.id).key);selected.push(p);break;
   }
  }
  if(!selected.length&&!hasContact){
   const p=plan(options);if(p)selected.push(p);
  }
  // Ordinary supporting attempts keep the original terrain and distance tests.
  if(!selected.length&&hasContact&&(side===preferred||args.balanced)&&
     (roll<.08||scheduled&&turn>=8&&since>=12)){
   const p=plan({...options,eligible:id=>!args.protectedLanding190?.(id),
    allowRegion:id=>{const r=regions.get(id);return r?.side===enemy&&!r.hasEntry&&r.remaining>=40&&r.size>=80}});
   if(p)selected.push(p);
  }
  if(selected.length)break;
 }
 return selected;
}
// First move is a bounded connected game-board region, not a lone tile.
// The actual coast tile is the resource anchor; inland members are not ports.
function capture(cells,p,side,enemy,captured,tick,neighbors,coast,protect190){if(!p||captured.has(p.id)||cells[p.id]?.owner!==other(p.side)||side.id!==p.side||captured.size>=limits.cellsPerTurn)return false;
 const ids=[p.id],chosen=new Set(ids),budget=Math.min(neighbors?limits.groupSize:1,limits.cellsPerTurn-captured.size);
 while(ids.length<budget){const candidates=new Set();for(const id of ids)for(const n of neighbors(id))if(!chosen.has(n)&&cells[n]?.owner===other(p.side)&&!captured.has(n)&&!protect190?.(n))candidates.add(n);
  const rank=id=>neighbors(id).filter(n=>chosen.has(n)).length*2+(coast?.has(id)?1:0)-(p.manual190?0:.55*Math.max(0,(cells[id].terrainModifier||1)-1));
  const next=[...candidates].sort((a,b)=>rank(b)-rank(a)||a.localeCompare(b))[0];if(!next)break;ids.push(next);chosen.add(next);
 }
 for(const id of ids){const c={...cells[id]};clear(c);delete c._bulk208;delete c._usual208;delete c._resourceOwner;delete c._resourceRef;delete c._resourceTick;delete c.supplyMode;delete c.supplyLevel;
  Object.assign(c,{owner:p.side,landingOwner:p.side,isMainlandLanding:p.mainland,landingOriginCell:p.id,_landingTick:tick,_landingGroup:true,supplyConnected:true,daysDisconnected:0});
  if(id===p.id||coast?.has(id))c.isLandingCell=true;
  if(p.from214)c.launch214=p.from214;
  cells[id]=c;side.controlledCells++;enemy.controlledCells--;captured.add(id);
 }
 side.lastLanding212=tick;
 window.__GRID178__.release();
 return true;
}
function fresh(c,id,old,tick){return !!(c?.isLandingCell||c?._landingGroup)&&(c.owner==='red'||c.owner==='blue')&&c.landingOwner===c.owner&&c._landingTick===tick&&old===other(c.owner);}
function clear(c){for(const key of ['launch214','isLandingCell','landingOwner','isMainlandLanding','landingOriginCell','_landingTick','_landingGroup'])delete c[key];}
// If every current contact belongs to a sea-supplied component, the live
// power ratio governs the ordinary board move instead of the static score.
function onlyLandingFront(cells,neighbors){let found=false;for(const id of window.__GRID178__.scan(cells,neighbors).front.red){const c=cells[id],s=c.owner;if(s!=='red'&&s!=='blue')continue;for(const n of neighbors(id)){const d=cells[n];if(d?.owner!==other(s))continue;found=true;if(!(c.supplyMode==='landing'&&c.supplyConnected!==false)&&!(d.supplyMode==='landing'&&d.supplyConnected!==false))return false;}}return found;}
return Object.freeze({contact,plan,planBatch,manualEntries,activeGroups,boardRegions,limits,capture,fresh,clear,onlyLandingFront});
});
