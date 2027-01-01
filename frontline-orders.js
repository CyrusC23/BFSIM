(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.__FRONTLINE_ORDERS__=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
const sides=['red','blue'];
function list(orders,side){const v=orders?.[side];return Array.isArray(v)?v:v?[v]:[];}
function activeOne(o,side,cells){if(!o||!Array.isArray(o.ids)||!o.ids.length)return null;const targets=Array.isArray(o.targets)?o.targets:o.ids;if(o.ids.some(id=>!cells[id]))return null;let next=targets.find(id=>cells[id]&&cells[id].owner!==side);return next?{...o,next}:null;}
function activeAll(orders,side,cells){return list(orders,side).map(o=>({original:o,active:activeOne(o,side,cells)})).filter(x=>x.active);}
function active(orders,side,cells){return activeAll(orders,side,cells)[0]?.active||null;}
// A chained manual route may start on either side within two real board rings of a prior route endpoint.
function chainedStart(start,anchors,cells,neighbors,rings=2){if(!start||!Array.isArray(anchors)||typeof neighbors!=='function')return false;const seen=new Set(),queue=[];for(const order of anchors){const id=order?.ids?.at(-1);if(id&&cells[id]&&!seen.has(id)){seen.add(id);queue.push([id,0]);}}const depth=Math.max(0,Math.min(4,Math.floor(rings)));for(let i=0;i<queue.length;i++){const [id,d]=queue[i];if(id===start)return true;if(d>=depth)continue;for(const nb of neighbors(id)||[])if(cells[nb]&&!seen.has(nb)){seen.add(nb);queue.push([nb,d+1]);}}return seen.has(start);}
function make(side,ids,cells,neighbors,allowEnemyStart=false){if(!sides.includes(side)||!Array.isArray(ids))return null;const route=[];for(const id of ids){if(!cells[id]||!sides.includes(cells[id].owner))return null;if(route.at(-1)===id)continue;if(route.length&& !neighbors(route.at(-1)).includes(id))return null;route.push(id);if(route.length>4096)return null;}if(!route.length||(!allowEnemyStart&&(route.length<2||cells[route[0]].owner!==side))||cells[route.at(-1)].owner===side)return null;return {ids:route,targets:route.filter(id=>cells[id].owner!==side)};}
function target(orders,side,cells,center){const o=active(orders,side,cells);if(!o)return null;const [lat,lng]=center(o.next);const cache=new Map();return id=>{if(!cache.has(id)){const [a,b]=center(id);const dx=((b-lng+540)%360)-180;cache.set(id,(a-lat)**2+(dx*Math.cos(lat*Math.PI/180))**2);}return cache.get(id);};}
function select(front,count,rank){return front.slice().sort((a,b)=>rank(a.id)-rank(b.id)).slice(0,count);}
function prune(orders,cells){const out={};for(const side of sides){const remaining=activeAll(orders,side,cells).map(x=>x.original);if(remaining.length)out[side]=Array.isArray(orders[side])?remaining:remaining[0];}return out;}
// Exclusive order mode uses a local board region, not a one-cell trace.
// The current outstanding waypoint advances with the order. Traverse only real board cells.
function directedRegion(orders,side,cells,neighbors,radius=4){
 const seeds=activeAll(orders,side,cells).map(x=>x.active.next),region=new Set(),queue=[];
 const depth=Math.max(0,Math.min(8,Math.floor(radius)));
 for(const id of seeds)if(sides.includes(cells[id]?.owner)&&!region.has(id)){region.add(id);queue.push([id,0]);}
 for(let i=0;i<queue.length;i++){const [id,d]=queue[i];if(d>=depth)continue;for(const nb of neighbors(id)){if(region.has(nb)||!sides.includes(cells[nb]?.owner))continue;region.add(nb);queue.push([nb,d+1]);}}
 return region;
}
// In mixed mode retain the next-waypoint priority and normal automatic sectors.
// Exclusive mode uses the same ordinary sampler on a bounded local front.
function mix(front,automatic,orders,side,cells,neighbors,count,tick=0,autoPaused=false,pickSectors=null,region=null){
 const active=activeAll(orders,side,cells),limit=Math.min(count,front.length);if(!active.length||!limit)return autoPaused?[]:automatic.slice(0,limit);
 // Pausing AI changes eligible sectors only; selection uses the normal engine sampler.
 if(autoPaused&&typeof pickSectors==='function'){
  const wanted=region||new Set();if(!region)for(const {active:a} of active){wanted.add(a.next);for(const id of neighbors(a.next))wanted.add(id);}
  const eligible=front.filter(c=>wanted.has(c.id));return pickSectors(eligible,Math.min(limit,eligible.length));
 }
 const manualCount=autoPaused?limit:limit===1?(tick%2===0?1:0):Math.min(limit-1,Math.ceil(limit*.6)),used=new Set(),result=[];
 for(let j=0;j<active.length&&result.length<manualCount;j++){const a=active[(j+Math.floor(tick/2))%active.length].active;const near=new Set(neighbors(a.next));const candidate=front.find(c=>!used.has(c.id)&&c.id===a.next)||front.find(c=>!used.has(c.id)&&near.has(c.id));if(candidate){result.push(candidate);used.add(candidate.id);}}
 if(autoPaused)return result;
 for(const c of [...automatic,...front]){if(result.length>=limit)break;if(!used.has(c.id)){result.push(c);used.add(c.id);}}
 return result;
}
// Shared game pacing for both automatic and user-directed sectors. The budget depends
// on front width, board scale and relative game strength, not on number of orders.
function pace(ratio,tick,board,front){const early=tick<5,closeness=Math.max(0,Math.min(1,(ratio-1)/2));const share=(early?.28:.12)+(early?.22:.14)*closeness;const area=(early?.0045:.0025)+(early?.003:.002)*closeness;return Math.max(1,Math.min(Math.ceil(front*share),Math.ceil(board*area)));}

// Game-grid sector scheduling: one bounded priority slot; the rest rotate across
// the ordinary eligible front. No bonus captures, range or depth are granted.
function pickSectors(front,count,options={}){
 const {tick=0,side='red',capital=null,distance,prefer=true,strong=null,recentlyLost=null}=options;
 const ordered=[...new Map(front.filter(c=>c&&c.id).map(c=>[c.id,c])).values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const limit=Math.min(ordered.length,Math.max(0,Math.floor(count)));if(!limit)return [];
 const phase=(((Math.max(0,tick)+1)*0.618033988749895+(side==='blue'?.5:0))%1+1)%1;
 const picked=[];let pool=ordered;
 // With one available slot, leave two out of three rounds to ordinary front rotation.
 // With more slots, capital can receive one slot on alternating rounds.
 if(prefer&&capital&&typeof distance==='function'&&tick%(limit===1?3:2)===0){
  let best=null,bestDist=Infinity;for(const c of ordered){const d=distance(c.id,capital);if(Number.isFinite(d)&&d<bestDist){best=c;bestDist=d;}}
  if(best&&bestDist<=200&&!recentlyLost?.has(best.id)){picked.push(best);pool=ordered.filter(c=>c.id!==best.id);}
 }
 const remaining=limit-picked.length;
 for(let i=0;i<remaining;i++){const lo=Math.floor(i*pool.length/remaining),hi=Math.floor((i+1)*pool.length/remaining);const at=lo+Math.min(hi-lo-1,Math.floor(phase*(hi-lo)));let c=pool[at];
  // Recent reversals reduce repetition only when another eligible ordinary slot exists.
  if(recentlyLost?.has(c.id)){for(let d=1;d<hi-lo;d++){const x=pool[lo+(at-lo+d)%(hi-lo)];if(!recentlyLost.has(x.id)){c=x;break;}}}
  if(strong&&!strong.has(c.id)&&!recentlyLost?.has(c.id)){const pos=pool.indexOf(c,lo);for(let d=1;d<=2;d++){const left=pos-d>=lo?pool[pos-d]:null,right=pos+d<hi?pool[pos+d]:null;if(left&&strong.has(left.id)&&!recentlyLost?.has(left.id)){c=left;break;}if(right&&strong.has(right.id)&&!recentlyLost?.has(right.id)){c=right;break;}}}picked.push(c);}
 return picked;
}
// V177: concentrate small automatic board updates rather than scattering independent tiles.
function batchBudget(quota,credit,cap=Infinity,minimum=4,manual=false){
 quota=Math.max(0,Math.floor(quota)||0);minimum=Math.max(1,Math.min(4,Math.floor(minimum)||4));
 cap=Number.isFinite(cap)?Math.max(0,Math.floor(cap)):Infinity;
 if(manual)return {budget:Math.min(quota,cap),credit:0};
 const total=quota+Math.max(0,Math.min(3,Math.floor(credit)||0));
 if(!quota||Math.min(total,cap)<minimum)return {budget:0,credit:Math.min(minimum-1,total)};
 return {budget:Math.min(total,cap),credit:0};
}
function groups(ids,neighbors){const left=new Set(ids),out=[];while(left.size){const first=left.values().next().value,part=[first];left.delete(first);for(let i=0;i<part.length;i++)for(const nb of neighbors(part[i])||[])if(left.delete(nb))part.push(nb);out.push(part);}return out;}
// Read confirmed historical changes, not uncommitted visual trails or current ownership guesses.
function recentFocus(history,side,cells,neighbors,minimum=1,rounds=3){const result=new Set();if(!Array.isArray(history))return result;
 for(let i=history.length-1;i>=Math.max(1,history.length-rounds);i--){const before=history[i-1]?.cellOwners,after=history[i]?.cellOwners,raw=history[i]?.lastTickCapturedCells;if(!before||!after||!Array.isArray(raw))continue;const ids=new Set(raw.map(x=>String(x).split(':')[0]).filter(id=>before[id]&&before[id]!==side&&after[id]===side&&cells[id]?.owner===side));for(const part of groups(ids,neighbors))if(part.length>=minimum)for(const id of part)result.add(id);}
 return result;
}
function focusedSectors(front,count,options={}){const {cells,neighbors,history,side,focused=false}=options;if(!focused||!cells||typeof neighbors!=='function')return pickSectors(front,count,options);
 const recent=recentFocus(history,side,cells,neighbors,1,4),near=new Set();for(const id of recent)for(const nb of neighbors(id)||[]){near.add(nb);for(const nn of neighbors(nb)||[])near.add(nn);}
 const local=front.filter(c=>near.has(c.id));return pickSectors(local.length?local:front,Math.min(1,count),options);
}
// Final guard: preserve full clusters, real cleanup/landings, explicit orders, and
// continuation of a previously substantial cluster. Reject independent tiny fragments.
function fragmentRejects(cells,beforeOwners,changedBy,rejected,neighbors,options={}){
 const out=new Set(),protectedIds=options.protectedIds||new Set(),landingIds=options.landingIds||new Set(),cleanupIds=options.cleanupIds||new Set();
 const blocked=id=>rejected.has(id)||out.has(id);
 const read=id=>blocked(id)?beforeOwners[id]:cells[id]?.owner;
 const anchored=(part,side)=>part.some(id=>(neighbors(id)||[]).some(n=>n!==id&&beforeOwners[n]===side&&read(n)===side));
 for(const side of sides){const enemy=side==='red'?'blue':'red',minimum=options.minimum?.[side]||4,manual=options.manual?.[side],recent=recentFocus(options.history,side,cells,neighbors,minimum,3);
  const ids=[...(changedBy[side]||[])].filter(id=>!blocked(id)&&read(id)===side);
  for(const part of groups(ids,neighbors)){
   if(part.some(id=>landingIds.has(id)))continue;
   if(!anchored(part,side)){part.forEach(id=>out.add(id));continue;}
   if(part.length>=minimum||part.some(id=>protectedIds.has(id)||cleanupIds.has(id)||manual?.has(id)))continue;
   const local=new Set(part);const adjacentRecent=part.some(id=>(neighbors(id)||[]).some(nb=>nb!==id&&recent.has(nb)&&read(nb)===side));if(adjacentRecent)continue;
   const entire=part.every(id=>(neighbors(id)||[]).every(nb=>beforeOwners[nb]!==enemy||local.has(nb)));if(entire)continue;
   part.forEach(id=>out.add(id));
  }
 }
 // Re-check final components: removing a bridge must not leave an accepted island.
 // This also applies to explicitly marked cells, except independent landing entries.
 for(const side of sides){const ids=[...(changedBy[side]||[])].filter(id=>!blocked(id)&&read(id)===side);
  for(const part of groups(ids,neighbors))if(!part.some(id=>landingIds.has(id))&&!anchored(part,side))part.forEach(id=>out.add(id));
 }
 return [...out];
}
function recentReversals(history,side,cells){const out=new Set(),enemy=side==='red'?'blue':'red';if(!Array.isArray(history))return out;
 for(let i=history.length-1;i>=Math.max(1,history.length-4);i--){const prev=history[i-1]?.cellOwners,next=history[i]?.cellOwners,ids=history[i]?.lastTickCapturedCells;if(!prev||!next||!Array.isArray(ids))continue;for(const raw of ids){if(out.size>=4096)return out;const id=String(raw).split(':')[0];if(prev[id]===side&&next[id]===enemy&&cells[id]?.owner===enemy)out.add(id);}}
 return out;
}
// V156: a quiet round is a normal state of the abstract game board.
function balanced(ratio,effective,previous=false,staticRatio=ratio){const limit=staticRatio<=1.7?(previous?3.2:2.8):(previous?2.8:2.35);return Number.isFinite(ratio)&&Number.isFinite(effective)&&Math.max(ratio,effective)<=limit;}
// V159: abstract board-game rhythm and bounded, reversible progress memory.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const advantageModes=Object.freeze(['auto','red','stalemate','blue']);
const normalizeAdvantage=mode=>advantageModes.includes(mode)?mode:'auto';
// Confirm an advantage across turns. Store it on the recorded phase so
// scrubbing, restarting and changing team values cannot leak a stale lead.
function phase(...args){
 const [tick,,effective,previous,dominant]=args, p=basePhase(...args);
 if(p.manualMode)return p;
 const same=previous?.candidate216===dominant;
 p.candidate216=dominant;
 p.run216=effective>=1.42?(same?(previous.run216||0):0)+1:0;
 if(effective>=1.85||p.run216>=2||previous?.leader216===dominant&&effective>=1.20){
  p.leader216=dominant;
  // The occasional defensive turn is for recovering lost home ground.
  if(p.side!==dominant&&(p.opening||tick%5!==4)){
   p.side=dominant;p.intensity=1;p.opening=false;
  }
 }
 return p;
}
function inBounds216(phase,side,cell){
 return !phase?.leader216||side===phase.leader216||(cell?.initialOriginalOwner||cell?.originalOwner)===side;
}
function basePhase(tick,ratio,effective,previous,dominant,seed,staticRatio=ratio,redRatio=null,manualMode='auto',manualStart=0){
 const mode=normalizeAdvantage(manualMode);
 if(mode!=='auto'){
  const day=Math.max(0,Math.floor(tick)),start=Number.isFinite(manualStart)?Math.max(0,Math.min(day,Math.floor(manualStart))):0,elapsed=day-start;
  // Reuse the bounded local-contest engine; no troop, resource or ownership edits.
  const tug=mode==='stalemate',block=Math.floor(elapsed/(tug?2:5));
  return {version:160,manualMode:mode,balanced:true,opening:false,block,quiet:false,side:tug?(block%2===0?'red':'blue'):mode,intensity:tug?.35:1,momentum:clamp(Number(previous?.momentum)||0,-.7,.7)};
 }
 // Resume the original automatic decision immediately, not a cached manual block.
 if(previous?.manualMode)previous={momentum:previous.momentum};
 const day=Math.max(0,Math.floor(tick)),offset=Math.max(0,day-4),block=Math.floor(offset/5);
 const signed=Number.isFinite(redRatio)&&redRatio>=0?redRatio:dominant==='red'?effective:1/Math.max(1,effective);
 const isBalanced=balanced(ratio,effective,!!previous?.balanced,staticRatio),momentum=clamp(Number(previous?.momentum)||0,-.7,.7);
 const openingDays=signed<.35?1:signed<.7?2:4;
 const opening=day<openingDays&&signed>=.12&&(isBalanced||signed<1);
 if(opening)return {version:160,balanced:isBalanced,opening:true,block:-1,quiet:false,side:'red',intensity:clamp(Math.pow(signed,1.35),.05,1.3),momentum};
 if(!isBalanced)return {version:160,balanced:false,opening:false,block,quiet:false,side:dominant,intensity:1,momentum,openingBoost:day<4&&dominant==='red'&&signed>1?1.12:1};
 let hash=2166136261;for(const ch of String(seed??'')+':160:'+block)hash=Math.imul(hash^ch.charCodeAt(0),16777619);
 hash=Math.imul(hash^(hash>>>16),0x7feb352d);hash=Math.imul(hash^(hash>>>15),0x846ca68b);hash^=hash>>>16;
 const restBias=clamp(previous?.wear190||0,-.16,.16);
 const chance=clamp(.5+Math.log(Math.max(.01,signed))*.24+momentum*.26-restBias,.12,.88);
 const side=previous?.version===160&&previous.balanced&&!previous.opening&&previous.block===block?previous.side:((hash>>>0)/4294967296<chance?'red':'blue');
 const aligned=momentum*(side==='red'?1:-1),intensity=clamp(1+aligned*.5,.65,1.35);
 return {version:160,balanced:true,opening:false,block,quiet:false,side,intensity,momentum};
}
function quietRound(){return false;}
function quietBudget(board,front,intensity=1){if(front<=0||board<=0)return 0;const f=clamp(Number(intensity)||1,.05,1.35);return Math.max(1,Math.min(32,Math.ceil(board*.004*f),Math.ceil(front*.18*f)));}
function phaseOutcome(state,redDelta,board){const gain=clamp((Number(redDelta)||0)/Math.max(1,board*.02),-1,1);return {...state,momentum:clamp((Number(state.momentum)||0)*.91+gain*.12,-.7,.7)};}
function recentChanges(history,rounds=5){const out=new Set();if(!Array.isArray(history))return out;for(let i=history.length-1;i>=Math.max(1,history.length-rounds);i--){const a=history[i-1]?.cellOwners,b=history[i]?.cellOwners;if(!a||!b||a===b)continue;for(const id in b)if(a[id]&&a[id]!==b[id])out.add(id);}return out;}
function correctionBudget(ratio,dominant,contact,phase){const limited=!!contact&&Number.isFinite(ratio)&&ratio>=3;const weak=dominant==='red'?'blue':'red',used={red:0,blue:0};return {weak:limited?weak:null,remaining(side){return limited&&side===weak?Math.max(0,3-used[side]):Infinity;},allows(side,id,cells,kind){if(kind!=='pocket'&&!inBounds216(phase,side,cells[id]))return false;if(!limited||side!==weak)return true;if(used[side]>=3)return false;return kind==='pocket'||kind==='ordinary'||(cells[id]?.initialOriginalOwner||cells[id]?.originalOwner)===side;},claim(side,count=1){used[side]+=Math.max(0,count);}};}
// Pause only after a committed tick completes every pending target for an opted-in side.
function completedSides(before,after){if(before?.status!=='running'||after?.status!=='running'||after.winner||after.tick===before.tick||before.isRecordingVideo||before.replayIndex!=null)return [];return sides.filter(side=>{if(!before.frontlineAutoPaused?.[side]||!before.frontlinePauseOnDone?.[side])return false;const pending=activeAll(before.frontlineOrders,side,before.cells);return pending.length>0&&pending.every(({original})=>(original.targets||original.ids).every(id=>after.cells?.[id]?.owner===side))&&!activeAll(after.frontlineOrders,side,after.cells).length;});}
function capitalTarget(team,cells,disabled=false){const id=team?.capitalCell;return !disabled&&id&&cells[id]?.owner===team.id?id:null;}
return Object.freeze({advantageModes,normalizeAdvantage,completedSides,active,activeAll,list,make,target,select,prune,chainedStart,directedRegion,mix,pace,pickSectors,batchBudget,groups,recentFocus,focusedSectors,fragmentRejects,capitalTarget,recentReversals,balanced,phase,inBounds216,quietRound,quietBudget,phaseOutcome,recentChanges,correctionBudget});
});
