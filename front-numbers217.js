// Manual and estimated map captions. History stores ordinary turns, not renderer frames.
// Each track is ordered by simulation tick and travels in map coordinates.
(function(w){
'use strict';
const doc=document, sides=['red','blue'], clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=d=>d-360*Math.round(d/360);
const empty=()=>({enabled:false,red:[],blue:[],groups224:[],auto224:null});
// The first manual group still uses the original fields for older saves.
function groups(cfg){
 return cfg.auto224?.length?cfg.auto224:[{red:cfg.red||[],blue:cfg.blue||[],split227:cfg.split227},...(cfg.groups224||[])];
}
function editable(list){
 return {split227:null,...list[0],groups224:list.slice(1),auto224:null,pose224:null};
}
function pose224(m,W,H){
 const c=m.getCanvas(),p=m.getCenter();
 return [227,Math.round(1000*W/H),c.clientWidth,c.clientHeight,p.lng,p.lat,m.getZoom(),m.getBearing(),m.getPitch(),state().mapStyle,state().history.length].join('/');
}
const ease=v=>(v=clamp(v,0,1),v*v*(3-2*v));
function interval(keys,t,clock){
 if(!keys?.length||keys[0].t>t)return null;
 let lo=0,hi=keys.length;
 while(lo+1<hi){const j=(lo+hi)>>1;if(keys[j].t<=t)lo=j;else hi=j}
 const delta=k=>clock?(clock.seconds-(clock.at.get(k.t)??-Infinity))/.42:(t-k.t)/1.25;
 let p,alpha=1;
 if(keys[lo].hidden){
  if(clock===false||!lo||keys[lo-1].hidden)return null;
  alpha=1-ease(delta(keys[lo]));
  if(!alpha)return null;
  p=keys[--lo];
 }else p=sample(keys,t);
 if(clock!==false){
  while(lo>0&&!keys[lo-1].hidden)lo--;
  alpha*=ease(delta(keys[lo]));
 }
 return {p,alpha};
}
function amounts(list,side,t,total,clock=false){
 const rows=[];
 for(let i=0;i<list.length;i++){
  const item=interval(list[i][side],t,clock);
  if(!item)continue;
  const {p,alpha}=item,fixed=list[i].split227?.[side];
  if(p&&Number.isFinite(p.lng+p.lat+p.size+p.angle))rows.push({p,i,alpha,
   fixed:Number.isFinite(fixed)?fixed*alpha:null,share:(p.weight||1)*alpha});
 }
 // Allocate requested headcounts first. If strength has declined, scale the
 // reservations together. Round only once, after allocating the remainder.
 const fixed=rows.reduce((s,r)=>s+(r.fixed||0),0),auto=rows.filter(r=>r.fixed==null);
 const sum=auto.reduce((s,r)=>s+r.share,0);
 const pool=auto.length?Math.min(total,fixed):total;
 let left=total;
 for(const r of rows){
  const v=r.fixed!=null?(fixed?pool*r.fixed/fixed:pool/rows.length):
   (total-pool)*(sum?r.share/sum:1/auto.length);
  r.n=Math.floor(v);r.rem=v-r.n;left-=r.n;
 }
 if(left>0)for(const r of rows.slice().sort((a,b)=>b.rem-a.rem)){if(left--<=0)break;r.n++}
 return rows;
}
let tween=null,ending225=null,store,layer,map,watch,ui,selection='red',raf,preview,drag;
const state=()=>store.getState(), config=()=>ui?.draft||state().captions219||empty();
const now=()=>state().replayIndex??Math.max(0,state().history.length-1);
const at=i=>state().history[i]?.tick??i;
const time=()=>at(now());
function sample(keys,t){
 if(!keys?.length||t<keys[0].t)return null;
 let lo=0,hi=keys.length;
 while(lo+1<hi){const mid=(lo+hi)>>1;if(keys[mid].t<=t)lo=mid;else hi=mid;}
 const a=keys[lo],b=keys[hi];
 if(a.hidden)return null;
 if(!b||t===a.t||b.hidden)return a;
 const v=clamp((t-a.t)/(b.t-a.t),0,1);
 if(a.curve225&&b.curve225){
  // Monotone Hermite slopes give a continuous velocity without overshooting
  // the endpoints. Isolated manual tracks retain their original interpolation.
  const before=keys[lo-1],after=keys[hi+1],span=b.t-a.t;
  const slope=(u,v)=>u*v>0?2*u*v/(u+v):0;
  function value(k,cyclic=false){
   const diff=(p,q)=>cyclic?wrap(q[k]-p[k]):q[k]-p[k];
   const delta=diff(a,b),d=delta/span;
   const left=before?.curve225?slope(diff(before,a)/(a.t-before.t),d):d;
   const right=after?.curve225?slope(d,diff(b,after)/(after.t-b.t)):d;
   return a[k]+delta*v*v*(3-2*v)+span*v*(1-v)*((1-v)*left-v*right);
  }
  return {t,lng:value('lng',true),lat:value('lat'),angle:value('angle',true),size:value('size'),weight:value('weight'),curve225:true};
 }
 return {t,weight:(a.weight||1)+((b.weight||1)-(a.weight||1))*v,lng:a.lng+wrap(b.lng-a.lng)*v,lat:a.lat+(b.lat-a.lat)*v,
  size:a.size+(b.size-a.size)*v,angle:wrap(a.angle+wrap(b.angle-a.angle)*v)};
}
function movieTime(f,s,automatic){
 if(f?.freeze225!=null)return f.freeze225;
 const i=(automatic?f?.captionDay225:null)??f?.movieDay??f?.originalHistoryIdx;
 if(i==null)return f?.tick??s.tick;
 const j=Math.floor(i),a=s.history[j]?.tick??j;
 return a+(i-j)*((s.history[j+1]?.tick??a)-a);
}
function draw(ctx,W,H,f=null,live=false){
 const s=state(),m=s.mapInstance;
 if(ui?.dialog.open&&ui.source===ctx.canvas)return;
 const editing=ui?.ink===ctx.canvas&&ui.dialog.open,cfg=editing?config():s.captions219;
 if(editing)ui.hits=[];
 if(!cfg?.enabled||!m)return;
 const c=m.getCanvas(),k=Math.max(W/c.width,H/c.height),sx=k*c.width/c.clientWidth,sy=k*c.height/c.clientHeight;
 const shown=live&&s.status==='running'?w.__SIM_RENDER_SYNC__?.shownFrame(m):null;
 let t=f?movieTime(f,s,!!cfg.auto224):shown?.tick??time();
 const center=m.getCenter().lng;
 if((live||editing&&preview)&&tween&&t===tween.to&&(!ui||preview)){
  const v=clamp((performance.now()-tween.start)/(preview?300:157),0,1);
  if(v<1){t=tween.from+(tween.to-tween.from)*v;if(editing)renderInk();else schedule()}else tween=null;
 }
 let opacity=f?.fade225??1,frozen=null;
 if(!f&&w.__TNO_VIDEO__.isSettlement(s.history[now()])&&(!editing||preview)){
  opacity=0;
  if(ending225){
   const u=clamp((performance.now()-ending225.start)/520,0,1);
   opacity=1-u*u*(3-2*u);frozen=ending225.base;t=frozen.tick;
   if(u<1){if(live)schedule();else if(editing)renderInk()}
  }
 }
 if(opacity<=0)return;
 const list=groups(cfg);
 for(const side of sides){
  const total=Math.max(0,Math.round(f?.[side+'225']??frozen?.[side+'ActiveTroops']??f?.[side+'ActiveTroops']??shown?.[side]?.activeTroops??s[side]?.activeTroops??0));
  const clock=f?.clock226??(!f&&!preview&&!tween?false:null);
  for(const {p,i,n,alpha} of amounts(list,side,t,total,clock)){
  const pt=m.project([center+wrap(p.lng-center),p.lat]);
  const x=(W-k*c.width)/2+pt.x*sx,y=(H-k*c.height)/2+pt.y*sy;
  const h=Math.min(W,H)*.067*p.size/100*factor(cfg),angle=p.angle*Math.PI/180;
  ctx.save();ctx.globalAlpha*=opacity*alpha;ctx.translate(x,y);ctx.rotate(angle);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='italic 900 '+h+'px Arial,sans-serif';
  ctx.lineJoin='round';ctx.lineWidth=h*.04;ctx.fillStyle='white';
  ctx.strokeStyle=side==='red'?'#5a2227':'#143354';ctx.shadowColor='rgba(0,0,0,.86)';
  ctx.shadowBlur=.07*h;ctx.shadowOffsetX=.055*h;ctx.shadowOffsetY=.08*h;
  const label=String(Math.max(0,n));ctx.strokeText(label,0,0);ctx.fillText(label,0,0);
  if(editing&&!preview&&alpha===1){
   const width=ctx.measureText(label).width+14,height=h*1.35;
   ui.hits.push({side,group:i,x,y,width,height,angle});
   if(side===selection&&i===ui.group){
    ctx.shadowColor='transparent';ctx.lineWidth=2.5;ctx.setLineDash([9,6]);
    ctx.strokeStyle=side==='red'?'#ffa79c':'#7ee7ff';
    ctx.strokeRect(-width/2,-height/2,width,height);
   }
  }
  ctx.restore();
  }
 }
}
const factor=cfg=>(cfg.scale227||100)/100;
function renderInk(){
 const v=ui;
 if(!v?.dialog.open||v.inkFrame)return;
 v.inkFrame=requestAnimationFrame(()=>{
  v.inkFrame=0;if(ui!==v||!v.dialog.open)return;
  const c=v.ink,ctx=c.getContext('2d');
  ctx.clearRect(0,0,c.width,c.height);draw(ctx,c.width,c.height);
 });
}
function schedule(){if(!raf)raf=requestAnimationFrame(paint);}
function paint(){
 raf=0;
 const s=state(),m=s.mapInstance;
 if(map!==m){
  map?.off('move',schedule);watch?.disconnect();layer?.remove();layer=null;map=m;
 }
 const show=!ui?.dialog.open&&!!m&&s.status!=='setup'&&!s.isRecordingVideo&&!!s.captions219?.enabled;
 if(!show){if(layer)layer.hidden=true;return;}
 const c=m.getCanvas(),W=c.clientWidth,H=c.clientHeight;
 if(!W||!H)return;
 if(!layer){
  layer=doc.createElement('div');layer.id='labels219';
  layer.style.cssText='position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:3';
  layer.append(doc.createElement('canvas'));m.getContainer().append(layer);
  m.on('move',schedule);watch=new ResizeObserver(schedule);watch.observe(c);
 }
 layer.hidden=false;
 const cv=layer.firstChild,d=Math.min(w.devicePixelRatio||1,2.5);
 if(cv.width!==Math.round(W*d)||cv.height!==Math.round(H*d)){
  cv.width=Math.round(W*d);cv.height=Math.round(H*d);
  cv.style.width=W+'px';cv.style.height=H+'px';
 }
 const ctx=cv.getContext('2d');ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,W,H);

 draw(ctx,W,H,null,true);
}
function bind(api){
 store=api;
 api.subscribe((s,p)=>{
  if(!ui&&!s.captions219?.enabled&&!p.captions219?.enabled&&!layer)return;
  if(s.tick!==p.tick||s.replayIndex!==p.replayIndex||s.captions219!==p.captions219){
   const prev=p.history?.[p.replayIndex??p.history.length-1],curr=s.history?.[s.replayIndex??s.history.length-1];
   if(!w.__TNO_VIDEO__.isSettlement(curr)||s.isRecordingVideo)ending225=null;
   else if(prev&&!w.__TNO_VIDEO__.isSettlement(prev)&&curr.tick>prev.tick)
    ending225={base:prev,start:performance.now()};
   tween=(ui?.draft||s.captions219)?.enabled&&!s.isRecordingVideo&&(!ui||preview)&&p.replayIndex!=null&&s.replayIndex===p.replayIndex+1&&s.tick>p.tick?
    {from:p.tick,to:s.tick,start:performance.now()}:null;
  }
  if(s.tick!==p.tick||s.replayIndex!==p.replayIndex||s.captions219!==p.captions219||s.status!==p.status||
    s.mapInstance!==p.mapInstance||s.isRecordingVideo!==p.isRecordingVideo||s.red!==p.red||s.blue!==p.blue)schedule();
 });
 w.__SIM_RENDER_SYNC__.subscribeDate(()=>{if(state().captions219?.enabled)schedule()});
 schedule();
}
const $=id=>ui.controls[id];
function refresh(){
 if(!ui)return;
 const cfg=config(),rows=groups(cfg);
 ui.group=clamp(ui.group,0,rows.length-1);
 const keys=rows[ui.group][selection],t=time(),p=sample(keys,t),on=cfg.enabled;
 ui.mode.value=cfg.auto224?'auto':'manual';
 const info=ui.panel.querySelector('.captionNote224');
 if(doc.activeElement!==ui.scale)ui.scale.value=cfg.scale227||100;
 if(doc.activeElement!==$('scale'))$('scale').value=cfg.scale227||100;
 info.hidden=!on;
 const message=cfg.auto224?'自动跟随主战线 · 仅特大包围圈额外分组':rows.length>1?'同方数字按组分配，合计为当前兵力':'全屏编辑中可自动推算并微调';
 if(info.textContent!==message)info.textContent=message;
 const picker=$('group');
 if(picker.options.length!==rows.length)picker.replaceChildren(...rows.map((_,i)=>new Option('第 '+(i+1)+' 组',i)));
 picker.value=String(ui.group);
 for(let i=0;i<rows.length;i++){
  const present=sides.some(side=>sample(rows[i][side],t));
  const text='第 '+(i+1)+' 组'+(present?' ·':'');
  if(picker.options[i].text!==text)picker.options[i].text=text;
 }
 for(const id of ['group','add','solve','scale','pan'])$(id).disabled=!!preview;
 $('drop').disabled=!!preview||rows.length<2;
 $('split').disabled=!!preview||!ui.group;
 const present=sides.some(k=>sample(rows[ui.group][k],t));
 $('cut').disabled=!!preview||!present;
 $('forward').disabled=!!preview||!present||now()>=state().history.length-1;
 $('pan').textContent=ui.pan?'平移画布':'移动数字';
 $('pan').setAttribute('aria-pressed',String(!!ui.pan));
 $('solve').title='推算所有回合的数字关键帧，可撤销';
 ui.enable.checked=on;
 ui.count.textContent=rows.length+' 组';
 ui.count.title='同一方人数按各条可见战线分配，合计为当前参战人数';
 $('undo').disabled=!ui.undo.length;
 $('redo').disabled=!ui.redo.length;
 if(ui.dialog.open)renderInk();else ui.map.triggerRepaint();
 for(const side of sides)$(side).setAttribute('aria-pressed',side===selection);
 $('track').max=Math.max(0,state().history.length-1);if(!ui.seeking)$('track').value=now();
 $('date').textContent=(state().history[now()]?.currentDate||state().currentDate)+' · '+(now()+1)+'/'+state().history.length;
 $('play').textContent=preview?'暂停':'预览';
 const exact=keys.some(k=>k.t===t);
 for(const k of ['size','angle']){
  const num=$(k);
  if(doc.activeElement!==num)num.value=Math.round(p?.[k]??(k==='size'?100:0));
  for(const control of num.parentElement.querySelectorAll('input,button'))control.disabled=!p||!!preview;
 }
 $('key').textContent=exact?'◆ 已标记':'＋ 关键帧';
 $('key').disabled=!p||!!preview||exact;
 $('remove').disabled=!exact||!!preview;
 $('hint').textContent=preview?'预览中 · 暂停后可编辑':ui.pan?'拖动画布 · 点「平移画布」切回数字':p?'任意处拖动已选数字 · 双指缩放和平移':'点画面放置'+(selection==='red'?'红':'蓝')+'方数字 · 双指缩放画布';
 const list=$('keys');
 const tag=ui.group+selection+keys.map(k=>(k.hidden?'h':'')+k.t).join('/');
 if(list.dataset.tag===tag){
  for(const el of list.children)el.classList.toggle('picked',+el.dataset.tick===t);
  return;
 }
 list.dataset.tag=tag;list.replaceChildren();
 for(const key of keys){
  const history=state().history;
  let lo=0,hi=history.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(history[mid].tick<key.t)lo=mid+1;else hi=mid;}
  const i=lo;if(history[i]?.tick!==key.t)continue;
  const el=doc.createElement('button');el.dataset.tick=key.t;el.textContent=(key.hidden?'◇ ':'◆ ')+(i+1);el.className=t===key.t?'picked':'';
  el.onclick=()=>seek(i);list.append(el);
 }
 const picked=list.querySelector('.picked');
 if(picked)list.scrollLeft=picked.offsetLeft-list.offsetLeft-list.clientWidth/2;
}
function snapshot(){
 return {cfg:config(),index:now(),group:ui.group,side:selection};
}
function change(patch,group=ui.group){
 const quick=ui.grouped;
 if(!ui.grouped){
  ui.redo.length=0;
  ui.undo.push(snapshot());if(ui.undo.length>80)ui.undo.shift();
  if(drag||ui.adjusting)ui.grouped=true;
 }
 ui.group=group;
 // Keep pointer deltas out of the simulation store and its React subscribers.
 ui.draft={...config(),...patch};
 if(quick)renderInk();else refresh();
}
function put(patch,remove=false){
 if(!ui?.dialog.open||!config().enabled||preview)return;
 const t=time(),rows=groups(config()).slice(),keys=rows[ui.group][selection],p=sample(keys,t),list=keys.filter(k=>k.t!==t);
 if(!remove){
  const v={size:100,angle:0,weight:1,...p,...patch,t};if(!Number.isFinite(v.lng+v.lat))return;
  list.push(v);list.sort((a,b)=>a.t-b.t);
 }
 rows[ui.group]={...rows[ui.group],[selection]:list};
 change(editable(rows));
}
function stop(){clearTimeout(preview);preview=null;}
// One pending seek per timeline. Always commit the release position, even
// when the map is still painting a previous request.
function scrubber(apply){
 let pending=null,raf=0,last=-Infinity;
 function push(ts){
  if(pending===null)return;
  const dt=ts-last,m=state().mapInstance;
  if(dt<36||(dt<98&&m&&!w.__SIM_RENDER_SYNC__.canAdvance(m,state()))){
   raf=requestAnimationFrame(push);return;
  }
  last=ts;flush();
 }
 function cancel(){cancelAnimationFrame(raf);raf=0;pending=null}
 function flush(){const i=pending;cancel();if(i!==null)apply(i)}
 return {queue(i){pending=i;if(!raf)raf=requestAnimationFrame(push)},flush,cancel};
}
function seek(i,playing=false){
 if(!playing)stop();
 if(!ui.seeking)ui.scrubber?.cancel();
 i=clamp(i,0,state().history.length-1);
 if(i!==now())state().applyReplayFrame(i);
 refresh();
}
function play(){
 if(preview){stop();refresh();return;}
 if(now()===state().history.length-1)seek(0);
 function next(){
  if(!ui)return;
  if(now()>=state().history.length-1){
   preview=setTimeout(()=>{stop();refresh()},240);return;
  }
  if(w.__SIM_RENDER_SYNC__.canAdvance(map,state())){seek(now()+1,true);preview=setTimeout(next,360);}
  else {w.__SIM_RENDER_SYNC__.request(map,performance.now());preview=setTimeout(next,55);}
 }
 preview=setTimeout(next,360);refresh();
}
// Invert the exact center crop used by the video compositor. DOM pixels,
// preview backing pixels and map CSS pixels are three different spaces.
function cursor(e){
 const cv=ui.canvas,r=cv.getBoundingClientRect();
 return [(e.clientX-r.left)*cv.width/r.width,(e.clientY-r.top)*cv.height/r.height];
}
function place(x,y){
 const cv=ui.canvas,m=ui.map,c=m.getCanvas(),k=Math.max(cv.width/c.width,cv.height/c.height);
 const lngLat=m.unproject([
  ((clamp(x,0,cv.width)-cv.width/2)/(c.width*k)+.5)*c.clientWidth,
  ((clamp(y,0,cv.height)-cv.height/2)/(c.height*k)+.5)*c.clientHeight
 ]);
 put({lng:lngLat.lng,lat:lngLat.lat});
}
// The editor is a separate viewport. Only the video compositor owns the source canvas.
function mirror(source){
 if(!ui?.dialog.open||ui.source!==source)return;
 const c=ui.canvas;
 if(c.width!==source.width||c.height!==source.height){
  c.width=ui.ink.width=source.width;c.height=ui.ink.height=source.height;fit();
 }
 c.getContext('2d').drawImage(source,0,0);renderInk();
}
function layout(){
 const {canvas:c,stage:v,zoom}=ui;
 const w=v.clientWidth,h=v.clientHeight;
 const scale=Math.min(w/c.width,h/c.height)*zoom,W=c.width*scale,H=c.height*scale;
 const dx=Math.max(0,(W-w)/2),dy=Math.max(0,(H-h)/2);
 ui.x=clamp(ui.x,-dx,dx);ui.y=clamp(ui.y,-dy,dy);
 ui.ink.style.width=c.style.width=W+'px';ui.ink.style.height=c.style.height=H+'px';
 ui.ink.style.transform=c.style.transform='translate('+((w-W)/2+ui.x)+'px,'+((h-H)/2+ui.y)+'px)';
 $('fit').textContent=String(Math.round(zoom*100))+'%';
 $('out').disabled=zoom<=.5;$('in').disabled=zoom>=8;
}
function fit(){ui.zoom=1;ui.x=ui.y=0;layout()}
function zoomTo(z,cx=0,cy=0,dx=0,dy=0){
 z=clamp(z,.5,8);
 const ratio=z/ui.zoom;
 ui.x=cx+dx-(cx-ui.x)*ratio;ui.y=cy+dy-(cy-ui.y)*ratio;
 ui.zoom=z;layout();
}
function pair(){
 const [a,b]=ui.pointers.values(),r=ui.stage.getBoundingClientRect();
 return {x:(a.clientX+b.clientX-r.left-r.right)/2,y:(a.clientY+b.clientY-r.top-r.bottom)/2,
  d:Math.max(3,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY))};
}
function down(e){
 if(e.button!==0||ui.pointers.size>=2)return;
 e.preventDefault();ui.stage.setPointerCapture(e.pointerId);
 ui.pointers.set(e.pointerId,e);ui.grouped=false;
 if(ui.pointers.size===2){drag=null;ui.pinch=pair();return}
 const [x,y]=cursor(e),pad=16*ui.canvas.width/ui.canvas.getBoundingClientRect().width;
 const hit=!preview&&ui.hits.slice().sort((a,b)=>(b.group===ui.group)-(a.group===ui.group)||(b.side===selection)-(a.side===selection)).find(h=>{
  const dx=x-h.x,dy=y-h.y,c=Math.cos(h.angle),s=Math.sin(h.angle);
  return Math.abs(c*dx+s*dy)<Math.max(pad,h.width/2)&&Math.abs(c*dy-s*dx)<Math.max(pad,h.height/2);
 });
 const selected=ui.hits.find(a=>a.side===selection&&a.group===ui.group);
 // A tap can change selection, but dragging over another label must not
 // steal focus from the label the user already selected.
 const active=!ui.pan&&!preview&&(selected||hit);
 drag={id:e.pointerId,left:e.clientX,top:e.clientY,x:ui.x,y:ui.y,hit:active,tap:hit,
  ox:active?x-active.x:0,oy:active?y-active.y:0,pan:!!preview||ui.pan};
}
function move(e){
 if(!ui.pointers.has(e.pointerId))return;
 ui.pointers.set(e.pointerId,e);
 if(ui.pointers.size===2){
  const p=ui.pinch,q=pair();zoomTo(ui.zoom*q.d/p.d,p.x,p.y,q.x-p.x,q.y-p.y);ui.pinch=q;return;
 }
 if(drag?.id!==e.pointerId)return;
 const dx=e.clientX-drag.left,dy=e.clientY-drag.top;
 if(!drag.moved&&Math.hypot(dx,dy)<5)return;
 drag.moved=true;
 if(drag.hit){
  ui.group=drag.hit.group;selection=drag.hit.side;
  const [x,y]=cursor(e);place(x-drag.ox,y-drag.oy);
 }
 else{ui.x=drag.x+dx;ui.y=drag.y+dy;layout()}
}
function release(e){
 if(!ui.pointers.delete(e.pointerId))return;
 if(drag?.id===e.pointerId&&e.type==='pointerup'&&!drag.pan&&!drag.moved&&drag.tap){
  ui.group=drag.tap.group;selection=drag.tap.side;refresh();
 }else if(drag?.id===e.pointerId&&e.type==='pointerup'&&!drag.pan&&!drag.hit&&!drag.moved){
  const [x,y]=cursor(e);
  if(x>=0&&y>=0&&x<=ui.canvas.width&&y<=ui.canvas.height)place(x,y);
 }
 drag=null;ui.grouped=false;refresh();
}
function mount(parent,canvas,m){
 const panel=doc.createElement('section'),dialog=doc.createElement('dialog');
 panel.id='editor219';panel.innerHTML=`<label><input type="checkbox">前线数字</label><select aria-label="前线数字模式"><option value="manual">手动</option><option value="auto">自动</option></select><small></small><button type="button">全屏编辑</button><label class="total227">整体缩放 <input aria-label="全部数字缩放" type="number" min="30" max="250" step="1" value="100">%</label><span class="captionNote224" hidden></span>`;
 dialog.id='studio221';dialog.setAttribute('aria-label','前线数字关键帧');
 const field=(name,title,min,max,unit)=>`<div class="adjust"><span>${title}</span>
 <button aria-label="减小${title}">−</button><input aria-label="${title}" min="${min}" max="${max}" type="number" step="1" data-k="${name}"><i>${unit}</i><button aria-label="增加${title}">＋</button></div>`;
 dialog.innerHTML=`<header><button data-k="cancel">取消</button><strong>前线数字</strong>
 <button data-k="undo" aria-label="撤销">↶</button><button data-k="redo" aria-label="重做">↷</button>
 <button data-k="done" class="picked">完成</button></header>
 <div class="viewer"><div data-k="stage"><canvas></canvas><canvas class="ink227"></canvas></div>
 <div class="tools"><button data-k="pan" title="切换拖动方式">移动数字</button><button data-k="out" aria-label="缩小画布">−</button><button data-k="fit" title="适应画面">100%</button><button data-k="in" aria-label="放大画布">＋</button></div></div>
 <footer>
 <div class="row groups224"><select data-k="group" aria-label="数字组"></select>
 <button data-k="add" aria-label="新增一组" title="新增一组">＋ 新组</button><button data-k="split">分兵</button><button data-k="cut" title="本组从当前回合淡出">截断</button><button data-k="drop" aria-label="删除本组">删组</button></div>
 <div class="row"><button data-k="solve">自动推算</button><button data-k="forward" title="保留之前的关键帧，向后推算本组">向后自动推算</button><label class="total227">整体 <input data-k="scale" aria-label="全部数字缩放" type="number" min="30" max="250" value="100">%</label></div>
 <div class="row"><button data-k="red">红方</button><button data-k="blue">蓝方</button>
 <span data-k="date"></span><button data-k="play">预览</button></div>
 <div class="row"><button data-k="first" aria-label="起点">|‹</button><button data-k="prev" aria-label="上一回合">‹</button><input data-k="track" type="range" aria-label="回合" min="0" step="1"><button data-k="next" aria-label="下一回合">›</button></div>
 <div class="row"><button data-k="key">＋ 关键帧</button><div data-k="keys"></div><button data-k="remove">删除</button></div>
 <div class="params">${field('size','大小',30,240,'%')}${field('angle','旋转',-180,180,'°')}</div>
 <small data-k="hint"></small></footer>`;
 ui={group:0,mode:panel.querySelector('select'),dialog,panel,source:canvas,canvas:dialog.querySelector('canvas'),map:m,hits:[],undo:[],redo:[],pointers:new Map(),
  enable:panel.querySelector('input'),count:panel.querySelector('small'),scale:panel.querySelector('[type=number]'),
  ink:dialog.querySelector('.ink227'),controls:Object.fromEntries([...dialog.querySelectorAll('[data-k]')].map(el=>[el.dataset.k,el]))};
 selection='red';parent.append(panel);doc.body.append(dialog);
 const stage=ui.stage=$('stage'),entry=panel.querySelector('button');
 // Use a cancellable modal so export cannot start with a partial track set.
 const busy=doc.createElement('dialog');
 busy.id='working224';busy.innerHTML='<strong>推算前线数字</strong><p role="status"></p><button type="button">取消</button>';
 doc.body.append(busy);
 const jobUI=ui;
 let job=0,checkTimer=0,lastAttempt='';
 function cancelJob(){
  job++;if(busy.open)busy.close();
  if(ui===jobUI)refresh();
 }
 busy.oncancel=e=>{e.preventDefault();cancelJob()};
 busy.querySelector('button').onclick=cancelJob;
 function stamp(){return pose224(m,canvas.width,canvas.height)}
 async function calculate(manual,forward=false){
  if(busy.open||ui!==jobUI)return;
  stop();endHold();ui.grouped=false;
  const ticket=++job,valid=()=>job===ticket&&ui===jobUI;
  const label=busy.querySelector('p'),button=busy.querySelector('button');
  label.textContent='正在识别接触线…';button.textContent='取消';
  busy.showModal();lastAttempt=stamp();
  try{
   await new Promise(r=>setTimeout(r,25));
   if(!valid())return;
   const rows=groups(config()).slice(),idx=ui.group,group=rows[idx],t=time();
   const opts={scale:factor(config())};
   if(forward){
    const seed={...group};
    for(const side of sides){
     const point=sample(group[side],t);
     seed[side]=group[side].filter(k=>k.t<=t);
     if(point&&seed[side].at(-1)?.t!==t)seed[side].push({...point,t});
    }
    Object.assign(opts,{from:now(),group:seed,others:rows.filter((_,i)=>i!==idx)});
   }
   const found=await w.__CAPTION224__.solve(state(),m,canvas.width,canvas.height,
    (i,n)=>{if(valid())label.textContent='正在计算位置 · '+i+' / '+n},()=>!valid(),opts);
   if(!valid()||!found)return;
   if(stamp()!==lastAttempt)throw Error('取景已变化，请重新推算');
   busy.close();
   if(forward){
    const out={...group};
    for(const side of sides){
     const tail=found[0][side].filter(k=>k.t>t);
     if(tail.length)out[side]=[...opts.group[side],...tail];
    }
    rows[idx]=out;change(editable(rows));
    $('hint').textContent='已续算第 '+(idx+1)+' 组 · 此前关键帧已保留';
   }else if(manual){
    change({...editable(found),enabled:true},Math.max(0,found.findIndex(g=>sides.some(k=>sample(g[k],time())))));
    $('hint').textContent='已生成 '+found.length+' 组 · 可以调整或撤销';
   }else{
    store.setState({captions219:{...config(),enabled:true,auto224:found,pose224:lastAttempt}});
    refresh();
   }
  }catch(error){
   if(!valid())return;
   label.textContent=error.message||'无法推算，请调整取景。';
   button.textContent='返回';
   ui.mode.value=config().auto224?'auto':'manual';
  }
 }
 function checkAuto(){
  clearTimeout(checkTimer);
  if(ui!==jobUI||dialog.open||busy.open||!config().enabled||!config().auto224)return;
  const key=stamp();
  if(config().pose224!==key&&lastAttempt!==key)checkTimer=setTimeout(()=>calculate(false),180);
 }
 const checkView=new ResizeObserver(checkAuto);
 checkView.observe(canvas);m.on('moveend',checkAuto);
 ui.mode.onchange=()=>{
  if(ui.mode.value==='auto')calculate(false);
  else{lastAttempt='';store.setState({captions219:{...config(),auto224:null,pose224:null}});refresh()}
 };
 $('solve').onclick=()=>calculate(true);
 $('forward').onclick=()=>calculate(true,true);
 $('pan').onclick=()=>{ui.pan=!ui.pan;refresh()};
 $('group').onchange=e=>{ui.group=+e.target.value;ui.pan=false;refresh()};
 for(const input of [ui.scale,$('scale')]){
  input.onfocus=()=>input.select();
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
  input.onchange=()=>{
   const scale227=input.value===''?(config().scale227||100):clamp(Math.round(+input.value),30,250);
   input.value=scale227;
   if(dialog.open)change({scale227});
   else{store.setState({captions219:{...config(),scale227}});refresh()}
  };
 }
 const split=doc.createElement('dialog');
 split.id='split227';split.innerHTML=`<form><strong>分出人数</strong><p>留空按权重分配，人数不足时按比例缩减。仅影响数字显示。</p>
 <label>红方<input name="red" type="number" inputmode="numeric" min="1" step="1" placeholder="自动"></label>
 <label>蓝方<input name="blue" type="number" inputmode="numeric" min="1" step="1" placeholder="自动"></label>
 <p class="limit"></p><div><button type="button">取消</button><button type="submit">确定</button></div></form>`;
 doc.body.append(split);
 const form=split.querySelector('form');
 form.querySelector('button').onclick=()=>split.close();
 function allocate(add){
  const rows=groups(config()).slice(),idx=add?rows.length:ui.group;
  split.querySelector('strong').textContent='第 '+(idx+1)+' 组 · 分出人数';
  const hint=[];
  for(const side of sides){
   const total=Math.round(state()[side]?.activeTroops||0);
   const field=form.elements[side];field.value=rows[idx]?.split227?.[side]??'';
   field.max=Math.max(1,total,+field.value);
   hint.push((side==='red'?'红方 ':'蓝方 ')+total.toLocaleString());
  }
  split.querySelector('.limit').textContent='当前 '+hint.join('  ·  ');
  form.onsubmit=e=>{
   e.preventDefault();
   const split227={};
   for(const side of sides)if(form.elements[side].value!=='')split227[side]=+form.elements[side].value;
   if(add)rows.push({red:[],blue:[],split227});
   else rows[idx]={...rows[idx],split227};
   split.close();ui.pan=false;change(editable(rows),idx);
   if(add)$('hint').textContent='点画面放置数字 · 切换红蓝方分别定位';
  };
  split.showModal();
 }
 $('add').onclick=()=>allocate(true);
 $('split').onclick=()=>allocate(false);
 $('cut').onclick=()=>{
  const rows=groups(config()).slice(),g={...rows[ui.group]},t=time(),prev=at(now()-1);
  for(const side of sides){
   const keys=g[side],keep=keys.filter(k=>k.t<t);
   if(keep.length&&!keep.at(-1).hidden){
    const point=sample(keys,prev);
    if(point&&keep.at(-1).t<prev)keep.push({...point,t:prev});
    keep.push({t,hidden:true,fade226:true});
   }
   g[side]=keep;
  }
  rows[ui.group]=g;change(editable(rows));
  $('hint').textContent='本组从这里淡出 · 可撤销';
 };
 $('drop').onclick=()=>{
  const rows=groups(config()).slice();if(rows.length<=1)return;
  rows.splice(ui.group,1);rows[0]={...rows[0],split227:null};
  change(editable(rows),Math.max(0,ui.group-1));
 };
 const resize=new ResizeObserver(()=>{if(dialog.open)layout()});
 resize.observe(stage);
 function open(){
  if(dialog.open)return;
  clearTimeout(checkTimer);ui.backup=config();ui.index=now();ui.undo=[];ui.redo=[];ui.hits=[];
  ui.pan=false;ui.draft={...config(),enabled:true};ui.group=clamp(ui.group,0,groups(config()).length-1);
  dialog.showModal();fit();mirror(canvas);
  refresh();schedule();m.triggerRepaint();
 }
 let hold=null;
 function endHold(){
  if(!hold)return;
  clearTimeout(hold.timer);hold=null;
  ui.grouped=ui.adjusting=false;
  if(ui===jobUI&&dialog.open)refresh();
 }
 w.addEventListener('blur',endHold);
 doc.addEventListener('visibilitychange',endHold);
 dialog.addEventListener('pointerdown',endHold,true);
 function close(cancel){
  endHold();
  stop();drag=null;ui.pointers.clear();ui.grouped=false;ui.adjusting=false;
  ui.scrubber.cancel();ui.seeking=false;
  dialog.close();
  const cfg=cancel?ui.backup:ui.draft;ui.draft=null;
  store.setState({captions219:cfg});schedule();
  if(cancel)seek(ui.index);
  refresh();ui.backup=null;checkAuto();
 }
 entry.onclick=open;
 ui.enable.onchange=e=>{store.setState({captions219:{...config(),enabled:e.target.checked}});refresh();checkAuto()};
 dialog.oncancel=e=>{e.preventDefault();close(true)};
 dialog.onkeydown=e=>{
  e.stopPropagation();
  if(!(e.metaKey||e.ctrlKey)||e.target.type==='number')return;
  const k=e.key.toLowerCase();if(k!=='z'&&k!=='y')return;
  e.preventDefault();$(k==='y'||e.shiftKey?'redo':'undo').click();
 };
 $('done').onclick=()=>close(false);$('cancel').onclick=()=>close(true);
 $('out').onclick=()=>zoomTo(ui.zoom/1.25);$('in').onclick=()=>zoomTo(ui.zoom*1.25);$('fit').onclick=fit;
 stage.onwheel=e=>{e.preventDefault();const r=stage.getBoundingClientRect();zoomTo(ui.zoom*Math.exp(-e.deltaY*.0016),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)};
 for(const name of ['undo','redo'])$(name).onclick=()=>{
  stop();ui.grouped=false;const last=ui[name].pop();
  if(last){
   ui[name==='undo'?'redo':'undo'].push(snapshot());ui.draft=last.cfg;
   ui.group=last.group;selection=last.side;ui.pan=false;seek(last.index);
  }else refresh();
 };
 for(const name of ['size','angle']){
  const num=$(name),field=num.parentElement;
  const apply=value=>{
   const v=clamp(Math.round(value),+num.min,+num.max);
   num.value=v;put({[name]:v});
  };
  num.onfocus=()=>num.select();
  num.onchange=()=>{if(num.value!==''&&Number.isFinite(+num.value))apply(+num.value)};
  num.onblur=()=>{if(ui?.dialog===dialog)refresh()};
  num.onkeydown=e=>{if(e.key==='Enter')num.blur()};
  field.querySelectorAll('button').forEach((b,i)=>{
   const direction=i?1:-1;
   b.style.cssText='touch-action:none;-webkit-touch-callout:none';
   b.oncontextmenu=e=>e.preventDefault();
   b.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||b.disabled||drag)return;
    doc.activeElement?.blur();
    b.setPointerCapture(e.pointerId);
    const press=hold={id:e.pointerId,start:e.timeStamp,side:selection,tick:time(),initial:+num.value};
    ui.adjusting=true;ui.grouped=false;
    function repeat(stamp,final=false){
     if(hold!==press)return;
     if(!dialog.open||b.disabled||preview||selection!==press.side||time()!==press.tick)return endHold();
     const ms=Math.max(0,stamp-press.start);
     const steps=1+(ms>=300?1+Math.floor(Math.min(ms-300,560)/70):0)
      +Math.floor(Math.max(0,Math.min(ms-860,600))/40)+2*Math.floor(Math.max(0,ms-1460)/40);
     const v=clamp(press.initial+direction*steps,+num.min,+num.max);
     if(v!==+num.value)apply(v);
     if(!final&&v!==+num.min&&v!==+num.max)
      press.timer=setTimeout(()=>repeat(performance.now()),ms<300?300-ms:40);
    }
    press.finish=stamp=>repeat(stamp,true);
    repeat(e.timeStamp);
   };
   b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
    if(hold?.id!==e.pointerId)return;
    if(e.type==='pointerup')hold.finish(e.timeStamp);
    endHold();
   };
   // Pointer presses already applied the first step. Keep keyboard and assistive clicks.
   b.onclick=e=>{if(e.detail===0&&!e.pointerType)apply(+num.value+direction)};
  });
  // Relative, fine-grained scrubbing. A tap or small vertical wobble changes nothing.
  const label=field.firstElementChild;
  let start=null;
  label.onpointerdown=e=>{
   if(num.disabled||start)return;
   label.setPointerCapture(e.pointerId);ui.adjusting=true;ui.grouped=false;
   start={x:e.clientX,v:+num.value};
  };
  label.onpointermove=e=>{
   if(!start||!label.hasPointerCapture(e.pointerId))return;
   const v=start.v+Math.trunc((e.clientX-start.x)/5);
   if(v!==+num.value)apply(v);
  };
  label.onlostpointercapture=()=>{start=null;if(ui)ui.grouped=ui.adjusting=false};
 }
 $('red').onclick=$('blue').onclick=e=>{selection=e.target.dataset.k;ui.pan=false;refresh()};
 $('key').onclick=()=>put({});$('remove').onclick=()=>put({},true);
 ui.scrubber=scrubber(i=>{if(dialog.open)seek(i)});
 const track=$('track');
 track.oninput=e=>{
  stop();ui.seeking=true;
  const i=+e.target.value;
  $('date').textContent=state().history[i]?.currentDate+' · '+(i+1)+'/'+state().history.length;
  ui.scrubber.queue(i);
 };
 track.onchange=track.onpointerup=track.onpointercancel=track.onblur=()=>{
  if(!ui?.seeking)return;
  ui.seeking=false;ui.scrubber.flush();track.value=now();
 };
 $('first').onclick=()=>seek(0);$('prev').onclick=()=>seek(now()-1);$('next').onclick=()=>seek(now()+1);
 $('play').onclick=play;
 for(const [k,fn] of Object.entries({pointerdown:down,pointermove:move,pointerup:release,pointercancel:release,lostpointercapture:release}))stage.addEventListener(k,fn);
 refresh();
 return ()=>{job++;clearTimeout(checkTimer);checkView.disconnect();m.off('moveend',checkAuto);busy.remove();endHold();w.removeEventListener('blur',endHold);doc.removeEventListener('visibilitychange',endHold);
  stop();ui.scrubber.cancel();cancelAnimationFrame(ui.inkFrame);split.remove();drag=null;resize.disconnect();dialog.remove();panel.remove();ui=null};
}
const css=doc.createElement('style');
css.textContent=`
#working224{border-radius:16px;max-width:min(78vw,330px);padding:20px;border:1px solid #44546f;background:#10182a;color:#eef4ff;box-shadow:0 15px 60px #0006;font:14px system-ui;text-align:center;margin:auto}
#working224::backdrop{background:#060912a8}
#working224 p{margin:12px 0;color:#c6d6ea}#working224 button{border:none;padding:8px 23px;background:#314c90;border-radius:9px;color:white}
#editor219 select,#studio221 select{font:inherit;padding:7px;background:#243451;border-radius:9px;color:white;border:1px solid #4a6282;min-height:34px;max-width:34%}
#studio221 .groups224 select{flex:1;min-width:0}
#studio221 [data-k=solve]{background:#21565c;color:#c8fff1}
#studio221 [data-k=drop]{color:#f7b1ad}
@media(max-width:360px){#editor219 small{display:none}}
#editor219,#studio221{color:#f1f5ff;background:#10182a;font:600 13px/1.35 system-ui;font-variant-numeric:tabular-nums;color-scheme:dark}
#editor219,#editor219 label,#studio221 header,#studio221 .row,#studio221 [data-k=keys],#studio221 .tools,#studio221 .adjust{display:flex;align-items:center;gap:6px}
#editor219 .captionNote224{width:100%;font-weight:400;font-size:11px;color:#b8c7e5}
#editor219{flex-wrap:wrap;padding:9px 12px;border-top:1px solid #ffffff12;justify-content:space-between}
#editor219 input{width:18px;height:18px;accent-color:#8da7ff}
#editor219 button,#studio221 button{font:inherit;padding:7px 10px;min-width:34px;min-height:34px;color:#dfe8ff;background:#ffffff10;border:1px solid #ffffff14;white-space:nowrap;border-radius:9px;touch-action:manipulation}
#studio221[open]{position:fixed;inset:0;margin:0;padding:0;max-width:none;max-height:none;width:100%;height:100%;height:100dvh;border:0;border-radius:0;display:grid;grid-template-rows:auto minmax(0,1fr) auto;overflow:hidden;user-select:none;-webkit-user-select:none;overscroll-behavior:none}
#studio221 header{padding:calc(8px + env(safe-area-inset-top)) 12px 8px;border-bottom:1px solid #ffffff12}
#studio221 strong{flex:1;text-align:center;font-size:15px}
#studio221 .viewer{position:relative;min-width:0;min-height:0;background:#060a13}
#studio221 [data-k=stage]{position:absolute;inset:0;touch-action:none;overflow:hidden;cursor:grab}
#studio221 canvas{display:block;max-width:none;max-height:none;pointer-events:none;box-shadow:0 0 0 1px #ffffff4a}
#studio221 .tools{position:absolute;right:9px;top:8px;background:#0d1527ee;border-radius:12px;padding:3px;gap:1px}
#studio221 .tools button{background:none;border:0;padding:4px}
#studio221 footer{width:100%;max-width:780px;min-width:0;margin:auto;padding:6px 12px calc(7px + env(safe-area-inset-bottom));box-sizing:border-box;overflow-y:auto;max-height:48dvh}
#studio221 .row{justify-content:space-between;margin:4px 0}
#studio221 button:disabled{opacity:.36}#studio221 button:active{background:#405889}
#studio221 .picked,#editor219 button{background:#425fc5;color:white}
#studio221 [data-k=red][aria-pressed=true]{background:#aa3649}#studio221 [data-k=blue][aria-pressed=true]{background:#1766ac}
#studio221 [type=range]{flex:1;min-width:0;touch-action:none;height:28px;width:30px;accent-color:#93b1ff}
#studio221 [data-k=keys]{overflow-x:auto;flex:1}#editor219 small,#studio221 small{color:#adc0df;font-size:11px}
#studio221 .params{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:9px 0}
#studio221 .adjust{background:#080f1e;border-radius:10px;padding:3px;gap:2px;min-width:0}
#studio221 .adjust span{cursor:ew-resize;touch-action:none;white-space:nowrap;padding:8px 4px;color:#c0d2f7}
#studio221 .adjust input{background:none;border:none;color:white;min-width:0;flex:1;width:40px;text-align:center;font:600 16px system-ui;padding:0;appearance:textfield}
#studio221 .adjust input::-webkit-inner-spin-button{appearance:none}
#studio221 i{font-style:normal;color:#aabbda}#studio221 small{display:block;text-align:center}
#editor219 .total227,#studio221 .total227{display:flex;align-items:center;color:#c5d8f3;gap:3px;white-space:nowrap;font-size:12px}
#editor219 .total227 input,#studio221 .total227 input{width:44px;min-width:0;height:30px;display:inline-block;background:#080f1e;color:white;text-align:center;font:600 14px system-ui;appearance:textfield;border:1px solid #34425f;border-radius:7px;padding:1px}
.total227 input::-webkit-inner-spin-button{appearance:none}
#studio221 .ink227{position:absolute;left:0;top:0;box-shadow:none}
#studio221 [data-k=pan]{color:#b9deff;font-size:12px;padding-inline:7px;border-right:1px solid #ffffff2a}
#studio221 [data-k=pan][aria-pressed=true]{background:#314e89}
#studio221 [data-k=forward]{color:#c8fff1;background:#1c424d}
#studio221 [data-k=cut]{color:#ffdab3}
#studio221 [data-k=group]{padding:5px 2px;font-size:12px}
#studio221 .groups224 button{padding-inline:7px}
#split227{width:min(82vw,330px);border:1px solid #405276;border-radius:16px;padding:18px;background:#10182a;color:#eef4ff;font:14px system-ui;box-shadow:0 22px 62px #0008;margin:auto;color-scheme:dark}
#split227::backdrop{background:#030710a6}
#split227 strong{font-size:17px}#split227 p{color:#b7c6e1;font-size:12px;margin:10px 0 16px}
#split227 label,#split227 form div{display:flex;gap:12px;align-items:center;justify-content:space-between;margin-top:10px}
#split227 input{border:1px solid #354666;border-radius:8px;background:#080f1e;min-width:0;flex:1;padding:9px;color:#fff;font:16px system-ui}
#split227 button{flex:1;padding:10px;background:#263453;color:white;border-radius:9px;border:none}
#split227 [type=submit]{background:#405fc5}
#labels219[hidden],#labels219 [hidden]{display:none!important}
@media(max-width:390px){#studio221 footer{padding-inline:6px}#studio221 .adjust span{padding-inline:1px;font-size:11px}#studio221 button{min-width:30px;padding:6px}#studio221 .adjust input{font-size:14px}}
@media(max-width:355px){#studio221 .row{gap:3px}#studio221 .row button{font-size:12px;padding-inline:4px}}
@media(orientation:landscape) and (max-height:580px){#studio221[open]{grid-template-rows:auto minmax(0,1fr);grid-template-columns:1fr min(46%,385px)}#studio221 header{grid-column:1/-1}#studio221 footer{max-height:100%;padding:5px}#studio221 .params{grid-template-columns:1fr}}
`;
doc.head.append(css);
w.__NUM217__={mount,bind,draw,empty,sample,mirror,amounts,groups,scrubber};
})(window);
