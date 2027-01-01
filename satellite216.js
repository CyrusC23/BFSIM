// BFSIM · satellite view. The basemap never becomes simulation input.
(function(w){
'use strict';
const palette={red:'#af1e1d',blue:'#147ebe',redCaptured:'#a82424',blueCaptured:'#193f91',frontline:'#ffe4bb'};
const homeAlpha=.61, captureAlpha=.60, capitalZoom=6.25;
const transparent='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=';
function register(lib){
 // Same XYZ scheme and max zoom as google-satellite in the supplied viewer.
 const request=strict=>async(req,abort)=>{
  const [,z,x,y]=/^bfsim-(?:satellite|film):\/\/(\d+)\/(\d+)\/(\d+)$/.exec(req.url)||[];
  if(!z)throw Error('Invalid satellite tile');
  const ctl=new AbortController(),cancel=()=>ctl.abort();
  abort?.signal.addEventListener('abort',cancel,{once:true});
  const timer=setTimeout(cancel,4800);
  try{
   if(abort?.signal.aborted||w.navigator.onLine===false)throw Error('Unavailable');
   // One retry for transient failures, sharing the same abort/deadline.
   const first=(Number(x)+Number(y))%4;
   for(let pass=0;pass<2;pass++){
    const url='https://mt'+((first+pass)%4)+'.google.com/vt/lyrs=s&x='+x+'&y='+y+'&z='+z;
    try{
     const res=await fetch(url,{signal:ctl.signal,credentials:'omit'});
     if(res.status>=400&&res.status<500)break;
     if(!res.ok||!res.headers.get('Content-Type')?.startsWith('image/'))continue;
     const data=await res.arrayBuffer();
     if(data.byteLength)return {data};
    }catch(err){if(ctl.signal.aborted||pass)throw err;}
   }
   throw Error('Tile unavailable');
  }catch(err){
   if(strict||abort?.signal.aborted)throw err;
   // Unavailable tiles reveal the bundled shaded land and sea underneath.
   return {data:Uint8Array.from(atob(transparent),v=>v.charCodeAt(0)).buffer,cacheControl:'max-age=30'};
  }finally{clearTimeout(timer);abort?.signal.removeEventListener('abort',cancel);}
 };
 lib.addProtocol('bfsim-satellite',request(false));
 lib.addProtocol('bfsim-film',request(true));
}
const raster={'raster-saturation':-.08,'raster-contrast':.03,'raster-opacity':.98,'raster-fade-duration':0,'raster-resampling':'linear'};
// Compose the complete home mask only when the base geometry changes.
// Remove both countries' simulated footprint from the external backdrop
// before dissolving the artificial crop line into the home polygon.
const memo217=new WeakMap();
function homes(map,back,red,blue,difference,union){
 if(!back?.red&&!back?.blue)return [red,blue];
 const prev=memo217.get(map);
 if(prev?.back===back&&prev.red===red&&prev.blue===blue)return prev.out;
 const fc=features=>({type:'FeatureCollection',features});
 const list=g=>g?.features||(!g?[]:g.type==='Feature'?[g]:[{type:'Feature',geometry:g,properties:{}}]);
 const cover=[...list(red),...list(blue)];
 function merge(side,home,other){
  const base=list(back[side]);
  if(!base.length)return home;
  try{
   const outer=base.length===1?base[0]:union(fc(base));
   const rest=cover.length?difference(fc([outer,...cover])):outer;
   if(!rest)return home;
   const all=[rest,...list(home)];
   const joined=all.length===1?rest:union(fc(all));
   return joined?fc([joined]):home;
  }catch(err){
   // For malformed imported rings never apply the tint twice.
   console.warn('卫星底色合并失败，使用原始轮廓',err);
   try{
    if(base.length===1&&list(other).length)return fc([difference(fc([...base,...list(other)]))].filter(Boolean));
   }catch{}
   return fc(base);
  }
 }
 const out=[merge('red',red,blue),merge('blue',blue,red)];
 memo217.set(map,{red,blue,back,out});return out;
}
function base(offline,countries){
 const s=w.__TNO_MAP__.tfrBase(offline,countries);
 const [background,land,coast]=s.layers;
 background.paint={'background-color':'#1e386a'};
 land.paint={'fill-color':'#446044','fill-opacity':.79,'fill-antialias':true};
 coast.paint={'line-color':'#18263b','line-width':.72,'line-opacity':.4};
 s.sources['sat-shade']={type:'raster',tiles:['tno-relief://{z}/{x}/{y}'],tileSize:512,maxzoom:5,attribution:'Natural Earth'};
 s.sources['sat-photo']={type:'raster',tiles:['bfsim-satellite://{z}/{x}/{y}'],tileSize:256,maxzoom:19,attribution:'© Google World Imagery'};
 s.layers=[background,
  {id:'sat-shade',type:'raster',source:'sat-shade',paint:{'raster-opacity':.25,'raster-fade-duration':0}},
  land,{id:'sat-photo',type:'raster',source:'sat-photo',paint:{...raster}},
  coast];
 return s;
}
const key219='bfsim-satellite-trail',pulses=new WeakMap();
let enabled=true;
try{enabled=w.localStorage.getItem(key219)!=='off'}catch{}
function toggle(on){
 enabled=!!on;
 try{w.localStorage.setItem(key219,on?'on':'off')}catch{}
 document.querySelectorAll('[data-sat219]').forEach(x=>x.checked=enabled);
 const s=w.__SIM_STORE__?.getState(),m=s?.mapInstance;
 if(s?.mapStyle==='satellite'&&m?.getLayer('newly-captured-fill')){
  m.setLayoutProperty('newly-captured-fill','visibility',enabled?'visible':'none');
  pulse(m);
 }
}
// Keep timing independent of the palette and of the satellite on/off switch.
const classic={offline:false,baidu:false};
for(const id of Object.keys(classic))try{classic[id]=w.localStorage.getItem('bfsim-short-'+id)==='on'}catch{}
function short(style){return style==='satellite'||classic[style]===true;}
function setShort(style,on){
 if(!Object.hasOwn(classic,style))return;
 classic[style]=!!on;
 try{w.localStorage.setItem('bfsim-short-'+style,on?'on':'off')}catch{}
 const s=w.__SIM_STORE__?.getState();
 if(s?.mapStyle!==style||!s.mapInstance)return;
 pulse(s.mapInstance,style);s.mapInstance.triggerRepaint();
}
function pulse(map,style='satellite'){
 clearTimeout(pulses.get(map));
 const sat=style==='satellite',layer=map.getLayer('newly-captured-fill'),src=map.getSource('newly-captured-territory');
 if(!layer||w.__VIDEO_VERSION__?.isBusy()||sat&&!map.getLayer('sat-photo'))return;
 const props=[['newly-captured-fill','fill-opacity',sat?(enabled?.44:0):.94]];
 if(!sat&&map.getLayer('newly-captured-outline'))props.push(['newly-captured-outline','line-opacity',.72]);
 function paint(fade){
  for(const [id,k,value] of props){
   map.setPaintProperty(id,k+'-transition',{duration:fade?135:0,delay:0});
   map.setPaintProperty(id,k,fade?0:value);
  }
 }
 paint(false);
 if(short(style)&&(!sat||enabled))pulses.set(map,setTimeout(()=>{
  if(!map.getLayer('newly-captured-fill')||map.getSource('newly-captured-territory')!==src||w.__VIDEO_VERSION__?.isBusy()||
     w.__SIM_STORE__?.getState()?.mapStyle!==style)return;
  paint(true);
 },115));
}
function apply(map,p){
 const set=(id,props)=>{if(map.getLayer(id))for(const [k,v] of Object.entries(props))map.setPaintProperty(id,k,v);};
 for(const k of ['red','blue']){
  if(map.getLayer(k+'-country-base-fill'))map.setLayoutProperty(k+'-country-base-fill','visibility','none');
  set(k+'-fill',{'fill-opacity':homeAlpha,'fill-antialias':true});
  set(k+'-captured-fill',{'fill-opacity':captureAlpha,'fill-antialias':true});
  for(const suffix of ['-line','-captured-line'])set(k+suffix,{'line-opacity':.42,'line-blur':0,'line-width':.65});
 }
 if(map.getLayer('newly-captured-fill')){
  map.setLayoutProperty('newly-captured-fill','visibility',enabled?'visible':'none');
  set('newly-captured-fill',{'fill-color':'#ffffff','fill-antialias':true});
 }
 for(const id of ['newly-captured-outline','frontline-glow','units-layer']){
  if(map.getLayer(id))map.setLayoutProperty(id,'visibility','none');
 }
 set('frontline-core',{'line-opacity':.52,'line-width':.72,'line-blur':.15});
 if(map.getLayer('frontline-core'))map.moveLayer('frontline-core');
 if(map.getSource('tno-country-labels')&&!map.getLayer('sat-names')){
  map.addLayer({id:'sat-names',source:'tno-country-labels',type:'symbol',layout:{
   'text-field':['get','name'],'text-font':['Open Sans Semibold','Arial Unicode MS Bold'],
   'text-size':['interpolate',['linear'],['zoom'],2,10,5,15,8,20],'text-letter-spacing':.1,'text-padding':16},
   paint:{'text-color':'#f1ece4','text-opacity':.35,'text-halo-color':'rgba(16,25,39,.68)','text-halo-width':1.25}});
 }
 if(map.getLayer('sat-names'))map.setLayoutProperty('sat-names','visibility',p.names?'visible':'none');
 for(const layer of map.getStyle().layers){
  const id=layer.id;
  if(layer.source!=='cities'&&layer.source!=='public-place-labels')continue;
  if(layer.type==='symbol'){
   if(layer.layout?.['text-field'])set(id,{'text-opacity':.57,'text-halo-color':'rgba(19,30,46,.6)','text-halo-width':1});
   if(layer.layout?.['icon-image'])set(id,{'icon-opacity':.68});
  }else if(layer.type==='circle')set(id,{'circle-opacity':.45,'circle-stroke-opacity':.35});
  const min=id.startsWith('sim-capital-')?capitalZoom:7.6;
  map.setLayerZoomRange(id,Math.max(min,layer.minzoom||0),layer.maxzoom||24);
 }
}
function hud(ctx,W,H,opt){
 const live=!!opt.live,portrait=H>W,unit=Math.min(W/720,H/560,live?1.08:Infinity);
 const pad=16*unit,stamp=String(opt.date||'').replace(/^(\d{4})[-/](\d+)[-/](\d+).*/,(_,y,m,d)=>y+'/'+Number(m)+'/'+Number(d));
 ctx.save();
 ctx.globalAlpha=1;ctx.fillStyle='white';ctx.textBaseline='top';ctx.textAlign='left';
 ctx.shadowColor='rgba(0,0,0,.94)';ctx.shadowBlur=2.4*unit;ctx.shadowOffsetX=2.2*unit;ctx.shadowOffsetY=3.6*unit;
 ctx.font='900 '+(54*unit)+'px Arial,sans-serif';ctx.lineWidth=1.1*unit;ctx.strokeStyle='#fff';
 ctx.strokeText(stamp,pad,pad,W*.56);ctx.fillText(stamp,pad,pad,W*.56);
 ctx.shadowBlur=ctx.shadowOffsetX=ctx.shadowOffsetY=0;
 const scale=unit*(live ? .88 : 1),box=298*scale,bh=188*scale;
 // Anchor the panel once by aspect ratio, away from the front.
 const low=portrait&&H/W<=1.51;
 const x=low?pad:W-box-pad-(live?39:0),y=low?H-bh-(live?88:23*unit):portrait?Math.min(H*.18,139*unit):Math.max(12*unit,live?72*unit:pad);
 ctx.save();
 ctx.restore();
 ctx.fillStyle='rgba(6,14,35,.61)';ctx.fillRect(x,y,box,bh);
 ctx.strokeStyle='rgba(218,231,254,.42)';ctx.lineWidth=Math.max(.65,scale);ctx.strokeRect(x,y,box,bh);
 ctx.fillStyle='white';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='500 '+(27*scale)+'px sans-serif';ctx.fillText('损失',x+box/2,y+26*scale);
 ctx.textAlign='left';
 for(const [i,side] of ['blue','red'].entries()){
  const row=y+scale*(78+65*i);
  ctx.save();w.__SAT_FLAGS216__?.(ctx,side,x+18*scale,row-20*scale,66*scale,40*scale);ctx.restore();
  ctx.fillStyle='#fff';ctx.font='bold '+(37*scale)+'px Arial,sans-serif';
  ctx.shadowColor='rgba(0,0,0,.95)';ctx.shadowOffsetY=2*scale;ctx.shadowBlur=3*scale;
  ctx.fillText(String(Math.round(opt[side+'Loss']||0)),x+101*scale,row+scale,181*scale);
  ctx.shadowBlur=ctx.shadowOffsetY=0;
 }
 if(!live){
  ctx.font='500 '+(11*unit)+'px Arial,sans-serif';ctx.fillStyle='rgba(255,255,255,.89)';
  ctx.textBaseline='bottom';ctx.textAlign='right';ctx.shadowColor='#000';ctx.shadowBlur=3*unit;
  ctx.fillText('© Google World Imagery  ·  Natural Earth',W-pad,H-9*unit);
 }
 ctx.restore();
}
function loss(s){
 return (s?.militaryLosses||0)+(s?.civilianLosses||0)+(s?.surrendered||0);
}
function mount(canvas){
 const store=w.__SIM_STORE__,sync=w.__SIM_RENDER_SYNC__;
 let handle=0,key='',map=null;
 function draw(){
  handle=0;
  const state=store.getState(),red=sync.shownTeam(state,'red'),blue=sync.shownTeam(state,'blue');
  if(state.mapInstance!==map){
   map=state.mapInstance;
  }
  if(!map||state.isRecordingVideo)return;
  const opts={live:true,date:sync.shownDate(),redLoss:loss(red),blueLoss:loss(blue)};
  const W=canvas.clientWidth,H=canvas.parentElement.clientHeight,dpr=Math.min(2.5,w.devicePixelRatio||1);
  if(!W||!H)return;
  const stamp=[W,H,dpr,opts.date,opts.redLoss,opts.blueLoss,red.iso3,blue.iso3].join('|');
  if(key===stamp)return;
  key=stamp;
  const h=H;
  if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.style.height=h+'px';canvas.width=Math.round(W*dpr);canvas.height=Math.round(h*dpr);
  }
  const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,h);
  hud(ctx,W,H,opts);
  canvas.setAttribute('aria-label',opts.date+' 蓝方损失 '+opts.blueLoss+' 红方损失 '+opts.redLoss);
 }
 const schedule=()=>{if(!handle)handle=requestAnimationFrame(draw);};
 const refresh=()=>{key='';schedule();};
 const watch=new ResizeObserver(refresh);watch.observe(canvas.parentElement);
 const a=store.subscribe(schedule),b=sync.subscribeDate(schedule);
 w.addEventListener('bfsim-flag-ready',refresh);draw();
 return ()=>{watch.disconnect();a();b();cancelAnimationFrame(handle);w.removeEventListener('bfsim-flag-ready',refresh);};
}
w.__SAT216__={short,setShort,trail:()=>enabled,toggle,pulse,register,raster,homes,base,apply,hud,mount,loss,palette,homeAlpha,captureAlpha,capitalZoom};
})(window);
