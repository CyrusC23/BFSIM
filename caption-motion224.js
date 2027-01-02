// Estimate caption tracks once in the video crop, then store geographic keyframes.
// No map jumps, mutable simulation state or encoder-side searches.
(function(w){
'use strict';
const S=240,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),deg=Math.PI/180;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const sides=['red','blue'];
const turn=(a,b)=>{const d=a-b;return d-180*Math.round(d/180)};
const delay=()=>new Promise(r=>setTimeout(r,0));
function camera(map,width,height){
 const vertices=new Map();
 const m=map.getCanvas(),k=Math.max(width/m.width,height/m.height),center=map.getCenter().lng;
 const scale=S/Math.min(width,height),W=width*scale,H=height*scale;
 const dx=(W-scale*k*m.width)/2,dy=(H-scale*k*m.height)/2;
 const sx=scale*k*m.width/m.clientWidth,sy=scale*k*m.height/m.clientHeight;
 function project(p){
  const a=map.project([p[0]+360*Math.round((center-p[0])/360),p[1]]);
  return {x:a.x*sx+dx,y:a.y*sy+dy};
 }
 function geo(x,y){return map.unproject([(x-dx)/sx,(y-dy)/sy])}
 function vertex(k,p){
  let v=vertices.get(k);if(!v){
   v=project(p);
   if(vertices.size<75000)vertices.set(k,v);
  }
  return v;
 }
 return {W,H,project,geo,vertex,sx,sy};
}
// Join shared H3 edge endpoints before fitting a tangent. Never join lines just
// because their bounding boxes overlap. Components may split or reunite later.
function components(edges,cam,rails){
 const adj=new Map(),samples=[];
 const key=p=>Math.round(p[0]*1e6)+','+Math.round(p[1]*1e6);
 function vertex(p){
  const k=key(p);
  let v=adj.get(k);if(!v){v={p:cam.vertex(k,p),links:[]};adj.set(k,v)}
  return v;
 }
 for(const line of edges){
  let a=null;
  for(const coord of line){
   const b=vertex(coord);
   if(a&&a!==b){
    const l=dist(a.p,b.p);
    if(l>0&&l<Math.max(cam.W,cam.H)*1.5){
     const seg={a,b,l};samples.push(seg);a.links.push(seg);b.links.push(seg);
    }
   }
   a=b;
  }
 }
 const fronts=[];
 for(const start of samples){
  if(start.seen)continue;
  const queue=[start],points=[];
  let startV=null,perimeter=0;
  start.seen=true;
  for(let i=0;i<queue.length;i++){
   const {a,b,l}=queue[i];perimeter+=l;
   for(const v of [a,b]){
    if(v.links.length===1)startV=v;
    for(const s of v.links)if(!s.seen){s.seen=true;queue.push(s)}
   }
  }
  // Only closed rings have an interior. Walk the graph in order so that
  // reversed segments and clipped views do not turn a pocket into a new front.
  const open=!!startV;
  let v=startV||start.a,area=0,arc=0;
  const bins=new Map(),spurs=[];
  for(let i=0;i<queue.length;i++){
   const seg=v.links.find(s=>!s.walked);
   if(!seg)break;
   seg.walked=true;
   const a=v.p;
   v=seg.a===v?seg.b:seg.a;
   const b=v.p,l=seg.l;
   area+=a.x*b.y-b.x*a.y;
   const n=Math.ceil(l/3);
   for(let j=0;j<n;j++){
    const q=(j+.5)/n,x=a.x+(b.x-a.x)*q,y=a.y+(b.y-a.y)*q;
    if(x<0||x>=cam.W||y<0||y>=cam.H)continue;
    const pos=arc+q*l,ix=Math.floor(x/8),iy=Math.floor(y/8);
    // A narrow out-and-back branch has two nearly parallel banks. Keep the
    // base as the directional guide even when the tip sweeps a long distance.
    if(open)for(let u=ix-1;u<=ix+1;u++)for(let j=iy-1;j<=iy+1;j++){
     const p=bins.get(u+4096*j);
     if(p&&pos-p.pos>24&&pos-p.pos<perimeter*.76&&(x-p.x)**2+(y-p.y)**2<64)
      spurs.push([p.pos,pos]);
    }
    const p={x,y,pos,weight:l/n};
    points.push(p);if(!bins.has(ix+4096*iy))bins.set(ix+4096*iy,p);
   }
   arc+=l;
  }
  if(!points.length)continue;
  area=Math.abs(area)*.5;
  const big=!open&&area>S*S*.047&&area/perimeter>6.5;
  if(!open&&!big&&area<75)continue;
  let x=0,y=0,total=0,radius=0;
  spurs.sort((a,b)=>a[0]-b[0]);
  let end=-1,next=0;
  for(const p of points){
   while(next<spurs.length&&spurs[next][0]<=p.pos)end=Math.max(end,spurs[next++][1]);
   if(p.pos<end||rails.has(Math.floor(p.x/7)+4096*Math.floor(p.y/7)))p.weight*=.09;
   x+=p.x*p.weight;y+=p.y*p.weight;total+=p.weight;
  }
  x/=total;y/=total;
  for(const p of points)radius=Math.max(radius,Math.hypot(p.x-x,p.y-y));
  fronts.push({x,y,points,total,radius,open,big,area});
 }
 fronts.sort((a,b)=>b.total-a.total);
 const main=fronts.find(f=>f.open);
 if(!main&&fronts.length){
  const dominant=fronts.reduce((a,b)=>a.area>b.area?a:b);
  return fronts.filter(f=>f===dominant||f.big);
 }
 return fronts.filter(f=>f===main||(f.open?f.radius>=6&&f.total>=Math.min(26,Math.max(13,main.total*.12)):f.big&&f.radius>=25));
}
// The same cropped pixel can be tested many times. Only the lookup changes by turn.
function coverage(cam,res,style){
 const {W,H,geo}=cam,cols=Math.ceil(W),cache=new Array(cols*Math.ceil(H));
 const unit=Math.min(W/720,H/560),low=H>W&&H/W<=1.51;
 function owner(x,y,owners){
  if(x<2||x>=W-2||y<2||y>=H-2)return '';
  if(style==='satellite'){
   if(x<.59*W&&y<78*unit)return '';
   const top=low?H-211*unit:H>W?Math.min(H*.18,139*unit):16*unit;
   if(y>=top-2&&y<=top+190*unit&&(low?x<317*unit:x>W-317*unit))return '';
  }else if(style==='tno'&&x<.31*S&&(y<.12*S||y>H-.16*S))return '';
  const ix=Math.floor(x),iy=Math.floor(y),k=iy*cols+ix;
  if(cache[k]===undefined){
   const g=geo(ix+.5,iy+.5);
   cache[k]=w.__SIM_H3_CELL__(clamp(g.lat,-89.99,89.99),((g.lng+540)%360+360)%360-180,res)||'';
  }
  return owners[cache[k]];
 }
 return function fits(x,y,angle,half,h,side,owners){
  if(!half&&!h)return owner(x,y,owners)===side;
  if(owner(x,y,owners)!==side)return false;
  const c=Math.cos(angle*deg),s=Math.sin(angle*deg);
  // Keep the centre and most of the printed area on our side. A thin
  // intrusion under a corner costs less than jumping across a rail spur.
  let touched=0;
  for(const v of [0,-h,h])for(const f of [-1,1,-.66,.66,-.33,.33,0]){
   const u=half*f;
   const inside=owner(x+u*c-v*s,y+u*s+v*c,owners);
   if(inside===side)continue;
   if(!inside)return false;
   if(++touched>3)return false;
  }
  return true;
 };
}
function tangent(f,q){
 const r=Math.max(30,Math.min(73,f.radius*1.12));
 let count=0,x=0,y=0,xx=0,xy=0,yy=0;
 for(const p of f.points){
  const u=p.x-q.x,v=p.y-q.y,h=1-(u*u+v*v)/(r*r);
  if(h<=0)continue;
  const k=h*h*p.weight;
  count+=k;x+=k*u;y+=k*v;xx+=k*u*u;xy+=k*u*v;yy+=k*v*v;
 }
 if(count<.001)return 0;
 return .5*Math.atan2(2*(xy-x*y/count),xx-yy-(x*x-y*y)/count)/deg;
}
function anchors(f,track){
 const old=track.mid;
 const merit=p=>.58*dist(p,f)+(old ? .86*dist(old,p) : 0)+(p.weight<.25?14:0);
 for(const p of f.points)p.rank=merit(p);
 const sorted=f.points.slice().sort((a,b)=>a.rank-b.rank);
 const out=[];
 for(const p of sorted){
  if(out.some(q=>dist(p,q)<clamp(f.radius*.14,4,10)))continue;
  const direction=tangent(f,p);
  out.push({...p,direction});
  if(out.length===15)break;
 }
 return out;
}
function overlap(a,b){
 const dx=b.x-a.x,dy=b.y-a.y;
 for(const p of [a,b]){
  const c=Math.cos(p.angle*deg),s=Math.sin(p.angle*deg);
  const q=p===a?b:a,cos=Math.abs(Math.cos((p.angle-q.angle)*deg)),sin=Math.abs(Math.sin((p.angle-q.angle)*deg));
  if(Math.abs(dx*c+dy*s)>p.half+q.half*cos+q.h*sin+2||Math.abs(dx*s-dy*c)>p.h+q.h*cos+q.half*sin+2)return false;
 }
 return true;
}
function capitalBoxes(cam,frame,state){
 const map=state.mapInstance;
 if(!map||!map.getLayer('sim-capital-name')||map.getLayoutProperty('sim-capital-name','visibility')==='none'||
    state.mapStyle==='satellite'&&map.getZoom()<w.__SAT216__.capitalZoom)return [];
 const boxes=[];
 for(const side of sides){
  const id=frame[side+'CapitalCell'],cell=state.cells[id];
  if(!cell)continue;
  const [lat,lng]=w.__SIM_H3_CENTER__(id),a=cam.project([cell.cityLng??lng,cell.cityLat??lat]);
  const name=frame[side+'CapitalName']||cell.cityName||'';
  const half=Math.min(60,Math.max(12,Array.from(name).length*6.4))*cam.sx;
  boxes.push({x:a.x,y:a.y+7*cam.sy,half,h:14*cam.sy,angle:0});
 }
 return boxes;
}
function place(front,anchors,previous,side,owners,troops,boxes,fits,capitals,size,retreat){
 const digits=String(Math.max(1,Math.round(troops))).length;
 const font=S*.067*size/100,h=font*.46+.45,half=font*(.28*digits+.075)+.45;
 const offset=12+retreat*10;
 let best=null;
 function consider(x,y,angle,cost){
  if(best&&cost>=best.cost)return;
  const p={x,y,angle,size,cost,h,half};
  if(boxes.some(q=>overlap(q,p))||!fits(x,y,angle,half,h,side,owners))return;
  if(capitals.some(q=>overlap(q,p)))p.cost+=18;
  if(!best||p.cost<best.cost)best=p;
 }
 for(const a of anchors){
  const angle=previous?clamp(previous.angle+clamp(turn(a.direction,previous.angle)*.46,-14,14),-68,68):clamp(a.direction,-68,68);
  const options=[angle];
  if(previous&&Math.abs(angle-previous.angle)>5)options.push(previous.angle);
  if(Math.abs(angle)>16)options.push(angle*.62);
  for(const rot of options){
   const nx=-Math.sin(rot*deg),ny=Math.cos(rot*deg);
   for(const d of [offset,offset+5,offset-4,offset+11,offset+19,offset+29,offset+40]){
    for(const sign of [1,-1]){
     const x=a.x+nx*d*sign,y=a.y+ny*d*sign;
     const shift=previous?Math.hypot(x-previous.x,y-previous.y):0;
     // Prefer a short slide along the main line over following a thin tip
     // into the rear. Stable tangents outrank single-turn changes in slope.
     const cost=1.28*Math.abs(d-offset)+.23*dist(a,front)+.52*shift+
      .32*Math.abs(turn(a.direction,rot))+(previous ? .14*Math.abs(rot-previous.angle):0)+
      (a.weight<.25?12:0);
     consider(x,y,rot,cost);
    }
   }
  }
 }
 if(!best)for(const a of anchors.slice(0,6)){
  // A shrinking or bent front can leave only an oblique corridor.
  for(let j=0;j<12;j++){
   const theta=j*Math.PI/6;
   for(const d of [12,22,32,45]){
    const x=a.x+d*Math.cos(theta),y=a.y+d*Math.sin(theta);
    if(!fits(x,y,0,0,0,side,owners))continue;
    for(const angle of [previous?.angle??0,clamp(a.direction,-68,68),0,40,-40,67,-67]){
     consider(x,y,angle,.32*dist(a,front)+.8*Math.abs(d-offset)+Math.abs(turn(angle,a.direction))*.14+
      (previous ? .65*dist({x,y},previous)+Math.abs(angle-previous.angle)*.32:0));
    }
   }
  }
 }
 return best;
}
function assign(fronts,tracks,i){
 const pairs=[],used=new Set();
 for(const f of fronts)for(const tr of tracks){
  if(i-tr.i>2)continue;
  const d=dist(f,tr.mid);
  if(d>Math.max(35,Math.min(114,.84*(f.radius+tr.mid.radius)+14)))continue;
  pairs.push({tr,f,cost:d+(f.open!==tr.mid.open?28:0)+10*Math.abs(Math.log(f.total/tr.mid.total))+9*(i-tr.i-1)});
 }
 pairs.sort((a,b)=>a.cost-b.cost);
 for(const {tr,f} of pairs)if(!used.has(tr)&&!f.tr){f.tr=tr;used.add(tr)}
 for(const f of fronts)if(!f.tr){
  const tr={frames:[],i:-10};tracks.push(tr);f.tr=tr;
 }
}
const smooth=x=>(x=clamp(x,0,1),x*x*(3-2*x));
function reduce(keys,fits,hist){
 // Simplify a complete moving track, not one pair of adjacent rounds at a
 // time. Preserve starts, stops and bends. Test shortcuts against ownership.
 const out=[];
 function segment(a,b){
  if(a===b)return;
  const l=keys[a],r=keys[b];
  let worst=1,index=-1;
  for(let j=a+1;j<b;j++){
   const q=keys[j],f=(q.t-l.t)/(r.t-l.t),mix=k=>l[k]+(r[k]-l[k])*f;
   const x=mix('x'),y=mix('y'),angle=mix('angle');
   let error=Math.max(Math.hypot(q.x-x,q.y-y)/2.6,Math.abs(q.angle-angle)/5,
     Math.abs(q.size-mix('size'))/3,Math.abs(q.weight-mix('weight'))/.075);
   if(error<1&&!fits(x,y,angle,q.half,q.h,q.side,hist[q.i].cellOwners))error=1.2;
   if(error>worst){worst=error;index=j}
  }
  if(index>=0){segment(a,index);segment(index,b)}else out.push(r);
 }
 for(let i=0;i<keys.length;){
  const start=i;out.push(keys[i]);
  if(!keys[i].hidden){
   while(i+1<keys.length&&!keys[i+1].hidden)i++;
   segment(start,i);
  }
  i++;
 }
 return out;
}
function nearest(p,f){
 let d=Infinity;
 for(const a of f.points)if(a.weight>.24)d=Math.min(d,(p.x-a.x)**2+(p.y-a.y)**2);
 return Math.sqrt(d);
}
function trackSide(tr,side,hist,stop,fit,occupied,cam,winner){
 const frames=tr.frames,other=side==='red'?'blue':'red';
 const count=(i,k)=>hist[i]?.[k+'ActiveTroops']||0;
 const weak=winner?winner===other:stop+1<hist.length&&count(stop,side)<count(stop,other)*.58;
 const length=frames.length;
 const step=clamp(Math.round(length/11),4,9);
 const tail=Math.min(stop,Math.max(3,Math.round((stop+1)*.23)));
 const samples=[];
 let last=null,initial=0;
 function shot(j){
  const {i,f,mass}=frames[j],frame=hist[i],owners=frame.cellOwners||{};
  const n=count(i,side)*mass;
  if(n<=0)return null;
  const retreat=weak&&stop>=5?smooth((i-(stop-tail))/tail):0;
  const points=anchors(f,{mid:last});
  const base=initial||clamp(Math.round(87+4*Math.log10(n/10000)),72,96);
  const size=Math.max(30,Math.round(base*(1-.34*retreat)));
  const trySize=value=>place(f,points,last,side,owners,n,occupied[i],fit,frames[j].caps,value,retreat);
  let p=trySize(size);
  if(!initial){
   for(const k of [.88,.75,.62,.49,.38]){
    if(p&&p.cost<=18)break;
    const q=trySize(Math.max(30,Math.round(size*k)));
    if(q&&(!p||q.cost+.58*(p.size-q.size)<p.cost))p=q;
   }
   if(p)initial=p.size;
  }
  if(!p)return null;
  // A small rotation dead band absorbs jagged H3 edges. Never spin through
  // vertical when a near north-south tangent changes the sign of its slope.
  if(last&&Math.abs(p.angle-last.angle)<4&&fit(p.x,p.y,last.angle,p.half,p.h,side,owners))p.angle=last.angle;
  return {...p,i,t:frame.tick??i,side,weight:mass};
 }
 for(let j=0;j<length;j++){
  const {i,f,mass}=frames[j],frame=hist[i],owners=frame.cellOwners||{};
  const due=!last||i-last.i>=step||j===length-1||i===stop-tail||
   Math.abs(last.weight-mass)>.13||frames[j+1]?.i>i+1;
  // Between knots only test the old footprint. Ignore a thin raid crossing
  // one corner, respond immediately when the main line reaches the centre.
  if(!due&&fit(last.x,last.y,last.angle,last.half,last.h,side,owners)&&nearest(last,f)<29)continue;
  let p=shot(j);
  if(!p&&last&&fit(last.x,last.y,last.angle,last.half,last.h,side,owners)&&nearest(last,f)<42)
   p={...last,i,t:frame.tick??i,weight:mass};
  if(!p){
   if(last)samples.push({t:frame.tick??i,hidden:true,i});
   last=null;continue;
  }
  samples.push(p);last=p;
 }
 if(!samples.length)return [];
 const end=frames.at(-1).i;
 if(last&&end<stop)samples.push({t:hist[end+1].tick??end+1,i:end+1,hidden:true});
 function valid(p){
  return fit(p.x,p.y,p.angle,p.half,p.h,side,hist[p.i].cellOwners||{})&&!occupied[p.i].some(b=>overlap(b,p));
 }
 // A symmetric filter has no lag behind a moving front. Do not smooth
 // through spawn, disappearance, or an intervening occupied location.
 const curve=samples.map((p,j)=>{
  const l=samples[j-1],r=samples[j+1];
  if(!l||!r||p.hidden||l.hidden||r.hidden)return p;
  const t=(p.i-l.i)/(r.i-l.i),q={...p};
  for(const k of ['x','y','angle'])q[k]=p[k]*.46+.54*(l[k]+t*(r[k]-l[k]));
  return valid(q)?q:p;
 });
 // Insert a support point only where the planned chord crosses enemy
 // territory for more than a corner, or falls behind a broad advance.
 const checked=[];
 let j=0;
 for(const r of curve){
  let l=checked.at(-1);
  if(l&&!l.hidden&&!r.hidden)for(;j<frames.length&&frames[j].i<r.i;j++){
   const {i,f,mass}=frames[j];if(i<=l.i)continue;
   const t=hist[i].tick??i,v=(t-l.t)/(r.t-l.t),p={...l,i,t,weight:mass};
   for(const k of ['x','y','angle','half','h','size'])p[k]=l[k]+(r[k]-l[k])*v;
   if(valid(p)&&nearest(p,f)<33){occupied[i].push(p);continue}
   last=p;
   const q=shot(j);
   if(q){checked.push(q);occupied[i].push(q);l=q}
  }
  if(!r.hidden)occupied[r.i].push(r);
  checked.push(r);
 }
 return reduce(checked,fit,hist).map(p=>{
  if(p.hidden)return {t:p.t,hidden:true};
  const {lng,lat}=cam.geo(p.x,p.y);
  return {t:p.t,lng,lat,size:Math.round(p.size),angle:Math.round(p.angle*10)/10,weight:p.weight,curve225:true};
 });
}
async function solve(state,map,width,height,progress,cancel){
 const hist=state.history,cam=camera(map,width,height);
 const id=Object.keys(state.cells||{})[0]||Object.keys(hist[0]?.cellOwners||{})[0];
 if(!id||!hist.length)throw Error('当前回放没有可用的战线记录');
 let stop=hist.length-1;
 while(stop>0&&w.__TNO_VIDEO__?.isSettlement(hist[stop]))stop--;
 const fits=coverage(cam,w.__SIM_H3_RESOLUTION__(id),state.mapStyle);
 const tracks=[],railHistory=[],occupied=hist.map(()=>[]),totals=hist.map(()=>0);
 let last=performance.now();
 for(let i=0;i<=stop;i++){
  if(cancel())return null;
  const frame=hist[i],owners=frame.cellOwners||{};
  let edges=frame.frontlineEdges;
  if(!edges?.length&&frame.redActiveTroops&&frame.blueActiveTroops){
   edges=[];
   for(const id in owners)if(owners[id]==='red'){
    for(const n of w.__SIM_H3_NEIGHBORS__(id))if(owners[n]==='blue')edges.push(...w.__SIM_H3_SHARED_SEGMENTS__(id,n));
   }
  }
  const recent=new Set();
  for(const side of sides)for(const id of frame.front178?.rail?.[side]?.ids||[]){
   const [lat,lon]=w.__SIM_H3_CENTER__(id),p=cam.project([lon,lat]);
   recent.add(Math.floor(p.x/7)+4096*Math.floor(p.y/7));
  }
  railHistory.push(recent);if(railHistory.length>4)railHistory.shift();
  const rails=new Set();for(const set of railHistory)for(const k of set)rails.add(k);
  const fronts=components(edges||[],cam,rails);
  assign(fronts,tracks,i);
  const caps=capitalBoxes(cam,frame,state);
  for(const f of fronts){
   const tr=f.tr;delete f.tr;
   if(f.points.length>240){
    // Bound history memory for long high-resolution coastlines.
    const stride=Math.ceil(f.points.length/240),sample=[];
    for(let j=0;j<f.points.length;j+=stride)sample.push(f.points[j]);
    f.points=sample;
   }
   tr.frames.push({i,f,caps});
   if(fronts.length===1||f.open&&!fronts.some(a=>a.open&&a.total>f.total))tr.primary=true;
   tr.i=i;tr.mid={x:f.x,y:f.y,radius:f.radius,total:f.total,open:f.open};
  }
  if(performance.now()-last>20){progress(i+1,stop+1+tracks.length);await delay();last=performance.now()}
 }
 // Reject short-lived secondary fragments and ordinary encirclements.
 const active=tracks.filter(t=>{
  if(t.primary)return true;
  let span=0,last=-2;
  for(const {i,f} of t.frames){
   span=i===last+1?span+1:1;last=i;
   if(span>=(f.open?Math.min(3,stop+1):5))return true;
  }
  return false;
 });
 active.sort((a,b)=>Number(!!b.primary)-Number(!!a.primary)||b.frames.length-a.frames.length);
 for(const tr of active){
  let mass=0;
  for(const q of tr.frames){
   const k=Math.sqrt(q.f.total);
   mass=mass ? .82*mass+.18*k : k;q.mass=mass;totals[q.i]+=mass;
  }
 }
 const groups=[];
 for(let i=0;i<active.length;i++){
  const tr=active[i],group={};
  for(const q of tr.frames)q.mass/=totals[q.i];
  for(const side of sides){
   if(cancel())return null;
   group[side]=trackSide(tr,side,hist,stop,fits,occupied,cam,state.winner);
   if(performance.now()-last>18){progress(stop+1+i,stop+1+active.length);await delay();last=performance.now()}
  }
  if(group.red.length||group.blue.length)groups.push(group);
 }
 if(!groups.length)throw Error('画面内没有可放置数字的接触线，请调整取景或手动放置');
 return groups;
}
w.__CAPTION224__={solve};
})(window);
