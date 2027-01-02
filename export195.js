// Video owns its output clock. No live tween, extra movie frames or DOM
// preview animation is allowed to feed the video encoder.
(function(w){
'use strict';
const V=w.__TNO_VIDEO__,stats={};
const canvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height});
function reset(map){
 for(const k in stats)delete stats[k];
 Object.assign(stats,{passes:0,rebuilds:0,composed:0,reused:0,preview:0,wait:0,paint:0,layerTime:0,output:0,
  liveStart:w.__MOTION192__.stats.live,tweenStart:w.__LIVE194__.stats.tweens,style:null});
 map.stop();w.__MOTION192__.cancel(map);w.__LIVE194__.detach(map);
}
function end(){
 stats.live=w.__MOTION192__.stats.live-stats.liveStart;
 stats.liveTweens=w.__LIVE194__.stats.tweens-stats.tweenStart;
}
function frame(map,ok,abort,timeout=12000){
 return new Promise((resolve,reject)=>{
  let done=false,timer,check;
  function close(e){
   if(done)return;done=true;
   clearTimeout(timer);clearInterval(check);map.off('render',painted);
   if(e)reject(e);else resolve();
  }
  function painted(){
   if(abort())return close(Error('USER_ABORTED'));
   if(ok()&&!map.isMoving()){stats.passes++;close();}
  }
  timer=setTimeout(()=>close(Error('导出图层没有加载完成，请检查网络后重试')),timeout);
  check=setInterval(()=>{if(abort())close(Error('USER_ABORTED'));else map.triggerRepaint();},160);
  map.on('render',painted);map.triggerRepaint();
 });
}
const pose=m=>{const p=m.getCenter(),c=m.getCanvas();return [m.getZoom(),p.lng,p.lat,m.getBearing(),m.getPitch(),c.width,c.height,c.clientWidth,c.clientHeight,JSON.stringify(m.getPadding?.())].join('/');};
function view(m,W,H){
 const c=m.getCanvas(),k=Math.max(W/c.width,H/c.height);
 return {x:(W-c.width*k)/2,y:(H-c.height*k)/2,w:c.width*k,h:c.height*k,sx:c.width*k/c.clientWidth,sy:c.height*k/c.clientHeight};
}
// Render Amap through the SAME transform, viewport, bearing and raster
// coverage algorithm as the game. Never paste individually stretched tiles.
async function amap(map,W,H,base,abort){
 const name='baidu';
 let src,layer;
 const tiles=w.__TNO_MAP__.classicGaodeStyle(base).sources.baidu.tiles;
 if(!map.getLayer(name))throw Error('高德图层尚未就绪');
 const original=map.getLayoutProperty(name,'visibility')??'visible';
 const v=view(map,W,H),ratio=Math.max(v.sx,v.sy);
 const size=Math.min(2,Math.max(0,Math.round(Math.log2(ratio))));
 let closed=false,bad=false,loaded=0;
 const decline=e=>{if(e.sourceId===src||e.error?.sourceId===src)bad=true;};
 const done=e=>{
  if(e.sourceId!==src||!e.tile)return;
  if(e.tile.state==='errored')bad=true;
  if(e.tile.state==='loaded')loaded++;
 };
 function remove(){
  map.off('error',decline);map.off('sourcedata',done);
  if(layer&&map.getLayer(layer))map.removeLayer(layer);
  if(src&&map.getSource(src))map.removeSource(src);
 }
 function restore(){
  if(closed)return;closed=true;
  remove();if(map.getLayer(name))map.setLayoutProperty(name,'visibility',original);
 }
 try{
  map.setLayoutProperty(name,'visibility','none');
  // One stable zoom level per export. A failed HD layer is discarded as
  // a unit before falling back to the native level. Avoid patchwork.
  for(const extra of new Set([size,0])){
   if(abort())throw Error('USER_ABORTED');
   src='film-raster195-'+extra;layer=src+'-layer';
   bad=false;loaded=0;
   map.on('error',decline);map.on('sourcedata',done);
   map.addSource(src,{type:'raster',tiles:tiles.slice(),tileSize:256>>extra,minzoom:0,maxzoom:18});
   map.addLayer({id:layer,type:'raster',source:src,paint:{'raster-fade-duration':0,'raster-opacity':1,'raster-resampling':'linear'}},name);
   try{
    await frame(map,()=>bad||map.isSourceLoaded(src)&&map.isStyleLoaded(),abort,extra?8500:12000);
    if(!bad&&loaded>0){
     stats.amap={level:extra,loaded};
     map.off('error',decline);map.off('sourcedata',done);
     return restore;
    }
   }catch(e){if(abort()||e.message==='USER_ABORTED')throw e;}
   remove();
  }
  throw Error('高德瓦片未完整加载，已停止导出。请检查网络或选用本地地图。');
 }catch(e){restore();throw e;}
}
// Keep an entire export on one complete tile level. The display protocol
// tolerates missing tiles. The movie protocol must report them as errors.
async function satellite(map,W,H,abort,progress){
 const name='sat-photo',base=map.getLayer(name);
 if(!base)throw Error('卫星底图尚未就绪');
 const visible=map.getLayoutProperty(name,'visibility')??'visible';
 const v=view(map,W,H),z=map.getZoom();
 // Keep the higher-frequency image through the WebGL snapshot, even on
 // low-DPI devices. Bound the extra buffer for tall or wide crops.
 const c=map.getCanvas(),priorDpr=map.getPixelRatio?.()||1;
 const filmDpr=Math.min(Math.max(v.sx,v.sy),3,4096/Math.max(c.clientWidth,c.clientHeight),
  Math.sqrt(4800000/(c.clientWidth*c.clientHeight)));
 const scaleUp=filmDpr>priorDpr+.01&&typeof map.setPixelRatio==='function';
 const native=Math.round(z+1);
 const target=Math.min(19,Math.max(native+1,Math.ceil(z+1+Math.log2(Math.max(v.sx,v.sy)))));
 let extra=Math.max(0,Math.min(3,target-native));
 // Avoid an oversized surface on wide desktops and opposite-aspect crops.
 while(extra>1&&map.getCanvas().clientWidth*map.getCanvas().clientHeight*4**extra>12500000)extra--;
 let layer,source,failed,loaded,closed=false;
 const off=()=>{map.off('error',error);map.off('sourcedata',tile);};
 function error(e){if(e.sourceId===source||e.error?.sourceId===source)failed=true;}
 function tile(e){
  if(e.sourceId!==source||!e.tile)return;
  if(e.tile.state==='errored')failed=true;
  if(e.tile.state==='loaded')loaded.add(e.tile.tileID?.key??e.tile);
 }
 function remove(){
  off();
  if(layer&&map.getLayer(layer))map.removeLayer(layer);
  if(source&&map.getSource(source))map.removeSource(source);
 }
 function restore(){
  if(closed)return;
  closed=true;remove();
  if(map.getLayer(name))map.setLayoutProperty(name,'visibility',visible);
  if(scaleUp&&map.getPixelRatio()!==priorDpr)map.setPixelRatio(priorDpr);
 }
 try{
  if(w.navigator.onLine===false)throw Error('卫星导出需要联网，请联网后重试或选择本地地图。');
  if(scaleUp)map.setPixelRatio(filmDpr);
  map.setLayoutProperty(name,'visibility','none');
  for(let level=extra;level>=0;level--){
   if(abort())throw Error('USER_ABORTED');
   const zoom=Math.min(19,native+level);
   progress?.((level===extra?'正在加载高清卫星影像':'正在重试完整卫星底图')+' · Z'+zoom);
   source='sat-film-'+level;layer=source+'-raster';failed=false;loaded=new Set();
   map.on('error',error);map.on('sourcedata',tile);
   map.addSource(source,{type:'raster',tiles:['bfsim-film://{z}/{x}/{y}'],tileSize:256>>level,maxzoom:19});
   map.addLayer({id:layer,type:'raster',source,paint:{...w.__SAT216__.raster}},name);
   try{
    await frame(map,()=>failed||map.isStyleLoaded()&&map.isSourceLoaded(source)&&map.areTilesLoaded(),abort,20000);
    if(!failed&&loaded.size){
     stats.satellite={zoom,level,tiles:loaded.size};off();return restore;
    }
   }catch(err){if(abort()||err.message==='USER_ABORTED')throw err;}
   remove();
  }
  throw Error('卫星影像未加载完整，请检查网络后重试或选择本地地图。');
 }catch(err){restore();throw err;}
}
function scaleAt(value,z,def){
 if(typeof value==='number')return value;
 if(value?.[0]!=='interpolate')return def;
 if(z<=value[3])return value[4];
 for(let i=5;i<value.length;i+=2)if(z<value[i])return value[i-1]+(z-value[i-2])/(value[i]-value[i-2])*(value[i+1]-value[i-1]);
 return value.at(-1);
}
function signature(f){return JSON.stringify([f.redCapitalCell,f.blueCapitalCell,f.redCapitalName,f.blueCapitalName,f.cityFlags]);}
function equal(a,b){
 if(a===b)return true;
 if(!a||!b)return false;
 for(const k in a)if(a[k]!==b[k])return false;
 for(const k in b)if(a[k]!==b[k])return false;
 return true;
}
const visible=(m,k)=>m.getLayer(k)&&m.getLayoutProperty(k,'visibility')!=='none';
// Keep moving capitals out of the static label atlas. Filter their public
// duplicates once and place both the former and current marker on one clock.
function titles196(map,state,frames,style){
 if(!map.getLayer('sim-capital-marker')||visible(map,'cities-layer')||visible(map,'city-labels'))return null;
 const dots=visible(map,'sim-capital-marker'),names=visible(map,'sim-capital-name');
 const shared=style==='tno'||style==='tfr',glow=visible(map,'sim-capital-glow');
 const entries=new Map(),filters=[],known=new Set();
 const add=(id,label)=>{
  const c=state.cells[id];
  if(!c||entries.has(id))return;
  const name=label||c.cityName;
  if(!name||!w.__REAL_PLACES__?.isReal({...c,cityName:name}))return;
  const [lat,lon]=w.__SIM_H3_CENTER__(id);
  const lng=c.cityLng??lon,point=map.project([lng+360*Math.round((map.getCenter().lng-lng)/360),c.cityLat??lat]);
  entries.set(id,{point,name,capital:!!c.isCapital});
 };
 if(names||dots){
  let last;
  for(const f of frames){
   if(f.originalHistoryIdx===last&&last!=null)continue;
   last=f.originalHistoryIdx;
   add(f.redCapitalCell,f.redCapitalName);add(f.blueCapitalCell,f.blueCapitalName);
   if(!f.cityFlags||known.has(f.cityFlags))continue;
   known.add(f.cityFlags);
   for(const k in f.cityFlags)if(f.cityFlags[k][0])add(k,f.cityFlags[k][3]);
  }
  for(const k of w.__GRID178__.keys(state.cells))if(state.cells[k].isCapital)add(k);
 }
 if(!entries.size&&(dots||names))return null;
 const banned=[...new Set([...entries.values()].map(x=>x.name))];
 function filter(){
  if(!banned.length)return;
  for(const tier of ['major','medium','local'])for(const kind of ['dot','name','glow']){
   const key='public-place-'+kind+'-'+tier;
   if(!visible(map,key))continue;
   const old=map.getFilter(key);filters.push([key,old]);
   const except=['!', ['in',['get','name_zh'],['literal',banned]]];
   map.setFilter(key,old?['all',old,except]:except);
  }
 }
 function restore(){for(const [key,f] of filters)if(map.getLayer(key))map.setFilter(key,f??null);}
 function paint(ctx,v,frame){
  if(!entries.size||style==='satellite'&&map.getZoom()<w.__SAT216__.capitalZoom)return;
  ctx.save();ctx.setTransform(v.sx,0,0,v.sy,v.x,v.y);
  if(style==='satellite')ctx.globalAlpha=.58;
  ctx.textAlign='center';ctx.textBaseline='top';ctx.lineJoin='round';
  const current=new Set();
  for(const side of ['red','blue']){
   const key=side+'CapitalCell';
   let id=frame[key];
   if(!(key in frame)){
    id=Object.keys(frame.cityFlags||{}).find(k=>frame.cityFlags[k][0]&&(state.cells[k]?.initialOriginalOwner||state.cells[k]?.originalOwner)===side);
    if(!id&&!frame.cityFlags)id=state[side]?.capitalCell;
   }
   if(id)current.add(id);
  }
  for(const [id,x] of entries){
   const {x:u,y:z}=x.point,flag=frame.cityFlags?.[id];
   const major=current.has(id);
   if(!major)continue;
   if(dots){
    ctx.beginPath();ctx.fillStyle='#facc15';
    if(major&&!shared){
     for(let i=0;i<10;i++){
      const theta=(i/5-.5)*Math.PI,r=(i%2?7.5:18)*.325;
      ctx.lineTo(u+Math.cos(theta)*r,z+Math.sin(theta)*r);
     }
     ctx.closePath();ctx.fill();
    }else{
     if(major&&glow){ctx.shadowColor='#aa79ff';ctx.shadowBlur=6*v.sx;}
     ctx.arc(u,z,major?3:1.75,0,Math.PI*2);ctx.fillStyle=shared?'#eee5ff':'#f6e575';
     ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle='#151c25';ctx.lineWidth=major?1.1:.65;ctx.stroke();
    }
   }
   if(names){
    const label=(id===frame.redCapitalCell?frame.redCapitalName:frame.blueCapitalName)||flag?.[3]||x.name;
    ctx.font=major?'bold 12px sans-serif':'bold 10.5px sans-serif';
    ctx.fillStyle=shared?'#eee5ff':'#fff';ctx.strokeStyle='#111827';ctx.lineWidth=major?2.4:1.9;
    ctx.strokeText(label,u,z+(major?8:5));ctx.fillText(label,u,z+(major?8:5));
   }
  }
  ctx.restore();
 }
 return {paint,filter,restore};
}
async function layers(map,W,H,style,abort,titles){
 const started=performance.now(),layers=map.getLayersOrder?.()||map.getStyle().layers.map(l=>l.id);
 const original=new Map(),bottom=[],top=[];
 const shared=style==='tno'||style==='tfr';
 const cut=layers.indexOf(shared?'red-fill':'red-captured-fill');
 if(cut<0)throw Error('领土图层未就绪');
 const dynamic=new Set(['red-captured-territory','blue-captured-territory','newly-captured-territory','frontline','units']);
 if(shared)for(const k of ['red-territory','blue-territory','tno-control-outline'])dynamic.add(k);
 for(let i=0;i<layers.length;i++){
  const id=layers[i],layer=map.getLayer(id);
  if(!layer||!visible(map,id))continue;
  original.set(id,map.getLayoutProperty(id,'visibility')??'visible');
  if(dynamic.has(layer.source)||titles&&(id.startsWith('sim-capital-')||id==='tno-city-glow'))continue;
  (i<cut?bottom:top).push(id);
 }
 const v=view(map,W,H),bg=canvas(W,H),fg=canvas(W,H);
 function set(id,value){if(map.getLayer(id)&&(map.getLayoutProperty(id,'visibility')??'visible')!==value)map.setLayoutProperty(id,'visibility',value);}
 async function snapshot(dst,show){
  const enabled=new Set(show);
  for(const id of original.keys())set(id,enabled.has(id)?'visible':'none');
  await frame(map,()=>map.loaded()&&map.isStyleLoaded(),abort);
  const ctx=dst.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingQuality='high';
  ctx.drawImage(map.getCanvas(),v.x,v.y,v.w,v.h);
 }
 try{
  titles?.filter();await snapshot(fg,top);
  await snapshot(bg,bottom);
  stats.layerTime+=performance.now()-started;
  return {bg,fg,v};
 }finally{titles?.restore();for(const [id,val] of original)set(id,val);}
}
// The two inputs are unhighlighted, opaque map surfaces. Keep one clock per
// changed sample, never a stack of partially erased copies of the old map.
const timelines196=new WeakMap();
function timetable196(frames){
 const cached=timelines196.get(frames);if(cached)return cached;
 const table=new Map();
 function at(id,who,i){
  let a=table.get(id);if(!a)table.set(id,a=[]);
  a.push({who,i});
 }
 let prev=frames[0],stage=null,last=0,lastSlot=prev?.slot??0;
 for(let i=1;i<frames.length;i++){
  const f=frames[i];if(prev===f)continue;prev=f;
  if(f.slot!=null){if(f.slot<=lastSlot)continue;lastSlot=f.slot;}
  if(f.sweepStep){
   const step=f.sweepStep,s=step.stage;
   if(s!==stage){stage=s;last=0;}
   for(;last<step.end;last++){const id=s.order[last];at(id,s.f.cellOwners[id],i);}
  }else if(f.moves)for(const e of f.moves)if(!e.joined213)at(e.cellId,e.side,i);
 }
 timelines196.set(frames,table);return table;
}
function motion196(map,W,H,v,fps,style,frames,baked208=false,raw213=false){
 const timetable=timetable196(frames);
 const recent=new Map();
 const eventFrames=[...new Set([...timetable.values()].flatMap(a=>a.map(e=>e.i)))].sort((a,b)=>a-b);
 let eventCursor=0;
 const size=48,cols=Math.ceil(W/size),pool=new Map(),projection=new Map();
 const wrap=map.getRenderWorldCopies?.(),lng=map.getCenter().lng;
 const project=([lat,x])=>{
  const p=map.project([x+(wrap?360*Math.round((lng-x)/360):0),lat]);
  return [v.x+p.x*v.sx,v.y+p.y*v.sy];
 };
 function center(id){
  let c=projection.get(id);
  if(!c){c=project(w.__SIM_H3_CENTER__(id));projection.set(id,c);}
  return c;
 }
 // Use the original map palette. Keep reveal time independent of trail
 // intensity so the front moves continuously under a solid white highlight.
 const sat=style==='satellite',short=w.__SAT216__.short(style),lit=!sat||w.__SAT216__.trail();
 const baseTint=sat?.44:style==='tno'?.64:style==='tfr'?.72:.94;
 const dark208=style==='tno'||style==='tfr';
 // TNO control strokes use the current slot's exact B contour, including when
 // the native renderer bakes those strokes into the map. Reveal on that slot.
 const syncRim=style==='tno';
 let full208=75;
 if(dark208){
  const red=map.getPaintProperty?.('red-fill','fill-color'),blue=map.getPaintProperty?.('blue-fill','fill-color');
  const alpha=scaleAt(map.getPaintProperty?.('red-fill','fill-opacity'),map.getZoom(),style==='tno'?.60:.82);
  if([red,blue].every(c=>/^#[a-f0-9]{6}$/i.test(c))){
   const diff=[1,3,5].map(i=>Math.abs(parseInt(red.slice(i,i+2),16)-parseInt(blue.slice(i,i+2),16)));
   full208=Math.max(16,Math.max(...diff)*alpha*.90);
  }
 }
 const tint208=contrast=>smooth(clamp((contrast-5)/(full208-5)));
 const hold=Math.max(1,Math.round(fps*(short?.145:V.TRAIL_SECONDS)));
 const release=Math.max(2,fps*(short?.09:.115));
 const smooth=t=>t*t*(3-2*t);
 const clamp=x=>x<=0?0:x>=1?1:x;
 function update(input,output,ids,previous,after,now,end,frame){
  if(!ids.length)return;
  const fields=new Map(),before=id=>previous.get(id)??after[id];
  const phase=frame.settlementSweep;
  while(eventCursor<eventFrames.length&&eventFrames[eventCursor]<=now)eventCursor++;
  const nextGap=(eventFrames[eventCursor]??end)-now;
  const localGap=Math.max(1,frame.gap192||1);
  // Bridge sparse events with longer reveals, independent of the white hold.
  const span=Math.min(Math.max(1,end-now+.5),phase?fps*.143:Math.max(.18*fps,Math.min(.38*fps,Math.max(localGap,nextGap)*1.08)));
  const changeTime=(id,team,moved)=>{
   if(previous.has(id)&&after[id]===team)return 0;
   let nearest=after[id]===team&&moved?-span*.75:span*.75;
   const old=recent.get(id);
   if(old?.team===team&&after[id]===team&&now-old.i<span*1.6)nearest=old.i-now;
   if(!moved||after[id]!==team){
    const a=timetable.get(id);
    if(a&&(!old||moved))for(const e of a){
     if(e.i<=now||e.who!==team)continue;
     if(e.i-now<span*1.6)nearest=e.i-now;
     break;
    }
   }
   return Math.max(-span*.75,Math.min(span*.75,nearest));
  };
  for(const id of ids){
   const team=after[id],moved=before(id)!==team;
   const c=center(id),x=c[0],y=c[1];if(!isFinite(x+y))continue;
   if(!c[2]){
    let r=0;
    for(const point of w.__SIM_H3_BOUNDARY__(id)){
     const [u,z]=project(point);r=Math.max(r,Math.hypot(u-x,z-y));
    }
    c[2]=Math.max(1,r);
   }
   const r=c[2],extent=syncRim?1.96*r+4:1.56*r+3;
   if(x+extent<0||x-extent>=W||y+extent<0||y-extent>=H||r>Math.max(W,H)*4)continue;
   const sample=[x,y,0];
   const d2=1/(r*r*4.53);
   let early=0,late=0;
   if(!syncRim)for(const n of w.__SIM_H3_NEIGHBORS__(id)){
    if(n===id||!after[n])continue;
    const [u,z]=center(n),time=changeTime(n,team,moved);
    sample.push(u,z,time);
    if(time<0)early++;else if(time>0)late++;
   }
   const item={x,y,r2:extent*extent,sample,d2,red:team==="red",glow:lit&&moved?(phase?(sat?.24:.40):baseTint):0,
    seed:moved&&!early&&late===sample.length/3-1};
   const x0=Math.max(0,Math.floor((x-extent)/size)),x1=Math.min(cols-1,Math.floor((x+extent)/size));
   const y0=Math.max(0,Math.floor((y-extent)/size)),y1=Math.min(Math.ceil(H/size)-1,Math.floor((y+extent)/size));
   for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
    const key=j*cols+i;
    let list=fields.get(key);if(!list)fields.set(key,list=[]);list.push(item);
   }
  }
  for(const id of ids)recent.set(id,{i:now,team:after[id]});
  // Derive a continuous direction from the nearest changed centres. The
  // previous and next B contours alone decide which pixels can be revealed.
  for(const [key,list] of fields){
   const x=key%cols*size,y=Math.floor(key/cols)*size,width=Math.min(W-x,size),height=Math.min(H-y,size);
   const old=input.getImageData(x,y,width,height),next=output.getImageData(x,y,width,height);
   const a=old.data,b=next.data,count=width*height;
   let tile=pool.get(key);
   if(tile){
    const out=tile.im.data;
    for(let p=0;p<count;p++)if(!tile.until[p]){
     const q=p*4;out[q]=b[q];out[q+1]=b[q+1];out[q+2]=b[q+2];
    }
    tile.target=b;
   }
   for(let p=0;p<count;p++){
    const q=p*4;
    if(a[q]===b[q]&&a[q+1]===b[q+1]&&a[q+2]===b[q+2])continue;
    const px=x+(p%width)+.5,py=y+Math.floor(p/width)+.5;
    let best=Infinity,field=null,dir=0;
    for(const f of list){
     const u=px-f.x,z=py-f.y,d=u*u+z*z;
     if(d>=best||d>f.r2)continue;
     best=d;field=f;
    }
    // The new contour can alter antialiasing outside this event's footprint.
    // tile.target already includes it. Only a local change can replace an
    // in-flight reveal, never a neighboring raster correction.
    if(!field)continue;
    if(baked208&&style==='tno'&&b[q+1]>b[q]+24&&b[q+1]>95&&b[q+2]>100){
     if(tile)tile.until[p]=0;
     if(tile){tile.im.data[q]=b[q];tile.im.data[q+1]=b[q+1];tile.im.data[q+2]=b[q+2];}
     continue;
    }
    if(!syncRim&&tile?.until[p]&&Math.abs(a[q]-b[q])<=8&&Math.abs(a[q+1]-b[q+1])<=8&&Math.abs(a[q+2]-b[q+2])<=8)continue;
    if(!tile){
     const im=new ImageData(new Uint8ClampedArray(b),width,height);
     tile={x,y,im,target:b,from:new Uint8ClampedArray(4*count),code:new Uint8Array(count),start:new Float32Array(count),
      until:new Float32Array(count),rise:new Float32Array(count),tint:new Float32Array(count)};
     pool.set(key,tile);
    }
    // A recapture continues from the actually displayed colour. It replaces
    // the previous transition atomically even when the earlier trail is lit.
    // Do not restart a moving edge for a subpixel correction to its final shade.
    const targetCode=(field.glow?1:0)+2*(field.red?1:0)+(phase?4:0);
    // A B contour can reach a pixel in several subpixel steps. Measure
    // their combined coverage from the first colour. Reusing only the
    // first fractional tint leaves dotted lines across a continuous gain.
    if(tile.until[p]&&tile.code[p]===targetCode){
     const origin=tile.from;
     const coverage=Math.max(Math.abs(origin[q]-b[q]),Math.abs(origin[q+1]-b[q+1]),Math.abs(origin[q+2]-b[q+2]));
     const shade=field.glow*tint208(coverage);
     if(tile.tint[p]>.015||shade<=.015){
      tile.tint[p]=Math.max(tile.tint[p],shade);
      continue;
     }
    }
    tile.code[p]=targetCode;
    const from=tile.until[p]?tile.im.data:a;
    tile.from[q]=from[q];tile.from[q+1]=from[q+1];tile.from[q+2]=from[q+2];
    if(syncRim){
     const contrast=Math.max(Math.abs(a[q]-b[q]),Math.abs(a[q+1]-b[q+1]),Math.abs(a[q+2]-b[q+2]));
     const tint=field.glow*tint208(contrast);
     // No second wipe behind the cyan line. Keep the timed hold and fade.
     tile.start[p]=now-1;tile.rise[p]=1;tile.tint[p]=tint;
     tile.until[p]=now+(tint?hold+(phase?0:release):0);
     if(!tile.until[p]){tile.im.data[q]=b[q];tile.im.data[q+1]=b[q+1];tile.im.data[q+2]=b[q+2];}
     continue;
    }
    // A compact radial kernel over neighbour arrival times removes the
    // discontinuity of a per-hex wipe. No point outside the true change is lit.
    let sum=0,weight=0;
    const z=field.sample;
    for(let j=0;j<z.length;j+=3){
     const dx=px-z[j],dy=py-z[j+1],m=1-(dx*dx+dy*dy)*field.d2;
     if(m>0){const k=m*m;sum+=k*z[j+2];weight+=k;}
    }
    dir=weight?sum/weight:0;
    if(field.seed)dir=(Math.sqrt(best*field.d2)*1.7-.48)*span;
    if(best<=.51)dir=Math.min(dir,-.5*span);
    const contrast=Math.max(Math.abs(a[q]-b[q]),Math.abs(a[q+1]-b[q+1]),Math.abs(a[q+2]-b[q+2]));
    const tint=field.glow*tint208(contrast);
    const rise=raw213?1:phase?Math.min(span,Math.max(fps*.045,Math.min(fps*.095,span*.48))):Math.min(span,Math.max(fps*.07,span*.72));
    const start=raw213?now-1:now-.85+Math.min(span-rise,Math.max(0,(span-rise)*.5+dir));
    tile.start[p]=start;tile.rise[p]=1/rise;tile.tint[p]=tint;
    tile.until[p]=start+rise+(tint?hold+(phase?0:release):0);
   }
  }
  stats.motionTiles=Math.max(stats.motionTiles||0,pool.size);
 }
 function paint(ctx,index){
  for(const [key,t] of pool){
   const out=t.im.data,b=t.target,a=t.from;
   let active=false;
   for(let p=0;p<t.until.length;p++){
    const until=t.until[p];if(!until)continue;
    const q=p*4;
    if(index>=until){t.until[p]=0;out[q]=b[q];out[q+1]=b[q+1];out[q+2]=b[q+2];continue;}
    active=true;
    const mix=smooth(clamp((index-t.start[p])*t.rise[p]));
    // Settlement keeps its softer graded highlight. The ordinary white
    // core stays opaque until the last short release, timed per pixel.
    const remaining=until-index;
    const tail=(t.code[p]&4)?Math.pow(clamp(remaining/hold),1.25):
     remaining>=release?1:smooth(remaining/release);
    const white=t.tint[p]*Math.min(1,Math.max(1.75*mix,clamp((index-t.start[p])*.56)))*tail,u=(1-mix)*(1-white),v=mix*(1-white),light=white*254;
    out[q]=a[q]*u+b[q]*v+light;out[q+1]=a[q+1]*u+b[q+1]*v+light;out[q+2]=a[q+2]*u+b[q+2]*v+light;
   }
   if(!active){pool.delete(key);continue;}
   ctx.putImageData(t.im,t.x,t.y);
  }
 }
 return {update,paint,clear(){pool.clear();projection.clear();},get active(){return pool.size>0;}};
}
// An occupied interior edge occurs twice in opposite directions. Toggle the
// edges of the changed cells only. Walk the remaining rings for B subdivision.
// Every H3 junction has degree 0 or 2. Keep the original polygonizer as a
// fallback for a clipped pole, antimeridian or any non-manifold input.
function contours196(full){
 const id=p=>Math.round(p[0]*1e7)+','+Math.round(p[1]*1e7);
 const links=new Map(),ids=new Set();
 let cache=null,unsafe=false;
 function flip(cell){
  if(ids.has(cell))ids.delete(cell);else ids.add(cell);
  cache=null;if(unsafe)return;
  const ps=w.__SIM_H3_BOUNDARY__(cell);
  if(!ps?.length){unsafe=true;return;}
  let a=[ps.at(-1)[1],ps.at(-1)[0]],u=id(a);
  for(const point of ps){
   const b=[point[1],point[0]],v=id(b);
   if(Math.abs(b[0]-a[0])>180||Math.abs(b[1])>85){unsafe=true;links.clear();return;}
   if(u!==v){
    let A=links.get(u),B=links.get(v);
    if(!A)links.set(u,A={p:a,n:[]});
    if(!B)links.set(v,B={p:b,n:[]});
    const j=A.n.indexOf(B);
    if(j<0){A.n.push(B);B.n.push(A);}
    else{
     A.n.splice(j,1);B.n.splice(B.n.indexOf(A),1);
     if(!A.n.length)links.delete(u);
     if(!B.n.length)links.delete(v);
    }
   }
   a=b;u=v;
  }
 }
 let epoch=0;
 function get(){
  if(cache)return cache;
  if(!ids.size)return cache={type:'FeatureCollection',features:[]};
  const rings=[];epoch++;
  if(!unsafe)for(const start of links.values()){
   if(start.seen===epoch)continue;
   const ring=[];let p=start,prev;
   do{
    if(p.n.length!==2||p.seen===epoch){unsafe=true;break;}
    ring.push(p.p);p.seen=epoch;
    const next=p.n[0]===prev?p.n[1]:p.n[0];prev=p;p=next;
   }while(p!==start);
   if(unsafe||ring.length<3){unsafe=true;break;}
   ring.push(start.p);rings.push([ring]);
  }
  if(unsafe||!rings.length){stats.contourFallback=(stats.contourFallback||0)+1;return cache=full([...ids]);}
  // Internal screen path only. Even-odd winding preserves enclaves and holes.
  return cache={type:'FeatureCollection',features:[{type:'Feature',properties:{},geometry:{type:'MultiPolygon',coordinates:rings}}]};
 }
 return {flip,get};
}
async function scene(map,W,H,r,f,active,build,unite,abort,animate,fps,lastIndex,sequence){
 const s=w.__SIM_STORE__.getState(),saved=pose(map),z=map.getZoom();
 const shared=r==='tno'||r==='tfr';
 if(r==='satellite'&&V.homeFrame(f))return null;
 if(s.joins212?.some(j=>sequence.some(fr=>fr.tick<j.at)&&sequence.some(fr=>fr.tick>=j.at)))return null;
 if(shared&&!map.__tnoScene?.remainders)return null;
 if(!['offline','baidu','tno','tfr','satellite'].includes(r)||active||map.getPitch()!==0||map.getTerrain?.()||map.isMoving()||!w.Path2D)return null;
 const titles=titles196(map,s,sequence,r);
 const {bg,fg,v}=await layers(map,W,H,r,abort,titles);
 if(pose(map)!==saved){bg.width=fg.width=0;throw Error('导出期间画面尺寸改变，请重新开始');}
 stats.rebuilds++;stats.style=r;
 const ids=w.__GRID178__.keys(s.cells),cells=Object.create(null);
 const home={red:[],blue:[]},blank={type:'FeatureCollection',features:[]};
 const buckets={};
 for(const name of ['red','blue','redLaw','blueLaw'])buckets[name]=contours196(build);
 function role(owner,legal,base){
  if(owner!=='red'&&owner!=='blue')return '';
  return shared||owner!==legal?owner:base===legal?'':owner+'Law';
 }
 for(const id of ids){
  const c=cells[id]=s.cells[id],b=c.originalOwner||c.initialOriginalOwner;
  if(!home[b])continue;
  home[b].push(id);
  const key=role(c.owner,b,b);
  if(key)buckets[key].flip(id);
 }
 w.__GRID178__.bind194(cells,ids);
 const anchor={redHome:home.red,blueHome:home.blue,redData:build(home.red),blueData:build(home.blue),
  redCaptured:[],blueCaptured:[],flashData:blank};
 let last=f,prevKey=signature(f),dirty=true,previous=new Map(),changed=[],boardReady=false;
 const flow=motion196(map,W,H,v,fps,r,sequence,false,!animate);
 const surface=()=>canvas(W,H).getContext('2d',{alpha:false,willReadFrequently:true});
 let front=surface(),spare=surface();
 const sat=r==='satellite'?w.__SAT216__:null;
 const lawColors=['red','blue'].map(k=>map.getPaintProperty(k+'-fill','fill-color'));
 function geometry(){
  const a=buckets.red.get(),b=buckets.blue.get();
  return w.__EDGE191__.render({...anchor,
   redCapturedData:shared?blank:a,blueCapturedData:shared?blank:b,
   redLawData:buckets.redLaw.get(),blueLawData:buckets.blueLaw.get(),
   tnoRedData:shared?a:null,tnoBlueData:shared?b:null},cells);
 }
 const paths=new WeakMap(),center=map.getCenter().lng;
 const ink=['red','blue'].map(k=>({
  fill:map.getPaintProperty(k+'-captured-fill','fill-color'),
  outline:visible(map,k+'-captured-line')?scaleAt(map.getPaintProperty(k+'-captured-line','line-width'),z,.8):0
 }));

 const controls=shared?['outer','inner','border'].map(k=>'tno-control-'+k).filter(k=>visible(map,k)).map(k=>({
  stroke:map.getPaintProperty(k,'line-color'),
  width:scaleAt(map.getPaintProperty(k,'line-width'),z,1),
  alpha:scaleAt(map.getPaintProperty(k,'line-opacity'),z,1),
  blur:scaleAt(map.getPaintProperty(k,'line-blur'),z,0)
 })):[];
 const baseInk=shared?['red','blue'].map(k=>({
  fill:map.getPaintProperty(k+'-fill','fill-color'),
  alpha:scaleAt(map.getPaintProperty(k+'-fill','fill-opacity'),z,.6)
 })):null;
 const split208=shared&&flow&&controls.length;
 const overlay208=split208?canvas(W,H).getContext('2d'):null;
 let hull=null,seams=null,rim=null,inked208=null;
 function stroke208(ctx,path){
  ctx.save();ctx.setTransform(v.sx,0,0,v.sy,v.x,v.y);
  ctx.lineJoin='round';ctx.lineCap='round';
  for(const pen of controls){
   ctx.strokeStyle=pen.stroke;
   if(pen.blur>0){ctx.lineWidth=pen.width+1.35*pen.blur;ctx.globalAlpha=pen.alpha*.23;ctx.stroke(path);}
   ctx.lineWidth=pen.width;ctx.globalAlpha=pen.alpha*(pen.blur>0?.81:1);ctx.stroke(path);
  }
  ctx.restore();
 }
 function edgePath(g){
  if(!hull){
   const memo=map.__tnoScene;
   const a=memo?.redMerged?.data||g.tnoRedData,b=memo?.blueMerged?.data||g.tnoBlueData;
   try{hull=shape(unite(a,b));}catch{}
   if(!hull){hull=new Path2D();for(const d of [g.redData,g.blueData]){const p=shape(d);if(p)hull.addPath(p);}}
  }
  const lines=w.__EDGE191__.seams195();
  if(lines===seams&&rim)return rim;
  seams=lines;rim=new Path2D(hull);
  const arms=new Path2D();
  for(const line of lines){
   let first=true,lon=center;
   for(const q of line.path){
    lon=q[0]+360*Math.round((lon-q[0])/360);
    const v=map.project([lon,q[1]]);
    if(first){arms.moveTo(v.x,v.y);first=false;}else arms.lineTo(v.x,v.y);
   }
  }
  if(wrap)repeat(arms);
  rim.addPath(arms);
  return rim;
 }
 const world=512*2**z,wrap=map.getRenderWorldCopies?.()&&(z<4||world<=Math.hypot(v.w/v.sx,v.h/v.sy)*1.5||Math.abs(center)>145);
 const theta=map.getBearing()*Math.PI/180;
 function repeat(p){
   const copy=new Path2D(p),n=Math.ceil(Math.hypot(v.w/v.sx,v.h/v.sy)/world);
   for(let t=1;t<=n;t++)for(const k of [-1,1])p.addPath(copy,new DOMMatrix().translate(t*k*world*Math.cos(theta),-t*k*world*Math.sin(theta)));
  }
 function shape(d){
  if(!d?.features?.length)return null;
  if(paths.has(d))return paths.get(d);
  const p=new Path2D();
  for(const feat of d.features){
   const g=feat.geometry;if(!g)continue;
   for(const poly of g.type==='MultiPolygon'?g.coordinates:[g.coordinates])for(const ring of poly){
    let first=true,lon=center;
    for(const q of ring){
     lon=q[0]+360*Math.round((lon-q[0])/360);
     const a=map.project([lon,q[1]]);
     if(first){p.moveTo(a.x,a.y);first=false;}else p.lineTo(a.x,a.y);
    }
    p.closePath();
   }
  }
  if(wrap)repeat(p);
  paths.set(d,p);return p;
 }
 function fill(ctx,d,color,width,alpha=1,edge=alpha){
  const p=shape(d);if(!p)return;
  ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.fill(p,'evenodd');
  if(width){ctx.lineWidth=width;ctx.globalAlpha=edge;ctx.strokeStyle=color;ctx.stroke(p);}
 }
 function apply(frame,key){
  if(saved!==pose(map))throw Error('地图视角已改变，请固定画面后重新导出');
  if(sat&&V.homeFrame(frame))return -1;
  const step=last.originalHistoryIdx!==frame.originalHistoryIdx;
  let labelChange=false;
  if(step){
   const nextKey=signature(frame);
   if(prevKey!==nextKey){
    if(!titles)return -1;
    labelChange=true;prevKey=nextKey;stats.labelUpdates=(stats.labelUpdates||0)+1;
   }
  }
  if(step&&frame.sweepStep?.last&&(w.__SIM_VISUAL_COUNTRY_BASE__?.red||w.__SIM_VISUAL_COUNTRY_BASE__?.blue))return -1;
  const legal=frame.cellOriginalOwners;
  const lawChanged=step&&!frame.settlementSweep&&!equal(last.cellOriginalOwners,legal);
  const diff=frame===last?[]:lawChanged?ids:frame.videoDelta??(last.cellOwners===frame.cellOwners&&last.cellOriginalOwners===legal?[]:ids);
  changed=[];previous.clear();
  for(const id of diff){
   const c=cells[id],next=frame.cellOwners[id];if(!c||!next)continue;
   const b=s.cells[id].originalOwner||s.cells[id].initialOriginalOwner;
   const base=c.originalOwner||c.initialOriginalOwner;
   const law=legal?.[id]??c.initialOriginalOwner??b;
   if(next===c.owner&&base===law)continue;
   const a=role(c.owner,base,b),to=role(next,law,b);
   if(a!==to){
    if(a)buckets[a].flip(id);
    if(to)buckets[to].flip(id);
    previous.set(id,c.owner);changed.push(id);dirty=true;
   }
   if(c===s.cells[id])cells[id]={...c,owner:next,originalOwner:law};
   else{c.owner=next;c.originalOwner=law;}
  }
  last=frame;
  if(!dirty&&!flow?.active&&!labelChange)return 0;
  return 1;
 }
 function drawBoard(ctx){
  const g=geometry();
  if(w.__EDGE191__.stats.error)throw Error('战线边界绘制失败');
  ctx.save();
  ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
  ctx.drawImage(bg,0,0);
  ctx.setTransform(v.sx,0,0,v.sy,v.x,v.y);ctx.lineJoin='round';ctx.lineCap='round';
  if(!shared){
   fill(ctx,g.redLawData,lawColors[0],.55,sat?.homeAlpha??1);
   fill(ctx,g.blueLawData,lawColors[1],.55,sat?.homeAlpha??1);
   fill(ctx,g.redCapturedData,ink[0].fill,ink[0].outline,sat?.captureAlpha??1,sat ? .42 : 1);
   fill(ctx,g.blueCapturedData,ink[1].fill,ink[1].outline,sat?.captureAlpha??1,sat ? .42 : 1);
  }else{
   const a=g.tnoRedData,b=g.tnoBlueData;
   fill(ctx,a,baseInk[0].fill,0,baseInk[0].alpha);
   fill(ctx,b,baseInk[1].fill,0,baseInk[1].alpha);
   const outline=edgePath(g);
   if(!overlay208)stroke208(ctx,outline);
   else if(inked208!==outline){
    overlay208.clearRect(0,0,W,H);
    stroke208(overlay208,outline);
    inked208=outline;
   }
  }
  ctx.restore();
 }
 function paint(ctx,index){
  const t=performance.now();
  if(dirty){
   drawBoard(spare);
   if(boardReady&&flow)flow.update(front,spare,changed,previous,last.cellOwners,index,lastIndex,last);
   const tmp=front;front=spare;spare=tmp;boardReady=true;dirty=false;
   stats.contours=(stats.contours||0)+1;
  }
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
  ctx.drawImage(front.canvas,0,0);
  if(flow?.active){flow.paint(ctx,index);stats.moving=(stats.moving||0)+1;}
  if(overlay208)ctx.drawImage(overlay208.canvas,0,0);
  ctx.drawImage(fg,0,0);titles?.paint(ctx,v,last);
  if(shared)V.film(ctx,W,H,r);
  ctx.restore();stats.composed++;stats.paint+=performance.now()-t;
  if(last.settlementSweep)stats.settlement=(stats.settlement||0)+1;
 }
 const resume=V.batch(map);
 return {apply,paint,close(){resume();flow?.clear();if(overlay208)overlay208.canvas.width=0;front.canvas.width=spare.canvas.width=bg.width=fg.width=0;}};
}
// Small, bounded monitor of completed output frames. This clock never
// advances the simulation or participates in output timestamps.
function monitor(dst,src,fps){
 const h=src.height>src.width?480:270,width=src.height>src.width?270:480;
 dst.width=width;dst.height=h;dst.style.aspectRatio=width+'/'+h;
 const ctx=dst.getContext('2d',{alpha:false}),slots=Array.from({length:5},()=>canvas(width,h));
 let head=0,n=0,raf=0,time=0,finished=false,previous=0,ms=1000/fps;
 function present(t){
  if(finished||!n)return;
  if(t>=time-2){
   ctx.drawImage(slots[head],0,0);head=(head+1)%slots.length;n--;stats.preview++;
   time=t+Math.min(65,Math.max(28,ms))*(n>=3?.78:1);
  }
 }
 function paint(t){
  raf=0;present(t);
  if(n)raf=requestAnimationFrame(paint);
 }
 return {offer(i,final,playback=false){
  if(!playback)stats.output++;
  const now=performance.now();
  if(previous)ms=.82*ms+.18*Math.min(120,now-previous);
  previous=now;
  // Some WebViews throttle rAF under encoder load. Keep a single clock,
  // also draining a due frame on the producer's next opportunity.
  if(n&&now>time+8)present(now);
  if(!final&&n>=3&&ms<20&&i%Math.max(2,Math.round(24/Math.max(1,ms))))return;
  if(n===slots.length){head=(head+1)%slots.length;n--;}
  const c=slots[(head+n)%slots.length];c.getContext('2d',{alpha:false,willReadFrequently:true}).drawImage(src,0,0,width,h);n++;
  if(final){head=(head+n-1)%slots.length;n=1;time=0;present(now);}
  if(!raf)raf=requestAnimationFrame(paint);
 },close(){finished=true;cancelAnimationFrame(raf);for(const c of slots)c.width=0;}};
}
// Native renderer for tilted maps and custom layers. Capture a clean pair
// once, then animate only their differing pixels using the same movie clock.
function fallback196(map,fps,end,frames,style,raw213=false){
 let motion=null,snapshot=null,entry=null,now=0,prior=null,begin=0,duration=0;
 function dropPrior(){if(prior)prior.width=0;prior=null}
 function clear(){
  dropPrior();
  if(snapshot)snapshot.canvas.width=0;
  motion?.clear();motion=snapshot=entry=null;
 }
 return {
  capture(old,index,f,prev,steady){
   entry=null;
   if(!steady||!prev?.cellOwners){clear();return;}
   const W=old.width,H=old.height;
   if(style==='satellite'&&V.homeFrame(f)){
    if(!V.homeFrame(prev)){
     clear();
     prior=canvas(W,H);
     prior.getContext('2d').drawImage(old,0,0);
     begin=index;duration=Math.min(frames.length-index-1,Math.max(1,Math.round(fps*.68)));
    }
    return;
   }
   const ids=(f.videoDelta??(prev.cellOwners===f.cellOwners?[]:Object.keys(f.cellOwners))).filter(id=>{
    const a=prev.cellOwners[id],b=f.cellOwners[id];
    return (a==='red'||a==='blue')&&(b==='red'||b==='blue')&&a!==b
   });
   if(!ids.length)return;
   if(!motion){
    motion=motion196(map,W,H,view(map,W,H),fps,style,frames,true,raw213);
    snapshot=canvas(W,H).getContext('2d',{alpha:false,willReadFrequently:true});
   }
   snapshot.drawImage(old,0,0);
   entry={old,ids,f,before:new Map(ids.map(id=>[id,prev.cellOwners[id]]))};
  },
  tick(i){
   now=i;
   // Even a cached map needs new composited pixels until the fade ends.
   if(prior)return i+1;
   if(entry){
    const {old,ids,f,before}=entry;
    motion.update(snapshot,old.getContext('2d'),ids,before,f.cellOwners,i,end,f);
    entry=null;
   }
   return motion?.active?i+1:0;
  },
  draw(ctx){
   if(prior){
    if(now>=begin+duration){dropPrior();return}
    const u=(now-begin+1)/(duration+1);
    ctx.save();ctx.globalAlpha=1-u*u*(3-2*u);ctx.drawImage(prior,0,0);ctx.restore();
   }else motion?.paint(ctx,now);
  },
  clear
 };
}
w.__EXPORT195__={stats,reset,end,amap,satellite,scene,monitor,pose,fallback196};
})(window);
