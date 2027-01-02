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
 const m=map.getCanvas(),k=Math.max(width/m.width,height/m.height),center=map.getCenter().lng;
 const scale=S/Math.min(width,height),W=width*scale,H=height*scale;
 const dx=(W-scale*k*m.width)/2,dy=(H-scale*k*m.height)/2;
 const sx=scale*k*m.width/m.clientWidth,sy=scale*k*m.height/m.clientHeight;
 function project(p){
  const a=map.project([p[0]+360*Math.round((center-p[0])/360),p[1]]);
  return {x:a.x*sx+dx,y:a.y*sy+dy};
 }
 function geo(x,y){return map.unproject([(x-dx)/sx,(y-dy)/sy])}
 return {W,H,project,geo,sx,sy};
}
// Join shared H3 edge endpoints before fitting a tangent. Never join lines just
// because their bounding boxes overlap. Components may split or reunite later.
function components(edges,cam){
 const adj=new Map(),samples=[];
 const key=p=>Math.round(p[0]*1e6)+','+Math.round(p[1]*1e6);
 function vertex(p){
  const k=key(p);
  let v=adj.get(k);if(!v){v={p:cam.project(p),links:[]};adj.set(k,v)}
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
  let x=0,y=0,total=0,open=false;
  start.seen=true;
  for(let i=0;i<queue.length;i++){
   const {a,b,l}=queue[i];
   for(const v of [a,b]){
    if(v.links.length===1)open=true;
    for(const s of v.links)if(!s.seen){s.seen=true;queue.push(s)}
   }
   const n=Math.ceil(l/4);
   for(let j=0;j<n;j++){
    const q=(j+.5)/n,px=a.p.x+(b.p.x-a.p.x)*q,py=a.p.y+(b.p.y-a.p.y)*q;
    if(px<0||px>=cam.W||py<0||py>=cam.H)continue;
    const weight=l/n;points.push({x:px,y:py,weight});
    x+=px*weight;y+=py*weight;total+=weight;
   }
  }
  if(!total)continue;
  x/=total;y/=total;
  let radius=0;
  for(const p of points)radius=Math.max(radius,Math.hypot(p.x-x,p.y-y));
  fronts.push({x,y,points,total,radius,open});
 }
 fronts.sort((a,b)=>b.total-a.total);
 return fronts.filter((f,i)=>!i||f.radius>=(f.open?2:5)&&f.total>=Math.min(16,fronts[0].total*.075));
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
  if(owner(x,y,owners)!==side)return false;
  if(!half&&!h)return true;
  const c=Math.cos(angle*deg),s=Math.sin(angle*deg);
  const steps=Math.max(1,Math.ceil(2*half/2.6)),across=Math.max(2,Math.ceil(2*h/3));
  for(let n=0;n<=steps;n++){
   const u=half*(2*n/steps-1);
   for(let j=0;j<=across;j++){
    const v=h*(2*j/across-1);
    if(owner(x+u*c-v*s,y+u*s+v*c,owners)!==side)return false;
   }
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
 const merit=p=>dist(p,f)+(old ? .62*dist(old,p) : 0);
 for(const p of f.points)p.rank=merit(p);
 const sorted=f.points.slice().sort((a,b)=>a.rank-b.rank);
 const out=[];
 for(const p of sorted){
  if(out.some(q=>dist(p,q)<clamp(f.radius*.23,5,18)))continue;
  const direction=tangent(f,p);
  out.push({...p,direction});
  if(out.length===11)break;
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
function place(front,anchors,previous,side,owners,troops,boxes,fits,capitals){
 // Slight size response to strength. A narrowing pocket is allowed to shrink
 // much further than the strength curve so the digits remain on their side.
 const target=clamp(83+6*Math.log10(Math.max(1,troops)/10000),70,101);
 const ideal=previous?Math.min(target,previous.size+5):target;
 const digits=String(Math.max(1,Math.round(troops))).length;
 let best=null;
 function consider(x,y,angle,size,cost){
  if(best&&cost>=best.cost)return;
  const font=S*.067*size/100,h=font*.54+.75,half=font*(.287*digits+.11)+1;
  const p={x,y,angle,size,cost,h,half};
  if(boxes.some(q=>overlap(q,p))||!fits(x,y,angle,half,h,side,owners))return;
  if(capitals.some(q=>overlap(q,p)))p.cost+=28;
  if(!best||p.cost<best.cost)best=p;
 }
 for(let i=0;i<anchors.length;i++){
  const a=anchors[i];
  let angle=a.direction;
  if(previous){
   const delta=turn(angle,previous.angle);
   angle=previous.angle+clamp(delta*.38,-11,11);
  }
  angle=clamp(angle,-84,84);
  for(const rot of [angle,clamp(a.direction,-84,84)]){
   if(rot!==angle&&(Math.abs(rot-angle)<8||Math.abs(rot-angle)>62))continue;
   const nx=-Math.sin(rot*deg),ny=Math.cos(rot*deg);
   for(const d of [22,15,30,10,40,6,50]){
    for(const sign of [1,-1]){
     const x=a.x+nx*d*sign,y=a.y+ny*d*sign;
     const shift=previous?Math.hypot(x-previous.x,y-previous.y):0;
     const base=.52*Math.abs(d-21)+.33*dist(a,front)+.44*shift+
       (previous ? .23*Math.abs(rot-previous.angle) : 0);
     for(const factor of [1,.86,.7,.54,.39]){
      const size=Math.max(30,Math.round(ideal*factor));
      const cost=base+(ideal-size)*.63;
      if(best&&cost>=best.cost)break;
      consider(x,y,rot,size,cost);
     }
    }
   }
   if(rot===a.direction)break;
  }
 }
 if(!best){
  // A narrow strip may run diagonally away from the main axis. Look along
  // the strip instead of crossing into the opposing colour or a neutral area.
  for(const a of anchors.slice(0,5)){
   for(let j=0;j<12;j++){
    const theta=j*Math.PI/6;
    for(const d of [12,24,36]){
     const x=a.x+d*Math.cos(theta),y=a.y+d*Math.sin(theta);
     if(!fits(x,y,0,0,0,side,owners))continue;
     for(const angle of [a.direction,0,45,-45,82,-82]){
      const cost=.5*dist(a,front)+.38*d+Math.abs(turn(angle,a.direction))*.14+
       (previous ? .6*dist({x,y},previous)+Math.abs(angle-previous.angle)*.25:0);
      for(const size of [52,40,30])consider(x,y,angle,size,cost+52-size);
     }
    }
   }
  }
 }
 if(!best)return null;
 if(previous){
  const next=best;
  // Ease changes while the entire oriented label still fits the new owner.
  for(const f of [.47,.7,.88]){
   const x=previous.x+(next.x-previous.x)*f,y=previous.y+(next.y-previous.y)*f;
   const size=Math.round(previous.size+(next.size-previous.size)*f);
   consider(x,y,previous.angle+(next.angle-previous.angle)*f,size,next.cost-1);
   if(best!==next)break;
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
  pairs.push({tr,f,cost:d+10*Math.abs(Math.log(f.total/tr.mid.total))+9*(i-tr.i-1)});
 }
 pairs.sort((a,b)=>a.cost-b.cost);
 for(const {tr,f} of pairs)if(!used.has(tr)&&!f.tr){f.tr=tr;used.add(tr)}
 for(const f of fronts)if(!f.tr){
  const tr={red:[],blue:[],last:{},i:-10};tracks.push(tr);f.tr=tr;
 }
}
function simplify(keys){
 // Retain bends, arrivals and small manual-editable intervals, discard stationary samples.
 if(keys.length<3)return keys;
 const out=[keys[0]];
 for(let i=1;i+1<keys.length;i++){
  const a=out.at(-1),b=keys[i],c=keys[i+1];
  if(!a.hidden&&!b.hidden&&!c.hidden&&c.t-a.t<=5){
   const t=(b.t-a.t)/(c.t-a.t);
   const offset=k=>Math.abs(a[k]+(c[k]-a[k])*t-b[k]);
   if(offset('x')<.48&&offset('y')<.48&&offset('angle')<1.1&&offset('size')<1.5&&offset('weight')<.025)continue;
  }
  out.push(b);
 }
 out.push(keys.at(-1));return out;
}
async function solve(state,map,width,height,progress,cancel){
 const hist=state.history,cam=camera(map,width,height);
 const id=Object.keys(state.cells||{})[0]||Object.keys(hist[0]?.cellOwners||{})[0];
 if(!id||!hist.length)throw Error('当前回放没有可用的战线记录');
 const fits=coverage(cam,w.__SIM_H3_RESOLUTION__(id),state.mapStyle);
 const tracks=[];
 let last=performance.now();
 for(let i=0;i<hist.length;i++){
  if(cancel())return null;
  const frame=hist[i],owners=frame.cellOwners||{},t=frame.tick??i;
  let edges=frame.frontlineEdges;
  // Old saves may contain ownership snapshots without a recorded contour.
  if(!edges?.length&&frame.redActiveTroops&&frame.blueActiveTroops){
   edges=[];
   for(const id in owners)if(owners[id]==='red'){
    for(const n of w.__SIM_H3_NEIGHBORS__(id))if(owners[n]==='blue')edges.push(...w.__SIM_H3_SHARED_SEGMENTS__(id,n));
   }
  }
  const fronts=components(edges||[],cam);
  assign(fronts,tracks,i);
  let sum=0;
  for(const f of fronts){
   const tr=f.tr;
   const next=Math.sqrt(f.total);
   f.mass=tr.mass ? .7*tr.mass+.3*next : next;sum+=f.mass;
  }
  const boxes=[],capitals=capitalBoxes(cam,frame,state);
  for(const f of fronts){
   const tr=f.tr,points=anchors(f,tr),weight=f.mass/sum;
   for(const side of sides){
    const n=frame[side+'ActiveTroops']??0;
    if(n<=0)continue;
    const p=place(f,points,i===tr.i+1?tr.last[side]:null,side,owners,n*weight,boxes,fits,capitals);
    if(!p)continue;
    const at=cam.geo(p.x,p.y);
    boxes.push(p);tr.last[side]=p;
    tr[side].push({t,lng:at.lng,lat:at.lat,x:p.x,y:p.y,size:p.size,angle:Math.round(p.angle*10)/10,weight});
   }
   tr.i=i;tr.mass=f.mass;tr.mid={x:f.x,y:f.y,radius:f.radius,total:f.total};
  }
  for(const tr of tracks)for(const side of sides){
   const end=tr[side].at(-1);
   if(end&&!end.hidden&&end.t!==t){tr[side].push({t,hidden:true});tr.last[side]=null}
  }
  if(performance.now()-last>20){progress(i+1,hist.length);await delay();last=performance.now()}
 }
 const groups=[];
 for(const track of tracks){
  const group={};
  for(const side of sides){
   group[side]=simplify(track[side]).map(({x,y,...p})=>p);
  }
  if(group.red.length||group.blue.length)groups.push(group);
 }
 if(!groups.length)throw Error('画面内没有可放置数字的接触线，请调整取景或手动放置');
 return groups;
}
w.__CAPTION224__={solve};
})(window);
