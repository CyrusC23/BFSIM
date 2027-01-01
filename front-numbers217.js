// Satellite troop captions. Work in a small projected ownership mask, never
// read the satellite pixels, and never modify the simulation's H3 ownership.
(function(w){
'use strict';
const live=new WeakMap(),movie=new WeakMap(),tracks=new WeakMap();
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),sq=x=>x*x;
function submit(map,view,red,blue,rc,bc){
 view.labels217={red,blue,rc,bc};
 live.set(map,view);
}
function film(map,g,shape){
 if(!g){movie.delete(map);return;}
 movie.set(map,{shape,rl:g.redLawData,bl:g.blueLawData,rc:g.redCapturedData,bc:g.blueCapturedData});
}
function camera(map){
 const p=map.getCenter(),c=map.getCanvas();
 return [p.lng,p.lat,map.getZoom(),map.getBearing(),map.getPitch(),c.clientWidth,c.clientHeight].join('/');
}
function path(map,data){
 if(!data?.features?.length)return null;
 const center=map.getCenter().lng,p=new Path2D();
 for(const f of data.features){
  const g=f.geometry;if(!g)continue;
  for(const poly of g.type==='MultiPolygon'?g.coordinates:[g.coordinates])for(const ring of poly){
   let start=true,lon=center;
   for(const pair of ring){
    lon=pair[0]+360*Math.round((lon-pair[0])/360);
    const pt=map.project([lon,pair[1]]);
    if(start)p.moveTo(pt.x,pt.y);else p.lineTo(pt.x,pt.y);
    start=false;
   }
   p.closePath();
  }
 }
 if(map.getRenderWorldCopies?.()&&!map.getPitch()){
  const world=512*2**map.getZoom(),c=map.getCanvas(),theta=map.getBearing()*Math.PI/180;
  const n=Math.ceil(Math.hypot(c.clientWidth,c.clientHeight)/world);
  if(world<2*Math.hypot(c.clientWidth,c.clientHeight)||Math.abs(center)>135){
   const copy=new Path2D(p);
   for(let i=1;i<=n;i++)for(const t of [-i,i])p.addPath(copy,new DOMMatrix().translate(t*world*Math.cos(theta),-t*world*Math.sin(theta)));
  }
 }
 return p;
}
function surface(W,H){
 const c=document.createElement('canvas');c.width=W;c.height=H;
 return c.getContext('2d',{willReadFrequently:true});
}
function fill(ctx,p,side){
 if(p){ctx.fillStyle=side===1?'#ff0000':'#0000ff';ctx.fill(p,'evenodd');}
}
function raster(t,map,geo,W,H,blocks,cam){
 const c=map.getCanvas(),scale=Math.min(256/Math.min(W,H),570/Math.max(W,H));
 const X=Math.ceil(W*scale),Y=Math.ceil(H*scale),dim=Math.min(X,Y);
 const fit=Math.max(W/c.width,H/c.height),sx=c.width*fit/c.clientWidth*scale,sy=c.height*fit/c.clientHeight*scale;
 const k=[cam,W,H].join('/');
 if(!t.base||t.key!==k||t.red!==geo.red||t.blue!==geo.blue){
  if(!t.base||t.base.canvas.width!==X||t.base.canvas.height!==Y){
   t.base=surface(X,Y);t.ctx=surface(X,Y);t.own=new Int8Array(X*Y);t.rows=new Int16Array((X+1)*Y);
  }
  const b=t.base;
  b.resetTransform();b.clearRect(0,0,X,Y);
  t.transform=[sx,0,0,sy,(W-c.width*fit)*scale/2,(H-c.height*fit)*scale/2];
  b.setTransform(...t.transform);
  fill(b,path(map,geo.red),1);fill(b,path(map,geo.blue),-1);
  t.key=k;t.red=geo.red;t.blue=geo.blue;t.parts=null;
 }
 if(t.parts&&t.parts.every((p,i)=>p===[geo.rc,geo.bc,geo.rl,geo.bl][i])&&t.blocks===blocks.join())return t.board;
 t.parts=[geo.rc,geo.bc,geo.rl,geo.bl];t.blocks=blocks.join();
 const {ctx,own,rows}=t;
 ctx.resetTransform();ctx.clearRect(0,0,X,Y);ctx.drawImage(t.base.canvas,0,0);
 ctx.setTransform(...t.transform);
 const shape=geo.shape||((d)=>path(map,d));
 if(geo.rl)fill(ctx,shape(geo.rl),1);
 if(geo.bl)fill(ctx,shape(geo.bl),-1);
 fill(ctx,shape(geo.rc),1);fill(ctx,shape(geo.bc),-1);
 ctx.resetTransform();
 for(const [x,y,b,h] of blocks)ctx.clearRect(x*scale-2,y*scale-2,b*scale+4,h*scale+4);
 const bytes=ctx.getImageData(0,0,X,Y).data;
 for(let y=0;y<Y;y++){
  let total=0;
  for(let x=0,i=y*X;x<X;x++,i++){
   const j=i*4;
   own[i]=bytes[j+3]<215?0:bytes[j]>198?1:bytes[j+2]>198?-1:0;
   rows[i+y+1]=total+=own[i];
  }
 }
 // A single neutral antialias pixel may separate the two ownerships.
 const edges=[];
 for(let y=1;y<Y-2;y++)for(let x=1,i=y*X+1;x<X-2;x++,i++){
  const a=own[i];if(!a)continue;
  const dx=own[i+1]?1:2,dy=own[i+X]?1:2;
  if(own[i+dx]===-a)edges.push({x:x+dx/2,y,nx:-a,ny:0});
  if(own[i+dy*X]===-a)edges.push({x,y:y+dy/2,nx:0,ny:-a});
 }
 return t.board={X,Y,dim,scale,own,rows,edges};
}
// Check the complete rotated text box with a margin for stroke and shadow.
// Row-prefix sums reject islands and channels even inside the word.
function fits(b,x,y,a,hw,hh,side){
 const c=Math.cos(a),s=Math.sin(a),ac=Math.abs(c),as=Math.abs(s);
 const w=ac*hw+as*hh,h=as*hw+ac*hh;
 if(x-w<1||x+w>=b.X-1||y-h<1||y+h>=b.Y-1||b.own[Math.floor(y)*b.X+Math.floor(x)]!==side)return false;
 const top=Math.floor(y-h),bottom=Math.ceil(y+h);
 for(let j=top;j<=bottom;j++){
  const v=j-y;
  let l=-w,r=w;
  if(ac>.0001){
   const mid=-s*v/c,d=(hw+.65)/ac;
   l=Math.max(l,mid-d);r=Math.min(r,mid+d);
  }
  if(as>.0001){
   const mid=c*v/s,d=(hh+.65)/as;
   l=Math.max(l,mid-d);r=Math.min(r,mid+d);
  }
  if(l>r)continue;
  const L=Math.floor(x+l),R=Math.ceil(x+r)+1,row=j*(b.X+1);
  if(b.rows[row+R]-b.rows[row+L]!==side*(R-L))return false;
 }
 return true;
}
// Fit the local tangent over the width of a number, not a single jagged edge.
// Prefer the already tracked section of the front over distant small pockets.
function axes(b,last){
 const pts=b.edges;if(pts.length<3)return [];
 const step=Math.max(1,Math.ceil(pts.length/440)),rad=b.dim*.19,r2=rad*rad;
 const out=[],bins=new Set();
 for(let i=0;i<pts.length;i+=step){
  const p=pts[i],bin=(p.x>>3)+128*(p.y>>3);
  if(bins.has(bin))continue;bins.add(bin);
  let xx=0,xy=0,yy=0,nx=0,ny=0,n=0;
  for(let j=0;j<pts.length;j+=step){
   const q=pts[j],x=q.x-p.x,y=q.y-p.y,u=1-(x*x+y*y)/r2;
   if(u<=0)continue;
   xx+=u*x*x;xy+=u*x*y;yy+=u*y*y;nx+=u*q.nx;ny+=u*q.ny;n+=u;
  }
  if(n<2)continue;
  const a=.5*Math.atan2(2*xy,xx-yy);
  const norm=(-Math.sin(a)*nx+Math.cos(a)*ny)>=0?1:-1;
  const center=Math.hypot(p.x-b.X/2,p.y-b.Y/2);
  const drift=last?Math.hypot(p.x-last.x,p.y-last.y):0;
  const cost=.35*center+.78*drift-.33*Math.min(rad,n*step)+2*yy/(xx+yy+1);
  out.push({x:p.x,y:p.y,a,norm,cost});
 }
 return out.sort((a,b)=>a.cost-b.cost).slice(0,22);
}
const font=s=>'900 '+s+'px Arial, sans-serif';
function choose(b,axes,side,prev,ideal,ratio,anchor){
 const min=b.dim*.028;
 let best=null;
 for(const p of axes){
  if(best&&p.cost>best.score+4)continue;
  const sign=p.norm*side,dx=Math.cos(p.a),dy=Math.sin(p.a);
  let angle=clamp(p.a,-1.23,1.23);
  if(prev&&Math.abs(prev.a-angle)<.9)angle=prev.a+.34*(angle-prev.a);
  // Prefer moving along the line to squeezing a number into a thin salient.
  for(const factor of [1,.86,.72,.58,.46]){
   const f=Math.max(min,ideal*factor),hw=f*ratio/2+1.7,hh=f*.46+1.8;
   const penalty=(1-factor)*b.dim*.47;
   if(best&&p.cost+penalty>best.score)break;
   for(const a of [angle,0]){
    for(const offset of [1.24,1.62,.94,2.12,2.7,3.4]){
     const d=Math.max(hh+1,f*offset);
     const x=p.x-dy*sign*d,y=p.y+dx*sign*d;
     if(!fits(b,x,y,a,hw,hh,side))continue;
     const drift=prev?Math.hypot(x-prev.x,y-prev.y)*.74+Math.abs(a-prev.a)*18:0;
     const follow=anchor ? .32*Math.hypot(anchor.x-p.x,anchor.y-p.y) : 0;
     const score=p.cost+penalty+drift+follow+Math.abs(offset-1.24)*f*.64+Math.abs(a-angle)*10;
     if(!best||score<best.score)best={x,y,a,f,score,anchor:p};
    }
    if(Math.abs(angle)<.12)break;
   }
   if(f<=min)break;
  }
 }
 // Lobed coasts and small pockets may have no straight normal long
 // enough. Search a bounded area near the last anchor before hiding.
 if(!best&&axes.length){
  const origin=prev||axes[0],R=.27*b.dim;
  for(const f of [ideal*.72,ideal*.56,min]){
   if(f<min)continue;
   const hw=f*ratio/2+1.7,hh=f*.46+1.8;
   for(let y=Math.max(1,Math.floor(origin.y-R));y<Math.min(b.Y-1,origin.y+R);y+=3){
    for(let x=Math.max(1,Math.floor(origin.x-R));x<Math.min(b.X-1,origin.x+R);x+=3){
     if(b.own[y*b.X+x]!==side)continue;
     const dist=sq(x-origin.x)+sq(y-origin.y);
     if(best&&dist>=best.score)continue;
     for(const a of [prev?.a??axes[0].a,0]){
      if(!fits(b,x,y,a,hw,hh,side))continue;
      let anchor=null,near=sq(R);
      for(const p of axes){
       const d=sq(x-p.x)+sq(y-p.y);
       if(d<near){near=d;anchor=p;}
      }
      if(anchor)best={x,y,a,f,anchor,score:dist};
      break;
     }
    }
   }
   if(best)break;
  }
 }
 return best;
}
function smooth(b,side,p,q,k,ratio){
 if(!p||!q)return q;
 const fitsHere=(x,y,a,f)=>fits(b,x,y,a,f*ratio/2+1.7,f*.46+1.8,side);
 const f=q.f<p.f?q.f:p.f+(q.f-p.f)*k;
 const angle=p.a+clamp(q.a-p.a,-.39,.39)*k;
 const distance=Math.hypot(q.x-p.x,q.y-p.y);
 if(distance<1.9&&Math.abs(q.a-p.a)<.07&&fitsHere(p.x,p.y,p.a,f))return {...q,x:p.x,y:p.y,a:p.a,f};
 // When a bank actually disappears, containment takes priority over easing.
 for(const t of [k,.5,.75,1]){
  if(t<k)continue;
  const x=p.x+(q.x-p.x)*t,y=p.y+(q.y-p.y)*t,a=t===1?q.a:angle;
  if(fitsHere(x,y,a,f))return {...q,x,y,a,f};
 }
 return q;
}
function draw(ctx,W,H,opt,blocks){
 const s=w.__SIM_STORE__.getState(),m=s.mapInstance;
 if(!m)return;
 const current=live.get(m),view=opt.live?(w.__SIM_RENDER_SYNC__.shownFrame(m)||current):current;
 if(!view?.labels217||view.mapStyle!=='satellite')return;
 const geo=opt.frame&&movie.has(m)?{...view.labels217,...movie.get(m)}:view.labels217;
 const frame=opt.frame||view,cam=camera(m);
 let t=tracks.get(ctx.canvas);
 const at=opt.index??(view.index192??view.tick);
 if(!t||t.map!==m||at<t.at||at>t.at+4||t.W!==W||t.H!==H){
  t={map:m,cam,W,H};tracks.set(ctx.canvas,t);
 }
 const b=raster(t,m,geo,W,H,blocks,cam);
 // Reproject the established positions when the camera moves. Even a
 // one-pixel pan must not trigger a new search on another frontier.
 if(t.cam!==cam){
  const project=p=>{
   if(!p?.world)return null;
   const point=m.project(p.world),a=t.transform;
   const x=point.x*a[0]+a[4],y=point.y*a[3]+a[5];
   return x<0||y<0||x>=b.X||y>=b.Y?null:{...p,x,y};
  };
  t.anchor=project(t.anchor);t.pos=t.pos?.map(project);
  t.cam=cam;
 }
 const record=p=>{
  if(!p)return;
  const a=t.transform;p.world=m.unproject([(p.x-a[4])/a[0],(p.y-a[5])/a[3]]);
 };
 const values=[frame.redActiveTroops??view.red?.activeTroops,frame.blueActiveTroops??view.blue?.activeTroops].map(v=>Math.max(0,Math.round(v||0)));
 const digits=values.map(v=>String(v).length).join('-');
 const update=t.lastBoard!==b||t.digits!==digits||t.at!==at&&(!opt.frame||at%4===0);
 const k=opt.frame?1-Math.exp(-9/(opt.fps||30)):.43;
 if(update){
  const line=axes(b,t.anchor);
  const next=[];
  ctx.save();ctx.font=font(100);
  for(let j=0;j<2;j++){
   const n=values[j];if(!n||!line.length)continue;
   const ratio=ctx.measureText(String(n)).width/100+.045;
   const ideal=b.dim*clamp(.069*Math.pow(n/500000,.097),.043,.078);
   const target=choose(b,line,j?-1:1,t.pos?.[j],ideal,ratio,next[0]?.anchor);
   if(target)next[j]={...target,ratio};
  }
  ctx.restore();
  t.targets=next;t.anchor=next[0]?.anchor||next[1]?.anchor;
  t.digits=digits;t.lastBoard=b;record(t.anchor);
 }
 t.at=at;
 const old=t.pos;t.pos=[];
 for(let j=0;j<2;j++){
  const n=values[j],q=t.targets?.[j];if(!n||!q)continue;
  const p=smooth(b,j?-1:1,old?.[j],q,k,q.ratio);
  t.pos[j]=p;record(p);
  const f=p.f/b.scale;
  ctx.save();ctx.translate(p.x/b.scale,p.y/b.scale);ctx.rotate(p.a);
  ctx.font=font(f);ctx.textBaseline='middle';ctx.textAlign='center';
  ctx.fillStyle='#fff';ctx.strokeStyle=j?'rgba(15,49,82,.65)':'rgba(91,23,28,.68)';
  ctx.lineWidth=f*.035;ctx.lineJoin='round';ctx.shadowColor='rgba(0,0,0,.87)';
  ctx.shadowBlur=f*.065;ctx.shadowOffsetX=f*.06;ctx.shadowOffsetY=f*.075;
  ctx.strokeText(String(n),0,0);ctx.fillText(String(n),0,0);ctx.restore();
 }
}
w.__NUM217__={submit,film,draw,camera};
})(window);
