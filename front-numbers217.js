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
 const editing=ui?.source===ctx.canvas&&ui.dialog.open;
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
const $=id=>ui.dialog.querySelector('[data-k="'+id+'"]');
function refresh(){
 if(!ui)return;
 const cfg=config(),keys=cfg[selection],t=time(),p=sample(keys,t),on=cfg.enabled;
 ui.enable.checked=on;
 ui.count.textContent=(cfg.red.length+cfg.blue.length)+' 个关键帧';
 $('undo').disabled=!ui.undo.length;
 $('redo').disabled=!ui.redo.length;
 ui.map.triggerRepaint();
 for(const side of sides)$(side).setAttribute('aria-pressed',side===selection);
 $('track').max=Math.max(0,state().history.length-1);$('track').value=now();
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
 $('hint').textContent=preview?'预览中 · 暂停后可编辑':p?'拖数字移位 · 拖空白移画布 · 双指缩放':'点画面放置'+(selection==='red'?'红':'蓝')+'方数字 · 双指缩放画布';
 const list=$('keys');
 const tag=selection+keys.map(k=>k.t).join('/');
 if(list.dataset.tag===tag){
  for(const el of list.children)el.classList.toggle('picked',+el.dataset.tick===t);
  schedule();return;
 }
 list.dataset.tag=tag;list.replaceChildren();
 for(const key of keys){
  const history=state().history;
  let lo=0,hi=history.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(history[mid].tick<key.t)lo=mid+1;else hi=mid;}
  const i=lo;if(history[i]?.tick!==key.t)continue;
  const el=doc.createElement('button');el.dataset.tick=key.t;el.textContent='◆ '+(i+1);el.className=t===key.t?'picked':'';
  el.onclick=()=>seek(i);list.append(el);if(key.t===t)list.scrollLeft=el.offsetLeft-list.offsetLeft-list.clientWidth/2;
 }
 schedule();
}
function change(patch){
 if(!ui.grouped){
  ui.redo.length=0;
  ui.undo.push(config());if(ui.undo.length>40)ui.undo.shift();
  if(drag||ui.adjusting)ui.grouped=true;
 }
 store.setState({captions219:{...config(),...patch}});refresh();
}
function put(patch,remove=false){
 if(!ui?.dialog.open||!config().enabled||preview)return;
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
// The editor is a separate viewport. Only the video compositor owns the source canvas.
function mirror(source){
 if(!ui?.dialog.open||ui.source!==source)return;
 const c=ui.canvas;
 if(c.width!==source.width||c.height!==source.height){
  c.width=source.width;c.height=source.height;fit();
 }
 c.getContext('2d').drawImage(source,0,0);
}
function layout(){
 const {canvas:c,stage:v,zoom}=ui;
 const w=v.clientWidth,h=v.clientHeight;
 const scale=Math.min(w/c.width,h/c.height)*zoom,W=c.width*scale,H=c.height*scale;
 const dx=Math.max(0,(W-w)/2),dy=Math.max(0,(H-h)/2);
 ui.x=clamp(ui.x,-dx,dx);ui.y=clamp(ui.y,-dy,dy);
 c.style.width=W+'px';c.style.height=H+'px';
 c.style.transform='translate('+((w-W)/2+ui.x)+'px,'+((h-H)/2+ui.y)+'px)';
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
 const hit=!preview&&ui.hits.slice().sort((a,b)=>(b.side===selection)-(a.side===selection)).find(h=>{
  const dx=x-h.x,dy=y-h.y,c=Math.cos(h.angle),s=Math.sin(h.angle);
  return Math.abs(c*dx+s*dy)<Math.max(pad,h.width/2)&&Math.abs(c*dy-s*dx)<Math.max(pad,h.height/2);
 });
 drag={id:e.pointerId,left:e.clientX,top:e.clientY,x:ui.x,y:ui.y,hit,ox:hit?x-hit.x:0,oy:hit?y-hit.y:0,pan:!!preview};
 if(hit){selection=hit.side;refresh()}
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
 if(drag.hit){const [x,y]=cursor(e);place(x-drag.ox,y-drag.oy)}
 else{ui.x=drag.x+dx;ui.y=drag.y+dy;layout()}
}
function release(e){
 if(!ui.pointers.delete(e.pointerId))return;
 if(drag?.id===e.pointerId&&e.type==='pointerup'&&!drag.pan&&!drag.hit&&!drag.moved){
  const [x,y]=cursor(e);
  if(x>=0&&y>=0&&x<=ui.canvas.width&&y<=ui.canvas.height)place(x,y);
 }
 drag=null;ui.grouped=false;
}
function mount(parent,canvas,m){
 const panel=doc.createElement('section'),dialog=doc.createElement('dialog');
 panel.id='editor219';panel.innerHTML=`<label><input type="checkbox">前线数字</label><small></small><button type="button">全屏编辑</button>`;
 dialog.id='studio221';dialog.setAttribute('aria-label','前线数字关键帧');
 const field=(name,title,min,max,unit)=>`<div class="adjust"><span>${title}</span>
 <button aria-label="减小${title}">−</button><input aria-label="${title}" min="${min}" max="${max}" type="number" step="1" data-k="${name}"><i>${unit}</i><button aria-label="增加${title}">＋</button></div>`;
 dialog.innerHTML=`<header><button data-k="cancel">取消</button><strong>前线数字</strong>
 <button data-k="undo" aria-label="撤销">↶</button><button data-k="redo" aria-label="重做">↷</button>
 <button data-k="done" class="picked">完成</button></header>
 <div class="viewer"><div data-k="stage"><canvas></canvas></div>
 <div class="tools"><button data-k="out" aria-label="缩小画布">−</button><button data-k="fit" title="适应画面">100%</button><button data-k="in" aria-label="放大画布">＋</button></div></div>
 <footer>
 <div class="row"><button data-k="red">红方</button><button data-k="blue">蓝方</button>
 <span data-k="date"></span><button data-k="play">预览</button></div>
 <div class="row"><button data-k="first" aria-label="起点">|‹</button><button data-k="prev" aria-label="上一回合">‹</button><input data-k="track" type="range" aria-label="回合" min="0" step="1"><button data-k="next" aria-label="下一回合">›</button></div>
 <div class="row"><button data-k="key">＋ 关键帧</button><div data-k="keys"></div><button data-k="remove">删除</button></div>
 <div class="params">${field('size','大小',30,240,'%')}${field('angle','旋转',-180,180,'°')}</div>
 <small data-k="hint"></small></footer>`;
 ui={dialog,panel,source:canvas,canvas:dialog.querySelector('canvas'),map:m,hits:[],undo:[],redo:[],pointers:new Map(),
  enable:panel.querySelector('input'),count:panel.querySelector('small')};
 selection='red';parent.append(panel);doc.body.append(dialog);
 const stage=ui.stage=$('stage'),entry=panel.querySelector('button');
 const resize=new ResizeObserver(()=>{if(dialog.open)layout()});
 resize.observe(stage);
 function open(){
  if(dialog.open)return;
  ui.backup=config();ui.index=now();ui.undo=[];ui.redo=[];ui.hits=[];
  dialog.showModal();fit();mirror(canvas);
  if(!config().enabled)store.setState({captions219:{...config(),enabled:true}});
  refresh();
 }
 let hold=null;
 function endHold(){
  if(!hold)return;
  clearTimeout(hold.timer);hold=null;
  ui.grouped=ui.adjusting=false;
 }
 w.addEventListener('blur',endHold);
 doc.addEventListener('visibilitychange',endHold);
 dialog.addEventListener('pointerdown',endHold,true);
 function close(cancel){
  endHold();
  stop();drag=null;ui.pointers.clear();ui.grouped=false;ui.adjusting=false;
  dialog.close();
  if(cancel){store.setState({captions219:ui.backup});seek(ui.index)}
  refresh();ui.backup=null;
 }
 entry.onclick=open;
 ui.enable.onchange=e=>{store.setState({captions219:{...config(),enabled:e.target.checked}});refresh()};
 dialog.oncancel=e=>{e.preventDefault();close(true)};
 dialog.onkeydown=e=>e.stopPropagation();
 $('done').onclick=()=>close(false);$('cancel').onclick=()=>close(true);
 $('out').onclick=()=>zoomTo(ui.zoom/1.25);$('in').onclick=()=>zoomTo(ui.zoom*1.25);$('fit').onclick=fit;
 stage.onwheel=e=>{e.preventDefault();const r=stage.getBoundingClientRect();zoomTo(ui.zoom*Math.exp(-e.deltaY*.0016),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)};
 for(const name of ['undo','redo'])$(name).onclick=()=>{
  stop();ui.grouped=false;const last=ui[name].pop();
  if(last){ui[name==='undo'?'redo':'undo'].push(config());store.setState({captions219:last})}refresh();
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
 $('red').onclick=$('blue').onclick=e=>{selection=e.target.dataset.k;refresh()};
 $('key').onclick=()=>put({});$('remove').onclick=()=>put({},true);
 let scrub=0;
 $('track').oninput=e=>{
  const i=+e.target.value;
  cancelAnimationFrame(scrub);scrub=requestAnimationFrame(()=>{if(dialog.open)seek(i)});
 };
 $('first').onclick=()=>seek(0);$('prev').onclick=()=>seek(now()-1);$('next').onclick=()=>seek(now()+1);
 $('play').onclick=play;
 for(const [k,fn] of Object.entries({pointerdown:down,pointermove:move,pointerup:release,pointercancel:release,lostpointercapture:release}))stage.addEventListener(k,fn);
 refresh();
 return ()=>{endHold();w.removeEventListener('blur',endHold);doc.removeEventListener('visibilitychange',endHold);
  stop();cancelAnimationFrame(scrub);drag=null;resize.disconnect();dialog.remove();panel.remove();ui=null};
}
const css=doc.createElement('style');
css.textContent=`
#editor219,#studio221{color:#f1f5ff;background:#10182a;font:600 13px/1.35 system-ui;font-variant-numeric:tabular-nums;color-scheme:dark}
#editor219,#editor219 label,#studio221 header,#studio221 .row,#studio221 [data-k=keys],#studio221 .tools,#studio221 .adjust{display:flex;align-items:center;gap:6px}
#editor219{padding:9px 12px;border-top:1px solid #ffffff12;justify-content:space-between}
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
#labels219[hidden],#labels219 [hidden]{display:none!important}
@media(max-width:390px){#studio221 footer{padding-inline:6px}#studio221 .adjust span{padding-inline:1px;font-size:11px}#studio221 button{min-width:30px;padding:6px}#studio221 .adjust input{font-size:14px}}
@media(orientation:landscape) and (max-height:580px){#studio221[open]{grid-template-rows:auto minmax(0,1fr);grid-template-columns:1fr min(46%,385px)}#studio221 header{grid-column:1/-1}#studio221 footer{max-height:100%;padding:5px}#studio221 .params{grid-template-columns:1fr}}
`;
doc.head.append(css);
w.__NUM217__={mount,bind,draw,empty,sample,mirror};
})(window);
