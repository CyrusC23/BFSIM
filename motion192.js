(function(w){
'use strict';
// Reveal new pixels only where the board really changed. Every patch holds
// old map pixels at output resolution. There is no full-frame ghost image.
const live=new WeakMap,stats={steps:0,updates:0,live:0,peak:0,output:0};
const limit=(x,a,b)=>Math.min(b,Math.max(a,x));
function make(map,old,ids,before,after,start,duration,fade=false){
 const patches=[];
 if(!ids?.length||ids.length>240||!before||!after||!old?.width||!map?.project||map.isMoving?.())return patches;
 const canvas=map.getCanvas(),W=old.width,H=old.height,cw=canvas.clientWidth,ch=canvas.clientHeight;
 if(!cw||!ch)return patches;
 const k=Math.max(W/canvas.width,H/canvas.height);
 const sx=canvas.width*k/cw,sy=canvas.height*k/ch,ox=(W-canvas.width*k)/2,oy=(H-canvas.height*k)/2;
 const lon=map.getCenter().lng;
 const project=([lat,lng])=>{
  const p=map.project([lng+360*Math.round((lon-lng)/360),lat]);
  return [p.x*sx+ox,p.y*sy+oy];
 };
 const center=id=>project(w.__SIM_H3_CENTER__(id));
 let pixels=0;
 for(const id of ids){
  const team=after[id];if(!team||!before[id]||!fade&&before[id]===team)continue;
  const [x,y]=center(id);
  if(!Number.isFinite(x+y))continue;
  const ring=w.__SIM_H3_BOUNDARY__(id).map(project);
  let d=0;
  for(const [u,v] of ring)d=Math.max(d,Math.hypot(u-x,v-y));
  const radius=d*1.39+2;
  if(!isFinite(radius)||radius>3*Math.max(W,H)||x+radius<0||x-radius>=W||y+radius<0||y-radius>=H)continue;
  let nx=0,ny=0,tx=0,ty=0;
  for(const n of w.__SIM_H3_NEIGHBORS__(id))if(n!==id&&after[n]===team){
   const [u,v]=center(n);
   if(before[n]===team){nx+=x-u;ny+=y-v;}
   else{tx+=x-u;ty+=y-v;}
  }
  if(Math.hypot(nx,ny)<.25*d){nx=tx;ny=ty;}
  const L=Math.max(0,Math.floor(x-radius)),T=Math.max(0,Math.floor(y-radius));
  const width=Math.min(W,Math.ceil(x+radius))-L,height=Math.min(H,Math.ceil(y+radius))-T;
  if(width<1||height<1||pixels+width*height>Math.min(3100000,W*H*1.45))continue;
  pixels+=width*height;
  const img=document.createElement('canvas');img.width=width;img.height=height;
  const ctx=img.getContext('2d');if(!ctx)continue;
  const X=x-L,Y=y-T;
  ctx.save();ctx.beginPath();ctx.arc(X,Y,radius,0,Math.PI*2);ctx.clip();
  ctx.drawImage(old,L,T,width,height,0,0,width,height);ctx.restore();
  const len=Math.hypot(nx,ny);
  patches.push({img,ctx,L,T,X,Y,fade,ux:len?nx/len:0,uy:len?ny/len:0,radial:len<.18*d,radius,start,duration});
 }
 return patches;
}
function release(p){p.img.remove();p.img.width=p.img.height=0;}
function advance(p,time){
 const u=(time-p.start)/p.duration;
 if(u>=1){release(p);return false;}
 if(p.fade){p.alpha=(1-u)**1.35;return true;}
 const {ctx,X,Y,img,ux,uy,radius:r}=p;
 const t=limit(u,0,1),v=t*.7+.3*t*t*(3-2*t),f=limit(r*.075,1.05,3.4);
 ctx.globalCompositeOperation='destination-out';
 let gradient;
 if(p.radial){
  const k=Math.max(.02,v*r);
  gradient=ctx.createRadialGradient(X,Y,Math.max(0,k-f),X,Y,k+f);
 }else{
  const k=(2*v-1)*r;
  gradient=ctx.createLinearGradient(X+ux*(k-f),Y+uy*(k-f),X+ux*(k+f),Y+uy*(k+f));
 }
 gradient.addColorStop(0,'#000');gradient.addColorStop(1,'rgba(0,0,0,0)');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,img.width,img.height);
 return true;
}
// Live display uses the existing transition canvas. Per-cell masks are
// offscreen only. Finish the previous transition before starting another.
function cancel(map){
 const job=live.get(map);if(!job)return;
 live.delete(map);cancelAnimationFrame(job.raf);map.off('movestart',job.stop);
 job.cover.style.display='none';job.cover.style.opacity='';
 for(const p of job.parts)release(p);
}
function between(map,cover,prev,view){
 if(!cover||cover.style.display!=='block'||!prev||prev.mapStyle!==view.mapStyle||map.isMoving?.())return false;
 const s=w.__SIM_STORE__.getState(),index=view.index192,prior=prev.index192;
 const finish=view.mapStyle==='satellite'&&s.status==='finished'&&s.replayIndex==null&&index>prior&&w.__TNO_VIDEO__.homeFrame(s.history[index]);
 if(!Number.isInteger(prior)||(index!==prior+1&&!finish)||s.isEditMode||s.isRecordingVideo||w.__VIDEO_VERSION__?.isBusy?.())return false;
 const a=s.history[prior],b=s.history[index];if(!a?.cellOwners||!b?.cellOwners||b.settlementSweep)return false;
 if(view.mapStyle==='satellite'&&w.__TNO_VIDEO__.homeFrame(b)&&!w.__TNO_VIDEO__.homeFrame(a)){
  const start=performance.now(),job={parts:[],cover,stop:()=>cancel(map),raf:0};
  live.set(map,job);map.on('movestart',job.stop);
  function blend(now){
   if(live.get(map)!==job)return;
   const f=limit((now-start)/560,0,1);
   if(f>=1||document.hidden||map.isMoving?.()||w.__VIDEO_VERSION__?.isBusy?.())return cancel(map);
   cover.style.opacity=String(1-f*f*(3-2*f));job.raf=requestAnimationFrame(blend);
  }
  blend(start);return true;
 }
 const ids=w.__FRONT178__.changes(a,b);
 const duration=s.replayIndex==null?limit(184-(performance.now()-view.start193),44,142):157;
 if(!ids.length||ids.length>52||s.status==='running'&&duration<52)return false;
 const start=performance.now(),parts=make(map,cover,ids,a.cellOwners,b.cellOwners,start,duration);
 if(!parts.length)return false;
 const ctx=cover.getContext('2d'),job={parts,cover,stop:()=>cancel(map),raf:0};
 ctx.clearRect(0,0,cover.width,cover.height);
 live.set(map,job);map.on('movestart',job.stop);stats.live++;
 function step(time){
  if(live.get(map)!==job)return;
  if(document.hidden||map.isMoving?.()||w.__VIDEO_VERSION__?.isBusy?.())return cancel(map);
  for(const p of job.parts)ctx.clearRect(p.L,p.T,p.img.width,p.img.height);
  job.parts=job.parts.filter(p=>advance(p,time));
  if(!job.parts.length)return cancel(map);
  for(const p of job.parts)ctx.drawImage(p.img,p.L,p.T);
  job.raf=requestAnimationFrame(step);
 }
 step(start);
 return true;
}
function sharp(map,style){
 if(!map||style==='satellite'||style==='minimal'||style==='tno'||style==='tfr')return;
 const B=true,src=map.getSource('red-territory');
 if(!src||map.__sharp192?.src===src&&map.__sharp192.b===B)return;
 for(const k of ['red','blue'])for(const suffix of ['-line','-captured-line']){
  const name=k+suffix;if(!map.getLayer(name))continue;
  map.setPaintProperty(name,'line-blur',B?0:.9);
  map.setPaintProperty(name,'line-width',suffix==='-line'?['interpolate',['linear'],['zoom'],2,.26,6,.36,10,.46,14,.54]:['interpolate',['linear'],['zoom'],2,.64,6,.86,10,1.17,14,1.28]);
 }
 map.__sharp192={src,b:B};
}
function resolution(map,W,H){
 const c=map?.getCanvas(),base=map?.getPixelRatio?.();
 if(!base||!c?.clientWidth||!c.clientHeight||!map.setPixelRatio)return null;
 const needed=Math.max(W/c.clientWidth,H/c.clientHeight),area=c.clientWidth*c.clientHeight;
 const next=Math.min(needed,Math.sqrt(4100000/area),4096/Math.max(c.clientWidth,c.clientHeight),3.6);
 if(next<=base*1.03)return null;
 const restore=()=>map.setPixelRatio(base);
 try{map.setPixelRatio(next);return restore;}catch{try{restore();}catch{}return null;}
}
w.__MOTION192__={stats,sharp,resolution,between,cancel};
})(window);
