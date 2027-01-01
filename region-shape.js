/* V100 RC3: abstract board-shape rules. Independent of place names, terrain,
   units and real-world distances. All changes are proposals, not state writes. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.__V100_REGION_SHAPE__=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
const sides=['red','blue'],valid=s=>s==='red'||s==='blue',other=s=>s==='red'?'blue':'red';
const origin=c=>c?.initialOriginalOwner||c?.originalOwner;
const owner=c=>c?.owner;
function settings(resolution){
  // Board ring counts, not a real-world length. Increase the allowance on finer boards.
  const r=Number(resolution),scale=Number.isFinite(r)&&r>=0?Math.max(1,Math.min(3,Math.round(Math.pow(7,(r-5)/2)))):1;
  return {coreRadius:2*scale,maxDepth:7*scale,maxPocket:Math.min(320,64*scale*scale)};
}
const adjacent178=new WeakMap();
function graph(cells,neighbors,read=id=>owner(cells[id])){
  return {read,ns(id){const raw=neighbors(id);if(!Array.isArray(raw))return [];
   let clean=adjacent178.get(raw);if(!clean||clean.id!==id){clean={id,ids:[...new Set(raw.filter(x=>x!==id))]};adjacent178.set(raw,clean);}return clean.ids;}};
}
// V115: the shape reference is relative to the playable board, not an
// imaginary full land plane. A missing grid entry is a hard board boundary,
// never an opponent or a newly created tile. Explicit neutral/unknown owners
// still cannot satisfy the same-color check. Require a complete H3 neighbor
// provider (5 for a pentagon, 6 for a hexagon) and actual adjacent board cells.
function createCoreCheck(cells,neighbors,read=id=>owner(cells[id])){
  const g=graph(cells,neighbors,read),memo=new Map();
  function solid(id,side,depth){
    if(!valid(side)||!cells[id]||g.read(id)!==side)return false;
    if(depth===0)return true;
    const key=side+':'+depth;
    if(!memo.has(key))memo.set(key,new Map());
    const m=memo.get(key);if(m.has(id))return m.get(id);
    const ns=g.ns(id),present=ns.filter(n=>cells[n]!=null);
    const yes=ns.length>=5&&present.length>0&&present.every(n=>solid(n,side,depth-1));
    m.set(id,yes);return yes;
  }
  return solid;
}
// Compare proposed new colors to a substantial existing region rather than only
// the number of like-colored neighbors at a single vertex. No old cells erased.
function limitExtensions(cells,before,changed,rejected,neighbors,opts={}){
  const {coreRadius,maxDepth:normalDepth}=settings(opts.resolution),maxDepth=opts.balanced?Math.max(coreRadius+1,Math.ceil(normalDepth*.55)):normalDepth, initial=new Set(rejected), out=new Set(initial);
  const read=id=>out.has(id)?(before[id]||owner(cells[id])):owner(cells[id]);
  for(let pass=0;pass<2;pass++){
    const proposed=new Set(),g=graph(cells,neighbors,read);
    for(const side of sides){
      const candidates=new Set([...(changed[side]||[])].filter(id=>!out.has(id)&&g.read(id)===side));if(!candidates.size)continue;
      // Only established ownership may seed a reference region. Proposed
      // changes cannot manufacture a core while being validated.
      const solid=createCoreCheck(cells,neighbors,id=>before[id]===g.read(id)?before[id]:undefined);
      // A bounded, multi-source local search visits each relevant cell once.
      const local=new Map(),q=[];for(const id of candidates){local.set(id,0);q.push(id);}
      for(let i=0;i<q.length;i++){const id=q[i],d=local.get(id);if(d>=maxDepth)continue;for(const n of g.ns(id))if(g.read(n)===side&&!local.has(n)){local.set(n,d+1);q.push(n);}}
      const dist=new Map(),front=[];
      for(const id of local.keys()){
        // Original home cells can be irregular without being treated as a new extension.
        // Newly proposed non-home cells cannot manufacture their own reference base.
        if(origin(cells[id])===side||(!candidates.has(id)&&before[id]===side&&cells[id]?.isLandingCell&&cells[id]?.landingOwner===side)||(!candidates.has(id)&&solid(id,side,coreRadius))){dist.set(id,0);front.push(id);}
      }
      // Old saves without origin metadata and without a solid base are ambiguous.
      // Do not introduce a blanket veto on their first edit.
      if(!front.length&&!q.some(id=>valid(origin(cells[id]))))continue;
      for(let i=0;i<front.length;i++){const id=front[i],d=dist.get(id);if(d>=maxDepth)continue;for(const n of g.ns(id))if(local.has(n)&&!dist.has(n)&&g.read(n)===side){dist.set(n,d+1);front.push(n);}}
      for(const id of candidates)if(!dist.has(id))proposed.add(id);
    }
    if(!proposed.size)break;for(const id of proposed)out.add(id);
  }
  // A rejected bridge must not leave a new detached fragment. Repeat because
  // restoring one color can remove a bridge of the other color.
  for(let pass=0;pass<2;pass++){
    const g=graph(cells,neighbors,read),extra=[];
    for(const side of sides){const set=new Set([...(changed[side]||[])].filter(id=>!out.has(id)&&g.read(id)===side)),seen=new Set(),q=[];
      for(const id of set)if(g.ns(id).some(n=>!set.has(n)&&g.read(n)===side)){seen.add(id);q.push(id);}
      for(let i=0;i<q.length;i++)for(const n of g.ns(q[i]))if(set.has(n)&&!seen.has(n)){seen.add(n);q.push(n);}
      for(const id of set)if(!seen.has(id))extra.push(id);
    }
    if(!extra.length)break;extra.forEach(id=>out.add(id));
  }
  return [...out].filter(id=>!initial.has(id));
}
// Find small, genuinely closed connected regions. Missing/neutral neighbors,
// original independent regions, protected markers, and whole colors are kept.
function closedRegions(cells,neighbors,opts={}){
  const g=graph(cells,neighbors),counts={red:0,blue:0},seen=new Set(),large=new Set(),result=[],protectedIds=new Set((opts.protectedIds||[]).filter(Boolean));
  const {maxPocket}=settings(opts.resolution);
  for(const c of Object.values(cells))if(valid(owner(c)))counts[owner(c)]++;
  const caps={};for(const s of sides)caps[s]=Math.min(maxPocket,Math.max(12,Math.round(counts[s]*.025)),Math.max(0,counts[s]-1));
  for(const seed of (opts.seedIds||Object.keys(cells))){const side=g.read(seed);if(!valid(side)||seen.has(seed))continue;
    const q=[seed];seen.add(seed);let enclosed=true,changedFromOriginal=false,protectedRegion=false,boundary=0,oversized=false;
    for(let i=0;i<q.length;i++){
      // A connected witness with more than cap cells is sufficient. Cache its
      // members so later frontier seeds can stop as soon as they reach it.
      if(q.length>caps[side]){oversized=true;break;}
      const id=q[i],ns=g.ns(id);if(protectedIds.has(id))protectedRegion=true;
      if(ns.length<5)enclosed=false;
      if(valid(origin(cells[id]))&&origin(cells[id])!==side)changedFromOriginal=true;
      for(const n of ns){const o=g.read(n);if(o===side){if(large.has(n)){oversized=true;break;}if(!seen.has(n)){seen.add(n);q.push(n);}}else if(o===other(side)){boundary++;if(origin(cells[n])===side)changedFromOriginal=true;}else enclosed=false;}
      if(oversized)break;
    }
    if(oversized||q.length>caps[side]){for(const id of q)large.add(id);continue;}
    if(enclosed&&boundary>0&&changedFromOriginal&&!protectedRegion)result.push({from:side,to:other(side),ids:q.slice().sort()});
  }
  // A board-only narrow-connector rule: a single recent-adjacent connector can
  // be merged only when the resulting small lobe is completely closed and the
  // other lobe is demonstrably too large for the small-region rule. Never bridge
  // a wider open indentation or use a chain of speculative connector changes.
  const recent=new Set((opts.recentIds||[]).filter(id=>cells[id])),connectors=new Set();
  for(const id of recent)for(const n of g.ns(id))if(cells[n])connectors.add(n);
  function probe(start,gate,side,cap){
    const ids=[start],seenLocal=new Set(ids);let enclosed=true,altered=false,protectedRegion=false;
    for(let i=0;i<ids.length;i++){
      if(ids.length>cap)return {overflow:true};
      const id=ids[i],ns=g.ns(id);if(ns.length<5)enclosed=false;if(protectedIds.has(id))protectedRegion=true;
      if(valid(origin(cells[id]))&&origin(cells[id])!==side)altered=true;
      for(const n of ns){if(n===gate)continue;const o=g.read(n);if(o===side){if(!seenLocal.has(n)){seenLocal.add(n);ids.push(n);}}else if(o===other(side)){if(origin(cells[n])===side)altered=true;}else enclosed=false;}
    }
    return {overflow:false,ids,seen:seenLocal,enclosed,altered,protectedRegion};
  }
  // Cap the number of probes so the optional connector check stays bounded.
  let probes=0;
  for(const gate of [...connectors].sort()){
    const side=g.read(gate),cap=caps[side];if(!valid(side)||cap<2||protectedIds.has(gate))continue;
    const ns=g.ns(gate),friendly=ns.filter(n=>g.read(n)===side);
    if(ns.length<5||friendly.length!==2||ns.some(n=>!valid(g.read(n)))||!ns.some(n=>recent.has(n)&&g.read(n)===other(side)))continue;
    if(probes>=128)break;probes++;
    const a=probe(friendly[0],gate,side,cap-1),b=probe(friendly[1],gate,side,cap-1);
    const small=a.overflow&&!b.overflow?b:b.overflow&&!a.overflow?a:null;
    if(!small||!small.enclosed||!small.altered||small.protectedRegion||small.seen.has(a===small?friendly[1]:friendly[0]))continue;
    result.push({from:side,to:other(side),ids:[gate,...small.ids].sort(),connector:true});
  }
  // Select against a single snapshot; overlapping or opposing adjacent regions
  // must not flip together. Do not iteratively close new gaps in the same tick.
  const all=new Set(result.flatMap(x=>x.ids)),used=new Set();let remain={...counts};const chosen=[];let connectorCount=0;
  for(const region of result.sort((a,b)=>Number(!!a.connector)-Number(!!b.connector)||a.ids.length-b.ids.length||a.ids[0].localeCompare(b.ids[0]))){
    if(region.connector&&connectorCount>=4)continue;
    if(region.ids.some(id=>used.has(id)||g.ns(id).some(n=>g.read(n)===region.to&&all.has(n))))continue;
    if(remain[region.from]-region.ids.length<1)continue;
    remain[region.from]-=region.ids.length;chosen.push(region);region.ids.forEach(id=>used.add(id));if(region.connector)connectorCount++;
  }
  return chosen;
}
// V143: game-board pocket lifecycle. All positions are abstract cell IDs.
// A complete ring has no missing or non-participating boundary neighbors.
// V144: only newly formed components of at least six board cells are timed.
// A qualified component retains its timer as it shrinks; old small V143
// locks without the qualification marker are released on refresh.
const MIN_TIMED_POCKET_CELLS=6;
function pocketTracker(cells,neighbors,teams,tick){
 const g=graph(cells,neighbors),locked=new Set(),stamp=Math.max(0,Math.floor(Number(tick)||0));
 const team=s=>teams[s]||{},anchor=(id,s)=>id===team(s).headquartersCell||id===team(s).capitalCell;
 function fullProbe(seed,side,seen,stopEarly=false){
   const q=[seed];seen.add(seed);let closed=true,boundary=0,protectedRegion=false,altered=false;
   for(let i=0;i<q.length;i++){
     const id=q[i],ns=g.ns(id);if(anchor(id,side))protectedRegion=true;if(ns.length<5)closed=false;if(origin(cells[id])===other(side)||cells[id]._pocketTimed===true)altered=true;
     for(const n of ns){const o=g.read(n);if(o===side){if(!seen.has(n)){seen.add(n);q.push(n);}}else if(o===other(side)){boundary++;if(origin(cells[n])===side)altered=true;}else closed=false;}
     if(stopEarly&&(!closed||protectedRegion||q.length>=Math.max(1,team(side).controlledCells||0)))return null;
   }
   return closed&&altered&&boundary>0&&!protectedRegion&&q.length<Math.max(1,team(side).controlledCells||0)?q:null;
 }
 const roots={red:[team('red').headquartersCell,team('red').capitalCell],blue:[team('blue').headquartersCell,team('blue').capitalCell]};
 let cuts=[],first=true,prior=new Set();
 function mark(ids,side){
  if(window.__WORLD180__.screen(cells,ids,side,neighbors,stamp))return;
  let since=stamp,old=false;
  for(const id of ids){
   const c=cells[id];
   if(c._pocketTimed&&c._pocketOwner===side&&Number.isFinite(c._pocketSince)&&c._pocketSince<=stamp){
    old=true;since=Math.min(since,c._pocketSince);
   }
  }
  if(!old&&ids.length<MIN_TIMED_POCKET_CELLS)return;
  for(const id of ids){const c=cells[id];c._pocketOwner=side;c._pocketSince=since;c._pocketTimed=true;locked.add(id);}
 }
 function refresh(){
   const grid=window.__GRID178__.scan(cells,neighbors);
   const check=first?grid.ids:prior;first=false;
   locked.clear();prior=new Set();
   cuts=window.__GRID178__.classify(grid,cells,roots).cuts;
   for(const p of cuts){
    mark(p.ids,p.side);
    for(const id of p.ids)prior.add(id);
   }
   for(const id of check){
    const c=cells[id];
    if((c._pocketTimed||c._pocketOwner!==undefined)&&!locked.has(id))c._pocketTimed=c._pocketOwner=c._pocketSince=undefined;
    if((c._screen180||c._confirmed180||c._pocketDays)&&!prior.has(id))window.__WORLD180__.clear(c);
   }
   return locked;
 }
 // When a normal cell change separates a component, identify it immediately,
 // before another normal capture can erase the newly formed ring.
 function note(id,old){const c=cells[id];if(c){delete c._pocketOwner;delete c._pocketSince;delete c._pocketTimed;}locked.delete(id);if(valid(c?.owner)&&g.ns(id).some(n=>locked.has(n)&&g.read(n)===c.owner))refresh();if(!valid(old))return;
   const ns=g.ns(id),same=ns.filter(n=>g.read(n)===old);if(!same.length)return;
   const ring=new Set(same),connected=new Set([same[0]]),todo=[same[0]];
   for(let i=0;i<todo.length;i++)for(const n of g.ns(todo[i]))if(ring.has(n)&&!connected.has(n)){connected.add(n);todo.push(n);}
   if(connected.size===same.length&&ns.length>=5&&ns.every(n=>valid(g.read(n)))&&!anchor(id,old))return;
   const seen=new Set();for(const n of same){if(seen.has(n)||locked.has(n))continue;const q=fullProbe(n,old,seen,true);if(q){mark(q,old);for(const k of q)prior.add(k);}}
 }
 refresh();return {refresh,note,locked,rail211:new Map(),cut200:id=>prior.has(id),
 parts193:()=>cuts.filter(p=>!cells[p.ids[0]]?._screen180),screens193:()=>cuts.filter(p=>cells[p.ids[0]]?._screen180),canCapture:id=>!locked.has(id),age:id=>locked.has(id)?stamp-cells[id]._pocketSince:-1,ready:id=>locked.has(id)&&stamp-cells[id]._pocketSince>=1};
}
// Recognize one-cell connectors by actual graph connectivity, not local degree
// or whether the board boundary is a different player or absent. Bounded probes
// fail closed on uncertainty; no change is made by this routine.
function oneCellClosures(cells,neighbors,teams,opts={}){
 const grid=window.__GRID178__.scan(cells,neighbors),{ids,n,ptr,edges,degree,origins,owners}=grid,out=[];
 const candidates=opts.ids||ids,limit=Math.max(10000,Math.min(300000,n*12));
 const mem=grid.cut187??={queue:new Int32Array(n),mark:new Uint32Array(n),serial:0};
 const {queue,mark}=mem;
 let work=0;
 for(const gate of candidates){
  if(work>=limit)break;
  const at=ptr.get(gate),color=owners[at];if(!color||!grid.frontMask193[at])continue;
  const side=color===1?'red':'blue',to=other(side),team=teams[side];
  if(gate===team?.headquartersCell||gate===team?.capitalCell||degree[at]<5)continue;
  const c=cells[gate];
  if(opts.tick&&(c._screen180||c._pocketTimed||c.supplyMode==='pocket'||window.__WORLD180__.keep186(cells,gate,to,opts.tick,neighbors)))continue;
  const same=[];let foe=0,changed=origins[at]===3-color;
  for(let k=6*at;k<6*at+degree[at];k++){
   const b=edges[k];if(b<0)continue;
   if(owners[b]===color)same.push(b);
   else if(owners[b]){foe++;if(origins[b]===color)changed=true;}
  }
  if(same.length<2||!foe)continue;
  // A connected local ring proves this cell is not a bridge.
  let count=1;
  for(let i=0;i<count;i++){
   const a=same[i];
   for(let j=count;j<same.length;j++){
    let touches=false;
    for(let k=6*a;k<6*a+degree[a];k++)if(edges[k]===same[j]){touches=true;break;}
    if(touches){const x=same[count];same[count++]=same[j];same[j]=x;}
   }
  }
  if(count===same.length)continue;
  const cap=Math.max(1,Math.min(2048,Math.floor((team?.controlledCells||0)/2)));
  let best=Infinity;
  const visited=new Set();
  for(const seed of same){
   if(visited.has(seed)||work>=limit)continue;
   if(++mem.serial>=4294967295){mark.fill(0);mem.serial=1;}
   const stamp=mem.serial;
   let head=0,tail=1,altered=changed,protectedPart=false,boundary=false,linked=1;
   queue[0]=seed;mark[seed]=stamp;
   while(head<tail&&tail<=cap&&work++<limit&&linked<same.length){
    const a=queue[head++],id=ids[a];
    if(id===team?.headquartersCell||id===team?.capitalCell)protectedPart=true;
    if(origins[a]===3-color)altered=true;
    for(let k=6*a;k<6*a+degree[a];k++){
     const b=edges[k];if(b<0||b===at||mark[b]===stamp)continue;
     if(owners[b]===color){
      mark[b]=stamp;queue[tail++]=b;
      if(same.includes(b))linked++;
     }else if(owners[b]){boundary=true;if(origins[b]===color)altered=true;}
    }
   }
   if(linked===same.length)break;
   if(head<tail||tail>cap)continue;
   for(const a of same)if(mark[a]===stamp)visited.add(a);
   if(!protectedPart&&altered&&boundary&&tail<best)best=tail;
  }
  if(best!==Infinity)out.push({id:gate,from:side,to,size:best});
 }
 return out.sort((a,b)=>b.size-a.size||a.id.localeCompare(b.id));
}
// Isolated playable components: outside-board and neutral neighbors are walls,
// not same-owner connections. Keep legitimate landing footholds and untouched islands.
function sweepable(cells,neighbors,teams){
 const grid=window.__GRID178__.scan(cells,neighbors);
 const r={red:[teams.red?.headquartersCell,teams.red?.capitalCell],blue:[teams.blue?.headquartersCell,teams.blue?.capitalCell]};
 return window.__GRID178__.classify(grid,cells,r).cuts.filter(p=>!cells[p.ids[0]]._screen180);
}
// Finish only tiny edge remnants immediately beside a committed change in the
// current tick. Missing and neutral tiles never count as capturable or friendly.
function edgeRemnant(cells,neighbors,id,side,tracker,conservative=false){
 const g=graph(cells,neighbors);
 if(!valid(side)||g.read(id)!==other(side)||cells[id]?._screen180||tracker&&!tracker.canCapture(id))return false;
 const ns=g.ns(id);if(ns.length<5)return false;
 const f=ns.filter(n=>g.read(n)===side).length,e=ns.filter(n=>g.read(n)===other(side)).length,edge=ns.some(n=>!valid(g.read(n)));
 return conservative?edge&&f>=2&&e<=1&&f>=2*e:edge?f>=2&&e<=2&&f>=e+1:f>=4&&e<=2;
}
function edgeRemnants(cells,neighbors,recent,tracker,conservative=false,retryIds=[]){
 const g=graph(cells,neighbors),out=[],used=new Set();
 function add(id,side){if(used.has(id)||!edgeRemnant(cells,neighbors,id,side,tracker,conservative))return;used.add(id);out.push({id,to:side,from:other(side)});}
 for(const id of recent){const side=g.read(id);if(valid(side))for(const n of g.ns(id))add(n,side);}
 // Retry only previously altered board edges. An untouched initial border is not a remnant.
 for(const id of retryIds){const side=g.read(id);if(!valid(side)||used.has(id))continue;
  const altered=n=>valid(origin(cells[n]))&&origin(cells[n])!==g.read(n);
  if(altered(id)||g.ns(id).some(n=>g.read(n)===other(side)&&altered(n)))add(id,other(side));
 }
 return out;
}
function retryEdges(grid,tick,limit=2048){
 const out=[];for(const side of sides){const ids=grid.front[side]||[],take=Math.min(ids.length,limit),start=ids.length?(Math.max(0,tick-1)*limit)%ids.length:0;
  for(let i=0;i<take;i++)out.push(ids[(start+i)%ids.length]);}
 return out;
}
return Object.freeze({settings,createCoreCheck,limitExtensions,closedRegions,pocketTracker,oneCellClosures,sweepable,edgeRemnants,edgeRemnant,retryEdges});
});
