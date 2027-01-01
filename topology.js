/* V94: geometry-only boundary model. No writes to game state, no game-rule changes. */
(function(root){
'use strict';
if(root.__V94_TOPOLOGY__)return;
const VERSION='94.0.0', SCALE=1e7, WORLD=360*SCALE, HALF=180*SCALE;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const side=v=>v==='red'||v==='blue'?v:'other';
const owner=c=>side(typeof c==='string'?c:c?.owner);
const opposed=(a,b)=>a!==b&&a!=='other'&&b!=='other';
const owns=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function point(p){
  if(!Array.isArray(p)||p.length<2||!Number.isFinite(p[0])||!Number.isFinite(p[1])||Math.abs(p[1])>90||Math.abs(p[0])>540)return null;
  const y=Math.round(p[1]*SCALE), x=Math.abs(y)===90*SCALE?0:((Math.round(p[0]*SCALE)+HALF)%WORLD+WORLD)%WORLD-HALF;
  return `${x},${y}`;
}
const coords=k=>k.split(',').map(v=>Number(v)/SCALE);
function key(a,b){return a<b?`${a}|${b}`:`${b}|${a}`;}
function normalize(lines){
  const edges=new Map(); let invalid=0,degenerate=0,duplicates=0;
  if(!Array.isArray(lines))return {edges,invalid:1,degenerate,duplicates};
  for(const line of lines){
    if(!Array.isArray(line)||line.length<2){invalid++;continue;}
    for(let i=1;i<line.length;i++){
      const a=point(line[i-1]),b=point(line[i]);
      if(a===null||b===null){invalid++;continue;}
      if(a===b){degenerate++;continue;}
      const k=key(a,b);if(edges.has(k)){duplicates++;continue;}
      edges.set(k,a<b?[a,b]:[b,a]);
    }
  }
  return {edges,invalid,degenerate,duplicates};
}
function lengthKm(a,b){const [x,y]=coords(a),[u,v]=coords(b),r=Math.PI/180,dl=(u-x)*r,dp=(v-y)*r;const h=Math.sin(dp/2)**2+Math.cos(y*r)*Math.cos(v*r)*Math.sin(dl/2)**2;return 12742*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));}
function describe(lines){
  const n=normalize(lines), all=[...n.edges.keys()].sort(cmp),adj=new Map();
  for(const k of all)for(const p of n.edges.get(k)){if(!adj.has(p))adj.set(p,[]);adj.get(p).push(k);}
  const remaining=new Set(all),components=[];
  for(const seed of all){
    if(!remaining.delete(seed))continue;
    const ek=[seed],vertices=new Set();
    for(let i=0;i<ek.length;i++)for(const p of n.edges.get(ek[i]))if(!vertices.has(p)){vertices.add(p);for(const k of adj.get(p))if(remaining.delete(k))ek.push(k);}
    ek.sort(cmp);const vk=[...vertices].sort(cmp),unused=new Set(ek),paths=[];
    function walk(start,k){const ps=[start],es=[];let at=start;while(k&&unused.delete(k)){es.push(k);const [a,b]=n.edges.get(k);at=a===at?b:a;ps.push(at);const next=adj.get(at);k=next.length===2?next.find(e=>unused.has(e)):null;}paths.push({closed:ps[0]===ps[ps.length-1],edgeKeys:es,coordinates:ps.map(coords)});}
    for(const p of vk)if(adj.get(p).length!==2)for(const k of adj.get(p))if(unused.has(k))walk(p,k);
    for(const k of ek)if(unused.has(k))walk(n.edges.get(k)[0],k);
    const endpoints=vk.filter(p=>adj.get(p).length===1).length,branches=vk.filter(p=>adj.get(p).length>2).length;
    components.push({id:ek[0],kind:branches?'branched':endpoints?'open':'closed',edgeKeys:ek,edgeCount:ek.length,endpoints,branches,lengthKm:ek.reduce((sum,k)=>sum+lengthKm(...n.edges.get(k)),0),paths});
  }
  return {components,edgeCount:all.length,invalid:n.invalid,degenerate:n.degenerate,duplicates:n.duplicates,lines:components.flatMap(c=>c.paths.map(p=>p.coordinates))};
}
// Only identical geometric edges are used for lineage; no speculative spatial links.
function createLineage(){let prior=[],counter=0,scene=null;
 return {reset(){prior=[];counter=0;scene=null;},update(sceneId,lines){
   if(sceneId!==scene){prior=[];counter=0;scene=sceneId;}
   const d=describe(lines),reverse=new Map();for(const p of prior)for(const e of p.edgeKeys)reverse.set(e,p.id);
   const next=d.components.map(c=>{const hits=new Map();for(const k of c.edgeKeys){const p=reverse.get(k);if(p!==undefined)hits.set(p,(hits.get(p)||0)+1);}return {...c,hits};});
   const matches=[];next.forEach((c,i)=>{for(const [id,count] of c.hits)matches.push({i,id,count});});
   matches.sort((a,b)=>b.count-a.count||cmp(a.id,b.id)||a.i-b.i);const used=new Set(),assigned=new Map();for(const m of matches)if(!used.has(m.id)&&!assigned.has(m.i)){used.add(m.id);assigned.set(m.i,m.id);}
   const out=next.map((c,i)=>{const {hits,...rest}=c;return {...rest,geometryId:c.id,id:assigned.get(i)||`boundary-${++counter}`,parents:[...hits.keys()].sort(cmp)};});
   const successors=new Map();for(const c of out)for(const p of c.parents){if(!successors.has(p))successors.set(p,[]);successors.get(p).push(c.id);}
   const retired=prior.filter(p=>!used.has(p.id)).map(p=>p.id),splits=[...successors].filter(([,v])=>v.length>1).map(([id,children])=>({id,children})),merges=out.filter(c=>c.parents.length>1).map(c=>({id:c.id,parents:c.parents}));
   prior=out.map(c=>({id:c.id,edgeKeys:c.edgeKeys.slice()}));return {...d,components:out,retired,splits,merges};
 }};
}
function createCache(options={}){
 let state=null,scene=0,revision=0,stats={mode:'none',cells:0,changed:0,pairs:0,edges:0};
 const maxDirty=Number.isFinite(options.maxDirty)?Math.max(0,options.maxDirty):1500;
 const pairKey=(a,b)=>JSON.stringify(a<b?[a,b]:[b,a]);
 function reset(){state=null;scene++;revision=0;stats={mode:'reset',cells:0,changed:0,pairs:0,edges:0};}
 function update(cells,neighbors,shared){
   if(!cells||typeof cells!=='object'||typeof neighbors!=='function'||typeof shared!=='function')throw Error('boundary provider unavailable');
   const ids193=window.__GRID178__?.keys(cells)||Object.keys(cells);
   let current=state?.owners||new Map();
   const dirty=[];let full=!state||state.neighbors!==neighbors||state.shared!==shared||ids193.length!==current.size;
   if(!full)for(const id of ids193){const old=current.get(id);if(old===undefined){full=true;break;}if(old!==owner(cells[id]))dirty.push(id);}
   if(full){current=new Map();for(const id of ids193)current.set(id,owner(cells[id]));}
   const read194=id=>full&&!dirty.length?current.get(id):owner(cells[id]);
   const membershipChanged=full; if(dirty.length>maxDirty)full=true;
   if(!full&&!dirty.length){stats={...stats,mode:'reuse',changed:0};return copyEdges(state.edges);}
   const pairs=full?new Map():new Map(state.pairs),seen=new Set();
   for(const id of full?current.keys():dirty){
     if(full&&read194(id)==='other')continue;
     const ns=neighbors(id);if(!Array.isArray(ns))throw Error('invalid adjacency');
     for(const nb of ns){if(typeof nb!=='string'||nb===id||!current.has(nb))continue;const contact=opposed(read194(id),read194(nb));
       // Only contact pairs matter during full construction; avoid retaining interior pairs.
       if(full&&(!contact||id>nb))continue;const k=pairKey(id,nb);if(seen.has(k))continue;seen.add(k);
       if(!contact){pairs.delete(k);continue;}
       // Geometry of an existing pair is independent of ownership; reuse if still adjacent.
       if(pairs.has(k))continue;
       const raw=id<nb?shared(id,nb):shared(nb,id),n=normalize(raw);
       if(n.invalid||!n.edges.size)throw Error('missing/invalid shared boundary');
       pairs.set(k,n.edges);
     }
   }
   const edges=new Map();for(const es of pairs.values())for(const [k,v] of es)edges.set(k,v);
   const output=[...edges.keys()].sort(cmp).map(k=>edges.get(k).map(coords));
   if(membershipChanged){scene++;revision=0;}revision++;
   for(const id of dirty)current.set(id,owner(cells[id]));
   state={owners:current,pairs,edges:output,neighbors,shared};stats={mode:full?'full':'incremental',cells:current.size,changed:full?null:dirty.length,pairs:pairs.size,edges:output.length};return copyEdges(output);
 }
 function copyEdges(e){return e.map(a=>a.map(p=>p.slice()));}
 return {update,reset,report:()=>({scene,revision,...stats})};
}
const active=createCache();let enabled=true,lastError=null;
function setEnabled(v){enabled=!!v;active.reset();lastError=null;return enabled;}
function fallback(e){lastError=String(e?.message||e);active.reset();}
function boundary(cells,neighbors,shared){if(!enabled)return null;try{return active.update(cells,neighbors,shared);}catch(e){fallback(e);return null;}}
function display(lines){if(!enabled)return null;try{const d=describe(lines);return d.invalid?null:d.lines;}catch(e){lastError=String(e?.message||e);return null;}}
const api=Object.freeze({version:VERSION,describe,createCache,createLineage,boundary,display,setEnabled,reset:()=>active.reset(),report:()=>({enabled,lastError,...active.report()})});
if(typeof module==='object'&&module.exports)module.exports=api;else root.__V94_TOPOLOGY__=api;
})(typeof window!=='undefined'?window:globalThis);
