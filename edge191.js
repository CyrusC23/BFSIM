// Raw H3 ownership, history, hit testing and supply never pass through the
// graphics code. A single edge is tessellated once in canonical order and
// reused by both fills, the change mask, and the front stroke.
(function(w){
'use strict';
const mode='b';
let base=null,frame=null,source=null,metrics={},links=new Map();
function reset(){base=frame=source=null;links.clear();}
function geography(g,x){reset();source=[g,x];}
const id=p=>Math.round(p[0]*1e7)+','+Math.round(p[1]*1e7);
const pair=(a,b)=>a<b?a+'|'+b:b+'|'+a;
const mx=y=>Math.max(.09,Math.cos(y*Math.PI/180));
const norm=(x,y,m)=>Math.hypot(x*m,y);
const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const bound=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
function clampPoint(a,p,r,m){
 const d=norm(a[0]-p[0],a[1]-p[1],m);
 return d>r?mix(a,p,r/d):p;
}
function hash(x,y){
 let s=Math.imul(1597334677,x)^Math.imul(3812015801,y);
 s=Math.imul(s^(s>>>16),0x7feb352d);s=Math.imul(s^(s>>>15),0x846ca68b);
 return ((s^(s>>>16))>>>0)/2147483648-1;
}
function noise(x,y){
 const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,s=u*u*(3-2*u),t=v*v*(3-2*v);
 return (hash(i,j)*(1-s)+hash(i+1,j)*s)*(1-t)+(hash(i,j+1)*(1-s)+hash(i+1,j+1)*s)*t;
}
// A sparse index over the actual scenario outlines. Limit the attraction
// radius to the local half-edge, so an island cannot jump to another coast.
function outlines(unit){
 if(!source||!unit)return null;
 const bins=new Map(),size=unit*1.65;
 for(const geo of source){
  const g=geo?.geometry;if(!g)continue;
  const polys=g.type==='Polygon'?[g.coordinates]:g.coordinates;
  for(const poly of polys)for(const line of poly)for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],lo=Math.floor(Math.min(a[0],b[0])/size),hi=Math.floor(Math.max(a[0],b[0])/size);
   const bot=Math.floor(Math.min(a[1],b[1])/size),top=Math.floor(Math.max(a[1],b[1])/size);
   if(hi-lo>16||top-bot>16)continue;
   const seg=[a,b];
   for(let u=lo;u<=hi;u++)for(let v=bot;v<=top;v++){
    const k=u*1e7+v;let z=bins.get(k);if(!z)bins.set(k,z=[]);z.push(seg);
   }
  }
 }
 return (p,r,m)=>{
  const i=Math.floor(p[0]/size),j=Math.floor(p[1]/size),dx=Math.min(4,Math.ceil(r/(size*m)));
  let best=r*r,out=null;
  for(let u=i-dx;u<=i+dx;u++)for(let v=j-1;v<=j+1;v++){
   const segs=bins.get(u*1e7+v);if(!segs)continue;
   for(const [a,b] of segs){
    const x=(b[0]-a[0])*m,y=b[1]-a[1],xx=(p[0]-a[0])*m,yy=p[1]-a[1];
    const h=bound((xx*x+yy*y)/(x*x+y*y||1),0,1),d=(xx-h*x)**2+(yy-h*y)**2;
    if(d<best){out=mix(a,b,h);best=d;}
   }
  }
  return out;
 };
}
function graph(data,parent,cells,res,unit,outline,detail,past=null){
 const vertices=new Map(),edges=new Map(),rendered=new WeakMap(),seams195=[];
 function vertex(p){
  const k=id(p),pin=parent?.vertices.get(k)||(parent?.parent?.vertices.get(k));
  let v=vertices.get(k);
  if(!v){v={k,a:p,p:pin?.p||p,n:[],m:mx(p[1]),lock:!!pin||Math.abs(p[0])>=179.99999||Math.abs(p[1])>85,r:Infinity};vertices.set(k,v);}
  return v;
 }
 function register(ring){
  let u=null;
  for(const p of ring){
   const v=vertex(p);
   if(u&&v!==u){
    const k=pair(u.k,v.k);
    if(!edges.has(k)){
     const existing=parent?.edges.get(k)||parent?.parent?.edges.get(k);
     const e=existing||(u.k<v.k?{a:u,b:v,k}:{a:v,b:u,k});edges.set(k,e);
     u.n.push(v);v.n.push(u);
     const l=norm(u.a[0]-v.a[0],u.a[1]-v.a[1],(u.m+v.m)/2);
     v.r=Math.min(v.r,l);u.r=Math.min(u.r,l);
    }else if(parent&&!parent.parent)seams195.push(edges.get(k));
   }
   u=v;
  }
 }
 for(const d of data)for(const f of d?.features||[])for(const poly of f.geometry.coordinates)for(const r of poly)register(r);
 const movable=[];
 for(const v of vertices.values()){
  if(v.lock||v.n.length!==2||!isFinite(v.r)||v.r<1e-8)continue;
  movable.push(v);
 }
 // Suppress alternating hexagon turns but keep convex tips and coves.
 for(const v of movable){
  const [a,b]=v.n;
  function bend(n,other){
   if(n.n.length!==2)return 0;
   const p=n.n[0]===v?n.n[1]:n.n[0];
   return Math.sign((n.a[0]-p.a[0])*(v.a[1]-n.a[1])-(n.a[1]-p.a[1])*(v.a[0]-n.a[0]))*
    Math.sign((v.a[0]-n.a[0])*(other.a[1]-v.a[1])-(v.a[1]-n.a[1])*(other.a[0]-v.a[0]));
  }
  const turns=bend(a,b)+bend(b,a);
  v.tip=turns>0;
  const mid=mix(a.a,b.a,.5);
  const k=turns<0?.48:v.tip?.18:.34;
  v.p=clampPoint(v.a,mix(v.a,mid,k),v.r*.32,v.m);
  const t=outline?.(v.p,v.r*.68,v.m);
  if(t){v.p=clampPoint(v.a,mix(v.p,t,.74),v.r*.44,v.m);v.pinned=true;continue;}
  // Coordinate-locked offsets are stable across zoom, rewind and camera moves.
  const x=v.a[0]/unit,y=v.a[1]/unit;
  const spread=(v.tip?.103:.162)*v.r;
  v.p=clampPoint(v.a,[v.p[0]+spread*noise(x*.77,y*.77)/v.m,v.p[1]+spread*noise(y*.87+8,x*.87)],v.r*.36,v.m);
 }
 function compute(e){
  if(e.path)return;
  const {a,b}=e,x=a.p,y=b.p,m=(a.m+b.m)/2,dx=(y[0]-x[0])*m,dy=y[1]-x[1],r=Math.hypot(dx,dy);
  if(r<1e-8||r>unit*2.35||!isFinite(r)){e.path=[x,y];return;}
  const mid=mix(x,y,.5),path=[x],tip=a.tip||b.tip;
  const pitch=Math.min(unit,r,a.r,b.r),nx=-dy/r/m,ny=dx/r;
  const prev=parent&&links.get(e.k);
  if(prev&&prev.detail===detail&&prev.pitch===pitch&&prev.x[0]===x[0]&&prev.x[1]===x[1]&&prev.y[0]===y[0]&&prev.y[1]===y[1]){
   e.path=prev.path;return;
  }
  const terrain=w.__WORLD180__.sample(mid[1],mid[0]);
  const feature=bound((terrain?.relief||0)/920,0,1);
  const seed1=Math.round(a.a[0]*1e6)^Math.round(b.a[1]*1e6),seed2=Math.round(b.a[0]*1e6)^Math.round(a.a[1]*1e6);
  const rand=j=>hash(seed1+Math.imul(j,139),seed2+Math.imul(j,479));
  const coast=outline&&(a.pinned||b.pinned);
  let samples=[];
  {
   // B: terrain ridge and valley bias, then a bounded midpoint bridge.
   // The raster supplies only large-scale relief. Small bends are visual.
   const n=detail<7?4:detail>=10||feature>.54?16:8,offsets=new Float32Array(n+1);
   const side=unit*.84;
   const l=w.__WORLD180__.sample(mid[1]+ny*side,mid[0]+nx*side),z=w.__WORLD180__.sample(mid[1]-ny*side,mid[0]-nx*side);
   const bias=.061*bound((l.height-z.height)/570,-1,1);
   let scale=.145+.053*feature;
   for(let span=n;span>=2;span>>=1){
    for(let k=0;k<n;k+=span){
     const j=k+span/2;
     offsets[j]=(offsets[k]+offsets[k+span])*.5+scale*rand(j)+(span===n?bias:0);
    }
    scale*=.595;
   }
   for(let i=1;i<n;i++){
    if(i%2&&Math.abs(2*offsets[i]-offsets[i-1]-offsets[i+1])<.022)continue;
    samples.push([i/n,offsets[i]]);
   }
  }
  for(const [t,offset] of samples){
   const p=mix(x,y,t),env=Math.min(1,4.2*t,4.2*(1-t));
   let h=offset;
   if(coast){
    const z=outline(p,pitch*.38,m);
    if(z)h=h*.35+((z[0]-p[0])*m*(-dy)+(z[1]-p[1])*dx)/(r*pitch)*.76;
   }
   h=pitch*bound(h,-.206*env,.206*env);
   path.push([p[0]+nx*h,p[1]+ny*h]);
  }
  path.push(y);e.path=path;
  if(parent&&!parent.parent){if(links.size>18000)links.clear();links.set(e.k,{x,y,pitch,detail,path});}
 }
 for(const e of edges.values())compute(e);
 function line(points){
  if(!points.length)return points;
  const out=[];
  let a=id(points[0]);
  for(let i=1;i<points.length;i++){
   const b=id(points[i]),k=pair(a,b),e=edges.get(k)||parent?.edges.get(k);
   if(e){
    const t=e.path;
    if(e.a.k===a){for(let j=0;j<t.length-1;j++)out.push(t[j]);}
    else for(let j=t.length-1;j>0;j--)out.push(t[j]);
   }else out.push(vertices.get(a)?.p||parent?.vertices.get(a)?.p||points[i-1]);
   a=b;
  }
  out.push(vertices.get(a)?.p||parent?.vertices.get(a)?.p||points.at(-1));return out;
 }
 function draw(data){
  if(!data?.features.length)return data;
  const hit=rendered.get(data);if(hit)return hit;
  const result={...data,features:data.features.map(f=>({...f,geometry:{...f.geometry,coordinates:f.geometry.coordinates.map(poly=>poly.map(line))}}))};
  rendered.set(data,result);return result;
 }
 return {draw,vertices,edges,line,parent,seams195};
}
function render(o,cells){
 try{
  const start=performance.now(),one=o.redHome[0]||o.blueHome[0];
  if(!one){frame=base=null;return o;}
  const res=w.__SIM_H3_RESOLUTION__(one),unit=(w.__NETWORK178__.ensure(cells)?.km||1)/111;
  const layers=[o.redCapturedData,o.blueCapturedData,o.tnoRedData,o.tnoBlueData,o.redLawData,o.blueLawData];
  const detail=res>=8?6:res>=6?8:11;
  if(!base||base.rh!==o.redData||base.bh!==o.blueData||base.mode!==mode){
   const g=graph([o.redData,o.blueData],null,cells,res,unit,outlines(unit),Math.min(detail,8));
   base={g,mode,rh:o.redData,bh:o.blueData};frame=null;
  }
  const bg=base.g;
  if(!frame||!layers.every((x,i)=>frame.layers[i]===x))
   frame={g:graph(layers,bg,cells,res,unit,null,detail),layers};
  const fg=frame.g;
  if(frame.flash!==o.flashData){
   frame.mask=o.flashData?.features?.length?graph([o.flashData],fg,cells,res,unit,null,Math.min(5,detail)):fg;
   frame.flash=o.flashData;
  }
  const mask=frame.mask||fg;
  const result={...o,redData:bg.draw(o.redData),blueData:bg.draw(o.blueData),redCapturedData:fg.draw(layers[0]),blueCapturedData:fg.draw(layers[1]),tnoRedData:fg.draw(layers[2]),tnoBlueData:fg.draw(layers[3]),redLawData:fg.draw(layers[4]),blueLawData:fg.draw(layers[5]),flashData:mask.draw(o.flashData)};
  metrics={mode,staticEdges:bg.edges.size,activeEdges:fg.edges.size,ms:+(performance.now()-start).toFixed(2)};
  return result;
 }catch(e){base=frame=null;metrics={error:String(e)};console.warn('战线显示回退',e);return o;}
}
function display(lines,view){
 if(view==='minimal'){
  const cells=w.__SIM_STORE__.getState().cells,one=Object.keys(cells)[0];
  if(one)try{
   const g=graph([{features:[{geometry:{coordinates:[lines]}}]}],null,cells,w.__SIM_H3_RESOLUTION__(one),w.__NETWORK178__.ensure(cells).km/111,null,6);
   return lines.map(g.line);
  }catch{return lines;}
 }
 return frame&&view?lines.map(frame.g.line):lines;
}
const html='<section class="view191"><h3>战线显示 · B 地貌细纹</h3><p>沿地貌细分战线。实时推演、回放和导出使用同一条边界，地图精度由开局网格决定。</p></section>';
// Prefer the live capital marker to a second copy from the built-in gazetteer.
function labels(map,data){
 const src=map.getSource('public-place-labels');if(!src||!data?.features)return;
 const names=data.features.filter(x=>x.properties.type==='capital').map(x=>x.properties.name).filter(Boolean);
 const sig=JSON.stringify(names),last=map.__names191;
 if(last?.src===src&&last.sig===sig)return;
 const filters=new Map();let complete=true;
 for(const tier of ['major','medium','local'])for(const type of ['name','dot']){
  const k='public-place-'+type+'-'+tier,layer=map.getLayer(k);if(!layer){complete=false;continue;}
  const original=last?.src===src&&last.filters.has(k)?last.filters.get(k):map.getFilter(k);
  filters.set(k,original);
  if(original)map.setFilter(k,names.length?['all',original,['!', ['in',['get','name_zh'],['literal',names]]]]:original);
 }
 if(filters.size)map.__names191={src,sig:complete?sig:null,filters};
}
w.__EDGE191__={labels,reset,geography,render,display,html,seams195(){return frame?.g.seams195||[];},get mode(){return mode;},get stats(){return metrics;}};
})(window);
