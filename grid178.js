/* Reusable H3 connectivity. Membership changes replace the board object.
   Ownership is checked on every scan, including rollbacks and manual orders. */
(function(w){
'use strict';
let cache=null;
const code=s=>s==='red'?1:s==='blue'?2:0;
const keyset=new WeakMap,other194=new WeakMap;let current194=null;
function turn194(src){
 const ids=keys(src);let dst=other194.get(src);
 if(dst)for(let i=0;i<ids.length;i++){const id=ids[i];if(dst[id]!==src[id]){dst=null;break;}}
 if(!dst){dst={...src};other194.set(src,dst);other194.set(dst,src);keyset.set(dst,ids);}
 current194=dst;return dst;
}

function keys(cells){let ids=keyset.get(cells);if(!ids){ids=Object.keys(cells);keyset.set(cells,ids);}return ids;}
function reset(){cache=null;}
function index(ids,neighbors){
 const n=ids.length,ptr=new Map(ids.map((id,i)=>[id,i])),edges=new Int32Array(n*6).fill(-1),degree=new Uint8Array(n);
 for(let i=0;i<n;i++){
  const id=ids[i];for(const other of neighbors(id))if(other!==id&&degree[i]<6)edges[i*6+degree[i]++]=ptr.get(other)??-1;
 }
 return {ids,n,ptr,edges,degree,owners:new Uint8Array(n),origins:new Uint8Array(n),queue:new Int32Array(n),seen:new Uint8Array(n),parts:null,original:null};
}
function regions(grid,base){
 const {ids,n,edges,degree,queue,seen,origins}=grid,owners=base?origins:grid.owners;
 const parts=[],byId=base?new Map:null,sizes=[],front=base?null:new Uint8Array(n);
 seen.fill(0);
 for(let i=0;i<n;i++){
  if(seen[i]||!owners[i])continue;
  const color=owners[i],side=color===1?'red':'blue',list=[],counts=new Map;
  queue[0]=i;seen[i]=1;let size=1,open=false,invalid=false,altered=false,boundary=0;
  for(let j=0;j<size;j++){
   const at=queue[j],id=ids[at];
   if(base){byId.set(id,sizes.length);(grid.region194??=new Int32Array(n))[at]=sizes.length;}
   else{
    list.push(id);
    if(origins[at]===color){const k=grid.region194[at];counts.set(k,(counts.get(k)||0)+1);}
    else if(origins[at])altered=true;
   }
   if(degree[at]<5)invalid=true;
   for(let e=at*6;e<at*6+degree[at];e++){
    const to=edges[e];if(to<0||!owners[to]){open=true;continue;}
    if(owners[to]===color){if(!seen[to]){seen[to]=1;queue[size++]=to;}}
    else if(!base){front[at]=1;boundary++;if(origins[to]===color)altered=true;}
   }
  }
  if(base)sizes.push(size);else parts.push({side,ids:list,boundary,open,invalid,altered,counts,positions194:queue.slice(0,size)});
 }
 if(base){grid.original={byId,sizes};return;}
 grid.frontMask193=front;grid.parts=parts;grid.front={red:[],blue:[]};
 for(let i=0;i<n;i++)if(front[i])grid.front[owners[i]===1?'red':'blue'].push(ids[i]);
}
function scan(cells,neighbors){
 const ids=keys(cells);let g=cache;
 if(!g||ids.length!==g.n||g.ids!==ids&&ids.some((v,i)=>v!==g.ids[i]))g=cache=index(ids,neighbors);
 g.ids=ids;const refs=g.refs193??=new Array(g.n);
 const again=current194===cells&&g.current194===cells;g.current194=current194===cells?cells:null;
 let changed=!g.parts,reset=!g.original;
 for(let i=0;i<ids.length;i++){
  const c=again?refs[i]:(refs[i]=cells[ids[i]]),side=code(c?.owner),origin=code(c?.initialOriginalOwner||c?.originalOwner);
  if(g.owners[i]!==side){g.owners[i]=side;changed=true;}
  if(g.origins[i]!==origin){g.origins[i]=origin;reset=true;}
 }
 if(reset)regions(g,true);
 if(reset||changed)regions(g,false);
 return g;
}
function groups(cells,neighbors,teams){
 const grid=scan(cells,neighbors),parts=[];
 for(const p of grid.parts){
  const side=p.side,team=teams[side],anchor=p.ids.includes(team?.headquartersCell)||p.ids.includes(team?.capitalCell);
  let altered=p.altered,landing=false;
  if(!anchor)for(const id of p.ids){
   const c=cells[id];altered||=c._pocketDays>0||c._pocketTimed===true;
   if(p.open&&c.landingOwner===side&&(c.isLandingCell||c._landingGroup)&&c.supplyConnected!==false&&c.supplyMode!=='pocket'&&neighbors(id).some(n=>!cells[n]))landing=true;
   if(altered&&(!p.open||landing))break;
  }
  parts.push({...p,anchor,altered,landing});
 }
 return {parts,original:grid.original};
}
// All passes use the same connected components. Outside the board is a wall.
// Neutral borders have no power to restore supply. A real beachhead has its
// own logistics rules. An original, intact island remains independent.
function classify(grid,cells,roots){
 const primary={},islands=new Map(),parts=grid.parts;
 for(const p of parts){
  const {side,ids,counts}=p,root=roots[side];
  p.anchor193=!!root?.some(id=>id&&ids.includes(id));
  let home=0;
  for(const [k,count] of counts){
   home+=count;
   if(!islands.has(k)||islands.get(k).counts.get(k)<count)islands.set(k,p);
  }
  p.home193=home;
  // Prefer the capital area in a close split. A surrounded HQ tile cannot
  // make an entire mainland lose its supply and serve the isolated pocket.
  p.mass193=(home+.23*(ids.length-home))*(p.anchor193?1.65:1);
  if(!primary[side]||primary[side].mass193<p.mass193)primary[side]=p;
 }
 const cuts=[],mainRoots=new Set();
 for(const p of parts){
  const {side,ids}=p;
  let cut=p!==primary[side]&&p.boundary>0&&p.altered&&!p.invalid;
  if(cut&&p.open&&ids.some(id=>{
   const c=cells[id];
   return c.isLandingCell&&(c.landingOwner===side||!c.landingOwner&&(c.initialOriginalOwner||c.originalOwner)!==side);
  }))cut=false;
  if(cut&&p.home193){
   for(const [k,n] of p.counts){
    if(n===grid.original.sizes[k]||p.open&&islands.get(k)===p&&n>grid.original.sizes[k]*.5){cut=false;break;}
   }
  }
  p.cut193=cut;
  if(cut)cuts.push(p);
  else if(p.anchor193)for(const id of roots[side])if(id&&cells[id]?.owner===side&&ids.includes(id))mainRoots.add(id);
 }
 return {cuts,mainRoots,primary};
}
// Probe a proposed cut without editing owners or changing supply. Only playable
// friendly links can lead out. An untested or truncated flood is never a cut.
function cut198(g,cells,team,path,color,budget,short=false){
 const {edges,degree,owners,ids,n}=g;
 const m=g.test198??={stamp:0,cut:new Uint32Array(n),seen:new Uint32Array(n),q:new Int32Array(n)};
 const {cut,seen,q}=m;
 if(m.stamp>4294967200){cut.fill(0);seen.fill(0);m.stamp=0;}
 const start=++m.stamp,at=path[0],seeds=[];
 for(const i of path){
  if(i==null||i<0||owners[i]!==color||degree[i]<5)return 0;
  cut[i]=start;
 }
 for(let k=at*6;k<at*6+degree[at];k++){
  const b=edges[k];if(b>=0&&owners[b]===color&&cut[b]!==start)seeds.push(b);
 }
 if(seeds.length<2)return 0;
 const max=Math.min(2400,Math.floor(((team?.controlledCells||n)-path.length)/2));
 for(const seed of seeds){
  if(seen[seed]>=start)continue;
  const stamp=++m.stamp;
  let size=1,head=0,links=1,guarded=false,rim=0;
  q[0]=seed;seen[seed]=stamp;
  while(head<size&&size<=max){
   if(--budget.left<0)return 0;
   const a=q[head++],id=ids[a],c=cells[id];
   if(degree[a]<5||id===team?.headquartersCell||id===team?.capitalCell||c._screen180||c._pocketTimed||c.supplyMode==='pocket'||c.isLandingCell){guarded=true;break;}
   for(let k=6*a;k<6*a+degree[a];k++){
    const b=edges[k];if(b<0||!owners[b]||cut[b]===start)continue;
    if(owners[b]!==color){rim++;continue;}
    if(seen[b]===stamp)continue;
    if(seen[b]>=start){guarded=true;break;}
    seen[b]=stamp;q[size++]=b;
    if(seeds.includes(b)&&++links===seeds.length)return 0;
   }
   if(guarded)break;
  }
  if(guarded||head<size||size>max||!rim||size<2)continue;
  // Every hex of a short gate must touch BOTH banks. This drops strokes
  // that merely run along an edge, or pad a one-cell gate with spare hexes.
  if(short&&!path.every(i=>{
   let mask=0;
   for(let k=i*6;k<i*6+degree[i];k++){
    const j=edges[k];if(j>=0&&owners[j]===color&&cut[j]!==start)mask|=seen[j]===stamp?1:2;
   }
   return mask===3;
  }))continue;
  return size;
 }
 return 0;
}
// Find short, connected mouths between two fronts, or a front and a wall.
// The result only ranks targets. It spends normal sector orders and cannot
// capture a cell on its own. Scanning rotates on very large boards.
function mouths198(g,cells,team,color,front,eligible,tick){
 const {edges,degree,owners,ids,ptr}=g,found=[],seen=new Set();
 const budget={left:Math.min(70000,Math.max(5200,front.size*90))};
 const valid=i=>{
  if(i<0||owners[i]!==color)return false;
  const id=ids[i],c=cells[id];
  return id!==team?.capitalCell&&id!==team?.headquartersCell&&!c._screen180&&!c._pocketTimed&&c.supplyMode!=='pocket'&&!c.isLandingCell;
 };
 const near=(a,b)=>{
  if(a===b)return true;
  for(let k=a*6;k<a*6+degree[a];k++)if(edges[k]===b)return true;
  return false;
 };
 const starts=Array.from(front),shift=starts.length?Math.floor(starts.length*((tick*.61803398875)%1)):0;
 for(let z=0;z<starts.length&&budget.left>0;z++){
  const id=starts[(z+shift)%starts.length],i=ptr.get(id);
  if(!valid(i)||!eligible(id))continue;
  const left=[];
  for(let k=i*6;k<i*6+degree[i];k++){
   const a=edges[k];if(a>=0&&owners[a]===3-color)left.push(a);
  }
  if(!left.length)continue;
  const visit=path=>{
   const width=path.length,j=path[width-1];
   let bank=false;
   for(let k=j*6;k<j*6+degree[j];k++){
    const b=edges[k];
    if(b>=0&&owners[b]===color)continue;
    if(width>1&&(b<0?hasWall(path[width-2]):near(path[width-2],b)))continue;
    if(b<0||!owners[b]||left.some(a=>!near(a,b))){bank=true;break;}
   }
   if(bank){
    const key=path.slice().sort((a,b)=>a-b).join('.');
    if(!seen.has(key)){
     seen.add(key);
     const size=cut198(g,cells,team,path,color,budget,true);
     if(size>=([0,2,6,12][width])){
      const gate=path.map(x=>ids[x]);
      found.push({gate,size,width});return;
     }
    }
   }
   if(width>=3||budget.left<=0)return;
   for(let k=j*6;k<j*6+degree[j];k++){
    const b=edges[k];if(!valid(b)||width===2&&near(b,i))continue;
    if(width===1&&left.every(a=>near(a,b)))continue;
    visit([...path,b]);
   }
  };
  function hasWall(a){
   for(let k=a*6;k<a*6+degree[a];k++)if(edges[k]<0||!owners[edges[k]])return true;
   return false;
  }
  visit([i]);
 }
 return found;
}
w.__GRID178__={scan,keys,groups,reset,classify,cut198,mouths198,turn194,bind194(obj,ids){keyset.set(obj,ids);},release(){current194=null;if(cache)cache.current194=null;},inherit(src,dst){current194=dst;keyset.set(dst,keys(src));return dst;}};
})(window);
