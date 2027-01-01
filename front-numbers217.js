// Manual map captions. History stores ordinary turns, not renderer frames.
// Each track is ordered by simulation tick and travels in map coordinates.
(function(w){
'use strict';
const doc=document, sides=['red','blue'], clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=d=>d-360*Math.round(d/360);
const empty=()=>({enabled:false,red:[],blue:[]});
let tween=null,store,layer,map,watch,ui,selection='red',snapshot,raf,preview,drag,baseline;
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
  if(live&&ui&&!preview){
   const width=Math.max(38,ctx.measureText(label).width+14),height=Math.max(32,h*1.3);
   const handle=ui.handles[side];
   handle.hidden=false;
   Object.assign(handle.style,{left:x+'px',top:y+'px',width:width+'px',height:height+'px',transform:'translate(-50%,-50%) rotate('+angle+'rad)'});
  }
  ctx.restore();
 }
}
function schedule(){if(!raf)raf=requestAnimationFrame(paint);}
function paint(){
 raf=0;
 const s=state(),m=s.mapInstance;
 if(ui&&(s.status==='setup'||m!==map||s.isRecordingVideo))close(false);
 if(ui)for(const el of Object.values(ui.handles))if(!drag)el.hidden=true;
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
 if(ui)for(const el of Object.values(ui.handles))if(el.parentNode!==layer)layer.append(el);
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
 $('trail').hidden=state().mapStyle!=='satellite';
 $('trailBox').checked=w.__SAT216__.trail();
 for(const side of sides)$(side).setAttribute('aria-pressed',side===selection);
 $('track').max=Math.max(0,state().history.length-1);$('track').value=now();
 $('date').textContent=(state().history[now()]?.currentDate||state().currentDate)+' · '+(now()+1)+'/'+state().history.length;
 $('play').textContent=preview?'暂停':'预览';
 $('size').value=p?.size??100;$('angle').value=p?.angle??0;
 $('scale').textContent=Math.round(+$('size').value)+'%';$('deg').textContent=Math.round(+$('angle').value)+'°';
 $('key').textContent=p?.t===t?'◆ 已标记':'＋ 关键帧';
 $('remove').disabled=p?.t!==t;
 $('hint').textContent=preview?'正在预览 · 暂停后可编辑':p?'拖动数字或点地图改位置 · 首个关键帧之前隐藏':'点地图放置'+(selection==='red'?'红':'蓝')+'方数字，记录首个关键帧';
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
function change(patch){store.setState({captions219:{...config(),...patch}});refresh();}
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
function place(x,y){
 const c=map.getCanvas().getBoundingClientRect(),ll=map.unproject([clamp(x-c.left,0,c.width),clamp(y-c.top,0,c.height)]);
 put({lng:ll.lng,lat:ll.lat});
}
function tap(ev){
 if(!ui||preview||drag||!config().enabled||ev.originalEvent?.target?.closest?.('button'))return;
 put({lng:ev.lngLat.lng,lat:ev.lngLat.lat});
}
function handle(side){
 const b=doc.createElement('button');b.type='button';b.hidden=true;
 b.setAttribute('aria-label','拖动'+(side==='red'?'红方':'蓝方')+'兵力数字');
 b.style.cssText='position:absolute;pointer-events:auto;touch-action:none;cursor:move;background:transparent;border:1.5px dashed '+(side==='red'?'#ff9484':'#79e4ff')+';border-radius:6px';
 b.onpointerdown=e=>{
  e.preventDefault();e.stopPropagation();selection=side;
  const r=b.getBoundingClientRect();drag={x:e.clientX-r.left-r.width/2,y:e.clientY-r.top-r.height/2};
  b.setPointerCapture(e.pointerId);refresh();
 };
 b.onpointermove=e=>{if(drag&&b.hasPointerCapture(e.pointerId))place(e.clientX-drag.x,e.clientY-drag.y);};
 b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>drag=null;
 b.onclick=e=>e.stopPropagation();return b;
}
function esc(e){if(e.key==='Escape'&&ui){e.stopPropagation();close();}}
function close(restore=true){
 if(!ui)return;stop();tween=null;map?.off('click',tap);doc.removeEventListener('keydown',esc,true);
 const old=ui;ui=null;drag=null;old.panel.remove();doc.body.classList.remove('editing219');
 for(const h of Object.values(old.handles))h.remove();
 if(restore&&snapshot&&state().history===snapshot.history){
  // Previewing a live match must never rewind the simulation.
  const patch={};
  for(const k of ['tick','currentDate','cells','red','blue','lastTickCapturedCells','frontlineEdges','dailyEventText','replayIndex'])patch[k]=snapshot[k];
  w.__SIM_TERRITORY_BORDER_REV__=(w.__SIM_TERRITORY_BORDER_REV__||0)+1;store.setState(patch);
 }
 snapshot=null;schedule();
}
function open(replay=false){
 if(ui||!state().history?.length||!state().mapInstance||state().isRecordingVideo)return;
 if(state().status==='running')state().pause();
 snapshot=replay?null:state();baseline=config();selection='red';
 if(map!==state().mapInstance)paint();
 const panel=doc.createElement('section');panel.id='editor219';panel.setAttribute('aria-label','前线数字关键帧');
 panel.innerHTML=`<div class="row"><label><input type="checkbox" data-k="enable"> 前线数字</label>
 <label data-k="trail"><input data-k="trailBox" type="checkbox"> 短拖尾</label>
 <button data-k="cancel">取消</button><button class="picked" data-k="done">完成</button></div>
 <div data-k="controls">
 <div class="row"><button data-k="red">红方</button><button data-k="blue">蓝方</button>
 <span data-k="date"></span><button data-k="play">预览</button></div>
 <div class="row"><button data-k="prev" aria-label="上回合">‹</button><input data-k="track" type="range" aria-label="回合" min="0" step="1"><button data-k="next" aria-label="下回合">›</button></div>
 <div class="row"><span>缩放</span><input data-k="size" type="range" aria-label="数字大小" min="30" max="240"><output data-k="scale"></output>
 <span>旋转</span><input data-k="angle" type="range" aria-label="数字角度" min="-180" max="180"><output data-k="deg"></output></div>
 <div class="row"><button data-k="key">＋ 关键帧</button><div data-k="keys"></div><button data-k="remove">删除</button></div>
 <small data-k="hint"></small></div>`;
 ui={panel,handles:{red:handle('red'),blue:handle('blue')}};
 doc.body.classList.add('editing219');(doc.fullscreenElement||doc.body).append(panel);
 $('enable').onchange=e=>{stop();change({enabled:e.target.checked})};
 const initialTrail=w.__SAT216__.trail();
 $('trailBox').onchange=e=>w.__SAT216__.toggle(e.target.checked);
 $('done').onclick=()=>close();$('cancel').onclick=()=>{change(baseline);w.__SAT216__.toggle(initialTrail);close();};
 $('red').onclick=$('blue').onclick=e=>{selection=e.target.dataset.k;refresh()};
 $('key').onclick=()=>put({});$('remove').onclick=()=>put({},true);
 $('track').oninput=e=>seek(+e.target.value);
 $('prev').onclick=()=>seek(now()-1);$('next').onclick=()=>seek(now()+1);
 $('play').onclick=play;
 $('size').oninput=e=>put({size:+e.target.value});$('angle').oninput=e=>put({angle:+e.target.value});
 map.on('click',tap);doc.addEventListener('keydown',esc,true);refresh();
}
const css=doc.createElement('style');
css.textContent=`
body.editing219 [data-toolbar219],body.editing219 [data-replay219]{visibility:hidden!important;pointer-events:none!important}
#editor219{position:fixed;left:50%;transform:translateX(-50%);bottom:max(9px,env(safe-area-inset-bottom));z-index:11000;width:min(96vw,500px);background:#10182af5;border:1px solid #b7c4ec42;border-radius:18px;padding:10px 12px;color:#f2f6ff;box-shadow:0 7px 32px #0005;font:600 12px/1.4 system-ui;max-height:52dvh;overflow:auto;touch-action:pan-y;font-variant-numeric:tabular-nums}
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
w.__NUM217__={open,bind,draw,empty,sample};
})(window);
