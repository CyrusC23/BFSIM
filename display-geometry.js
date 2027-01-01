/* V96.4: generic viewport clipping for geographic polylines.
 * Rendering only; no ownership, simulation, or external data access. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.__V96_DISPLAY_GEOMETRY__=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
const LIMIT=85.05112878,EPS=1e-10;
const wrap=x=>((x+180)%360+360)%360-180;
const same=(a,b)=>Math.abs(a[0]-b[0])<=EPS&&Math.abs(a[1]-b[1])<=EPS;
const valid=p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[1])<=90&&Math.abs(p[0])<=540;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Clip a single source edge against the latitude strip and the antimeridian.
function pieces(a,b){
 if(!valid(a)||!valid(b))return [];
 let x=wrap(a[0]),u=wrap(b[0]),y=a[1],v=b[1];
 // Longitude at a geographic pole is undefined. Use the incident meridian.
 if(Math.abs(y)===90)x=u;if(Math.abs(v)===90)u=x;
 u+=360*Math.round((x-u)/360);
 const dy=v-y,dx=u-x;let lo=0,hi=1;
 if(dy===0){if(Math.abs(y)>LIMIT)return [];}else{
  const p=(-LIMIT-y)/dy,q=(LIMIT-y)/dy;
  lo=Math.max(0,Math.min(p,q));hi=Math.min(1,Math.max(p,q));
 }
 if(hi<=lo)return [];
 const cuts=[lo];if(dx!==0)for(const seam of [-180,180]){const t=(seam-x)/dx;if(t>lo&&t<hi)cuts.push(t);}
 cuts.push(hi);cuts.sort((a,b)=>a-b);const out=[];
 for(let i=1;i<cuts.length;i++){
  const l=cuts[i-1],r=cuts[i],mid=x+dx*(l+r)/2;
  const offset=360*Math.floor((mid+180)/360);
  const pos=t=>[clamp(x+dx*t-offset,-180,180),clamp(y+dy*t,-LIMIT,LIMIT)];
  const p=pos(l),q=pos(r);if(!same(p,q))out.push({points:[p,q],start:l,end:r});
 }
 return out;
}
// Common case: local, valid polylines need no viewport surgery.
function ordinary(line){
 if(line.length<2)return false;
 let prev=null;for(const p of line){
  if(!valid(p)||p[0]<-180||p[0]>=180||Math.abs(p[1])>LIMIT)return false;
  if(prev&&(same(prev,p)||Math.abs(p[0]-prev[0])>180))return false;
  prev=p;
 }
 return true;
}
function clipLines(lines){
 const out=[];if(!Array.isArray(lines))return out;
 for(const line of lines){if(!Array.isArray(line))continue;if(ordinary(line)){out.push(line.map(p=>[p[0],p[1]]));continue;}let part=[],carry=false;
  const flush=()=>{if(part.length>1)out.push(part);part=[];carry=false;};
  for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i];
   if(!valid(a)||!valid(b)){flush();continue;}
   // A repeated vertex inside the viewport does not interrupt a valid path.
   if(Math.abs(a[1]-b[1])<=EPS&&Math.abs(wrap(a[0]-b[0]))<=EPS&&Math.abs(a[1])<=LIMIT)continue;
   const ps=pieces(a,b);if(!ps.length){flush();continue;}
   for(const p of ps){const [start,end]=p.points;
    if(!carry||p.start>EPS||!part.length||!same(part[part.length-1],start))flush();
    if(!part.length)part.push(start);part.push(end);carry=p.end>=1-EPS;
   }
   if(!carry)flush();
  }
  flush();
 }
 return out;
}
return Object.freeze({version:'96.4.0',LIMIT,clipLines});
});
