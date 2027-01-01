/* V137: presentation-only retiming and a single recent-front highlight. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.__VIDEO_PRESENTATION__=api;})(typeof window==='undefined'?globalThis:window,function(root){'use strict';
// V138: retain the stable V84-style minimum source density before output retiming.
function density116(total,historyCount){const days=Math.max(1,historyCount-1),adaptive=Math.max(1,Math.ceil(total/days));return Math.max(adaptive,Math.min(10,Math.max(1,Math.floor(4000/days))));}
function different(a,b){if(a===b)return false;if(!a||!b)return true;for(const id in b)if(a[id]!==b[id])return true;for(const id in a)if(!(id in b))return true;return false;}
// Warp the original sequence, not the cell event order. Quiet *historical* days
// retain their duration; consecutive moving days share a regularized cadence.
function plan(frames,history,total,fps=30,mode='116',enabled=true){
 total=Math.max(1,Math.floor(total));if(!frames.length)return {frames:[],active:0,indices:[]};
 const intro=mode==='84'&&frames.length>1?Math.min(fps,Math.floor(total*.12)):0,hold=frames.length>1?Math.min(Math.round(fps*.7),Math.max(0,total-intro-2)):0,active=total-hold,body=Math.max(1,active-intro),end=frames.length-1;
 const moving=history.map((f,i)=>i>0&&different(history[i-1]?.cellOwners,f.cellOwners));const knots=[0],times=[0];
 function add(index,time){if(index>knots.at(-1)){knots.push(index);times.push(time);}}
 // Source stretches with no real changes in the historical day are not accelerated.
 let start=0;while(start<end){const isMoving=!!moving[frames[start+1]?.originalHistoryIdx],first=start;while(start<end&&!!moving[frames[start+1]?.originalHistoryIdx]===isMoving)start++;const last=start;
  if(!enabled||!isMoving){add(last,last);continue;}
  const events=[first];for(let i=first+1;i<=last;i++)if(different(frames[i-1].cellOwners,frames[i].cellOwners))events.push(i);if(events.at(-1)!==last)events.push(last);
  const average=(last-first)/Math.max(1,events.length-1);let clock=first;for(let i=1;i<events.length;i++){clock+=.12*(events[i]-events[i-1])+.88*average;add(events[i],i===events.length-1?last:clock);}
 }
 let k=0;const indices=Array.from({length:total},(_,i)=>{if(i<intro)return 0;if(i>=active-1)return end;const t=Math.max(0,(i-intro)/Math.max(1,body-1)*end);while(k+1<times.length&&times[k+1]<t)k++;if(k+1===times.length)return end;const u=(t-times[k])/Math.max(1e-9,times[k+1]-times[k]);return Math.min(end,Math.max(0,Math.floor(knots[k]+u*(knots[k+1]-knots[k])+1e-8)));});
 return {frames:indices.map(i=>frames[i]),indices,active,intro,progress:i=>end?indices[i]/end:0};
}
// V139: regularize the actual V116 ownership events across short quiet gaps.
// Preserve chronological event groups (no spatial sorting or new captures).
// A sustained historical pause (>=3 quiet days) retains a share of the timeline.
function plan116(frames,history,total,fps=30,enabled=true){
 if(!enabled||frames.length<2)return plan(frames,history,total,fps,'116',false);
 total=Math.max(1,Math.floor(total));const end=frames.length-1,hold=Math.min(Math.round(fps*.7),Math.max(0,total-2)),active=total-hold;
 const events=[0];for(let i=1;i<=end;i++)if(different(frames[i-1].cellOwners,frames[i].cellOwners))events.push(i);
 if(events.length===1)return plan(frames,history,total,fps,'116',false);
 const moving=history.map((f,i)=>i>0&&different(history[i-1]?.cellOwners,f.cellOwners)),quiet=new Array(history.length).fill(0);
 for(let i=1;i<moving.length;){if(moving[i]){i++;continue;}let j=i+1;while(j<moving.length&&!moving[j])j++;if(j-i>=3)quiet.fill(1,i,j);i=j;}
 const prefix=[0];for(const q of quiet)prefix.push(prefix.at(-1)+q);
 const day=i=>Math.max(0,Math.min(history.length-1,Math.floor(frames[i].originalHistoryIdx||0))),rate=(events.length-1)/Math.max(1,moving.filter(Boolean).length),between=(a,b)=>Math.max(0,(prefix[day(b)+1]||0)-(prefix[day(a)+1]||0));
 const clocks=[0];for(let i=1;i<events.length;i++)clocks.push(clocks.at(-1)+1+between(events[i-1],events[i])*rate);
 // Only a real sustained quiet ending gets its own interval; otherwise place the final event at the end of the moving section.
 if(events.at(-1)<end&&between(events.at(-1),end)>0){clocks.push(clocks.at(-1)+between(events.at(-1),end)*rate);events.push(end);}
 let k=0;const duration=clocks.at(-1),indices=Array.from({length:total},(_,i)=>{if(i>=active-1)return end;const t=i/Math.max(1,active-1)*duration;while(k+1<clocks.length&&clocks[k+1]<=t+1e-9)k++;if(k+1>=clocks.length)return events[k];const u=(t-clocks[k])/(clocks[k+1]-clocks[k]);return Math.min(events[k+1]-1,Math.floor(events[k]+u*(events[k+1]-events[k])));});
 return {frames:indices.map(i=>frames[i]),indices,active,intro:0,progress:i=>end?indices[i]/end:0};
}
// Only the current contact line of recently changed cells, never the full
// occupation polygon or an old internal contour. No map sources are added.
function createTrail(neighbors,shared,boundary){let previous=null,lastIndex=-1;const recent=new Map(),cache=new Map(),polygons=new Map();const side=v=>v==='red'||v==='blue';
 function advance(owners,index,fps=30){if(index<lastIndex){recent.clear();previous=null;}lastIndex=index;const lifetime=Math.max(1,Math.round(fps*1.4));if(previous&&previous!==owners){for(const id in owners)if(side(owners[id])&&side(previous[id])&&owners[id]!==previous[id])recent.set(id,{owner:owners[id],at:index});}previous=owners;for(const [id,event] of recent)if(index-event.at>=lifetime||owners[id]!==event.owner)recent.delete(id);return lifetime;}
 function edges(owners,index,fps=30){const lifetime=advance(owners,index,fps);
 const result=[],used=new Set();for(const [id,event] of recent){const age=index-event.at;if(age>=lifetime||owners[id]!==event.owner){recent.delete(id);continue;}for(const nb of neighbors(id)){if(!side(owners[nb])||owners[nb]===event.owner)continue;const key=id<nb?id+'|'+nb:nb+'|'+id;if(used.has(key))continue;used.add(key);let segments=cache.get(key);if(!segments){segments=shared(id,nb)||[];if(cache.size>=4096)cache.clear();cache.set(key,segments);}const alpha=.72*Math.pow(1-age/lifetime,1.4);for(const points of segments)result.push({points,alpha});}}
 return result;}
 // The production trail is a single translucent age mask of recent capture cells,
 // not a stack of occupation outlines. It remains visible even after the front moves away.
 function draw(ctx,map,owners,index,w,h,fps=30){if(boundary){const lifetime=advance(owners,index,fps);if(!recent.size)return;const c=map.getCanvas(),cw=c.clientWidth||c.width,ch=c.clientHeight||c.height,scale=Math.max(w/c.width,h/c.height),sx=c.width/cw*scale,sy=c.height/ch*scale,ox=(w-c.width*scale)/2,oy=(h-c.height*scale)/2,center=map.getCenter().lng,bins=Array.from({length:8},()=>[]);
  for(const [id,event] of recent){let ring=polygons.get(id);if(!ring){try{ring=boundary(id);}catch{continue;}if(!ring?.length)continue;if(polygons.size>=4096)polygons.clear();polygons.set(id,ring);}const alpha=Math.pow(1-(index-event.at)/lifetime,1.3),points=[];let ref=center;for(const [lat,lon] of ring){const lng=ref+((lon-ref+540)%360+360)%360-180;const p=map.project([lng,lat]);if(!Number.isFinite(p.x)||!Number.isFinite(p.y))break;points.push([ox+p.x*sx,oy+p.y*sy]);ref=lng;}if(points.length===ring.length)bins[Math.min(7,Math.floor(alpha*8))].push(points);}
  ctx.save();try{ctx.fillStyle='#fff';for(let i=0;i<8;i++){if(!bins[i].length)continue;ctx.globalAlpha=.56*(i+.5)/8;ctx.beginPath();for(const points of bins[i]){ctx.moveTo(...points[0]);for(let j=1;j<points.length;j++)ctx.lineTo(...points[j]);ctx.closePath();}ctx.fill();}}finally{ctx.restore();}return;}
 const lines=edges(owners,index,fps);if(!lines.length)return;const c=map.getCanvas(),cw=c.clientWidth||c.width,ch=c.clientHeight||c.height,scale=Math.max(w/c.width,h/c.height),sx=c.width/cw*scale,sy=c.height/ch*scale,ox=(w-c.width*scale)/2,oy=(h-c.height*scale)/2,center=map.getCenter().lng;const bins=Array.from({length:8},()=>[]);
 for(const {points,alpha} of lines){const a=points[0],b=points[1],lng=center+((a[0]-center+540)%360+360)%360-180,other=lng+((b[0]-a[0]+540)%360+360)%360-180;const p=map.project([lng,a[1]]),q=map.project([other,b[1]]);if([p.x,p.y,q.x,q.y].every(Number.isFinite))bins[Math.min(7,Math.floor(alpha/.72*8))].push([p,q]);}
 ctx.save();try{ctx.strokeStyle='#fff';ctx.lineWidth=Math.max(1.2,Math.min(w,h)/480);ctx.lineCap='butt';ctx.lineJoin='round';for(let i=0;i<8;i++){if(!bins[i].length)continue;ctx.globalAlpha=.72*(i+.5)/8;ctx.beginPath();for(const [p,q] of bins[i]){ctx.moveTo(ox+p.x*sx,oy+p.y*sy);ctx.lineTo(ox+q.x*sx,oy+q.y*sy);}ctx.stroke();}}finally{ctx.restore();}}
 return {edges,draw,dispose(){recent.clear();cache.clear();polygons.clear();previous=null;lastIndex=-1;}};
}
function createRecorderStage(canvas,fps=30,limit=64*1024*1024){let frames=[],bytes=0,disposed=false;const delay=ms=>new Promise(r=>setTimeout(r,Math.max(0,ms)));const check=abort=>{if(disposed||abort())throw Error('USER_ABORTED');};
 // toBlob snapshots the canvas at the call site. Keep one compression in
 // flight while MapLibre prepares the next frame, with a bounded queue.
 const jobs=[];
 const dbName='video-stage-v204-'+Date.now()+'-'+Math.random().toString(36).slice(2);
 let db=null,disk=false,nextKey=0;
 const ready=new Promise(resolve=>{
  if(!root.indexedDB)return resolve();
  try{const r=root.indexedDB.open(dbName,1);
   r.onupgradeneeded=()=>r.result.createObjectStore('frames');
   r.onsuccess=()=>{if(disposed){r.result.close();root.indexedDB.deleteDatabase(dbName);}else{db=r.result;disk=true;}resolve();};
   r.onerror=r.onblocked=()=>resolve();
  }catch{resolve();}
 });
 function io(mode,fn){return new Promise((resolve,reject)=>{try{const tx=db.transaction('frames',mode),r=fn(tx.objectStore('frames'));tx.oncomplete=()=>resolve(r.result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('视频暂存失败'));}catch(e){reject(e);}});}
 async function drain(abort){
  const {slot,result}=jobs.shift();
  const blob=await result;check(abort);
  if(!blob)throw Error('视频暂存帧生成失败');
  await ready;check(abort);
  if(disk){slot.key=nextKey++;await io('readwrite',store=>store.put(blob,slot.key));}
  else{bytes+=blob.size;if(bytes>limit)throw Error('兼容编码暂存超过内存上限，请选择720P或缩短时长');slot.blob=blob;}
 }
 return {async push(abort=()=>false,identical=false){
  check(abort);
  if(identical&&frames.length){frames.push(frames[frames.length-1]);return;}
  const slot={blob:null};
  const result=new Promise(resolve=>{try{canvas.toBlob(resolve,'image/webp',.94);}catch{resolve(null);}});
  frames.push(slot);jobs.push({slot,result});
  if(jobs.length>=2)await drain(abort);
 },async play(recorder,abort=()=>false,progress=()=>{},preview=null){check(abort);
  while(jobs.length)await drain(abort);
if(!frames.length)throw Error('无视频暂存帧');const ctx=canvas.getContext('2d'),pending=new Map(),period=1000/fps;let started=false,closed=false;
  const decode=async blob=>{if(typeof root.createImageBitmap==='function'){try{return await root.createImageBitmap(blob);}catch{}}const url=root.URL.createObjectURL(blob);try{const img=new root.Image();if(typeof img.decode==='function'){img.src=url;await img.decode();}else await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url;});return img;}finally{root.URL.revokeObjectURL(url);}};
  const close=im=>im?.close?.();const load=i=>{if(i>=frames.length||pending.has(i))return;const slot=frames[i];frames[i]=null;const p=(disk?io('readonly',store=>store.get(slot.key)):Promise.resolve(slot.blob)).then(decode).then(im=>{if(closed)close(im);return {im};},error=>({error}));pending.set(i,p);};
  try{for(let i=0;i<Math.min(3,frames.length);i++)load(i);await Promise.all(pending.values());check(abort);let entry=await pending.get(0);if(entry.error)throw entry.error;pending.delete(0);ctx.drawImage(entry.im,0,0);preview?.offer(0,false,true);close(entry.im);load(3);recorder.start(1000);started=true;const start=performance.now();
   for(let i=1;i<frames.length;i++){check(abort);const target=start+i*period;entry=await pending.get(i);if(entry.error)throw entry.error;pending.delete(i);load(i+3);await delay(target-performance.now());try{check(abort);if(performance.now()-target>period*2.5)throw Error('兼容编码播放跟不上目标帧率，请选择30FPS或720P后重试');ctx.drawImage(entry.im,0,0);preview?.offer(i,i===frames.length-1,true);}finally{close(entry.im);}if(i%15===0)progress(i/frames.length);}
   await delay(start+frames.length*period-performance.now());check(abort);progress(1);
  }finally{closed=true;for(const p of pending.values())p.then(x=>close(x.im));pending.clear();if(!started&&recorder.state!=='inactive')recorder.stop();}
 },dispose(){disposed=true;jobs.length=0;frames=[];bytes=0;if(db){db.close();db=null;root.indexedDB.deleteDatabase(dbName);}}};}
return Object.freeze({density116,plan,plan116,different,createTrail,createRecorderStage});});
