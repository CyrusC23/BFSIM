// Reference-image registration. Source samples, fitting and resampling stay on the device.
(function(w){
'use strict';
const rad=Math.PI/180,limit=85.05112878,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=(x,c)=>x-360*Math.round((x-c)/360);
const my=lat=>-Math.asinh(Math.tan(clamp(lat,-limit,limit)*rad))/rad;
const latAt=y=>Math.atan(Math.sinh(-y*rad))/rad;
const labels={auto:'自动判断投影',merc:'墨卡托',rect:'等距圆柱（经纬网）',miller:'米勒圆柱',equal:'兰伯特等积圆柱',sin:'正弦投影',albers:'阿尔伯斯等积圆锥（中国）',lambert:'兰伯特等角圆锥（中国）'};
const bbox=(l,t,r,b)=>[[l,latAt(t)],[r,latAt(t)],[r,latAt(b)],[l,latAt(b)]];
function projection(id,center){
 // Coordinates in degree-sized units with positive y pointing down.
 switch(id){
  case 'merc':return {f:(x,y)=>[x,my(y)],inv:(x,y)=>[x,latAt(y)]};
  case 'rect':return {f:(x,y)=>[x,-y],inv:(x,y)=>[x,-y]};
  case 'miller':return {f:(x,y)=>[x,my(.8*y)/.8],inv:(x,y)=>[x,latAt(.8*y)/.8]};
  case 'equal':return {f:(x,y)=>[x,-Math.sin(rad*y)/rad],inv:(x,y)=>[x,-Math.asin(clamp(rad*y,-1,1))/rad]};
  case 'sin':return {f:(x,y)=>[(x-center)*Math.cos(rad*y),-y],inv:(x,y)=>[center+clamp(x/Math.max(.001,Math.cos(rad*y)),-180,180),-y]};
  case 'albers':case 'lambert':{
   const a=25*rad,b=47*rad,l0=wrap(105,center),tan=y=>Math.tan(Math.PI/4+y/2);
   const al=id==='albers',n=al?(Math.sin(a)+Math.sin(b))/2:Math.log(Math.cos(a)/Math.cos(b))/Math.log(tan(b)/tan(a));
   const k=al?Math.cos(a)**2+2*n*Math.sin(a):Math.cos(a)*tan(a)**n/n;
   return {f(x,y){
    const r=al?Math.sqrt(k-2*n*Math.sin(y*rad))/n:k/tan(y*rad)**n,t=n*(x-l0)*rad;
    return [r*Math.sin(t)/rad,r*Math.cos(t)/rad];
   },inv(x,y){
    const r=Math.hypot(x,y)*rad;
    return [l0+Math.atan2(x,y)/n,(al?Math.asin(clamp((k-(r*n)**2)/(2*n),-1,1)):2*Math.atan((k/r)**(1/n))-Math.PI/2)/rad];
   }};
  }
 }
 throw Error('请选择有效投影。');
}
// Fit a uniform scale, rotation and offset per candidate; rank errors in original pixels.
function fit(img,pairs,mode='auto'){
 const {width:W,height:H}=img,ps=pairs.filter(p=>p.imgUV&&p.map),N=ps.length;
 if(N<3)throw Error('请先标出至少 3 对同名点。');
 const mid=ps.reduce((s,p)=>s+wrap(p.map[0],ps[0].map[0]),0)/N;
 const coords=ps.map(p=>[wrap(p.map[0],mid),p.map[1],p.imgUV[0]*W,p.imgUV[1]*H]);
 let area=0;
 for(const [, ,x,y] of coords)for(const [,,u,v] of coords)area=Math.max(area,Math.abs((x-coords[0][2])*(v-coords[0][3])-(y-coords[0][3])*(u-coords[0][2])));
 if(area<W*H*.0005)throw Error('参考点太近或在同一直线上，请分散到图的不同区域。');
 let best;
 const candidates=mode==='auto'?Object.keys(labels).slice(1):[mode];
 for(const id of candidates){
  if(mode==='auto'&&(id==='albers'||id==='lambert')&&Math.abs(wrap(mid,105)-105)>60)continue;
  const proj=projection(id,mid);
  const pts=coords.map(([x,y,u,v])=>[...proj.f(x,y),u,v]);
  const [mx,ny,mu,nv]=[0,1,2,3].map(i=>pts.reduce((s,p)=>s+p[i],0)/N);
  let dot=0,cross=0,den=0;
  for(const [x,y,u,v] of pts){
   dot+=(x-mx)*(u-mu)+(y-ny)*(v-nv);cross+=(x-mx)*(v-nv)-(y-ny)*(u-mu);
   den+=(x-mx)**2+(y-ny)**2;
  }
  if(den<1e-10)continue;
  const a=dot/den,b=cross/den,d=a*a+b*b;
  if(d<1e-10)continue;
  const toImage=(x,y)=>[mu+a*(x-mx)-b*(y-ny),nv+b*(x-mx)+a*(y-ny)];
  const inverse=(u,v)=>proj.inv(mx+(a*(u-mu)+b*(v-nv))/d,ny+(a*(v-nv)-b*(u-mu))/d);
  const errors=pts.map(([x,y,u,v])=>{const [i,j]=toImage(x,y);return [i,j,u-i,v-j]});
  const rms=Math.sqrt(errors.reduce((s,p)=>s+p[2]**2+p[3]**2,0)/N);
  if(!Number.isFinite(rms)||best&&rms+.05>=best.rms)continue;
  function uv(x,y){
   const [u,v]=toImage(...proj.f(x,y));
   if(mode!=='auto'||rms<.25)return [u,v];
   // Smooth residual correction, tapering away from control points.
   let dx=0,dy=0,weight=1/((W*W+H*H)*.15);
   for(const p of errors){
    const k=1/(.01+(p[0]-u)**2+(p[1]-v)**2);
    dx+=p[2]*k;dy+=p[3]*k;weight+=k;
   }
   return [u+dx/weight,v+dy/weight];
  }
  best={id,rms,uv,inverse,mid,pad:mode==='auto'?Math.max(...errors.map(p=>Math.hypot(p[2],p[3]))):0};
 }
 if(!best||best.rms>.085*Math.hypot(W,H))throw Error('参考点偏差过大，请检查配对或更换投影。');
 return best;
}
function warp(src,model){
 const {width:W,height:H,data:input}=src,{mid,pad,uv,inverse}=model;
 let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
 function include(u,v){
  const [x,y]=inverse(u,v);
  if(!Number.isFinite(x+y))return;
  l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,my(y));b=Math.max(b,my(y));
 }
 for(let i=0;i<=96;i++){
  const x=-pad+(W+2*pad)*i/96,y=-pad+(H+2*pad)*i/96;
  include(x,-pad);include(x,H+pad);include(-pad,y);include(W+pad,y);
 }
 if(r-l>360){const c=model.id==='sin'?mid:(l+r)/2;l=c-180;r=c+180}
 if(!(b>t&&r>l)||!Number.isFinite(t+l+b+r))throw Error('投影范围无效，请重新标点。');
 // Keep pixel load bounded on mobile. Evaluate projection on a dense mesh, then bilinearly sample the original.
 const scale=Math.min(2048,Math.max(W,H)*1.35)/Math.max(b-t,r-l);
 const width=Math.max(2,Math.round((r-l)*scale)),height=Math.max(2,Math.round((b-t)*scale));
 const raster=new ImageData(width,height),out=raster.data,step=5;
 const row=y=>{
  const lat=latAt(t+(y+.5)*(b-t)/height),line=[];
  for(let x=0;x<width+step;x+=step)line.push(uv(l+(x+.5)*(r-l)/width,lat));
  return line;
 };
 let A=row(0),B;
 for(let y=0;y<height;y++){
  if(y%step===0){A=B||A;B=row(y+step)}
  const k=(y%step)/step;
  for(let x=0;x<width;x++){
   const j=Math.floor(x/step),h=(x%step)/step;
   const a=A[j],c=A[j+1],d=B[j],e=B[j+1];
   const u=(a[0]*(1-h)+c[0]*h)*(1-k)+(d[0]*(1-h)+e[0]*h)*k;
   const v=(a[1]*(1-h)+c[1]*h)*(1-k)+(d[1]*(1-h)+e[1]*h)*k;
   if(!(u>=0&&u<W&&v>=0&&v<H))continue;
   const sx=clamp(u-.5,0,W-1),sy=clamp(v-.5,0,H-1),X=Math.floor(sx),Y=Math.floor(sy);
   const fx=sx-X,fy=sy-Y,p=(Y*W+X)*4,q=X+1<W?p+4:p,off=Y+1<H?W*4:0;
   for(let i=0;i<4;i++)out[(y*width+x)*4+i]=((1-fx)*input[p+i]+fx*input[q+i])*(1-fy)+((1-fx)*input[p+off+i]+fx*input[q+off+i])*fy;
  }
 }
 const cv=document.createElement('canvas');cv.width=width;cv.height=height;
 cv.getContext('2d').putImageData(raster,0,0);
 return {pixels:raster,url:cv.toDataURL('image/png'),corners:bbox(l,t,r,b),aspect:(r-l)/(b-t),id:model.id};
}
// Pick spatially distributed edge samples. A blue/transparent ocean or a repeating
// background colour is useful evidence, but monochrome line drawings work too.
function outline(src){
 const scale=Math.min(1,360/Math.max(src.width,src.height));
 const W=Math.round(src.width*scale),H=Math.round(src.height*scale);
 if(Math.min(W,H)<36)throw Error('参考图太小，无法辨认海岸。');
 const cv=document.createElement('canvas'),thumb=document.createElement('canvas');
 cv.width=src.width;cv.height=src.height;cv.getContext('2d').putImageData(src,0,0);
 thumb.width=W;thumb.height=H;
 const ctx=thumb.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(cv,0,0,W,H);
 const d=ctx.getImageData(0,0,W,H).data,stride=4*W;
 const bins=new Map(),key=i=>d[i+3]<110?-1:(d[i]>>4)*256+(d[i+1]>>4)*16+(d[i+2]>>4);
 for(let y=3;y<H-3;y++)for(let x=3;x<W-3;x++){
  if(x>6&&x<W-7&&y>6&&y<H-7)continue;
  const i=(x+y*W)*4,k=key(i);
  bins.set(k,(bins.get(k)||0)+1);
 }
 const rank=[...bins].sort((a,b)=>b[1]-a[1]);
 const bg=rank[0][1]>(W+H)*1.1?rank[0][0]:null;
 function water(i){
  if(d[i+3]<100)return 3;
  if(d[i+2]>d[i]+14&&d[i+2]>d[i+1]-3)return 2;
  return key(i)===bg?1:0;
 }
 const cells=new Map(),span=Math.max(3,Math.round(Math.sqrt(W*H)/75));
 for(let y=4;y<H-4;y++)for(let x=4;x<W-4;x++){
  const i=(y*W+x)*4;
  let mag=0,nx=0,ny=0;
  for(let c=i;c<i+4;c++){
   const u=d[c+4]-d[c-4],v=d[c+stride]-d[c-stride],m=u*u+v*v;
   if(m>mag){mag=m;nx=u;ny=v}
  }
  if(mag<361)continue;
  mag=Math.sqrt(mag);nx/=mag;ny/=mag;
  const off=4*Math.round(3*nx)+stride*Math.round(3*ny),p=water(i+off),q=water(i-off);
  const confidence=p===q?0:Math.max(p,q);
  if(p>q){nx=-nx;ny=-ny}
  const score=confidence*125+Math.min(mag,115);
  const cell=Math.floor(x/span)+1024*Math.floor(y/span);
  if(!cells.has(cell)||score>cells.get(cell).score)cells.set(cell,{x:(x+.5-W/2)/W,y:(y+.5-H/2)/W,nx,ny,confidence,score});
 }
 let samples=[...cells.values()];
 const sea=samples.filter(p=>p.confidence>=2),flat=samples.filter(p=>p.confidence>0);
 const strong=sea.length>=Math.max(20,.08*samples.length);
 if(strong)samples=sea;
 else if(flat.length>=Math.max(24,.2*samples.length))samples=flat;
 if(samples.length<17)throw Error('图中轮廓不足，请使用分散的参考点对齐。');
 const select=(a,n)=>a.length<=n?a:Array.from({length:n},(_,i)=>a[Math.floor((i+.5)*a.length/n)]);
 return {all:select(samples,520),coarse:select(samples,124),strong};
}
// Local projected land mask and chamfer distance field for directional contour matching.
function field(proj,cx,cy,extent){
 const S=820,k=S/extent,cv=document.createElement('canvas');cv.width=cv.height=S;
 const ctx=cv.getContext('2d'),land=w.__V130_GEOGRAPHY__.land;
 ctx.fillStyle='white';
 for(const feature of land.features){
  for(const ring of feature.geometry.coordinates){
   const line=ring.map(p=>proj.f(p[0],p[1]));
   let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
   for(const [x,y] of line){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
   if(b<cy-extent/2||t>cy+extent/2)continue;
   const i=Math.ceil((cx-extent/2-r)/360),j=Math.floor((cx+extent/2-l)/360);
   for(let copy=i;copy<=j;copy++){
    ctx.beginPath();
    for(const [x,y] of line)ctx.lineTo((x+360*copy-cx)*k+S/2,(y-cy)*k+S/2);
    ctx.closePath();ctx.fill();
   }
  }
 }
 const pixels=ctx.getImageData(0,0,S,S).data,mask=new Uint8Array(S*S),dist=new Float32Array(S*S);
 for(let i=0;i<mask.length;i++)mask[i]=pixels[4*i+3]>=128;
 dist.fill(9999);
 for(let y=1;y<S-1;y++)for(let x=1,i=y*S+1;x<S-1;x++,i++){
  const a=mask[i];
  dist[i]=a!==mask[i-1]||a!==mask[i+1]||a!==mask[i-S]||a!==mask[i+S]?0:
   Math.min(dist[i-1]+1,dist[i-S]+1,dist[i-S-1]+1.414,dist[i-S+1]+1.414);
 }
 for(let y=S-2;y>0;y--)for(let x=S-2,i=y*S+x;x>0;x--,i--)
  dist[i]=Math.min(dist[i],dist[i+1]+1,dist[i+S]+1,dist[i+S+1]+1.414,dist[i+S-1]+1.414);
 function score(samples,x,y,width,tolerance,strong){
  const z=width*k,ox=(x-cx)*k+S/2,oy=(y-cy)*k+S/2;
  const eps=Math.max(1.6,z*tolerance),side=Math.min(24,Math.max(4,eps*1.6));
  let sum=0;
  for(let j=0;j<samples.length;j++){
   const p=samples[j],u=Math.floor(ox+p.x*z),v=Math.floor(oy+p.y*z);
   if(u<side||u>=S-side||v<side||v>=S-side)continue;
   const i=v*S+u,d=dist[i]/eps;
   if(d>3)continue;
   const shift=Math.round(side*p.nx)+S*Math.round(side*p.ny),dir=mask[i+shift]-mask[i-shift];
   sum+=(strong?(dir>0?1:dir<0 ? .09 : .37):(dir ? .96 : .4))/(1+d*d);
  }
  return sum/samples.length;
 }
 return score;
}
const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
async function match(src,corners,mode='merc',viewport=null){
 const info=outline(src),ratio=src.height/src.width;
 let west=corners[0][0],east=corners[1][0],mid=(west+east)/2;
 let lat=latAt((my(corners[0][1])+my(corners[2][1]))*.5);
 let result=null;
 async function run(id,global){
  const proj=projection(id,mid);
  const [cx,cy]=global?[360*Math.round(mid/360),0]:proj.f(mid,lat);
  const base=global?360:Math.abs(east-west),lim=global?2:Math.max(1,ratio);
  if(!global&&(base<.001||base*lim>320))return;
  const score=field(proj,cx,cy,global?480:Math.min(780,base*lim*4.25));
  const pool=[];
  function test(x,y,width){
   if(width>360.5||width<=0)return;
   const value=score(info.coarse,x,y,width,.036,info.strong);
   if(value<.13)return;
   pool.push({x,y,width,value});
  }
  if(global){
   for(const factor of [.83,.92,1,1.07,1.16]){
    for(let a=-3;a<=3;a++)for(let b=-3;b<=3;b++)test(cx+a*10,cy+b*10,base*factor);
   }
  }else{
   for(let i=-6;i<=10;i++){
    const width=base*1.123**i,step=width*.057,n=Math.min(18,Math.ceil(.59*base/step));
    for(let a=-n;a<=n;a++)for(let b=-n;b<=n;b++)test(cx+a*step,cy+b*step*clamp(ratio,.68,1.35),width);
    if(i%5===0)await pause();
   }
  }
  pool.sort((a,b)=>b.value-a.value);
  const seeds=[];
  for(const c of pool){
   if(seeds.some(q=>Math.hypot(q.x-c.x,q.y-c.y, .6*(q.width-c.width))<.085*q.width))continue;
   seeds.push(c);if(seeds.length>=12)break;
  }
  for(let c of seeds){
   for(const delta of [.032,.016,.008,.004,.002,.001]){
    let best=null;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let h=-1;h<=1;h++){
     const x=c.x+i*delta*c.width,y=c.y+j*delta*c.width,width=c.width*(1+h*1.7*delta);
     if(width>360.5)continue;
     const value=score(info.all,x,y,width,Math.max(.009,delta*.8),info.strong);
     if(!best||value>best.value)best={x,y,width,value};
    }
    c=best;
   }
   if(!result||c.value>result.value)result={...c,id,proj};
  }
  await pause();
 }
 if(mode!=='auto'&&!['merc','rect','miller','equal'].includes(mode))throw Error('圆锥和正弦投影请用同名点对齐。');
 const modes=mode==='auto'?['merc','rect','miller','equal']:[mode];
 for(const id of modes){
  await run(id,false);
  if(!result||result.value<.62||Math.abs(east-west)>100)await run(id,true);
 }
 // Panning after an upload can put the current map far from the original overlay.
 if(viewport&&(!result||result.value<.54)){
  const a=viewport[0][0],b=viewport[1][0],center=(a+b)/2,y=(my(viewport[0][1])+my(viewport[2][1]))/2;
  if(Math.hypot(center-mid,y-my(lat),b-a-east+west)>Math.abs(east-west)*.18){
   west=a;east=b;mid=center;lat=latAt(y);
   for(const id of modes)await run(id,false);
  }
 }
 if(!result||result.value<(info.strong ? .4 : .49))throw Error('未找到可靠的海岸匹配。请先把图片移到对应海岸附近，或用打点对齐。');
 const {id,x,y,width,proj}=result,height=width*ratio;
 if(width>360.5||!Number.isFinite(width)||width<.0001)throw Error('匹配范围异常，请使用打点对齐。');
 if(id==='merc'){
  if(Math.abs(y)+height/2>181)throw Error('匹配范围超出底图，请改用打点对齐。');
  return {corners:bbox(x-width/2,y-height/2,x+width/2,y+height/2),id,score:result.value};
 }
 const model={id,pad:0,mid:x,uv(lon,lat){
  const [a,b]=proj.f(lon,lat);
  return [src.width*(.5+(a-x)/width),src.height*(.5+(b-y)/height)];
 },inverse:(u,v)=>proj.inv(x+(u/src.width-.5)*width,y+(v/src.height-.5)*height)};
 return {...warp(src,model),score:result.value};
}
w.__ALIGN221__={labels,fit,warp,match};
})(window);
