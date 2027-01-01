// Manual map captions. History stores ordinary turns, not renderer frames.
// Each track is ordered by simulation tick and travels in map coordinates.
(function(w){
'use strict';
const doc=document, sides=['red','blue'], clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=d=>d-360*Math.round(d/360);
const empty=()=>({enabled:false,red:[],blue:[]});
let tween=null,store,layer,map,watch,ui,selection='red',raf,preview,drag;
const state=()=>store.getState(), config=()=>state().captions219||empty();
const now=()=>state().replayIndex??Math.max(0,state().history.length-1);
const at=i=>state().history[i]?.tick??i;
const time=()=>at(now());
function sample(keys,t){
 if(!keys?.length||t<keys[0].t)return null;
 let lo=0,hi=keys.length;
 while(lo+1<hi){const mid=(lo+hi)>>1;if(keys[mid].t<=t)lo=mid;else hi=mid;}
 const a=keys[lo],b=keys[hi];
 if(!b||t===a.t)return a;
 const v=clamp((t-a.t)/(b.t-a.t),0,1);
 return {t,lng:a.lng+wrap(b.lng-a.lng)*v,lat:a.lat+(b.lat-a.lat)*v,
  size:a.size+(b.size-a.size)*v,angle:wrap(a.angle+wrap(b.angle-a.angle)*v)};
}
function movieTime(f,s){
 const i=f?.movieDay??f?.originalHistoryIdx;
 if(i==null)return f?.tick??s.tick;
 const j=Math.floor(i),a=s.history[j]?.tick??j;
 return a+(i-j)*((s.history[j+1]?.tick??a)-a);
}
function draw(ctx,W,H,f=null,live=false){
 const s=state(),cfg=s.captions219,m=s.mapInstance;
 const editing=ui?.canvas===ctx.canvas;
 if(editing)ui.hits=[];
 if(!cfg?.enabled||!m)return;
 const c=m.getCanvas(),k=Math.max(W/c.width,H/c.height),sx=k*c.width/c.clientWidth,sy=k*c.height/c.clientHeight;
 const shown=live&&s.status==='running'?w.__SIM_RENDER_SYNC__?.shownFrame(m):null;
 let t=f?movieTime(f,s):shown?.tick??time();
 const center=m.getCenter().lng;
 if(live&&tween&&t===tween.to&&(!ui||preview)){
  const v=clamp((performance.now()-tween.start)/157,0,1);
  if(v<1){t=tween.from+(tween.to-tween.from)*v;schedule()}else tween=null;
 }
 for(const side of sides){
  const p=sample(cfg[side],t),n=Math.round(f?.[side+'ActiveTroops']??shown?.[side]?.activeTroops??s[side]?.activeTroops??0);
  if(!p||!Number.isFinite(p.lng+p.lat+p.size+p.angle))continue;
  const pt=m.project([center+wrap(p.lng-center),p.lat]);
  const x=(W-k*c.width)/2+pt.x*sx,y=(H-k*c.height)/2+pt.y*sy;
  const h=Math.min(W,H)*.067*p.size/100,angle=p.angle*Math.PI/180;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='italic 900 '+h+'px Arial,sans-serif';
  ctx.lineJoin='round';ctx.lineWidth=h*.04;ctx.fillStyle='white';
  ctx.strokeStyle=side==='red'?'#5a2227':'#143354';ctx.shadowColor='rgba(0,0,0,.86)';
  ctx.shadowBlur=.07*h;ctx.shadowOffsetX=.055*h;ctx.shadowOffsetY=.08*h;
  const label=String(Math.max(0,n));ctx.strokeText(label,0,0);ctx.fillText(label,0,0);
  if(editing&&!preview){
   const width=ctx.measureText(label).width+14,height=h*1.35;
   ui.hits.push({side,x,y,width,height,angle});
   if(side===selection){
    ctx.shadowColor='transparent';ctx.lineWidth=2.5;ctx.setLineDash([9,6]);
    ctx.strokeStyle=side==='red'?'#ffa79c':'#7ee7ff';
    ctx.strokeRect(-width/2,-height/2,width,height);
   }
  }
  ctx.restore();
 }
}
function schedule(){if(!raf)raf=requestAnimationFrame(paint);}
function paint(){
 raf=0;
 const s=state(),m=s.mapInstance;
 if(map!==m){
  map?.off('move',schedule);watch?.disconnect();layer?.remove();layer=null;map=m;
 }
 const show=!!m&&s.status!=='setup'&&!s.isRecordingVideo&&!!s.captions219?.enabled;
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
   tween=s.captions219?.enabled&&!s.isRecordingVideo&&(!ui||preview)&&p.replayIndex!=null&&s.replayIndex===p.replayIndex+1&&s.tick>p.tick?
    {from:p.tick,to:s.tick,start:performance.now()}:null;
  }
  if(s.tick!==p.tick||s.replayIndex!==p.replayIndex||s.captions219!==p.captions219||s.status!==p.status||
    s.mapInstance!==p.mapInstance||s.isRecordingVideo!==p.isRecordingVideo||s.red!==p.red||s.blue!==p.blue)schedule();
 });
 w.__SIM_RENDER_SYNC__.subscribeDate(()=>{if(state().captions219?.enabled)schedule()});
 schedule();
}
const $=id=>ui.panel.querySelector('[data-k="'+id+'"]');
function refresh(){
 if(!ui)return;
 const cfg=config(),keys=cfg[selection],t=time(),p=sample(keys,t),on=cfg.enabled;
 $('enable').checked=on;
 $('controls').hidden=!on;
 ui.canvas.style.touchAction=on?'none':'auto';
 ui.canvas.style.cursor=on?'crosshair':'default';
 ui.canvas.classList.toggle('editing220',!!on);
 $('undo').disabled=!ui.undo.length;
 ui.map.triggerRepaint();
 for(const side of sides)$(side).setAttribute('aria-pressed',side===selection);
 $('track').max=Math.max(0,state().history.length-1);$('track').value=now();
 $('date').textContent=(state().history[now()]?.currentDate||state().currentDate)+' · '+(now()+1)+'/'+state().history.length;
 $('play').textContent=preview?'暂停':'预览';
 $('size').value=p?.size??100;$('angle').value=p?.angle??0;
 $('scale').textContent=Math.round(+$('size').value)+'%';$('deg').textContent=Math.round(+$('angle').value)+'°';
 $('key').textContent=p?.t===t?'◆ 已标记':'＋ 关键帧';
 $('remove').disabled=p?.t!==t;
 $('hint').textContent=preview?'正在预览 · 暂停后可编辑':p?'拖动调整 · 数字从首个关键帧开始显示':'点预览图放置'+(selection==='red'?'红':'蓝')+'方数字，首帧之前隐藏';
 for(const k of ['angle','size','key'])$(k).disabled=!p||!!preview;
 if(preview)$('remove').disabled=true;
 const list=$('keys');
 const tag=keys.map(k=>k.t).join('/')+':'+t;
 if(list.dataset.tag===tag){schedule();return}
 list.dataset.tag=tag;list.replaceChildren();
 for(const key of keys){
  const history=state().history;
  let lo=0,hi=history.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(history[mid].tick<key.t)lo=mid+1;else hi=mid;}
  const i=lo;if(history[i]?.tick!==key.t)continue;
  const el=doc.createElement('button');el.textContent='◆ '+(i+1);el.className=t===key.t?'picked':'';
  el.onclick=()=>seek(i);list.append(el);if(key.t===t)list.scrollLeft=el.offsetLeft-list.offsetLeft-list.clientWidth/2;
 }
 schedule();
}
function change(patch){
 if(!ui.grouped){
  ui.undo.push(config());if(ui.undo.length>40)ui.undo.shift();
  if(drag||ui.slider)ui.grouped=true;
 }
 store.setState({captions219:{...config(),...patch}});refresh();
}
function put(patch,remove=false){
 if(!ui||!config().enabled||preview)return;
 const t=time(),keys=config()[selection],p=sample(keys,t),list=keys.filter(k=>k.t!==t);
 if(!remove){
  const v={size:100,angle:0,...p,...patch,t};if(!Number.isFinite(v.lng+v.lat))return;
  list.push(v);list.sort((a,b)=>a.t-b.t);
 }
 change({[selection]:list});
}
function stop(){clearTimeout(preview);preview=null;}
function seek(i,playing=false){
 if(!playing)stop();
 i=clamp(i,0,state().history.length-1);
 if(i!==now())state().applyReplayFrame(i);
 refresh();
}
function play(){
 if(preview){stop();refresh();return;}
 if(now()===state().history.length-1)seek(0);
 function next(){
  if(!ui)return;
  if(now()>=state().history.length-1){stop();refresh();return;}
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
function down(e){
 if(!config().enabled||preview||drag||!e.isPrimary||e.button!==0)return;
 e.preventDefault();
 const [x,y]=cursor(e),pad=14*ui.canvas.width/ui.canvas.getBoundingClientRect().width;
 const hit=ui.hits.slice().sort((a,b)=>(b.side===selection)-(a.side===selection)).find(h=>{
  const dx=x-h.x,dy=y-h.y,c=Math.cos(h.angle),s=Math.sin(h.angle);
  return Math.abs(c*dx+s*dy)<Math.max(pad,h.width/2)&&Math.abs(c*dy-s*dx)<Math.max(pad,h.height/2);
 });
 ui.canvas.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,x:hit?x-hit.x:0,y:hit?y-hit.y:0};ui.grouped=false;
 if(hit){selection=hit.side;refresh()}else place(x,y);
}
function move(e){
 if(!drag||drag.id!==e.pointerId||!ui.canvas.hasPointerCapture(e.pointerId))return;
 const [x,y]=cursor(e);place(x-drag.x,y-drag.y);
}
function release(e){
 if(drag?.id===e.pointerId){drag=null;ui.grouped=false}
}
function mount(parent,canvas,m){
 const panel=doc.createElement('section');panel.id='editor219';panel.setAttribute('aria-label','前线数字关键帧');
 panel.innerHTML=`<div class="row"><label><input type="checkbox" data-k="enable"> 前线数字</label>
 <button type="button" data-k="undo">撤销</button></div>
 <div data-k="controls">
 <div class="row"><button data-k="red">红方</button><button data-k="blue">蓝方</button>
 <span data-k="date"></span><button data-k="play">预览</button></div>
 <div class="row"><button data-k="first">起点</button><button data-k="prev" aria-label="上回合">‹</button><input data-k="track" type="range" aria-label="回合" min="0" step="1"><button data-k="next" aria-label="下回合">›</button></div>
 <div class="row"><span>缩放</span><input data-k="size" type="range" aria-label="数字大小" min="30" max="240"><output data-k="scale"></output>
 <span>旋转</span><input data-k="angle" type="range" aria-label="数字角度" min="-180" max="180"><output data-k="deg"></output></div>
 <div class="row"><button data-k="key">＋ 关键帧</button><div data-k="keys"></div><button data-k="remove">删除</button></div>
 <small data-k="hint"></small></div>`;
 ui={panel,canvas,map:m,hits:[],undo:[]};selection='red';parent.append(panel);
 $('enable').onchange=e=>{stop();change({enabled:e.target.checked})};
 $('undo').onclick=()=>{
  stop();const last=ui.undo.pop();if(last)store.setState({captions219:last});refresh();
 };
 for(const name of ['size','angle']){
  const range=$(name);
  range.onpointerdown=()=>{ui.slider=true;ui.grouped=false};
  range.onpointercancel=range.onpointerup=range.onlostpointercapture=()=>{ui.slider=false;ui.grouped=false};
 }
 $('red').onclick=$('blue').onclick=e=>{selection=e.target.dataset.k;refresh()};
 $('key').onclick=()=>put({});$('remove').onclick=()=>put({},true);
 $('track').oninput=e=>seek(+e.target.value);
 $('first').onclick=()=>seek(0);$('prev').onclick=()=>seek(now()-1);$('next').onclick=()=>seek(now()+1);
 $('play').onclick=play;
 $('size').oninput=e=>put({size:+e.target.value});$('angle').oninput=e=>put({angle:+e.target.value});
 const listeners={pointerdown:down,pointermove:move,pointerup:release,pointercancel:release,lostpointercapture:release};
 for(const [k,fn] of Object.entries(listeners))canvas.addEventListener(k,fn);
 refresh();
 return ()=>{
  stop();drag=null;
  for(const [k,fn] of Object.entries(listeners))canvas.removeEventListener(k,fn);
  panel.remove();ui=null;
 };
}
const css=doc.createElement('style');
css.textContent=`
.v91-preview .v91-preview-media.editing220{max-height:min(43dvh,420px);user-select:none;-webkit-user-select:none;touch-action:none}
.v91-preview-message{pointer-events:none}
#editor219{padding:7px 10px;background:#10182a;color:#f2f6ff;font:600 12px/1.4 system-ui;font-variant-numeric:tabular-nums;border-top:1px solid #ffffff12}
#editor219 .row,#editor219 label,#editor219 [data-k=keys]{display:flex;align-items:center;gap:6px}
#editor219 .row{justify-content:space-between;margin:4px 0}
#editor219 button{font:inherit;padding:7px 9px;color:#dce2ff;background:#ffffff12;border:1px solid #ffffff16;white-space:nowrap;border-radius:9px}
#editor219 button:disabled{opacity:.4}#editor219 .picked{background:#4961bb;color:white}
#editor219 [data-k=red][aria-pressed=true]{background:#a23542}#editor219 [data-k=blue][aria-pressed=true]{background:#1766ac}
#editor219 input{accent-color:#8fa8ff;min-width:0}#editor219 [type=checkbox]{width:17px;height:17px}
#editor219 [type=range]{flex:1;touch-action:none;height:26px;width:30px}#editor219 output{min-width:31px;text-align:right}
#editor219 [data-k=keys]{overflow-x:auto;flex:1}#editor219 small{color:#b9caef;font-size:11px}
#editor219 [hidden],#labels219[hidden],#labels219 [hidden]{display:none!important}
@media(max-width:390px){#editor219{padding:6px 9px;font-size:11px}#editor219 button{padding:7px}}
`;
doc.head.append(css);
w.__NUM217__={mount,bind,draw,empty,sample};
})(window);
