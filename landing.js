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
  for(const id of coast){const c=cells[id];if(c?.owner===side&&c.supplyConnected!==false&&c.supplyMode!=='pocket'&&c.supplyMode!=='landing'&&(!local214||local214.live(side,id)))sources.push(id);else if(c?.owner===foe)targets.push(id);}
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
// Independent islands are not an automatic invitation to open a new front.
// Require either a world without any active contact, or a sustained advantage
// alongside an existing mainland push. Manual orders always go first.
function planBatch(args){
 const {cells,neighbors,preferred,hasContact,disabled,autoPaused,phase,turn=0}=args;
 if(disabled)return [];
 const manual=manualEntries(args);if(manual.length||args.allowAutomatic===false)return manual;
 const team=args[preferred],enemy=other(preferred);
 if(!(team?.activeTroops>0)||autoPaused?.[preferred])return [];
 const since=turn+1-(team.lastLanding212??-1000);
 if(hasContact){
  if(turn<8||turn%4||since<16||args.balanced||phase?.opening||phase?.balanced||
    (phase?.leader216||phase?.side||preferred)!==preferred||!(args.ratio>=1.55))return [];
 }else if(since<4)return [];
 if(activeGroups(cells,neighbors,preferred))return [];
 const options={...args,skipGate:true,autoPaused:{...autoPaused,[enemy]:true}};
 const viable=id=>cells[id]?.owner===enemy&&origin(cells[id])===enemy;
 const recent=id=>team.lastBeach219&&since<24&&args.distance(id,team.lastBeach219)<80;
 if(!hasContact){
  // Prefer a substantial component when the map contains tiny detached pixels.
  const regions=boardRegions(cells,neighbors);
  let largest=0;
  for(const id of args.coast)if(viable(id))largest=Math.max(largest,regions.get(id)?.remaining||0);
  const goal=id=>viable(id)&&(regions.get(id)?.remaining||0)>=Math.min(12,largest);
  let p=plan({...options,eligible:id=>goal(id)&&!recent(id)});
  if(!p&&since>=8)p=plan({...options,eligible:goal});
  if(!p&&since>=8)p=plan(options);
  return p?[p]:[];
 }
 const main=args.mainland(enemy),contact=[];
 let lost=0,gains=0;
 for(const id in cells){
  const c=cells[id];
  if(origin(c)===preferred&&c.owner===enemy)lost++;
  if(c.owner===preferred&&main.has(id)&&c.supplyConnected!==false&&c.supplyMode!=='landing'){
   gains++;
   if(args.coast.has(id))contact.push(id);
  }
 }
 if(!contact.length||gains<Math.max(5,lost*2))return [];
 // A secondary landing may not start from a beachhead or occupy a
 // disconnected island while the mainland battle is still in progress.
 const eligible=id=>main.has(id)&&viable(id)&&!recent(id)&&!args.protectedLanding190?.(id)&&
   contact.some(n=>args.distance(id,n)<=155);
 const p=plan({...options,eligible});
 return p&&p.score<=190?[p]:[];
}
// Give small, still connected beachheads a share of the turn. A group is
// released to ordinary front selection once it links up or has enough area.
function continueGroups(args){
 const {cells,neighbors,tick,captured,preferred,ratio,budget,local214,autoPaused,orders,phase}=args;
 const guards=new Set(),gains={red:0,blue:0},out={guards,gains};
 if(args.disabled||![args.red,args.blue].some(t=>t.lastLanding212!=null))return out;
 const grid=window.__GRID178__.scan(cells,neighbors);
 for(const part of grid.parts){
  if(!part.boundary||part.counts.size)continue;
  const side=part.side,foe=other(side),team=args[side];
  const anchor=part.ids.find(id=>cells[id].isLandingCell&&cells[id].landingOwner===side);
  if(!anchor)continue;
  const c=cells[anchor],age=tick-c._landingTick;
  if(!age||!(team.activeTroops>0))continue;
  const link=cells[c.launch214];
  if(c.launch214&&(!link||link.owner!==side||link.supplyConnected===false||
    link.supplyMode==='pocket'||local214&&!local214.live(side,c.launch214))){
   const launch=c.launch214;
   for(const id of part.ids)if(cells[id].launch214===launch&&cells[id].landingOwner===side)clear(cells[id]={...cells[id]});
   window.__GRID178__.release();
   continue;
  }
  if(part.ids.length>36||!c.supplyConnected||c.supplyMode==='pocket'||autoPaused?.[side]||
    phase?.leader216&&phase.leader216!==side||phase?.manualMode&&phase.side!==side)continue;
  const strength=side===preferred?ratio:1/Math.max(1,ratio);
  if(age<=2&&strength>=.9)guards.add(anchor);
  if(strength<.9||strength<1.25&&age%2===0||part.ids.length>20&&age%3||
     window.__FRONTLINE_ORDERS__.activeAll(orders,side,cells).length)continue;
  const limit=Math.min(strength>=1.85?2:1,limits.cellsPerTurn-captured.size,2-gains[side]);
  const area=new Set(part.ids);
  for(let step=0;step<limit;step++){
   let best=null,weight=-Infinity;
   for(const from of area)for(const id of neighbors(from)){
    const v=cells[id];
    if(!v||v.owner!==foe||v.isCapital||v.isImportantCity||v.isLandingCell||captured.has(id)||
       !budget.allows(side,id,cells,'ordinary')||local214&&(!local214.available(side,id,cells,from)||local214.rel(side,id,cells,from)<.84))continue;
    const adj=neighbors(id),support=adj.filter(n=>area.has(n)).length;
    const score=support*3+adj.filter(n=>cells[n]).length*.35-(v.terrainModifier||1);
    if(score>weight){weight=score;best={id,from}}
   }
   if(!best)break;
   const {id,from}=best,v=cells[id]={...cells[id]};
   clear(v);local214?.claim(side,id,cells,from);v.owner=side;
   v.daysDisconnected=0;v.supplyConnected=true;
   area.add(id);captured.add(id);budget.claim(side);gains[side]++;
   team.controlledCells++;args[foe].controlledCells--;
  }
 }
 if(gains.red||gains.blue)window.__GRID178__.release();
 return out;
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
 side.lastLanding212=tick;side.lastBeach219=p.id;
 window.__GRID178__.release();
 return true;
}
function fresh(c,id,old,tick){return !!(c?.isLandingCell||c?._landingGroup)&&(c.owner==='red'||c.owner==='blue')&&c.landingOwner===c.owner&&c._landingTick===tick&&old===other(c.owner);}
function clear(c){for(const key of ['launch214','isLandingCell','landingOwner','isMainlandLanding','landingOriginCell','_landingTick','_landingGroup'])delete c[key];}
// If every current contact belongs to a sea-supplied component, the live
// power ratio governs the ordinary board move instead of the static score.
function onlyLandingFront(cells,neighbors){let found=false;for(const id of window.__GRID178__.scan(cells,neighbors).front.red){const c=cells[id],s=c.owner;if(s!=='red'&&s!=='blue')continue;for(const n of neighbors(id)){const d=cells[n];if(d?.owner!==other(s))continue;found=true;if(!(c.supplyMode==='landing'&&c.supplyConnected!==false)&&!(d.supplyMode==='landing'&&d.supplyConnected!==false))return false;}}return found;}
return Object.freeze({contact,plan,planBatch,continueGroups,manualEntries,activeGroups,boardRegions,limits,capture,fresh,clear,onlyLandingFront});
});
