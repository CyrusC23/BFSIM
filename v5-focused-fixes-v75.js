/* V5 focused fixes v73 — 2026-09-19
   Base: user-uploaded webtoapp_html_fixed.zip + V5 image tools.
   Native battle report / battle schematic DOM and styling are intentionally untouched.
   This file supplies only export rendering, replay analysis images and HD source selection. */
(() => {
  'use strict';

  const norm = v => String(v || '').replace(/\s+/g, ' ').trim();
  const all = (sel='*', root=document) => Array.from(root.querySelectorAll(sel));
  const byText = (sel, needle, exact=false, root=document) => all(sel, root).find(el => {
    const t = norm(el.textContent); return exact ? t === needle : t.includes(needle);
  });
  const clamp = (v,a=0,b=1) => Math.max(a, Math.min(b, v));
  const fmt = n => Math.round(Number(n) || 0).toLocaleString();
  const fakeCityName = /区域城市|交通城市|工业城市|后方城市|北部城市|南部城市|东部城市|西部城市|战略城市|枢纽城市|城市\s*\d+$|前沿据点|弹药整备所|防线中枢|社区堡垒|前沿阵地|后勤军需库|核心枢纽|街区要塞|指挥部$|首都$/;

  function getStore(){
    return window.__SIM_STORE__ && typeof window.__SIM_STORE__.getState === 'function' ? window.__SIM_STORE__ : null;
  }
  function h3Center(id){
    const fn=window.__SIM_H3_CENTER__; if(!fn||!id) return null;
    try { const c=fn(String(id).split(':')[0]); return Array.isArray(c)&&c.length>=2 ? {lat:+c[0],lng:+c[1]} : null; } catch { return null; }
  }
  function h3Boundary(id){
    const fn=window.__SIM_H3_BOUNDARY__; if(!fn||!id) return null;
    try { const b=fn(String(id).split(':')[0]); return Array.isArray(b) ? b : null; } catch { return null; }
  }
  function h3Neighbors(id){
    const fn=window.__SIM_H3_NEIGHBORS__; if(!fn||!id) return [];
    try { const a=fn(String(id).split(':')[0]); return Array.isArray(a) ? a.map(String) : []; } catch { return []; }
  }
  function currentFrame(state){
    const history=state.history||[];
    const index=state.replayIndex==null ? Math.max(0,history.length-1) : Math.max(0,Math.min(history.length-1,state.replayIndex));
    return {history,index,frame:history[index]||{}};
  }
  function frameDate(state,index){
    const f=(state.history||[])[index]||{};
    if(f.currentDate) return String(f.currentDate);
    return state.currentDate || `第 ${index+1} 帧`;
  }
  function frameOwners(state,frame){
    if(frame?.cellOwners && Object.keys(frame.cellOwners).length) return frame.cellOwners;
    const out={}; for(const [id,c] of Object.entries(state.cells||{})) if(c?.owner) out[id]=c.owner;
    return out;
  }

  // ---------- export-map source ----------
  let exportMapSource = (()=>{ try { return localStorage.getItem('sim_export_map_source_v24')==='gaode'?'gaode':'offline'; } catch { return 'offline'; } })();
  function setExportMapSource(v){
    exportMapSource=v==='gaode'?'gaode':'offline';
    try{localStorage.setItem('sim_export_map_source_v24',exportMapSource)}catch{}
    all('[data-export-map-source]').forEach(b=>b.classList.toggle('is-active',b.dataset.exportMapSource===exportMapSource));
  }
  const sourceLabel = s => s==='gaode'?'高德地图':'离线地图';

  // ---------- geographic canvas helpers ----------
  function mercatorNorm(lng,lat){
    const x=(lng+180)/360, clipped=clamp(lat,-85.05112878,85.05112878), r=clipped*Math.PI/180;
    return [x,(1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2];
  }
  function boundsFromPoints(points, fallbackPoints=[]){
    let pts=(points||[]).filter(p=>Number.isFinite(+p.lng)&&Number.isFinite(+p.lat));
    if(!pts.length)pts=(fallbackPoints||[]).filter(p=>Number.isFinite(+p.lng)&&Number.isFinite(+p.lat));
    if(!pts.length)return{minLng:-.5,maxLng:.5,minLat:-.35,maxLat:.35};
    let minLng=Infinity,maxLng=-Infinity,minLat=Infinity,maxLat=-Infinity;
    for(const p of pts){const lng=+p.lng,lat=+p.lat;if(lng<minLng)minLng=lng;if(lng>maxLng)maxLng=lng;if(lat<minLat)minLat=lat;if(lat>maxLat)maxLat=lat;}
    let dx=Math.max(1e-5,maxLng-minLng),dy=Math.max(1e-5,maxLat-minLat);
    // Tiny countries / districts need a much smaller minimum field of view than the old 0.68° × 0.50° floor.
    const single=pts.length===1;
    const minX=single?.028:.012,minY=single?.022:.010;
    if(dx<minX){const d=(minX-dx)/2;minLng-=d;maxLng+=d;dx=minX;}
    if(dy<minY){const d=(minY-dy)/2;minLat-=d;maxLat+=d;dy=minY;}
    // Padding scales with content; keep it tight for micro-regions, slightly looser for country-scale views.
    const span=Math.max(dx,dy),padRate=span<.08?.075:span<.5?.09:.11;
    const padX=Math.max(.0015,dx*padRate),padY=Math.max(.0015,dy*padRate);
    minLng-=padX;maxLng+=padX;minLat=Math.max(-84,minLat-padY);maxLat=Math.min(84,maxLat+padY);
    return{minLng,maxLng,minLat,maxLat};
  }
  function activityBounds(points,fallback=[]){
    const valid=(points||[]).filter(p=>Number.isFinite(+p.lng)&&Number.isFinite(+p.lat));
    return boundsFromPoints(valid,fallback);
  }
  function weightedActivityBounds(points,fallback=[],coverage=.955){
    const valid=(points||[]).filter(p=>Number.isFinite(+p.lng)&&Number.isFinite(+p.lat));
    if(!valid.length)return boundsFromPoints([],fallback);
    const ranked=[...valid].sort((a,b)=>(+b.value||+b.weight||1)-(+a.value||+a.weight||1));
    const total=ranked.reduce((n,p)=>n+Math.max(.0001,+p.value||+p.weight||1),0);let acc=0;const keep=[];
    for(const p of ranked){keep.push(p);acc+=Math.max(.0001,+p.value||+p.weight||1);if(keep.length>=3&&acc>=total*coverage)break;}
    return boundsFromPoints(keep,fallback);
  }
  function boundsFromOwners(state,owners){
    const ids=Object.keys(owners||{}).length?Object.keys(owners):Object.keys(state.cells||{}),pts=[];
    for(const id of ids){const p=h3Center(id);if(p)pts.push(p);}
    return boundsFromPoints(pts);
  }
  function scaleBounds(bounds,zoom=1){
    const z=clamp(Number(zoom)||1,.55,3.2),cx=(bounds.minLng+bounds.maxLng)/2,cy=(bounds.minLat+bounds.maxLat)/2,hw=(bounds.maxLng-bounds.minLng)/(2*z),hh=(bounds.maxLat-bounds.minLat)/(2*z);
    return{minLng:cx-hw,maxLng:cx+hw,minLat:Math.max(-84,cy-hh),maxLat:Math.min(84,cy+hh)};
  }
  function mercatorLat(y){return 180/Math.PI*Math.atan(Math.sinh(Math.PI*(1-2*y)));}
  function ensureMinSpan(bounds,minLngSpan=.08,minLatSpan=.06){
    const cx=(bounds.minLng+bounds.maxLng)/2,cy=(bounds.minLat+bounds.maxLat)/2,dx=Math.max(minLngSpan,bounds.maxLng-bounds.minLng),dy=Math.max(minLatSpan,bounds.maxLat-bounds.minLat);
    return{minLng:cx-dx/2,maxLng:cx+dx/2,minLat:Math.max(-84,cy-dy/2),maxLat:Math.min(84,cy+dy/2)};
  }
  function fitBoundsToAspect(bounds,w,h,pad){
    const [x0,y1]=mercatorNorm(bounds.minLng,bounds.minLat),[x1,y0]=mercatorNorm(bounds.maxLng,bounds.maxLat);
    let dx=Math.max(1e-9,x1-x0),dy=Math.max(1e-9,y1-y0),cx=(x0+x1)/2,cy=(y0+y1)/2;
    const target=Math.max(.05,(w-pad*2)/Math.max(1,h-pad*2)),cur=dx/dy;
    if(cur<target)dx=dy*target;else if(cur>target)dy=dx/target;
    const nx0=cx-dx/2,nx1=cx+dx/2,ny0=cy-dy/2,ny1=cy+dy/2;
    return{minLng:nx0*360-180,maxLng:nx1*360-180,minLat:mercatorLat(ny1),maxLat:mercatorLat(ny0)};
  }
  function makeViewport(bounds,w,h,pad=72){
    // Expand only the short axis to the output aspect ratio. This avoids letterboxed/half-empty export maps without cropping data.
    const fitted=fitBoundsToAspect(bounds,w,h,pad),[x0,y1]=mercatorNorm(fitted.minLng,fitted.minLat),[x1,y0]=mercatorNorm(fitted.maxLng,fitted.maxLat);
    const dx=Math.max(1e-9,x1-x0),dy=Math.max(1e-9,y1-y0),scale=Math.min((w-pad*2)/dx,(h-pad*2)/dy),cx=(x0+x1)/2,cy=(y0+y1)/2;
    return {bounds:fitted,w,h,pad,scale,cx,cy,project(lng,lat){const [x,y]=mercatorNorm(lng,lat);return[w/2+(x-cx)*scale,h/2+(y-cy)*scale];}};
  }
  function eachPolygon(geom,fn){
    if(!geom)return;
    if(geom.type==='FeatureCollection') return geom.features?.forEach(f=>eachPolygon(f,fn));
    if(geom.type==='Feature') return eachPolygon(geom.geometry,fn);
    if(geom.type==='Polygon') return fn(geom.coordinates);
    if(geom.type==='MultiPolygon') return geom.coordinates.forEach(fn);
  }
  let __safeCoastGeoJson=null, __safeCoastPromise=null;
  async function loadSafeCoast(){
    if(__safeCoastGeoJson)return __safeCoastGeoJson;
    if(!__safeCoastPromise)__safeCoastPromise=fetch('./coast-safe.geojson',{cache:'force-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);
    __safeCoastGeoJson=await __safeCoastPromise;return __safeCoastGeoJson;
  }
  async function drawOfflineWorld(ctx,vp){
    ctx.save();ctx.fillStyle='#addbff';ctx.fillRect(0,0,vp.w,vp.h);
    let data=await loadSafeCoast();
    if(!data){
      const fallback=window.__SIM_OFFLINE_STYLE__?.sources?.['world-land']?.data;
      if(fallback&&typeof fallback==='object')data=fallback;
    }
    if(data){
      ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
      ctx.fillStyle='#fefefe';ctx.strokeStyle='#cfd4da';ctx.lineWidth=Math.max(.85,vp.w/3600*.85);ctx.lineJoin='round';ctx.lineCap='round';
      eachPolygon(data,rings=>{ctx.beginPath();rings.forEach(ring=>ring.forEach((pt,i)=>{const q=vp.project(pt[0],pt[1]);i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);}));try{ctx.fill('evenodd')}catch{ctx.fill()}ctx.stroke();});
    }
    ctx.restore();
  }
  async function loadImage(url,timeout=1800){
    return await new Promise(resolve=>{const im=new Image();let done=false;const finish=v=>{if(done)return;done=true;clearTimeout(timer);resolve(v)},timer=setTimeout(()=>finish(null),timeout);im.crossOrigin='anonymous';im.onload=()=>finish(im);im.onerror=()=>finish(null);im.src=url;});
  }
  async function drawGaode(ctx,vp){
    const [bx0,by0]=mercatorNorm(vp.bounds.minLng,vp.bounds.maxLat),[bx1,by1]=mercatorNorm(vp.bounds.maxLng,vp.bounds.minLat);
    const dx=Math.max(1e-7,bx1-bx0),dy=Math.max(1e-7,by1-by0),usable=Math.min((vp.w-vp.pad*2)/(256*dx),(vp.h-vp.pad*2)/(256*dy));
    let z=Math.max(2,Math.min(19,Math.ceil(Math.log2(Math.max(1,usable)))+1+(vp.w>=3000?1:0))),n=2**z;
    const maxTiles=vp.w>=3000?180:36;
    const tileRange=()=>{const nn=2**z;return{n:nn,minX:Math.max(0,Math.floor(bx0*nn)-1),maxX:Math.min(nn-1,Math.floor(bx1*nn)+1),minY:Math.max(0,Math.floor(by0*nn)-1),maxY:Math.min(nn-1,Math.floor(by1*nn)+1)}};
    let tr=tileRange();while(z>2&&((tr.maxX-tr.minX+1)*(tr.maxY-tr.minY+1)>maxTiles)){z--;tr=tileRange();}n=tr.n;
    const loadTile=async(x,y)=>{const host=(Math.abs(x+y)%4)+1,urls=[
      `https://webrd0${host}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=2&style=8&x=${x}&y=${y}&z=${z}`,
      `https://webrd0${host}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x=${x}&y=${y}&z=${z}`,
      `https://webst0${host}.is.autonavi.com/appmaptile?style=7&x=${x}&y=${y}&z=${z}`
    ];for(const url of urls){const im=await loadImage(url);if(im)return im;}return null;};
    const jobs=[];for(let y=tr.minY;y<=tr.maxY;y++)for(let x=tr.minX;x<=tr.maxX;x++)jobs.push(loadTile(x,y).then(im=>({im,x,y})));
    const tiles=await Promise.all(jobs);let loaded=0;ctx.save();ctx.fillStyle='#f7f7f7';ctx.fillRect(0,0,vp.w,vp.h);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    for(const {im,x,y} of tiles){if(!im)continue;loaded++;const px=vp.w/2+((x/n)-vp.cx)*vp.scale,py=vp.h/2+((y/n)-vp.cy)*vp.scale,size=vp.scale/n;ctx.drawImage(im,px-.5,py-.5,size+1.5,size+1.5);}ctx.restore();return loaded>0;
  }
  async function drawBaseMap(ctx,vp,source){
    if(source==='gaode'){
      try{if(await drawGaode(ctx,vp))return'gaode';}catch(e){console.warn('Gaode export base failed, fallback offline',e);}
    }
    await drawOfflineWorld(ctx,vp);return'offline';
  }

  function inExpandedBounds(p,b,m=.08){
    const dx=Math.max(.1,b.maxLng-b.minLng),dy=Math.max(.1,b.maxLat-b.minLat);
    return p.lng>=b.minLng-dx*m&&p.lng<=b.maxLng+dx*m&&p.lat>=b.minLat-dy*m&&p.lat<=b.maxLat+dy*m;
  }
  function buildTerritoryMask(vp,owners,side,scale=(vp.w>=2400?.86:.72),edgeBlur=1.16){
    const w=Math.max(820,Math.round(vp.w*scale)),h=Math.max(520,Math.round(vp.h*scale)),raw=document.createElement('canvas');raw.width=w;raw.height=h;
    const rc=raw.getContext('2d'),sx=w/vp.w,sy=h/vp.h;rc.fillStyle='#fff';rc.strokeStyle='#fff';rc.lineJoin='round';rc.lineCap='round';rc.lineWidth=Math.max(3.2,4.6*Math.min(sx,sy));
    for(const [id,owner] of Object.entries(owners||{})){
      if(owner!==side)continue;const b=h3Boundary(id);if(!b?.length)continue;let visible=false;const path=[];
      for(const p of b){const q=vp.project(p[1],p[0]),x=q[0]*sx,y=q[1]*sy;path.push([x,y]);if(x>-12&&x<w+12&&y>-12&&y<h+12)visible=true;}
      if(!visible)continue;rc.beginPath();path.forEach((q,i)=>i?rc.lineTo(q[0],q[1]):rc.moveTo(q[0],q[1]));rc.closePath();rc.fill();rc.stroke();
    }
    // Blur only the union mask, then convert it back to a solid mask. Interior stays 100% solid; only the outer contour is anti-aliased/rounded.
    const blur=document.createElement('canvas');blur.width=w;blur.height=h;const bc=blur.getContext('2d');bc.filter=`blur(${Math.max(.2,edgeBlur)}px)`;bc.drawImage(raw,0,0);bc.filter='none';
    const im=bc.getImageData(0,0,w,h),d=im.data;for(let i=3;i<d.length;i+=4){const a=d[i];d[i]=a>=146?255:a<=58?0:Math.round((a-58)/(146-58)*255);}bc.putImageData(im,0,0);return blur;
  }
  function drawVisualCountryBase(ctx,vp,alpha=1){
    const base=window.__SIM_VISUAL_COUNTRY_BASE__;if(!base)return;
    ctx.save();ctx.globalAlpha=clamp(alpha,.08,1);ctx.lineJoin='round';ctx.lineCap='round';
    for(const side of ['red','blue']){const data=base[side];if(!data)continue;ctx.fillStyle=side==='red'?'#7a0b00':'#002574';ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=Math.max(.7,vp.w/4200);eachPolygon(data,rings=>{ctx.beginPath();rings.forEach(ring=>ring.forEach((pt,i)=>{const q=vp.project(pt[0],pt[1]);i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);}));try{ctx.fill('evenodd')}catch{ctx.fill()}ctx.stroke();});}
    ctx.restore();
  }

  function drawSmoothTerritories(ctx,vp,owners,alpha=.22,maskScale=null,edgeBlur=1.16){
    ctx.save();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.globalAlpha=clamp(alpha,.08,1);
    for(const side of ['red','blue']){const mask=buildTerritoryMask(vp,owners,side,maskScale??(vp.w>=2400?.60:.50),edgeBlur),layer=document.createElement('canvas');layer.width=mask.width;layer.height=mask.height;const lc=layer.getContext('2d');lc.imageSmoothingEnabled=true;lc.imageSmoothingQuality='high';lc.fillStyle=side==='red'?'#7a0b00':'#002574';lc.fillRect(0,0,layer.width,layer.height);lc.globalCompositeOperation='destination-in';lc.drawImage(mask,0,0);ctx.drawImage(layer,0,0,vp.w,vp.h);}
    ctx.restore();
  }
  function cleanCityName(c){const n=norm(c?.cityName);return n&&window.__REAL_PLACES__?.isReal(c)?n:'';}
  function drawStar(ctx,x,y,r){const inner=r*.46;ctx.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,rr=i%2===0?r:inner,px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}ctx.closePath();}
  function drawCities(ctx,vp,state,limit=28){
    const cities=[];for(const [id,c] of Object.entries(state.cells||{})){const name=cleanCityName(c);if(!name||(!c.isCapital&&!c.isImportantCity))continue;const p=h3Center(id);if(p)cities.push({...p,capital:!!c.isCapital});}
    cities.sort((a,b)=>Number(b.capital)-Number(a.capital));const step=Math.max(1,Math.ceil(cities.length/limit));ctx.save();
    for(let i=0;i<cities.length;i+=step){const c=cities[i],p=vp.project(c.lng,c.lat);if(p[0]<8||p[0]>vp.w-8||p[1]<8||p[1]>vp.h-8)continue;const k=clamp(vp.w/1280,1,2.8);ctx.fillStyle='#facc15';ctx.strokeStyle='rgba(15,23,42,.86)';ctx.lineWidth=Math.max(.95,.86*k);if(c.capital){drawStar(ctx,p[0],p[1],4.95*k);ctx.fill();ctx.stroke();}else{ctx.beginPath();ctx.arc(p[0],p[1],2.18*k,0,Math.PI*2);ctx.fill();ctx.stroke();}}
    ctx.restore();
  }

  // ---------- smooth front line ----------
  function rawEdges(state,frame){if(Array.isArray(frame?.frontlineEdges)&&frame.frontlineEdges.length)return frame.frontlineEdges;const hist=state?.history||[],idx=hist.indexOf(frame);for(let i=(idx>=0?idx-1:hist.length-1);i>=0;i--){const e=hist[i]?.frontlineEdges;if(Array.isArray(e)&&e.length)return e;}return Array.isArray(state?.frontlineEdges)?state.frontlineEdges:[];}
  function edgePoints(state,frame){const out=[];for(const e of rawEdges(state,frame)){if(Array.isArray(e)&&e.length>=2&&Array.isArray(e[0])&&Array.isArray(e[1]))out.push({lng:+e[0][0],lat:+e[0][1]},{lng:+e[1][0],lat:+e[1][1]});}return out.filter(p=>Number.isFinite(p.lng)&&Number.isFinite(p.lat));}
  function chainFrontline(edges){
    const segs=[],adj=new Map(),key=p=>`${(+p[0]).toFixed(5)},${(+p[1]).toFixed(5)}`;
    for(const e of edges||[]){if(!Array.isArray(e)||e.length<2||!Array.isArray(e[0])||!Array.isArray(e[1]))continue;const a=[+e[0][0],+e[0][1]],b=[+e[1][0],+e[1][1]];if(!a.every(Number.isFinite)||!b.every(Number.isFinite))continue;const i=segs.length;segs.push([a,b]);for(const p of[a,b]){const k=key(p);if(!adj.has(k))adj.set(k,[]);adj.get(k).push(i);}}
    const used=new Uint8Array(segs.length),paths=[];
    const walk=(idx,startAt)=>{const first=segs[idx],path=[first[startAt],first[1-startAt]];used[idx]=1;let cur=first[1-startAt];for(let guard=0;guard<segs.length;guard++){const list=adj.get(key(cur))||[],next=list.find(i=>!used[i]);if(next==null)break;const s=segs[next];used[next]=1;cur=key(s[0])===key(cur)?s[1]:s[0];path.push(cur);}return path;};
    for(let i=0;i<segs.length;i++){if(used[i])continue;const d0=(adj.get(key(segs[i][0]))||[]).length,d1=(adj.get(key(segs[i][1]))||[]).length;if(d0!==2||d1!==2)paths.push(walk(i,d0!==2?0:1));}
    for(let i=0;i<segs.length;i++)if(!used[i])paths.push(walk(i,0));return paths;
  }
  function chaikin(points,passes=2){let p=points.map(x=>[x[0],x[1]]);for(let pass=0;pass<passes;pass++){if(p.length<3)break;const n=[p[0]];for(let i=0;i<p.length-1;i++){const a=p[i],b=p[i+1];n.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25],[a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75]);}n.push(p[p.length-1]);p=n;}return p;}
  function drawSmoothFrontline(ctx,vp,state,frame){
    const paths=chainFrontline(rawEdges(state,frame)),k=clamp(vp.w/1280,1,2.8);ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    for(const path0 of paths){if(path0.length<2)continue;const path=chaikin(path0,1);ctx.beginPath();path.forEach((p,i)=>{const q=vp.project(p[0],p[1]);i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);});ctx.strokeStyle='rgba(15,23,42,.70)';ctx.lineWidth=5.4*k;ctx.stroke();ctx.strokeStyle='rgba(255,255,255,.96)';ctx.lineWidth=2.2*k;ctx.stroke();}
    ctx.restore();
  }
  function drawPrewarBorders(ctx,vp,state){
    const cells=state.cells||{},seen=new Set(),edges=[];
    const keyPt=p=>`${(+p[0]).toFixed(5)},${(+p[1]).toFixed(5)}`;
    for(const [id,c] of Object.entries(cells)){
      const own=c?.initialOriginalOwner||c?.originalOwner;if(own!=='red'&&own!=='blue')continue;
      for(const nb of h3Neighbors(id)){
        if(nb===String(id)||!cells[nb])continue;const other=cells[nb]?.initialOriginalOwner||cells[nb]?.originalOwner;if(other===own||!other)continue;
        const pair=id<nb?`${id}|${nb}`:`${nb}|${id}`;if(seen.has(pair))continue;seen.add(pair);
        const a=h3Boundary(id),b=h3Boundary(nb);if(!a?.length||!b?.length)continue;const bm=new Map(b.map(p=>[keyPt(p),p])),common=[];for(const p of a){const m=bm.get(keyPt(p));if(m)common.push(p);if(common.length>=2)break;}
        if(common.length>=2)edges.push([[common[0][1],common[0][0]],[common[1][1],common[1][0]]]);
      }
    }
    const paths=chainFrontline(edges),k=clamp(vp.w/1280,1,2.8);ctx.save();ctx.setLineDash([8*k,7*k]);ctx.lineCap='round';ctx.lineJoin='round';
    for(const p0 of paths){if(p0.length<2)continue;const p=chaikin(p0,2);ctx.beginPath();p.forEach((v,i)=>{const q=vp.project(v[0],v[1]);i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]);});ctx.strokeStyle='rgba(15,23,42,.38)';ctx.lineWidth=1.9*k;ctx.shadowColor='rgba(255,255,255,.22)';ctx.shadowBlur=.65*k;ctx.stroke();ctx.shadowBlur=0;}
    ctx.restore();
  }
  function drawTitle(ctx,vp,title,subtitle,legend=[]){
    const w=vp.w,h=vp.h,boxW=Math.min(w-100,1160),x=(w-boxW)/2,y=26;ctx.save();ctx.fillStyle='rgba(255,255,255,.94)';ctx.strokeStyle='rgba(15,23,42,.24)';ctx.lineWidth=1.5;ctx.beginPath();ctx.roundRect?.(x,y,boxW,82,14);if(!ctx.roundRect)ctx.rect(x,y,boxW,82);ctx.fill();ctx.stroke();ctx.textAlign='center';ctx.fillStyle='#0f172a';ctx.font='800 25px system-ui,sans-serif';ctx.fillText(title,w/2,y+32);ctx.fillStyle='#617080';ctx.font='600 12px ui-monospace,monospace';ctx.fillText(subtitle,w/2,y+57);
    if(legend.length){const lw=440,lh=42+legend.length*29,lx=30,ly=h-lh-30;ctx.fillStyle='rgba(255,255,255,.95)';ctx.strokeStyle='rgba(15,23,42,.22)';ctx.beginPath();ctx.roundRect?.(lx,ly,lw,lh,12);if(!ctx.roundRect)ctx.rect(lx,ly,lw,lh);ctx.fill();ctx.stroke();ctx.textAlign='left';ctx.fillStyle='#111827';ctx.font='800 12px system-ui';ctx.fillText('图例',lx+16,ly+23);legend.forEach((it,i)=>{const yy=ly+47+i*29;if(it.gradient){const g=ctx.createLinearGradient(lx+16,yy-10,lx+118,yy-10);it.gradient.forEach(([s,c])=>g.addColorStop(s,c));ctx.fillStyle=g;ctx.fillRect(lx+16,yy-17,102,11);}else{ctx.fillStyle=it.color;ctx.fillRect(lx+16,yy-18,34,14);}ctx.fillStyle='#334155';ctx.font='11px system-ui';ctx.fillText(it.label,lx+(it.gradient?130:62),yy-7);});}ctx.restore();
  }

  function drawHdDateBadge(ctx,w,dateText){
    const m=String(dateText||'').match(/(\d{4})[-\/](\d{2})[-\/](\d{2})/),main=m?`${m[2]}/${m[3]}`:String(dateText||''),year=m?m[1]:'';
    const boxW=Math.min(470,Math.max(280,main.length*48+(year?130:78))),boxH=96,x=w-boxW-34,y=28;
    ctx.save();ctx.fillStyle='rgba(75,85,99,.92)';ctx.shadowColor='rgba(0,0,0,.18)';ctx.shadowBlur=10;ctx.beginPath();ctx.roundRect?.(x,y,boxW,boxH,22);if(!ctx.roundRect)ctx.rect(x,y,boxW,boxH);ctx.fill();ctx.shadowBlur=0;ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillStyle='#facc15';ctx.font='900 56px system-ui,sans-serif';ctx.fillText(main,x+26,y+52);if(year){ctx.fillStyle='rgba(229,231,235,.86)';ctx.font='800 30px system-ui,sans-serif';ctx.fillText(year,x+boxW-112,y+50);}ctx.restore();
  }

  function hdFocusPoints(state,chosen,owners){
    const pts=[],seen=new Set(),hist=state.history||[],base=hist[0]?.cellOwners||{};
    const addId=id=>{id=String(id||'').split(':')[0];if(!id||seen.has(id))return;const p=h3Center(id);if(p){seen.add(id);pts.push(p);}};
    // Changed territory since the opening frame. This is the area the situation image should emphasize.
    for(const [id,own] of Object.entries(owners||{})){const b=base[id]||state.cells?.[id]?.initialOriginalOwner||state.cells?.[id]?.originalOwner;if((own==='red'||own==='blue')&&b&&own!==b)addId(id);}
    // Current contact line. Add both sides of every red/blue adjacency so the view stays centered on the active border.
    for(const [id,own] of Object.entries(owners||{})){if(own!=='red'&&own!=='blue')continue;for(const nb of h3Neighbors(id)){if(nb===id)continue;const other=owners?.[nb]||state.cells?.[nb]?.owner;if(other&&(other==='red'||other==='blue')&&other!==own){addId(id);addId(nb);}}}
    // Opening border is useful before territorial change begins.
    if(pts.length<3&&Object.keys(base).length){for(const [id,own] of Object.entries(base)){if(own!=='red'&&own!=='blue')continue;for(const nb of h3Neighbors(id)){if(nb===id)continue;const other=base[nb];if(other&&(other==='red'||other==='blue')&&other!==own){addId(id);addId(nb);}}}}
    // Stored frontline geometry can include smoother edge positions than cell centers.
    for(const p of edgePoints(state,chosen))if(Number.isFinite(p.lng)&&Number.isFinite(p.lat))pts.push(p);
    return pts;
  }

  // ---------- analysis evidence ----------
  function frameActiveTroops(state,index,side){
    const hist=state.history||[],f=hist[index]||{},key=side==='red'?'redActiveTroops':'blueActiveTroops',unitsKey=side==='red'?'redUnits':'blueUnits',v=Number(f[key]);
    if(Number.isFinite(v))return Math.max(0,v);
    // Replay frames without an explicit active-troop counter must derive it from THAT frame's units.
    // Falling back to today's store value made an already exhausted army reappear on old frames.
    const units=Array.isArray(f[unitsKey])?f[unitsKey]:(index>=hist.length-1&&Array.isArray(state?.[side]?.units)?state[side].units:[]);
    if(units.length){let sum=0;for(const u of units){if(u?.status==='destroyed')continue;sum+=Math.max(0,+u?.strength||0);}return sum;}
    return index>=hist.length-1?Math.max(0,Number(state?.[side]?.activeTroops)||0):0;
  }
  function nearestUnits(state,index,side){
    const hist=state.history||[],key=side==='red'?'redUnits':'blueUnits',exact=hist[index]?.[key];
    if(Array.isArray(exact))return exact;
    if(index>=hist.length-1&&Array.isArray(state?.[side]?.units))return state[side].units;
    return [];
  }
  function troopPoints(state,side,index){
    const active=frameActiveTroops(state,index,side);if(active<100)return[];
    const byCell=new Map();for(const u of nearestUnits(state,index,side)){if(u?.status==='destroyed')continue;const raw=Math.max(0,+u.strength||0);if(!(raw>0))continue;const center=u?.cellId?h3Center(u.cellId):null,lng=center?.lng??(+u?.longitude),lat=center?.lat??(+u?.latitude);if(!Number.isFinite(lng)||!Number.isFinite(lat))continue;const k=u.cellId||`${lng.toFixed(4)},${lat.toFixed(4)}`,old=byCell.get(k);if(old){old.value+=raw;old.units++}else byCell.set(k,{lng,lat,value:raw,units:1,side,status:u.status,daysIsolated:+u.daysIsolated||0,cellId:u.cellId||null});}
    const out=[...byCell.values()],rawTotal=out.reduce((n,p)=>n+p.value,0);if(!(rawTotal>0))return[];const scale=active/rawTotal;
    for(const p of out)p.value*=scale;
    return out.filter(p=>p.value>=Math.max(8,active*.000035));
  }
  function parseDate(v){const d=new Date(String(v||'').replace(' ','T'));return Number.isFinite(d.getTime())?d:null;}
  function lossRange(state,mode,index){
    if(mode==='cumulativeLoss')return{start:1,end:index};const hist=state.history||[],endDate=parseDate(hist[index]?.currentDate);
    if(endDate){let start=index;for(let i=index;i>=1;i--){const d=parseDate(hist[i-1]?.currentDate);if(!d||endDate-d>3*86400000)break;start=i;}return{start:Math.max(1,start),end:index};}
    const steps=Math.max(1,Math.ceil(3/Math.max(.001,Number(state.timeMultiplier)||1)));return{start:Math.max(1,index-steps+1),end:index};
  }
  function owner(frame,id){return frame?.cellOwners?.[String(id).split(':')[0]];}
  function neighborPressure(frame,id,side){
    const enemy=side==='red'?'blue':'red';let hostile=0,friendly=0;for(const nb of h3Neighbors(id)){if(nb===String(id))continue;const o=owner(frame,nb);if(o===enemy)hostile++;else if(o===side)friendly++;}return{hostile,friendly};
  }
  function unitLossCandidates(prev,cur,side){
    const key=side==='red'?'redUnits':'blueUnits',pa=Array.isArray(prev?.[key])?prev[key]:[],ca=Array.isArray(cur?.[key])?cur[key]:[];if(!pa.length)return[];const cm=new Map(ca.map(u=>[String(u?.id||''),u])),out=[];
    for(const pu of pa){if(!pu?.id||!Number.isFinite(+pu.longitude)||!Number.isFinite(+pu.latitude))continue;const cu=cm.get(String(pu.id)),before=Math.max(0,+pu.strength||0),after=cu?Math.max(0,+cu.strength||0):0,drop=Math.max(0,before-after);if(drop<=0)continue;const isolated=pu.status==='isolated'||cu?.status==='isolated',days=Math.max(+pu.daysIsolated||0,+cu?.daysIsolated||0),cellId=cu?.cellId||pu.cellId,pr=cellId?neighborPressure(cur,cellId,side):{hostile:0,friendly:0};const pos=cellId?h3Center(cellId):null;out.push({lng:pos?.lng??+(cu?.longitude??pu.longitude),lat:pos?.lat??+(cu?.latitude??pu.latitude),weight:drop,actualDrop:drop,kind:isolated?'encircled-unit':'unit',cellId,hostile:pr.hostile,daysIsolated:days});}return out;
  }
  function isolatedUnitCandidates(frame,side){
    const key=side==='red'?'redUnits':'blueUnits',out=[];for(const u of frame?.[key]||[]){if(u?.status!=='isolated'||!Number.isFinite(+u.longitude)||!Number.isFinite(+u.latitude))continue;out.push({lng:+u.longitude,lat:+u.latitude,weight:Math.max(1,+u.strength||1)*(2.2+Math.min(8,+u.daysIsolated||0)*.35),kind:'encircled-unit'});}return out;
  }
  function captureCandidates(state,prev,cur,side){
    const ids=new Set((cur?.lastTickCapturedCells||[]).map(v=>String(v).split(':')[0])),a=prev?.cellOwners,b=cur?.cellOwners;if(a&&b)for(const[id,o]of Object.entries(b)){const old=a[id];if(old&&o&&old!==o)ids.add(String(id));}
    const changed=[...ids].filter(id=>a?.[id]&&b?.[id]&&a[id]!==b[id]),changedSet=new Set(changed),seen=new Set(),out=[];
    for(const seed of changed){if(seen.has(seed))continue;const q=[seed],comp=[];seen.add(seed);for(let qi=0;qi<q.length;qi++){const id=q[qi];comp.push(id);for(const nb of h3Neighbors(id)){if(nb===id||seen.has(nb)||!changedSet.has(nb))continue;seen.add(nb);q.push(nb);}}
      const parts=[];if(comp.length<=36)parts.push(comp);else{const centers=comp.map(id=>({id,p:h3Center(id)})).filter(x=>x.p);centers.sort((x,y)=>x.p.lat-y.p.lat||x.p.lng-y.p.lng);const chunks=Math.min(5,Math.ceil(centers.length/36)),size=Math.ceil(centers.length/chunks);for(let i=0;i<centers.length;i+=size)parts.push(centers.slice(i,i+size).map(x=>x.id));}
      for(const part of parts){let sx=0,sy=0,n=0,maxHostile=0,capital=false,important=false,lost=0,gained=0;for(const id of part){const p=h3Center(id);if(!p)continue;sx+=p.lng;sy+=p.lat;n++;const before=a[id],after=b[id],meta=state.cells?.[id]||{},pr=neighborPressure(cur,id,before);maxHostile=Math.max(maxHostile,pr.hostile);capital||=!!meta.isCapital;important||=!!meta.isImportantCity;if(before===side)lost++;if(after===side)gained++;}if(!n)continue;let weight=Math.sqrt(n)*(lost>0?2.4:.62)*(1+Math.min(4,maxHostile)*.24);if(capital)weight*=4.8;else if(important)weight*=1.7;const kind=capital?'capital-capture':maxHostile>=3||lost>gained*1.5?'encirclement-capture':'capture';out.push({lng:sx/n,lat:sy/n,weight,kind});}
    }
    return out;
  }
  function ownerComponent(frame,start,side,limit=12000){
    if(!start||owner(frame,start)!==side)return[];const seen=new Set([String(start)]),q=[String(start)];for(let i=0;i<q.length&&q.length<limit;i++){for(const nb of h3Neighbors(q[i])){if(nb===q[i]||seen.has(nb)||owner(frame,nb)!==side)continue;seen.add(nb);q.push(nb);}}return q;
  }
  function capitalPressureCandidates(state,frame,side){
    const cap=state?.[side]?.capitalCell;if(!cap||owner(frame,cap)!==side)return[];const p=h3Center(cap);if(!p)return[];const pr=neighborPressure(frame,cap,side),owners=frame?.cellOwners||{},total=Object.values(owners).reduce((n,o)=>n+(o===side?1:0),0),comp=ownerComponent(frame,cap,side),detached=total>12&&comp.length>0&&comp.length<Math.max(8,total*.42);
    if(!detached&&pr.hostile<2)return[];const weight=detached?(pr.hostile>=2?52:44):(pr.hostile>=5?42:pr.hostile===4?30:pr.hostile===3?18:7);return[{...p,weight,kind:'capital-pressure'}];
  }
  function distributeEvidence(points,total,side,add,power=1.0){
    if(!(total>0)||!points.length)return 0;const ws=points.map(p=>Math.pow(Math.max(.0001,+p.weight||1),power)),sum=ws.reduce((a,b)=>a+b,0)||1;for(let i=0;i<points.length;i++)add(points[i].lng,points[i].lat,total*ws[i]/sum,side,points[i].kind||'battle');return total;
  }
  function frontlineSupportCandidates(frame,anchors=[]){
    const edges=Array.isArray(frame?.frontlineEdges)?frame.frontlineEdges:[],pts=[],seen=new Set();
    for(const e of edges){if(!Array.isArray(e)||e.length<2||!Array.isArray(e[0])||!Array.isArray(e[1]))continue;const lng=(+e[0][0]+ +e[1][0])/2,lat=(+e[0][1]+ +e[1][1])/2;if(!Number.isFinite(lng)||!Number.isFinite(lat))continue;const k=`${lng.toFixed(3)},${lat.toFixed(3)}`;if(seen.has(k))continue;seen.add(k);pts.push({lng,lat});}
    if(!pts.length)return[];const aa=anchors.filter(p=>Number.isFinite(+p.lng)&&Number.isFinite(+p.lat));let span=.18;
    if(aa.length>1){let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;for(const p of aa){minX=Math.min(minX,p.lng);maxX=Math.max(maxX,p.lng);minY=Math.min(minY,p.lat);maxY=Math.max(maxY,p.lat);}span=clamp(Math.hypot(maxX-minX,maxY-minY)*.85,.06,1.8);}
    const out=[];for(const p of pts){let w=.14;if(aa.length){let best=Infinity;for(const a of aa){const c=Math.cos((p.lat+a.lat)*Math.PI/360),dx=(p.lng-a.lng)*c,dy=p.lat-a.lat,d2=dx*dx+dy*dy;if(d2<best)best=d2;}const d=Math.sqrt(best);if(d>span*3.4)continue;w=.08+1.55*Math.exp(-.5*(d/span)*(d/span));}out.push({...p,weight:w,kind:'frontline'});}return out;
  }
  function distributeBattleEvidence(total,side,direct,isolated,captures,capital,add){
    if(!(total>0))return 0;
    const strong=[],weak=[];
    for(const p of direct){
      const enc=(p.kind||'').includes('encirc');
      strong.push({...p,weight:Math.max(.01,(+p.weight||1)*(enc?7.2:1.55))});
    }
    for(const p of isolated)strong.push({...p,weight:Math.max(.01,(+p.weight||1)*8.5)});
    for(const p of captures){
      if(p.kind==='capital-capture')strong.push({...p,weight:Math.max(.01,(+p.weight||1)*10.5)});
      else if(p.kind==='encirclement-capture')strong.push({...p,weight:Math.max(.01,(+p.weight||1)*7.8)});
      else weak.push({...p,weight:Math.max(.01,(+p.weight||1)*.28)});
    }
    for(const p of capital)strong.push({...p,weight:Math.max(.01,(+p.weight||1)*10.8)});

    // Never smear unknown losses over an entire current border. A static ceasefire line is NOT evidence of combat.
    // If strong evidence exists, ordinary territorial movement gets at most a small share; encirclements/capital fights dominate.
    if(strong.length){
      const weakShare=weak.length?.07:0;
      distributeEvidence(strong,total*(1-weakShare),side,add,1.18);
      if(weakShare)distributeEvidence(weak,total*weakShare,side,add,1.0);
      return total;
    }
    if(weak.length){
      // Cumulative casualties should not all collapse onto the final ceasefire line. Give territorial-change evidence a moderate share, but still leave uncertain losses unlocated.
      const located=total*.42;
      distributeEvidence(weak,located,side,add,1.0);
      return located;
    }
    return 0;
  }
  function lossPoints(state,mode,index){
    const hist=state.history||[],{start,end}=lossRange(state,mode,index),agg=new Map();
    let redTotal=0,blueTotal=0,redLocated=0,blueLocated=0,eventFrames=0,directEvents=0,encirclementEvents=0;
    const add=(lng,lat,value,side,kind)=>{
      if(!(value>0)||!Number.isFinite(lng)||!Number.isFinite(lat))return;
      const k=`${(+lng).toFixed(4)},${(+lat).toFixed(4)}`,
            o=agg.get(k)||{lng:+lng,lat:+lat,value:0,red:0,blue:0,kinds:new Set(),samples:0};
      o.value+=value;o[side]+=value;o.kinds.add(kind||'unit');o.samples++;agg.set(k,o);
    };
    const span=Math.max(1,end-start+1),stride=mode==='cumulativeLoss'?Math.max(1,Math.ceil(span/720)):1;
    for(let i=start;i<=end&&i<hist.length;i+=stride){
      const j=Math.min(end,i+stride-1,hist.length-1),cur=hist[j]||{},prev=hist[Math.max(0,i-1)]||{};
      const rl=Math.max(0,(+cur.redLosses||0)-(+prev.redLosses||0)),bl=Math.max(0,(+cur.blueLosses||0)-(+prev.blueLosses||0));
      redTotal+=rl;blueTotal+=bl;if(!(rl+bl>0))continue;eventFrames++;
      for(const [side,total] of [['red',rl],['blue',bl]]){
        if(!(total>0))continue;
        const direct=unitLossCandidates(prev,cur,side).filter(p=>(+p.actualDrop||+p.weight||0)>0);
        directEvents+=direct.length;encirclementEvents+=direct.filter(p=>p.kind==='encircled-unit').length;
        if(!direct.length)continue;
        // Only use positions where a replay unit actually lost strength. No capture/capital/front-line synthetic heat is generated.
        const rawSum=direct.reduce((n,p)=>n+Math.max(0,+p.actualDrop||+p.weight||0),0);
        if(!(rawSum>0))continue;
        // militaryLosses can be smaller than unit strength drop because surrender is tracked separately; scale recorded drops to the exact frame loss delta.
        for(const p of direct){
          const share=total*Math.max(0,+p.actualDrop||+p.weight||0)/rawSum;
          add(p.lng,p.lat,share,side,p.kind);
        }
        if(side==='red')redLocated+=total;else blueLocated+=total;
      }
    }
    const points=[...agg.values()].map(p=>({...p,kinds:[...p.kinds]})).filter(p=>p.value>0);
    return{points,redTotal,blueTotal,redLocated,blueLocated,unlocated:Math.max(0,redTotal-redLocated)+Math.max(0,blueTotal-blueLocated),start,end,eventFrames,captureCount:0,directEvents,encirclementEvents,capitalEvents:0};
  }

  function percentile(values,q){if(!values.length)return 0;const a=[...values].sort((x,y)=>x-y);return a[Math.min(a.length-1,Math.max(0,Math.floor((a.length-1)*q)))];}
  function scalarField(vp,points,opts={}){
    const scale=opts.scale??.27,fw=Math.max(660,Math.round(vp.w*scale)),fh=Math.max(420,Math.round(vp.h*scale)),arr=new Float32Array(fw*fh),sx=fw/vp.w,sy=fh/vp.h;
    const radius=Math.max(18,opts.radius||90),rx=Math.max(3,radius*sx),ry=Math.max(3,radius*sy),sigX=rx*.40,sigY=ry*.40,raw=points.map(p=>Math.max(0,+p.value||0)),cap=Math.max(1,Number(opts.capVal)||percentile(raw,opts.capQ??.985));
    for(const p of points){const[ox,oy]=vp.project(p.lng,p.lat),cx=ox*sx,cy=oy*sy;if(cx<-rx||cx>fw+rx||cy<-ry||cy>fh+ry)continue;let w=Math.max(0,+p.value||0);w=Math.log1p(Math.min(w,cap))/Math.log1p(cap);w=Math.pow(clamp(w),opts.power??1);const x0=Math.max(0,Math.floor(cx-rx)),x1=Math.min(fw-1,Math.ceil(cx+rx)),y0=Math.max(0,Math.floor(cy-ry)),y1=Math.min(fh-1,Math.ceil(cy+ry));for(let y=y0;y<=y1;y++){const dy=(y-cy)/sigY;for(let x=x0;x<=x1;x++){const dx=(x-cx)/sigX,d2=dx*dx+dy*dy;if(d2>9)continue;arr[y*fw+x]+=w*Math.exp(-.5*d2);}}}
    return{arr,w:fw,h:fh};
  }
  function maxField(arr){let m=0;for(const v of arr)if(v>m)m=v;return m;}
  function troopRgb(side,t){t=clamp(t);const lo=side==='red'?[254,226,226]:[219,234,254],mid=side==='red'?[239,68,68]:[59,130,246],hi=side==='red'?[127,29,29]:[30,64,175],a=t<.56?lo:mid,b=t<.56?mid:hi,k=t<.56?t/.56:(t-.56)/.44;return a.map((v,i)=>Math.round(v+(b[i]-v)*k));}
  function blendTroopFields(redF,blueF,redMask=null,blueMask=null){
    const c=document.createElement('canvas');c.width=redF.w;c.height=redF.h;const x=c.getContext('2d'),im=x.createImageData(c.width,c.height),d=im.data;
    const sharedMax=Math.max(1e-6,maxField(redF.arr),maxField(blueF.arr));let rm=null,bm=null;
    try{if(redMask){const mc=document.createElement('canvas');mc.width=c.width;mc.height=c.height;const mx=mc.getContext('2d');mx.drawImage(redMask,0,0,c.width,c.height);rm=mx.getImageData(0,0,c.width,c.height).data;}if(blueMask){const mc=document.createElement('canvas');mc.width=c.width;mc.height=c.height;const mx=mc.getContext('2d');mx.drawImage(blueMask,0,0,c.width,c.height);bm=mx.getImageData(0,0,c.width,c.height).data;}}catch{}
    for(let i=0;i<redF.arr.length;i++){
      let rn=clamp(redF.arr[i]/sharedMax),bn=clamp(blueF.arr[i]/sharedMax);
      if(rm&&rm[i*4+3]<120)rn=0;if(bm&&bm[i*4+3]<120)bn=0;
      if(rn<.028)rn=0;if(bn<.028)bn=0;if(rn<=0&&bn<=0)continue;
      const side=rn>=bn?'red':'blue',v=Math.max(rn,bn),t=Math.pow(clamp((v-.028)/.972),.72),rgb=troopRgb(side,t),dominance=Math.abs(rn-bn)/Math.max(.0001,rn+bn);
      // Continuous density surface: no purple mixing, no unit dots. Opacity reflects both density and local dominance.
      const alpha=clamp(.13+t*.72+dominance*.08,.12,.90);
      d[i*4]=rgb[0];d[i*4+1]=rgb[1];d[i*4+2]=rgb[2];d[i*4+3]=Math.round(255*alpha);
    }
    x.putImageData(im,0,0);return c;
  }

  function lossRgb(t){const stops=[[0,[37,99,235]],[.22,[56,189,248]],[.43,[250,204,21]],[.66,[249,115,22]],[1,[153,27,27]]];t=clamp(t);let a=stops[0],b=stops.at(-1);for(let i=1;i<stops.length;i++)if(t<=stops[i][0]){a=stops[i-1];b=stops[i];break;}const k=(t-a[0])/Math.max(.0001,b[0]-a[0]);return a[1].map((v,i)=>Math.round(v+(b[1][i]-v)*k));}
  function lossFieldCanvas(field){
    const c=document.createElement('canvas');c.width=field.w;c.height=field.h;const x=c.getContext('2d'),im=x.createImageData(c.width,c.height),d=im.data,max=Math.max(1e-7,maxField(field.arr));
    for(let i=0;i<field.arr.length;i++){const raw=field.arr[i]/max;if(raw<.018)continue;const t=Math.pow(clamp((raw-.018)/.982),.76),rgb=lossRgb(t);d[i*4]=rgb[0];d[i*4+1]=rgb[1];d[i*4+2]=rgb[2];d[i*4+3]=Math.round(255*clamp(.11+t*.80,.11,.92));}x.putImageData(im,0,0);return c;
  }
  function drawPointAnchors(ctx,vp,points,side){
    ctx.save();ctx.lineWidth=1.2;ctx.strokeStyle='rgba(255,255,255,.86)';ctx.fillStyle=side==='red'?'rgba(153,27,27,.88)':'rgba(30,64,175,.88)';const vals=points.map(p=>p.value),hi=Math.max(1,percentile(vals,.92));for(const p of points){const q=vp.project(p.lng,p.lat),r=2.1+2.8*Math.sqrt(clamp(p.value/hi));ctx.beginPath();ctx.arc(q[0],q[1],r,0,Math.PI*2);ctx.fill();ctx.stroke();}ctx.restore();
  }
  function clusterHotspots(points,vp,cellPx=190,limit=7){
    const m=new Map();for(const p of points){const q=vp.project(p.lng,p.lat),gx=Math.round(q[0]/cellPx),gy=Math.round(q[1]/cellPx),k=`${gx},${gy}`,o=m.get(k)||{x:0,y:0,value:0,red:0,blue:0,n:0,kinds:new Set()};o.x+=q[0]*(p.value||1);o.y+=q[1]*(p.value||1);o.value+=p.value||0;o.red+=p.red||0;o.blue+=p.blue||0;o.n++;for(const z of p.kinds||[])o.kinds.add(z);m.set(k,o);}return[...m.values()].filter(o=>o.value>0).map(o=>({...o,x:o.x/o.value,y:o.y/o.value,kinds:[...o.kinds]})).sort((a,b)=>b.value-a.value).slice(0,limit);
  }
  function drawLossLabels(ctx,vp,points){
    const spots=clusterHotspots(points,vp,200,7);if(!spots.length)return;ctx.save();ctx.textAlign='left';for(const s of spots){const tag=s.kinds.includes('capital-pressure')||s.kinds.includes('capital-capture')?'首都战 ':s.kinds.some(k=>k.includes('encirc'))?'包围战 ':'';const txt=`${tag}${fmt(s.value)}  红${fmt(s.red)} / 蓝${fmt(s.blue)}`;ctx.font='700 13px system-ui';const tw=ctx.measureText(txt).width,x=clamp(s.x+10,8,vp.w-tw-24),y=clamp(s.y-10,26,vp.h-16);ctx.fillStyle='rgba(255,255,255,.94)';ctx.strokeStyle='rgba(15,23,42,.30)';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect?.(x-6,y-16,tw+12,23,6);if(!ctx.roundRect)ctx.rect(x-6,y-16,tw+12,23);ctx.fill();ctx.stroke();ctx.fillStyle='#172033';ctx.fillText(txt,x,y);}ctx.restore();
  }
  function drawTroopLabels(ctx,vp,points,side){
    const pseudo=points.map(p=>({...p,red:side==='red'?p.value:0,blue:side==='blue'?p.value:0})),spots=clusterHotspots(pseudo,vp,480,3);ctx.save();ctx.font='800 15px system-ui';ctx.textAlign='center';for(const s of spots){const txt=`${side==='red'?'红':'蓝'} ${fmt(s.value)}`,x=clamp(s.x,60,vp.w-60),y=clamp(s.y-16,30,vp.h-24);ctx.strokeStyle='rgba(255,255,255,.96)';ctx.lineWidth=5;ctx.strokeText(txt,x,y);ctx.fillStyle=side==='red'?'#7f1d1d':'#1e3a8a';ctx.fillText(txt,x,y);}ctx.restore();
  }

  let hdZoomFactor=1;
  function liveSituationZoomFactor(baseBounds){
    const state=getStore()?.getState?.()||{},map=state.mapInstance;
    if(!map||typeof map.getBounds!=='function')return hdZoomFactor||1;
    try{
      const mb=map.getBounds(),west=mb.getWest?.()??mb._sw?.lng,east=mb.getEast?.()??mb._ne?.lng,south=mb.getSouth?.()??mb._sw?.lat,north=mb.getNorth?.()??mb._ne?.lat;
      if(![west,east,south,north].every(Number.isFinite))return hdZoomFactor||1;
      let liveLng=east-west;while(liveLng<=0)liveLng+=360;liveLng=Math.min(360,liveLng);
      const liveLat=Math.max(.0001,north-south),baseLng=Math.max(.0001,baseBounds.maxLng-baseBounds.minLng),baseLat=Math.max(.0001,baseBounds.maxLat-baseBounds.minLat);
      const ratioLng=baseLng/liveLng,ratioLat=baseLat/liveLat;
      // Geometric mean preserves the user's perceived zoom even when the HD output aspect ratio differs from the live map.
      return clamp(Math.sqrt(Math.max(.0001,ratioLng*ratioLat)),.55,3.2);
    }catch{return hdZoomFactor||1;}
  }
  const analysisZoomByMode={cumulativeLoss:1.18};
  const analyzer={modal:null,canvas:null,mode:null,renderedZoom:1,renderToken:0,debounce:null};
  const modeLabels={cumulativeLoss:'累计伤亡图'};
  function currentAnalysisZoom(){return analysisZoomByMode[analyzer.mode]||1.05;}
  function setAnalysisZoom(v,preview=true){
    if(!analyzer.mode)return;const z=clamp(Number(v)||1,.78,2.25);analysisZoomByMode[analyzer.mode]=z;
    const label=analyzer.modal?.querySelector('[data-analysis-zoom-label]');if(label)label.textContent=`${Math.round(z*100)}%`;
    const slider=analyzer.modal?.querySelector('[data-analysis-zoom-range]');if(slider&&Math.abs(+slider.value-z)>.001)slider.value=z;
    if(analyzer.canvas)analyzer.canvas.style.transform='none';
  }
  function closeAnalysis(){clearTimeout(analyzer.debounce);analyzer.modal?.remove();analyzer.modal=null;analyzer.canvas=null;analyzer.mode=null;}
  function scheduleAnalysisRender(delay=260){clearTimeout(analyzer.debounce);analyzer.debounce=setTimeout(()=>renderAnalysis(analyzer.mode),delay);}
  async function renderAnalysis(mode){
    const store=getStore();if(!store||!analyzer.canvas||!mode)return;const token=++analyzer.renderToken,state=store.getState(),{history,index,frame}=currentFrame(state),frontPts=edgePoints(state,frame),owners=frameOwners(state,frame),w=3840,h=2400,c=analyzer.canvas;c.width=w;c.height=h;const ctx=c.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
    let loss=null,dataPoints=[],info='';
    loss=lossPoints(state,'cumulativeLoss',index);dataPoints=loss.points;
    info=`红方累计伤亡 ${fmt(loss.redTotal)}（单位实损已定位 ${fmt(loss.redLocated)}）· 蓝方累计伤亡 ${fmt(loss.blueTotal)}（单位实损已定位 ${fmt(loss.blueLocated)}）。热区只来自历史回放中单位兵力实际下降的位置，不再用占领、首都或停战线推测伤亡；无法定位的 ${fmt(loss.unlocated)} 人只计入统计。`;
    // Casualty maps always retain the complete theater as geographic context. Using only dense loss points can zoom
    // into an inland patch where a coastline-only offline base has no visible geometry, making the map look missing.
    const fallbackBounds=boundsFromOwners(state,owners),
          zoom=currentAnalysisZoom(),bounds=scaleBounds(fallbackBounds,Math.min(zoom,1.34)),vp=makeViewport(bounds,w,h,28),actualSource=await drawBaseMap(ctx,vp,exportMapSource);
    if(token!==analyzer.renderToken||!analyzer.canvas)return;
    drawVisualCountryBase(ctx,vp,.12);
    drawSmoothTerritories(ctx,vp,owners,.12,null,1.2);
    // Restore stable geographic context even in inland theaters: show the opening border beneath the loss field.
    drawPrewarBorders(ctx,vp,state);
    if(loss.points.length){
      const enc=loss.points.filter(p=>(p.kinds||[]).some(k=>k==='encircled-unit'||k==='encirclement-capture'||k==='capital-pressure'||k==='capital-capture')),encSet=new Set(enc),direct=loss.points.filter(p=>!encSet.has(p));
      if(direct.length){const fd=scalarField(vp,direct,{radius:118,scale:.36,capQ:.96,power:.92});ctx.save();ctx.globalAlpha=.84;ctx.drawImage(lossFieldCanvas(fd),0,0,w,h);ctx.restore();}
      if(enc.length){const fe=scalarField(vp,enc,{radius:178,scale:.36,capQ:.94,power:.82});ctx.save();ctx.globalAlpha=.98;ctx.drawImage(lossFieldCanvas(fe),0,0,w,h);ctx.restore();}
      drawLossLabels(ctx,vp,loss.points);
    }
    drawSmoothFrontline(ctx,vp,state,frame);drawCities(ctx,vp,state,14);
    drawTitle(ctx,vp,'累计伤亡图',`${frameDate(state,index)} · 开战至当前回放帧 · ${sourceLabel(actualSource)} · 仅单位实损记录定位 · 视野 ${Math.round(zoom*100)}%`,[{color:'rgba(220,38,38,.18)',label:'红方实际控制区'},{color:'rgba(37,99,235,.18)',label:'蓝方实际控制区'},{gradient:[[0,'#2563eb'],[.22,'#38bdf8'],[.43,'#facc15'],[.66,'#f97316'],[1,'#991b1b']],label:'蓝 = 低损失；黄/橙 = 高损失；深红 = 损失核心'},{color:'#ffffff',label:'只显示历史单位兵力实际下降位置；不再按占领区或边境推测伤亡'}]);
    if(!loss.points.length){ctx.save();ctx.fillStyle='rgba(255,255,255,.94)';ctx.strokeStyle='rgba(15,23,42,.24)';ctx.fillRect(w/2-390,h/2-72,780,144);ctx.strokeRect(w/2-390,h/2-72,780,144);ctx.textAlign='center';ctx.fillStyle='#334155';ctx.font='800 28px system-ui';ctx.fillText('当前累计伤亡图缺少足够可靠的可定位战损',w/2,h/2-10);ctx.font='500 16px system-ui';ctx.fillStyle='#64748b';ctx.fillText('未定位损失保留在统计中，不会强行摊到停战线附近',w/2,h/2+30);ctx.restore();}
    analyzer.renderedZoom=zoom;const selectedZoom=currentAnalysisZoom();c.style.transform='none';
    const infoEl=analyzer.modal?.querySelector('.ux-analysis-info');if(infoEl)infoEl.textContent=info;const sourceText=analyzer.modal?.querySelector('[data-source-status]');if(sourceText)sourceText.textContent=`当前底图：${sourceLabel(actualSource)}${actualSource!==exportMapSource?'（所选在线图源不可用，已回退）':''}`;const label=analyzer.modal?.querySelector('[data-analysis-zoom-label]');if(label)label.textContent=`${Math.round(selectedZoom*100)}%`;
  }
  function saveCanvasPng(canvas,name){
    const done=blob=>{if(!blob){const a=document.createElement('a');a.href=canvas.toDataURL('image/png');a.download=name;a.click();return;}const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1600);};try{canvas.toBlob(done,'image/png')}catch{done(null)}
  }
  function openAnalysis(mode){
    closeAnalysis();analyzer.mode=mode;const modal=document.createElement('div');modal.className='ux-analysis-modal';modal.innerHTML=`<div class="ux-analysis-card"><div class="ux-analysis-head"><div><strong>${modeLabels[mode]}</strong><span>独立高清生成 · 连续缩放预览 · 单位实损定位</span></div><button type="button" data-close aria-label="关闭">×</button></div><div class="ux-analysis-source"><span>底图</span><div class="ux-source-switch"><button type="button" data-export-map-source="offline">离线地图</button><button type="button" data-export-map-source="gaode">高德地图</button></div><small data-source-status></small></div><div class="ux-analysis-zoom"><span>战区缩放</span><div class="ux-analysis-zoom-controls"><button type="button" data-analysis-zoom-step="out">－</button><input data-analysis-zoom-range type="range" min="0.78" max="2.25" step="0.01" value="${currentAnalysisZoom()}"><b data-analysis-zoom-label>${Math.round(currentAnalysisZoom()*100)}%</b><button type="button" data-analysis-zoom-step="in">＋</button><button type="button" data-analysis-zoom-step="reset">重置</button></div></div><div class="ux-analysis-stage"><canvas></canvas><div class="ux-analysis-loading">正在按当前回放帧重建战况…</div></div><div class="ux-analysis-info"></div><div class="ux-analysis-actions"><button type="button" data-close>关闭</button><button type="button" data-save>保存高清 PNG</button></div></div>`;
    document.body.appendChild(modal);analyzer.modal=modal;analyzer.canvas=modal.querySelector('canvas');analyzer.renderedZoom=currentAnalysisZoom();setExportMapSource(exportMapSource);modal.querySelectorAll('[data-close]').forEach(b=>b.onclick=closeAnalysis);
    modal.querySelectorAll('[data-export-map-source]').forEach(b=>b.onclick=async()=>{setExportMapSource(b.dataset.exportMapSource);const loading=modal.querySelector('.ux-analysis-loading')||document.createElement('div');loading.className='ux-analysis-loading';loading.textContent='正在切换底图…';if(!loading.parentElement)modal.querySelector('.ux-analysis-stage').appendChild(loading);await renderAnalysis(mode);loading.remove();});
    const range=modal.querySelector('[data-analysis-zoom-range]');range.addEventListener('input',()=>{setAnalysisZoom(+range.value,true);scheduleAnalysisRender(320);});range.addEventListener('change',()=>scheduleAnalysisRender(40));
    modal.querySelectorAll('[data-analysis-zoom-step]').forEach(b=>b.onclick=()=>{const a=b.dataset.analysisZoomStep,base=currentAnalysisZoom(),next=a==='reset'?1.18:clamp(base+(a==='in'?.08:-.08),.78,2.25);setAnalysisZoom(next,true);scheduleAnalysisRender(90);});
    modal.querySelector('[data-save]').onclick=async()=>{if(Math.abs(currentAnalysisZoom()-analyzer.renderedZoom)>.005)await renderAnalysis(mode);saveCanvasPng(analyzer.canvas,`${modeLabels[mode]}_${Date.now()}.png`);};
    renderAnalysis(mode).finally(()=>modal.querySelector('.ux-analysis-loading')?.remove());
  }


  // ---------- narrow simulation guards: topology-safe capture; zero territory ends war ----------
  function recomputeFrontlineEdges(cells){return window.__SIM_FULL_FRONTLINE__(cells);}
  function liveTroops(state,side){
    const v=Number(state?.[side]?.activeTroops);if(Number.isFinite(v))return Math.max(0,v);
    let sum=0;for(const u of state?.[side]?.units||[]){if(u?.status==='destroyed')continue;sum+=Math.max(0,+u?.strength||0);}return sum;
  }
  function strategicPower(state,side){
    const isRed=side==='red',s=state?.[side]||{},ga=state?.geminiAssessment||{};
    const score=Math.max(.01,Number(isRed?ga.redScore:ga.blueScore)||100);
    if(ga.presetVersion&&window.__V123_MATCHUP__)return window.__V123_MATCHUP__.effective(score,s);
    const live=Math.max(0,liveTroops(state,side));
    const input=Math.max(0,Number(isRed?state?.localRedTroops:state?.localBlueTroops)||0);
    const reserveInput=Math.max(0,Number(isRed?state?.localRedReserves:state?.localBlueReserves)||0);
    const reserve=Math.max(0,Number(s.reserveTroops)||0);
    const troopBase=Math.max(live,input,1)+Math.max(reserve,reserveInput)*.22;
    const morale=clamp(Number(s.morale)||1,.45,1.55),logistics=clamp(Number(s.logistics)||1,.35,1.55);
    return troopBase*(score/100)*morale*logistics;
  }
  function inputStrategicPower(state,side){
    const isRed=side==='red',s=state?.[side]||{},ga=state?.geminiAssessment||{};
    const score=Math.max(.01,Number(isRed?ga.redScore:ga.blueScore)||100);
    if(ga.presetVersion&&window.__V123_MATCHUP__)return score;
    const input=Math.max(0,Number(isRed?state?.localRedTroops:state?.localBlueTroops)||0);
    const initial=Math.max(0,Number(s.initialActiveTroops)||0);
    const live=Math.max(0,Number(s.activeTroops)||0);
    const reserveInput=Math.max(0,Number(isRed?state?.localRedReserves:state?.localBlueReserves)||0);
    const reserve=Math.max(0,Number(s.reserveTroops)||0);
    const troopBase=Math.max(input,initial,live,1)+Math.max(reserveInput,reserve)*.18;
    return troopBase*score;
  }
  function absoluteInputDominant(state){
    const r=inputStrategicPower(state,'red'),b=inputStrategicPower(state,'blue'),ratio=r/Math.max(1,b);
    if(ratio>=6)return'red';if(ratio<=1/6)return'blue';return null;
  }
  function unitStrengthMap(state,side){
    const m=new Map();for(const u of state?.[side]?.units||[]){if(u?.status==='destroyed'||!(+u?.strength>0)||!u?.cellId)continue;const id=String(u.cellId).split(':')[0];m.set(id,(m.get(id)||0)+Math.max(0,+u.strength||0));}return m;
  }
  function localStrengthAround(seedIds,map,depth=2){
    if(!map?.size||!seedIds?.length)return 0;const seen=new Set(seedIds.map(String)),q=seedIds.map(id=>[String(id),0]);let sum=0;
    for(let i=0;i<q.length;i++){const[id,d]=q[i];sum+=map.get(id)||0;if(d>=depth)continue;for(const nb of h3Neighbors(id)){if(nb===id||seen.has(nb))continue;seen.add(nb);q.push([nb,d+1]);}}
    return sum;
  }
  function neighborOwners(cells,id){
    const out=[];for(const nb of h3Neighbors(id)){if(nb!==id)out.push(cells?.[nb]?.owner||null);}return out;
  }
  function setOwnerSafe(cells,id,owner,flag){
    if(!cells[id]) return; cells[id]={...cells[id],owner}; if(flag) cells[id][flag]=true;
  }
  function cellsBySide(cells,side){ const out=[]; for(const [id,c] of Object.entries(cells||{})) if(c?.owner===side) out.push(id); return out; }
  function enemyOf(side){ return side==='red'?'blue':'red'; }
  function componentFrom(cells,seed,allow){
    const q=[seed], seen=new Set([seed]), comp=[];
    for(let i=0;i<q.length;i++){const id=q[i]; if(!allow(id)) continue; comp.push(id); for(const nb of h3Neighbors(id)){ if(nb===id||seen.has(nb)||!allow(nb)) continue; seen.add(nb); q.push(nb);} }
    return comp;
  }
  function applyDominanceConstraints(cells,beforeOwners,changedBy,beforePower,unitMaps,revert,protectedNow){
    for(const side of ['red','blue']){
      const changed=changedBy[side];if(!changed?.size)continue;const enemy=enemyOf(side),globalRatio=beforePower[side]/Math.max(1,beforePower[enemy]);
      if(globalRatio>=.78)continue;const seen=new Set();
      for(const seed of changed){
        if(seen.has(seed)||revert.has(seed)||protectedNow.has(seed))continue;
        const comp=[],q=[seed];seen.add(seed);
        for(let i=0;i<q.length;i++){const id=q[i];if(revert.has(id))continue;comp.push(id);for(const nb of h3Neighbors(id)){if(nb===id||seen.has(nb)||!changed.has(nb)||revert.has(nb))continue;seen.add(nb);q.push(nb);}}
        if(!comp.length)continue;
        const localAtk=localStrengthAround(comp,unitMaps[side],2),localDef=localStrengthAround(comp,unitMaps[enemy],2),localRatio=localAtk/Math.max(250,localDef);
        let anchorCount=0,bridgeRisk=0,enemyPressure=0;
        for(const id of comp){const ns=h3Neighbors(id).filter(nb=>nb!==id);anchorCount+=ns.some(nb=>beforeOwners[nb]===side)?1:0;enemyPressure+=ns.reduce((n,nb)=>n+(cells?.[nb]?.owner===enemy),0);const oldFriendly=ns.reduce((n,nb)=>n+(beforeOwners[nb]===side),0),newFriendly=ns.reduce((n,nb)=>n+(cells?.[nb]?.owner===side),0);if(oldFriendly<=1&&newFriendly<=2)bridgeRisk++;}
        const avgEnemyPressure=enemyPressure/Math.max(1,comp.length),flimsy=anchorCount<=Math.max(1,Math.floor(comp.length*.5))||bridgeRisk>=Math.ceil(comp.length*.5)||avgEnemyPressure>=2.8;
        if(globalRatio<.06){comp.forEach(id=>revert.add(id));continue;}
        if(globalRatio<.12&&localRatio<4){comp.forEach(id=>revert.add(id));continue;}
        if(globalRatio<.22&&localRatio<2.6){comp.forEach(id=>revert.add(id));continue;}
        if(globalRatio<.38&&localRatio<1.8&&flimsy){comp.forEach(id=>revert.add(id));continue;}
        if(globalRatio<.58&&localRatio<1.28&&flimsy){comp.forEach(id=>revert.add(id));continue;}
      }
    }
  }
  function recordTopoChange(changeMap,id,oldOwner){ if(changeMap&&!changeMap.has(id)) changeMap.set(id,oldOwner); }
  function smoothFineGrid(cells,dominantSide=null,candidateIds=null,changeMap=null){
    let changed=false; const flips=[], ids=Array.isArray(candidateIds)?candidateIds:Object.keys(cells||{});
    for(const id of ids){ const c=cells?.[id],side=c?.owner; if(side!=='red'&&side!=='blue') continue; const enemy=enemyOf(side); if(dominantSide&&enemy!==dominantSide) continue; const ns=h3Neighbors(id).filter(nb=>nb!==id), friendly=ns.reduce((n,nb)=>n+(cells?.[nb]?.owner===side),0), hostile=ns.reduce((n,nb)=>n+(cells?.[nb]?.owner===enemy),0); if(hostile>=5&&friendly<=1) flips.push([id,enemy,side]); }
    for(const [id,owner,old] of flips){ recordTopoChange(changeMap,id,old); setOwnerSafe(cells,id,owner); changed=true; }
    return changed;
  }
  function closeEncirclementGaps(cells,dominantSide=null,candidateIds=null,changeMap=null){
    let changed=false; const flips=[], ids=Array.isArray(candidateIds)?candidateIds:Object.keys(cells||{});
    for(const id of ids){
      const c=cells?.[id],cur=c?.owner;if(cur!=='red'&&cur!=='blue')continue;
      for(const side of ['red','blue']){
        if(side===cur||(dominantSide&&side!==dominantSide))continue;
        const enemy=cur,ns=h3Neighbors(id).filter(nb=>nb!==id),friendly=ns.reduce((n,nb)=>n+(cells?.[nb]?.owner===side),0),hostile=ns.reduce((n,nb)=>n+(cells?.[nb]?.owner===enemy),0);
        const dominantClosure=dominantSide===side&&friendly>=3&&hostile<=2, normalClosure=friendly>=5||(friendly>=4&&hostile<=1);
        if(dominantClosure||normalClosure){flips.push([id,side,'_encirclementClosure',cur]);break;}
      }
    }
    for(const [id,owner,flag,old] of flips){recordTopoChange(changeMap,id,old);setOwnerSafe(cells,id,owner,flag);changed=true;}
    return changed;
  }
  function sweepEncircledPockets(cells,dominantSide=null,candidateIds=null,changeMap=null,sideCounts=null){
    let changed=false; const localIds=Array.isArray(candidateIds)?candidateIds:Object.keys(cells||{});
    for(const pocketSide of ['red','blue']){
      const enemy=enemyOf(pocketSide); if(dominantSide&&enemy!==dominantSide) continue;
      const sideCells=Math.max(1,sideCounts?.[pocketSide]||0), maxPocket=Math.min(18,Math.max(5,Math.round(sideCells*.012))), seen=new Set();
      for(const seed of localIds){
        if(seen.has(seed)||cells?.[seed]?.owner!==pocketSide)continue;
        const comp=[],q=[seed],localSeen=new Set([seed]);let overflow=false;
        for(let i=0;i<q.length;i++){
          const id=q[i];comp.push(id);if(comp.length>maxPocket){overflow=true;break;}
          for(const nb of h3Neighbors(id)){if(nb===id||localSeen.has(nb)||cells?.[nb]?.owner!==pocketSide)continue;localSeen.add(nb);q.push(nb);}
        }
        for(const id of localSeen)seen.add(id);
        if(overflow||!comp.length||comp.length>maxPocket)continue;
        const hq=pocketSide==='red'?window.__SIM_STORE__?.getState?.()?.red?.headquartersCell:window.__SIM_STORE__?.getState?.()?.blue?.headquartersCell;if(hq&&comp.includes(hq))continue;
        let boundaryEnemy=0,boundaryFriendly=0,touchMapEdge=0,pressure=0,deepCore=0,tightCells=0;
        for(const id of comp){
          const ns=h3Neighbors(id).filter(nb=>nb!==id);let localHostile=0,localFriendly=0;
          for(const nb of ns){const owner=cells?.[nb]?.owner;if(owner===enemy){boundaryEnemy++;localHostile++;}else if(owner===pocketSide){boundaryFriendly++;localFriendly++;}else touchMapEdge++;}
          if(localHostile>=5)deepCore++;if(localHostile>=4&&localFriendly<=2)tightCells++;pressure+=localHostile;
        }
        const avgPressure=pressure/Math.max(1,comp.length), enclosed=(boundaryEnemy>=Math.max(6,Math.round(comp.length*2.2))&&avgPressure>=3.2&&deepCore>=Math.max(1,Math.floor(comp.length*.2)))||(boundaryEnemy>=boundaryFriendly*2.1&&touchMapEdge<=Math.max(1,Math.floor(comp.length*.12))&&tightCells>=Math.max(1,Math.floor(comp.length*.35)));
        if(!enclosed)continue;
        const convertAll=comp.length<=4||(comp.length<=7&&avgPressure>=3.9)||(comp.length<=10&&avgPressure>=4.5&&deepCore>=2);
        if(convertAll){for(const id of comp){const old=cells[id]?.owner;recordTopoChange(changeMap,id,old);setOwnerSafe(cells,id,enemy,'_pocketSweep');}changed=true;continue;}
        for(const id of comp){const ns=h3Neighbors(id).filter(nb=>nb!==id),hostile=ns.reduce((n,nb)=>n+(cells?.[nb]?.owner===enemy),0),friendly=ns.reduce((n,nb)=>n+(cells?.[nb]?.owner===pocketSide),0);if(hostile>=4&&friendly<=2){const old=cells[id]?.owner;recordTopoChange(changeMap,id,old);setOwnerSafe(cells,id,enemy,'_pocketSweep');changed=true;}}
      }
    }
    return changed;
  }
  function recomputeCounts(cells){ let red=0,blue=0; for(const c of Object.values(cells||{})){ if(c?.owner==='red') red++; else if(c?.owner==='blue') blue++; } return {red,blue}; }
  function remainingForce(state,side){
    const s=state?.[side]||{};
    let units=0; for(const u of s.units||[]){ if(u?.status!=='destroyed') units+=Math.max(0,+u?.strength||0); }
    const usableReserve=s._reserveMobilizationLocked?0:Math.max(0,+s.reserveTroops||0);
    return Math.max(0,+s.activeTroops||0)+usableReserve+units;
  }
  function applyTroopDepletionOutcome(store,loser,winner){
    const state=store.getState();
    if(!state?.cells||state?.winner) return false;
    const cells={...state.cells},flipped=[];
    for(const [id,c] of Object.entries(cells)) if(c?.owner===loser){ cells[id]={...c,owner:winner}; flipped.push(id); }
    const counts=recomputeCounts(cells), frontlineEdges=recomputeFrontlineEdges(cells), history=[...(state.history||[])];
    const loserName=state?.[loser]?.countryName||loser, winnerName=state?.[winner]?.countryName||winner;
    const eventText=`【兵力耗尽】${loserName}剩余兵力归零，战争判定失败，其全部控制区并入${winnerName}。`;
    const wipeUnits=arr=>Array.isArray(arr)?arr.map(u=>({...u,strength:0,status:'destroyed'})):[];
    const loserUnits=wipeUnits(state?.[loser]?.units), winnerUnits=Array.isArray(state?.[winner]?.units)?state[winner].units:[];
    const prevFrame=history.length?history[history.length-1]:null;
    const finalFrame={...(prevFrame||{})};
    finalFrame.cellOwners={...((prevFrame&&prevFrame.cellOwners)||{})};
    for(const [id,c] of Object.entries(cells)) if(c?.owner) finalFrame.cellOwners[id]=c.owner;
    finalFrame.redCells=counts.red; finalFrame.blueCells=counts.blue; finalFrame.frontlineEdges=frontlineEdges; finalFrame.dailyEventText=eventText; finalFrame.lastTickCapturedCells=[...flipped];
    if(loser==='red'){ finalFrame.redActiveTroops=0; finalFrame.redReserveTroops=0; finalFrame.redUnits=loserUnits; finalFrame.blueUnits=winnerUnits; }
    else { finalFrame.blueActiveTroops=0; finalFrame.blueReserveTroops=0; finalFrame.blueUnits=loserUnits; finalFrame.redUnits=winnerUnits; }
    finalFrame.winner=winner; finalFrame.resultReason='兵力耗尽';
    const legalBefore={};
    for(const [id,c] of Object.entries(state.cells||{})) legalBefore[id]=c?.originalOwner||c?.initialOriginalOwner||c?.owner;
    finalFrame.cellOriginalOwners=legalBefore;
    history.push(finalFrame);
    // Always append an explicit post-war legal-boundary frame.  This makes replay/video
    // rebuild every annexed cell as homeland color instead of relying on incremental capture metadata.
    const integratedLegal={};
    for(const [id,c] of Object.entries(cells)) integratedLegal[id]=c?.owner||c?.originalOwner||c?.initialOriginalOwner;
    const integrationFrame={...finalFrame,tick:(+finalFrame.tick||+state.tick||0)+1,cellOriginalOwners:integratedLegal,lastTickCapturedCells:[],dailyEventText:`【领土确认】战后边界完成确认，${winnerName}实际控制区转为本土归属。`};
    history.push(integrationFrame);
    const loserState={...(state[loser]||{}),activeTroops:0,reserveTroops:0,units:loserUnits,controlledCells:loser==='red'?counts.red:counts.blue,surrendered:((state[loser]?.surrendered)||0)+1};
    const winnerState={...(state[winner]||{}),controlledCells:winner==='red'?counts.red:counts.blue};
    store.setState({
      cells, frontlineEdges, history,
      red: loser==='red'?loserState:winner==='red'?winnerState:state.red,
      blue: loser==='blue'?loserState:winner==='blue'?winnerState:state.blue,
      lastTickCapturedCells:[...flipped],
      winner, resultReason:'兵力耗尽', dailyEventText:eventText, status:'finished'
    });
    return true;
  }


  function repairOverwideSupplyIsolation(state){
    const cells=state?.cells||{};
    let cellsCopy=null, redCopy=null, blueCopy=null, changed=false;
    for(const side of ['red','blue']){
      const allIds=[]; for(const [id,c] of Object.entries(cells)) if(c?.owner===side) allIds.push(id);
      if(!allIds.length) continue;
      const disconnected=new Set(allIds.filter(id=>cells[id]?.supplyConnected===false));
      if(!disconnected.size) continue;
      const visited=new Set();
      const maxPocket=Math.min(18,Math.max(8,Math.round(allIds.length*.035)));
      const restored=new Set();
      for(const seed of disconnected){
        if(visited.has(seed)) continue;
        const comp=[],q=[seed]; visited.add(seed);
        for(let i=0;i<q.length;i++){
          const id=q[i]; comp.push(id);
          for(const nb of h3Neighbors(id)){
            if(nb===id||visited.has(nb)||!disconnected.has(nb)||cells?.[nb]?.owner!==side) continue;
            visited.add(nb);q.push(nb);
          }
        }
        let hostileEdges=0,friendlyEdges=0,tight=0,veryTight=0,openCells=0;
        const enemy=enemyOf(side);
        for(const id of comp){
          const ns=h3Neighbors(id).filter(nb=>nb!==id&&cells?.[nb]);
          let hostile=0,friendly=0;
          for(const nb of ns){
            const owner=cells[nb]?.owner;
            if(owner===enemy){hostile++;hostileEdges++;}
            else if(owner===side){friendly++; if(!disconnected.has(nb)) friendlyEdges++;}
          }
          if(hostile>=4)tight++;
          if(hostile>=5)veryTight++;
          if(hostile<=2)openCells++;
        }
        const avgHostile=hostileEdges/Math.max(1,comp.length);
        const huge=comp.length>maxPocket || comp.length/allIds.length>.08;
        const locallyClosed=avgHostile>=3.0 && tight>=Math.max(1,Math.ceil(comp.length*.30)) && openCells<=Math.floor(comp.length*.55);
        const definitelyPocket=!huge && locallyClosed && (veryTight>=1 || hostileEdges>=comp.length*3.4) && friendlyEdges===0;
        if(!definitelyPocket) comp.forEach(id=>restored.add(id));
      }
      if(!restored.size) continue;
      if(!cellsCopy) cellsCopy={...cells};
      for(const id of restored){
        const c=cellsCopy[id]; if(!c) continue;
        cellsCopy[id]={...c,supplyConnected:true,daysDisconnected:0};
      }
      const sideObj=state?.[side]||{}, units=(sideObj.units||[]).map(u=>{
        const id=String(u?.cellId||'').split(':')[0];
        if(!restored.has(id)||u?.status==='destroyed') return u;
        return {...u,supplyConnected:true,status:'active',daysIsolated:0};
      });
      if(side==='red') redCopy={...sideObj,units}; else blueCopy={...sideObj,units};
      changed=true;
    }
    return changed?{cells:cellsCopy||cells,red:redCopy||state.red,blue:blueCopy||state.blue}:null;
  }

  function revertAbsoluteWeakCounterattack(cells,dominantSide,beforeOwners,changedBy,revert){
    if(!dominantSide)return;const weak=enemyOf(dominantSide),changed=changedBy[weak]||new Set();
    // When the strategic-power gap is absolute (>= 8x), reject every new weak-side advance. This is intentionally independent of country area.
    for(const id of changed)revert.add(id);
    // Remove accumulated weak occupation inside the dominant side's original territory so rejected counterattacks cannot leave a twisted front behind.
    for(const [id,c] of Object.entries(cells||{})){if(c?.owner!==weak||c._pocketOwner===weak)continue;const orig=c.initialOriginalOwner||c.originalOwner;if(orig===dominantSide)setOwnerSafe(cells,id,dominantSide,'_dominanceCleanup');}
  }
  function graphDistanceLimited(cells,start,target,maxDepth=10){
    if(!start||!target)return Infinity;start=String(start).split(':')[0];target=String(target).split(':')[0];if(start===target)return 0;const q=[[start,0]],seen=new Set([start]);for(let i=0;i<q.length;i++){const[id,d]=q[i];if(d>=maxDepth)continue;for(const nb of h3Neighbors(id)){if(nb===id||seen.has(nb)||!cells?.[nb])continue;if(nb===target)return d+1;seen.add(nb);q.push([nb,d+1]);}}return Infinity;
  }
  function narrowCorridorDepth(cells,id,side,enemy,maxDepth=14,boardCore=null){
    id=String(id).split(':')[0];const q=[[id,0]],seen=new Set([id]);let best=maxDepth+1;
    for(let i=0;i<q.length;i++){
      const[cur,d]=q[i],meta=cells?.[cur];if(!meta||meta.owner!==side)continue;
      const orig=meta.initialOriginalOwner||meta.originalOwner,ns=h3Neighbors(cur).filter(nb=>nb!==cur&&cells?.[nb]),friendly=ns.filter(nb=>cells[nb]?.owner===side);
      if(cur!==id&&(orig===side||friendly.length>=3||boardCore?.(cur,side,2))){best=Math.min(best,d);continue;}
      if(d>=maxDepth)continue;
      for(const nb of friendly){if(seen.has(nb))continue;const nm=cells?.[nb],norig=nm?.initialOriginalOwner||nm?.originalOwner;if(norig!==enemy&&norig!==side)continue;seen.add(nb);q.push([nb,d+1]);}
    }
    return best;
  }
  function preventLongSalients(cells,beforeOwners,changedBy,revert,dominantSide=null,balanced=false){
    // V115: reuse a stable, board-relative core for the legacy depth guard.
    // This is a geometry check only: no new ownership proposal is generated.
    const boardCore=window.__V100_REGION_SHAPE__?.createCoreCheck?.(cells,h3Neighbors,id=>beforeOwners[id]===cells[id]?.owner?beforeOwners[id]:undefined);
    for(const side of ['red','blue']){
      const enemy=enemyOf(side),changed=changedBy[side]||new Set();
      for(const id of changed){
        if(revert.has(id))continue;
        const ns=h3Neighbors(id).filter(nb=>nb!==id&&cells?.[nb]),oldSupport=ns.reduce((n,nb)=>n+(beforeOwners[nb]===side),0),newSupport=ns.reduce((n,nb)=>n+(cells?.[nb]?.owner===side),0),enemyTouch=ns.reduce((n,nb)=>n+(cells?.[nb]?.owner===enemy),0);
        if(newSupport>=3)continue;
        const depth=narrowCorridorDepth(cells,id,side,enemy,18,boardCore),dominant=dominantSide===side;
        // A narrow spearhead can exist, but it cannot keep stretching for hundreds of kilometres.
        // Dominant armies get a little more freedom, but still need to widen the base before continuing.
        // V82: penetration is allowed again. Only stop a narrow salient after a clear
        // finite depth, rather than requiring broad side support from the first few cells.
        if(depth>=(balanced?5:dominant?14:11)&&oldSupport<=1&&newSupport<=2&&enemyTouch>=2){revert.add(id);continue;}
        if(depth>=(balanced?7:dominant?17:14)&&newSupport<=2)revert.add(id);
      }
    }
  }

  function homeTerritoryStats(state,side){
    const cells=state?.cells||{};let total=0,held=0;
    for(const c of Object.values(cells)){
      if(!c)continue;const orig=c.initialOriginalOwner||c.originalOwner;
      if(orig!==side)continue;total++;if(c.owner===side)held++;
    }
    if(!total)total=Math.max(0,+state?.[side]?.initialCellCount||0);
    if(total&&!held){
      // If older saves lack original-owner metadata, controlled cells are the safest fallback.
      const hasOrig=Object.values(cells).some(c=>(c?.initialOriginalOwner||c?.originalOwner)===side);
      if(!hasOrig)held=Math.min(total,Math.max(0,+state?.[side]?.controlledCells||0));
    }
    return{total,held,lossPct:total?clamp(1-held/total,0,1):0};
  }
  function scaleUnitStrengths(units,newTotal,oldTotal){
    const arr=Array.isArray(units)?units.map(u=>({...u})):[];
    const live=arr.filter(u=>u.status!=='destroyed'&&(+u.strength||0)>0);
    if(!live.length)return arr;
    const current=live.reduce((n,u)=>n+Math.max(0,+u.strength||0),0);
    const delta=Math.round(newTotal-oldTotal);
    if(delta>0){
      const base=Math.max(1,current);
      let used=0;
      live.forEach((u,i)=>{const add=i===live.length-1?delta-used:Math.max(0,Math.round(delta*Math.max(1,+u.strength||0)/base));u.strength=Math.max(0,(+u.strength||0)+add);used+=add;});
    }else if(delta<0){
      let cut=Math.min(current,-delta),left=cut,base=Math.max(1,current);
      live.forEach((u,i)=>{const take=i===live.length-1?left:Math.min(+u.strength||0,Math.max(0,Math.round(cut*Math.max(1,+u.strength||0)/base)));u.strength=Math.max(0,(+u.strength||0)-take);left-=take;if(u.strength<=0)u.status='destroyed';});
    }
    return arr;
  }
  function syncMemberManpower(sideObj,newActive,newReserve){
    const members=Array.isArray(sideObj?.members)?sideObj.members.map(m=>({...m})):null;
    if(!members?.length)return members;
    const activeBase=members.reduce((n,m)=>n+Math.max(0,+m.initialActiveTroops||+m.activeTroops||0),0)||1;
    const reserveBase=members.reduce((n,m)=>n+Math.max(0,+m.initialReserveTroops||+m.reserveTroops||0),0)||1;
    let aUsed=0,rUsed=0;
    for(let i=0;i<members.length;i++){
      const m=members[i],a0=Math.max(0,+m.initialActiveTroops||+m.activeTroops||0),r0=Math.max(0,+m.initialReserveTroops||+m.reserveTroops||0);
      const a=i===members.length-1?Math.max(0,newActive-aUsed):Math.max(0,Math.round(newActive*a0/activeBase));
      const r=i===members.length-1?Math.max(0,newReserve-rUsed):Math.max(0,Math.round(newReserve*r0/reserveBase));
      m.activeTroops=a;m.reserveTroops=r;aUsed+=a;rUsed+=r;
    }
    return members;
  }
  function applyReserveMobilization(store,before,after){
    if(!after?.cells)return;
    const patch={},notes={};
    const DAILY_MOBILIZATION_CAP=10000;
    for(const side of ['red','blue']){
      const enemy=side==='red'?'blue':'red',src=after?.[side]||{},foe=after?.[enemy]||{},prev=before?.[side]||{};
      let own={...src,units:Array.isArray(src.units)?src.units.map(u=>({...u})):[]};
      const bStat=homeTerritoryStats(before,side),aStat=homeTerritoryStats(after,side),loss=aStat.lossPct;
      const initialActive=Math.max(1,+own.initialActiveTroops||+prev.initialActiveTroops||+prev.activeTroops||+own.activeTroops||1),initialReserve=Math.max(0,+own.initialReserveTroops||+prev.initialReserveTroops||+prev.reserveTroops||+own.reserveTroops||0);

      // Explicit daily manpower ledger: previous front-line force + today's additions - today's reductions.
      // `src.activeTroops` is the base engine result after today's combat/surrender changes but before reserve mobilization.
      const baseActive=Math.max(0,+prev.activeTroops||0);
      const engineActive=Math.max(0,+src.activeTroops||0);
      const engineIncrease=Math.max(0,engineActive-baseActive);
      const engineDecrease=Math.max(0,baseActive-engineActive);
      let active=engineActive,reserve=Math.max(0,+own.reserveTroops||0);

      if(aStat.total>0&&aStat.held<=0 || (+own.controlledCells||0)<=0){
        const collapseActive=active;
        const collapseReserve=reserve;
        active=0;reserve=0;
        own.units=own.units.map(u=>({...u,strength:0,status:'destroyed'}));
        notes[side]={
          mobilized:0,extraAttrition:collapseActive,reserveAttrition:collapseReserve,lossPct:1,
          baseActive,engineIncrease,engineDecrease,dailyIncrease:engineIncrease,dailyDecrease:engineDecrease+collapseActive,finalActive:0,
          territoryMobilizationMultiplier:0,mobilizationLocked:true
        };
      }else{
        // Smooth two-stage territory-loss manpower curve:
        // 40%-60% loss: reserve call-up speed falls linearly from normal to zero.
        // 60%-100% loss: unrecorded field-force/reserve disintegration rises linearly from zero
        // to the existing maximum collapse intensity, avoiding a sudden threshold jump.
        let extra=0,reserveAttrition=0;
        if(loss>=.60){
          const collapse=clamp((loss-.60)/.40,0,1);
          const activeRate=collapse*.18;  // 0% -> 18% per day, linear from 60% to 100% loss
          const reserveRate=collapse*.15; // 0% -> 15% per day, linear from 60% to 100% loss
          extra=Math.min(active,Math.max(0,Math.round(active*activeRate)));
          reserveAttrition=Math.min(reserve,Math.max(0,Math.round(reserve*reserveRate)));
          if(extra>0){const oldActive=active;active=Math.max(0,active-extra);own.units=scaleUnitStrengths(own.units,active,oldActive);}
          if(reserveAttrition>0)reserve=Math.max(0,reserve-reserveAttrition);
        }

        let mobilized=0,territoryMult=1;
        // Territory-loss mobilization curve:
        // <40%: normal call-up (the existing <=10% emergency bonus is retained).
        // 40%-60%: linearly slows from 100% to zero; >=60%: no new reserve call-up.
        if(loss<.10)territoryMult=1.10;
        else if(loss<.40)territoryMult=1;
        else if(loss<.60)territoryMult=clamp((.60-loss)/.20,0,1);
        else territoryMult=0;

        if(reserve>0&&territoryMult>0){
          const ownScore=Math.max(25,+after?.geminiAssessment?.[side+'Score']||+own.firepower||100),enemyScore=Math.max(25,+after?.geminiAssessment?.[enemy+'Score']||+foe.firepower||100);
          const enemyActive=Math.max(1,+foe.activeTroops||1),reserveMass=.65+.75*clamp((Math.log10(initialReserve+10)-4)/3,0,1);
          const depletion=clamp(initialActive/Math.max(active,initialActive*.20),.78,2.15),enemyPressure=clamp(Math.sqrt(enemyActive/Math.max(active,initialActive*.12)),.70,2.0),scorePressure=clamp(Math.sqrt(enemyScore/ownScore),.75,1.45);
          const sizeFactor=clamp(1.16-Math.log10(Math.max(10,aStat.total||own.initialCellCount||10))*.075,.76,1.08);
          const comfortablyStrong=(active>enemyActive*1.25&&ownScore>=enemyScore*1.05)?0.66:1;
          let rate=.0055*reserveMass*Math.sqrt(depletion*enemyPressure*scorePressure)*sizeFactor*comfortablyStrong;
          rate*=territoryMult;
          rate=clamp(rate,0,.024);
          const capacity=Math.min(DAILY_MOBILIZATION_CAP,Math.max(500,Math.round(initialActive*.028)));
          mobilized=Math.min(reserve,DAILY_MOBILIZATION_CAP,capacity,Math.max(0,Math.round(initialReserve*rate)));
          if(mobilized>0){const oldActive=active;active+=mobilized;reserve-=mobilized;own.units=scaleUnitStrengths(own.units,active,oldActive);}
        }
        if(loss>=.60)mobilized=0; // explicit zero-addition state at/after the cutoff

        const dailyIncrease=engineIncrease+mobilized;
        const dailyDecrease=engineDecrease+extra;
        // Recalculate from the ledger so UI/video history always means prior force + today's additions - today's reductions.
        active=Math.max(0,Math.round(baseActive+dailyIncrease-dailyDecrease));
        notes[side]={
          mobilized,extraAttrition:extra,reserveAttrition,lossPct:loss,
          baseActive,engineIncrease,engineDecrease,dailyIncrease,dailyDecrease,finalActive:active,
          territoryMobilizationMultiplier:territoryMult,mobilizationLocked:loss>=.60,netGrowthBlocked:loss>=.60
        };
      }
      own.activeTroops=Math.round(active);own.reserveTroops=Math.round(reserve);own._reserveMobilizationLocked=loss>=.60||aStat.held<=0;own._reserveSurgeTurns=0;own._reserveSurgeBoost=0;own._lastHomeLossPct=loss;
      const members=syncMemberManpower(own,own.activeTroops,own.reserveTroops);if(members)own.members=members;
      patch[side]=own;
    }
    const history=[...(after.history||[])];
    if(history.length){
      const last={...history[history.length-1]};
      last.redActiveTroops=patch.red.activeTroops;last.redReserveTroops=patch.red.reserveTroops;last.redUnits=patch.red.units.map(u=>({...u}));last.redMembers=patch.red.members?.map(m=>({...m}));
      last.blueActiveTroops=patch.blue.activeTroops;last.blueReserveTroops=patch.blue.reserveTroops;last.blueUnits=patch.blue.units.map(u=>({...u}));last.blueMembers=patch.blue.members?.map(m=>({...m}));
      last.reserveMobilization={red:notes.red,blue:notes.blue};
      last.forceAccounting={
        red:{base:notes.red.baseActive,added:notes.red.dailyIncrease,reduced:notes.red.dailyDecrease,final:patch.red.activeTroops},
        blue:{base:notes.blue.baseActive,added:notes.blue.dailyIncrease,reduced:notes.blue.dailyDecrease,final:patch.blue.activeTroops}
      };
      history[history.length-1]=last;
    }
    store.setState({red:patch.red,blue:patch.blue,history});
  }

  function installSimulationGuards(){
    const store=getStore();if(!store)return;try{if(store.getState().disableCapitalPenetration===true)store.setState({disableCapitalPenetration:false});}catch{}const init=store.getState().initSimulation;if(typeof init==='function'&&!init.__uxInitResetV42){const wrappedInit=(...args)=>{try{closeAnalysis?.();}catch{};try{window.__SIM_FAST_RESET__?.();}catch{};try{store.setState({replayIndex:null,winner:null,resultReason:'',dailyEventText:'',lastTickCapturedCells:[],timelineMilestones:void 0,isEditMode:false,isCedeTerritoryMode:false,brushType:'paint',brushRadius:1,history:[],frontlineEdges:[],battleReport:null,disableCapitalPenetration:false});}catch{}const out=init(...args);if(out&&typeof out.then==='function')return out.then(v=>{try{store.setState({disableCapitalPenetration:false});}catch{}return v;});try{store.setState({disableCapitalPenetration:false});}catch{}return out};wrappedInit.__uxInitResetV42=true;store.setState({initSimulation:wrappedInit});}const current=store.getState().runTick;if(typeof current!=='function'||current.__uxTopologyGuardV42)return;
    const original=current;const wrapped=()=>{
      const before=store.getState();if(before.status!=='running'&&before.status!=='paused')return original();const uxGuardIds=window.__SIM_LOCAL_CHANGE_CELLS__?window.__SIM_LOCAL_CHANGE_CELLS__(before.cells,before.red,before.blue,before.lastTickCapturedCells||[],5):Object.keys(before.cells||{}),beforeOwners=Object.create(null);for(const id in (before.cells||{}))beforeOwners[id]=before.cells[id]?.owner;const beforeLanding=new Map();for(const id in (before.cells||{})){const c=before.cells[id];if(c?.isLandingCell)beforeLanding.set(id,{isLandingCell:c.isLandingCell,landingOwner:c.landingOwner,isMainlandLanding:c.isMainlandLanding,landingOriginCell:c.landingOriginCell,_landingTick:c._landingTick});}
      original();let after=store.getState();if(!after?.cells||after.tick===before.tick)return;
      const supplyRepair=window.__V100_GAME_RESOURCE__?null:repairOverwideSupplyIsolation(after);
      if(supplyRepair){store.setState(supplyRepair);after=store.getState();}
      const beforePower={red:strategicPower(before,'red'),blue:strategicPower(before,'blue')},unitMaps={red:unitStrengthMap(before,'red'),blue:unitStrengthMap(before,'blue')};
      // RC5: compare authoritative pre/post ownership, even outside the local display budget.
      const changedBy={red:new Set(),blue:new Set()},protectedNow=new Set(),freshLanding=new Set();
      for(const id in after.cells){const c=after.cells[id],now=c?.owner,old=beforeOwners[id];if(c?._encirclementClosure||c?._pocketSweep)protectedNow.add(id);if((now==='red'||now==='blue')&&old&&old!==now)changedBy[now].add(id);if(!before.disableLanding&&window.__V116_LANDING__?.fresh(c,id,old,after.tick)){freshLanding.add(id);protectedNow.add(id);}}
      const revert=new Set(),powerRatio=beforePower.red/Math.max(1,beforePower.blue),absoluteDominant=absoluteInputDominant(before)||(powerRatio>=8?'red':powerRatio<=1/8?'blue':null);
      for(const id of freshLanding)changedBy[after.cells[id].owner].delete(id);
      revertAbsoluteWeakCounterattack(after.cells,absoluteDominant,beforeOwners,changedBy,revert);
      for(const id of freshLanding){const c=after.cells[id];if(c.owner!==c.landingOwner){c.owner=c.landingOwner;delete c._dominanceCleanup;}revert.delete(id);}
      // V154: capital cells use the same ordinary region-shape guard as other grid cells.
      const uxBalancedShape=powerRatio>=1/1.55&&powerRatio<=1.55;preventLongSalients(after.cells,beforeOwners,changedBy,revert,absoluteDominant,uxBalancedShape);
      applyDominanceConstraints(after.cells,beforeOwners,changedBy,beforePower,unitMaps,revert,protectedNow);
      for(const side of ['red','blue']){
        const changed=changedBy[side];if(!changed.size)continue;const seen=new Set();
        for(const seed0 of changed){if(seen.has(seed0))continue;const comp=[],q=[seed0];seen.add(seed0);for(let i=0;i<q.length;i++){const id=q[i];comp.push(id);for(const nb of h3Neighbors(id)){if(nb===id||seen.has(nb)||!changed.has(nb))continue;seen.add(nb);q.push(nb);}}if(comp.some(id=>protectedNow.has(id)))continue;
          const anchored=comp.some(id=>h3Neighbors(id).some(nb=>nb!==id&&beforeOwners[nb]===side));if(!anchored){comp.forEach(id=>revert.add(id));continue;}
          const enemy=side==='red'?'blue':'red',globalRatio=beforePower[side]/Math.max(1,beforePower[enemy]);
          if(globalRatio<.48){const localAtk=localStrengthAround(comp,unitMaps[side],2),localDef=localStrengthAround(comp,unitMaps[enemy],2),localRatio=localAtk/Math.max(250,localDef),oldAnchorCells=new Set();for(const id of comp)for(const nb of h3Neighbors(id))if(nb!==id&&beforeOwners[nb]===side)oldAnchorCells.add(nb);let links=0;for(const id of comp)for(const nb of h3Neighbors(id))if(nb!==id&&changed.has(nb))links++;const compactness=links/Math.max(1,comp.length*2);const weakGlobal=globalRatio<.22,strongLocal=localRatio>=1.18&&localAtk>=120;const coherent=oldAnchorCells.size>=Math.max(2,Math.ceil(Math.sqrt(comp.length)*.75))&&compactness>=.42;if((weakGlobal&&!strongLocal)||(globalRatio<.34&&!strongLocal&&!coherent)||(comp.length<=2&&globalRatio<.55&&!strongLocal)){comp.forEach(id=>revert.add(id));continue;}}
          for(const id of comp){const ns=h3Neighbors(id).filter(nb=>nb!==id),oldFriendly=ns.reduce((n,nb)=>n+(beforeOwners[nb]===side),0),newFriendly=ns.reduce((n,nb)=>n+(after.cells?.[nb]?.owner===side),0),enemyCount=ns.reduce((n,nb)=>n+(after.cells?.[nb]?.owner&&after.cells[nb].owner!==side),0),degree=ns.reduce((n,nb)=>n+(changed.has(nb)?1:0),0);if(newFriendly===0||(!oldFriendly&&degree===0)||(!oldFriendly&&degree<=1&&newFriendly<=1&&enemyCount>=3)||(globalRatio<.40&&!oldFriendly&&newFriendly<=1)||(globalRatio<.28&&oldFriendly<2&&degree<=1))revert.add(id);}
        }
        for(let pass=0;pass<2;pass++){const add=[];for(const id of changed){if(revert.has(id)||protectedNow.has(id))continue;const ns=h3Neighbors(id).filter(nb=>nb!==id),touchOld=ns.some(nb=>beforeOwners[nb]===side),support=ns.reduce((n,nb)=>n+(!revert.has(nb)&&after.cells?.[nb]?.owner===side?1:0),0),changedSupport=ns.reduce((n,nb)=>n+(!revert.has(nb)&&changed.has(nb)?1:0),0);if(!touchOld&&support<=1&&changedSupport<=1)add.push(id);}if(!add.length)break;add.forEach(id=>revert.add(id));}
        const seenMicro=new Set();
        for(const seed of changed){if(revert.has(seed)||seenMicro.has(seed)||protectedNow.has(seed))continue;const comp=[],q=[seed];seenMicro.add(seed);for(let i=0;i<q.length;i++){const id=q[i];if(revert.has(id))continue;comp.push(id);for(const nb of h3Neighbors(id)){if(nb===id||revert.has(nb)||seenMicro.has(nb)||!changed.has(nb))continue;seenMicro.add(nb);q.push(nb);}}if(!comp.length||comp.some(id=>protectedNow.has(id)))continue;const borderSupport=comp.reduce((sum,id)=>sum+h3Neighbors(id).filter(nb=>nb!==id&&!revert.has(nb)&&after.cells?.[nb]?.owner===side).length,0),enemyPressure=comp.reduce((sum,id)=>sum+h3Neighbors(id).filter(nb=>nb!==id&&after.cells?.[nb]?.owner&&after.cells[nb].owner!==side).length,0);if(comp.length<=2&&borderSupport<=Math.max(2,comp.length)&&enemyPressure>=comp.length*3){comp.forEach(id=>revert.add(id));}}
      }
      // RC3: bounded game-board shape, before the existing synchronized rollback.
      if(window.__V98_INTEGRATION__?.cleanupStatus?.().active!==false&&window.__V100_REGION_SHAPE__){
        try{const uxShapeReject=window.__V100_REGION_SHAPE__.limitExtensions(after.cells,beforeOwners,changedBy,revert,h3Neighbors,{resolution:window.__SIM_GRID_PROFILE__?.resolution,balanced:uxBalancedShape});for(const id of uxShapeReject)revert.add(id);}catch(e){console.warn('RC3 shape check unavailable',e);}
      }
      for(const id of freshLanding){revert.delete(id);changedBy[after.cells[id].owner].add(id);}
      // Committed local cleanup is independent of ordinary shape pruning; do not resurrect cleared tiles.
      for(const id of protectedNow)if((after.cells[id]?._pocketSweep||after.cells[id]?._encirclementClosure)&&changedBy[after.cells[id].owner]?.has(id))revert.delete(id);
      window.__V98_INTEGRATION__?.noteOwnershipAudit?.(changedBy.red.size+changedBy.blue.size,revert.size);
      let cells=after.cells,redCells=Number(after.red?.controlledCells)||0,blueCells=Number(after.blue?.controlledCells)||0,history=after.history||[],lastTick=after.lastTickCapturedCells||[];
      if(revert.size){cells={...after.cells};for(const id of revert)if(cells[id]){const cur=cells[id].owner,old=beforeOwners[id]||(cur==='red'?'blue':'red');if(cur!==old){if(cur==='red')redCells--;else if(cur==='blue')blueCells--;if(old==='red')redCells++;else if(old==='blue')blueCells++;}cells[id]={...cells[id],owner:old};if(beforeLanding.has(id))Object.assign(cells[id],beforeLanding.get(id));}lastTick=lastTick.filter(v=>!revert.has(String(v).split(':')[0]));const frontlineEdges=window.__SIM_FAST_UPDATE_FRONTLINE__?window.__SIM_FAST_UPDATE_FRONTLINE__(after.frontlineEdges,cells,[...revert]):recomputeFrontlineEdges(cells);history=[...history];if(history.length){const last={...history[history.length-1]},owners={...(last.cellOwners||{})};for(const id of revert)owners[id]=beforeOwners[id]||(after.cells?.[id]?.owner==='red'?'blue':'red');last.cellOwners=owners;last.redCells=redCells;last.blueCells=blueCells;last.frontlineEdges=frontlineEdges;last.lastTickCapturedCells=(last.lastTickCapturedCells||[]).filter(v=>!revert.has(String(v).split(':')[0]));history[history.length-1]=last;}store.setState({cells,frontlineEdges,red:{...after.red,controlledCells:redCells},blue:{...after.blue,controlledCells:blueCells},lastTickCapturedCells:lastTick,history});after=store.getState();}
      cells=after.cells||cells;
      const dominanceSide=absoluteDominant||(beforePower.red>=beforePower.blue*5?'red':beforePower.blue>=beforePower.red*5?'blue':null);
      const uxTopoChanged=new Map(),uxTopoSeeds=[...(after.lastTickCapturedCells||[]),...changedBy.red,...changedBy.blue],uxTopoCandidates=window.__SIM_LOCAL_CHANGE_CELLS__?window.__SIM_LOCAL_CHANGE_CELLS__(cells,after.red,after.blue,uxTopoSeeds,5):Object.keys(cells||{});let topoMutated=uxTopoCandidates.some(id=>cells?.[id]?._dominanceCleanup);
      // V99: optional A/B comparison; default keeps all legacy game rules.
      if(window.__V98_INTEGRATION__?.cleanupStatus?.().active!==false){
      if(window.__V100_REGION_SHAPE__?.pocketTracker){
        // V143: the core owns pocket clearing; refresh only, after all ownership rollbacks.
        window.__V100_REGION_SHAPE__.pocketTracker(cells,h3Neighbors,{red:after.red,blue:after.blue},after.tick);
      }else if(window.__V100_REGION_SHAPE__){
        try{
          const uxProtected=[after.red?.headquartersCell,after.blue?.headquartersCell,after.red?.capitalCell,after.blue?.capitalCell,...freshLanding].filter(Boolean).map(v=>String(v).split(':')[0]);
          const uxClosed=window.__V100_REGION_SHAPE__.closedRegions(cells,h3Neighbors,{resolution:window.__SIM_GRID_PROFILE__?.resolution,seedIds:uxTopoCandidates,recentIds:(after.lastTickCapturedCells||[]).map(v=>String(v).split(':')[0]),protectedIds:uxProtected});
          for(const region of uxClosed)for(const id of region.ids){recordTopoChange(uxTopoChanged,id,cells[id].owner);setOwnerSafe(cells,id,region.to,'_pocketSweep');topoMutated=true;}
        }catch(e){console.warn('RC3 closed-region check unavailable',e);}
      }else{
      for(let pass=0; pass<(absoluteDominant?4:3); pass++) topoMutated = closeEncirclementGaps(cells,dominanceSide,uxTopoCandidates,uxTopoChanged) || topoMutated;
      for(let pass=0; pass<(absoluteDominant?5:3); pass++) topoMutated = sweepEncircledPockets(cells,dominanceSide,uxTopoCandidates,uxTopoChanged,{red:after.red?.controlledCells||0,blue:after.blue?.controlledCells||0}) || topoMutated;
      for(let pass=0; pass<(absoluteDominant?2:1); pass++) topoMutated = smoothFineGrid(cells,dominanceSide,uxTopoCandidates,uxTopoChanged) || topoMutated;
      }
      }
      if(topoMutated){ let counts={red:Number(after.red?.controlledCells)||0,blue:Number(after.blue?.controlledCells)||0};for(const [id,old] of uxTopoChanged){const now=cells?.[id]?.owner;if(old===now)continue;if(old==='red')counts.red--;else if(old==='blue')counts.blue--;if(now==='red')counts.red++;else if(now==='blue')counts.blue++;}const uxTopoIds=[...uxTopoChanged.keys()],frontlineEdges=window.__SIM_FAST_UPDATE_FRONTLINE__?window.__SIM_FAST_UPDATE_FRONTLINE__(after.frontlineEdges,cells,uxTopoIds):recomputeFrontlineEdges(cells);history=[...(after.history||[])];lastTick=[...(after.lastTickCapturedCells||[])];const uxSeen=new Set(lastTick.map(v=>String(v).split(':')[0]));for(const id of uxTopoIds)if(!uxSeen.has(id)){lastTick.push(id);uxSeen.add(id);}if(history.length){const last={...history[history.length-1],cellOwners:{...((history[history.length-1]||{}).cellOwners||{})}};for(const id of uxTopoIds)if(cells?.[id]?.owner)last.cellOwners[id]=cells[id].owner;last.redCells=counts.red;last.blueCells=counts.blue;last.frontlineEdges=frontlineEdges;last.lastTickCapturedCells=lastTick;history[history.length-1]=last;}store.setState({cells:{...cells},frontlineEdges,history,lastTickCapturedCells:lastTick,red:{...after.red,controlledCells:counts.red},blue:{...after.blue,controlledCells:counts.blue}});after=store.getState();cells=after.cells||cells;}
      redCells=Number(after.red?.controlledCells)||0;blueCells=Number(after.blue?.controlledCells)||0;
      const uxCleanup=new Set([...uxGuardIds,...uxTopoCandidates,...changedBy.red,...changedBy.blue,...(after.lastTickCapturedCells||[]).map(v=>String(v).split(':')[0])]);for(const id of uxCleanup){const c=after.cells?.[id];if(c){delete c._encirclementClosure;delete c._pocketSweep;delete c._dominanceCleanup;if(c.isLandingCell&&c.landingOwner&&c.landingOwner!==c.owner)window.__V116_LANDING__?.clear(c);}}
      applyReserveMobilization(store,before,after);after=store.getState();
      if(window.__V100_GAME_RESOURCE__){
        const uxResource=window.__V100_GAME_RESOURCE__;
        const uxCells=after.cells;
        if(revert.size||topoMutated)uxResource.refresh(uxCells,h3Neighbors,uxResource.refreshState(after),after.tick);
        const uxRed={...after.red,units:(after.red.units||[]).map(u=>({...u}))},uxBlue={...after.blue,units:(after.blue.units||[]).map(u=>({...u}))};
        uxResource.syncUnits(uxCells,uxRed);uxResource.syncUnits(uxCells,uxBlue);
        const uxHistory=[...(after.history||[])];
        if(uxHistory.length){const i=uxHistory.length-1;uxHistory[i]={...uxHistory[i],redUnits:uxRed.units.map(u=>({...u})),blueUnits:uxBlue.units.map(u=>({...u}))};}
        store.setState({red:uxRed,blue:uxBlue,history:uxHistory});after=store.getState();
      }
      const redRemain=remainingForce(after,'red'), blueRemain=remainingForce(after,'blue');
      if(!after.winner){
        if(redRemain<=1 && blueRemain>1){ applyTroopDepletionOutcome(store,'red','blue'); after=store.getState(); }
        else if(blueRemain<=1 && redRemain>1){ applyTroopDepletionOutcome(store,'blue','red'); after=store.getState(); }
      }
      if(after.status==='running'||after.status==='paused'){
        if((redCells===0&&blueCells>0)||(blueCells===0&&redCells>0))(after.endWarWithResult||store.getState().endWarWithResult)?.('maintain');
      }
    };wrapped.__uxTopologyGuardV42=true;store.setState({runTick:wrapped});
  }

  // ---------- replay entrances only ----------
  function findReplayPanel(){
    const marker=all('span,div,h2,h3').find(el=>norm(el.textContent)==='战局时间线回放');if(!marker)return null;let p=marker;for(let i=0;i<9&&p&&p!==document.body;i++,p=p.parentElement){if(p.classList?.contains('fixed')||p.querySelector?.('button')){if(/导出视频/.test(norm(p.textContent)))return p;}}return marker.closest?.('.fixed')||marker.parentElement;
  }
  function replayTools(){
    const panel=findReplayPanel();if(!panel)return;if(panel.querySelector('#ux-replay-cumulative-btn'))return;
    const imageBtn=all('button',panel).find(b=>norm(b.textContent).includes('导出视频'));
    const host=imageBtn?.parentElement||all('div',panel).find(d=>d.querySelector?.('button')&&/报告详情|导出视频|高清时局图/.test(norm(d.textContent)))||panel;
    const b=document.createElement('button');b.id='ux-replay-cumulative-btn';b.type='button';b.textContent='累计伤亡图';
    if(imageBtn?.className)b.className=imageBtn.className;
    b.style.cssText='position:static;display:inline-flex;align-items:center;justify-content:center;min-height:34px;padding:8px 12px;border-radius:12px;border:1px solid rgba(251,191,36,.55);background:rgba(245,158,11,.18);color:#fcd34d;font-weight:900;font-size:10px;line-height:1;cursor:pointer;pointer-events:auto;white-space:nowrap;';
    b.onclick=()=>openAnalysis('cumulativeLoss');
    try{host.style.flexWrap='wrap';host.style.overflow='visible';}catch{}
    if(imageBtn&&imageBtn.nextSibling)host.insertBefore(b,imageBtn.nextSibling);else host.appendChild(b);
  }

  function cleanupHdArtifacts(){
    for(const id of ['ux-hd-status','ux-hd-preview-host','ux-hd-actions','ux-hd-zoom','ux-hd-map-source','ux-hd-exit']){
      document.getElementById(id)?.remove();
    }
    document.querySelectorAll('.ux-hd-modal').forEach(el=>el.classList.remove('ux-hd-modal'));
  }


  // Battle report / battle schematic remain entirely native to the uploaded package.

  let queued=false;function install(){replayTools();cleanupHdArtifacts();installSimulationGuards();}function queue(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;install();});}
  new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1){const t=norm(n.textContent);if(/战局时间线回放|高清时局图|生成战区时局图|下载高清时局图/.test(t)){queue();return;}}}).observe(document.documentElement,{subtree:true,childList:true});
  document.addEventListener('DOMContentLoaded',queue,{once:true});
  setTimeout(queue,260);setTimeout(queue,1100);setTimeout(queue,2600);
})();


  // ---------- v39 post-fixes: casualty box flags + offline high-latitude source sanitizing ----------
  function getStore(){
    return window.__SIM_STORE__ && typeof window.__SIM_STORE__.getState==='function' ? window.__SIM_STORE__ : null;
  }
  function drawRoundRect(ctx,x,y,w,h,r){
    ctx.beginPath();
    if(typeof ctx.roundRect==='function')ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);
  }
  const ISO3_TO_ISO2 = {"AND": "AD", "ARE": "AE", "AFG": "AF", "ATG": "AG", "AIA": "AI", "ALB": "AL", "ARM": "AM", "AGO": "AO", "ATA": "AQ", "ARG": "AR", "ASM": "AS", "AUT": "AT", "AUS": "AU", "ABW": "AW", "ALA": "AX", "AZE": "AZ", "BIH": "BA", "BRB": "BB", "BGD": "BD", "BEL": "BE", "BFA": "BF", "BGR": "BG", "BHR": "BH", "BDI": "BI", "BEN": "BJ", "BLM": "BL", "BMU": "BM", "BRN": "BN", "BOL": "BO", "BES": "BQ", "BRA": "BR", "BHS": "BS", "BTN": "BT", "BVT": "BV", "BWA": "BW", "BLR": "BY", "BLZ": "BZ", "CAN": "CA", "CCK": "CC", "COD": "CD", "CAF": "CF", "COG": "CG", "CHE": "CH", "CIV": "CI", "COK": "CK", "CHL": "CL", "CMR": "CM", "CHN": "CN", "COL": "CO", "CRI": "CR", "CUB": "CU", "CPV": "CV", "CUW": "CW", "CXR": "CX", "CYP": "CY", "CZE": "CZ", "DEU": "DE", "DJI": "DJ", "DNK": "DK", "DMA": "DM", "DOM": "DO", "DZA": "DZ", "ECU": "EC", "EST": "EE", "EGY": "EG", "ESH": "EH", "ERI": "ER", "ESP": "ES", "ETH": "ET", "FIN": "FI", "FJI": "FJ", "FLK": "FK", "FSM": "FM", "FRO": "FO", "FRA": "FR", "GAB": "GA", "GBR": "GB", "GRD": "GD", "GEO": "GE", "GUF": "GF", "GGY": "GG", "GHA": "GH", "GIB": "GI", "GRL": "GL", "GMB": "GM", "GIN": "GN", "GLP": "GP", "GNQ": "GQ", "GRC": "GR", "SGS": "GS", "GTM": "GT", "GUM": "GU", "GNB": "GW", "GUY": "GY", "HKG": "HK", "HMD": "HM", "HND": "HN", "HRV": "HR", "HTI": "HT", "HUN": "HU", "IDN": "ID", "IRL": "IE", "ISR": "IL", "IMN": "IM", "IND": "IN", "IOT": "IO", "IRQ": "IQ", "IRN": "IR", "ISL": "IS", "ITA": "IT", "JEY": "JE", "JAM": "JM", "JOR": "JO", "JPN": "JP", "KEN": "KE", "KGZ": "KG", "KHM": "KH", "KIR": "KI", "COM": "KM", "KNA": "KN", "PRK": "KP", "KOR": "KR", "KWT": "KW", "CYM": "KY", "KAZ": "KZ", "LAO": "LA", "LBN": "LB", "LCA": "LC", "LIE": "LI", "LKA": "LK", "LBR": "LR", "LSO": "LS", "LTU": "LT", "LUX": "LU", "LVA": "LV", "LBY": "LY", "MAR": "MA", "MCO": "MC", "MDA": "MD", "MNE": "ME", "MAF": "MF", "MDG": "MG", "MHL": "MH", "MKD": "MK", "MLI": "ML", "MMR": "MM", "MNG": "MN", "MAC": "MO", "MNP": "MP", "MTQ": "MQ", "MRT": "MR", "MSR": "MS", "MLT": "MT", "MUS": "MU", "MDV": "MV", "MWI": "MW", "MEX": "MX", "MYS": "MY", "MOZ": "MZ", "NAM": "NA", "NCL": "NC", "NER": "NE", "NFK": "NF", "NGA": "NG", "NIC": "NI", "NLD": "NL", "NOR": "NO", "NPL": "NP", "NRU": "NR", "NIU": "NU", "NZL": "NZ", "OMN": "OM", "PAN": "PA", "PER": "PE", "PYF": "PF", "PNG": "PG", "PHL": "PH", "PAK": "PK", "POL": "PL", "SPM": "PM", "PCN": "PN", "PRI": "PR", "PSE": "PS", "PRT": "PT", "PLW": "PW", "PRY": "PY", "QAT": "QA", "REU": "RE", "ROU": "RO", "SRB": "RS", "RUS": "RU", "RWA": "RW", "SAU": "SA", "SLB": "SB", "SYC": "SC", "SDN": "SD", "SWE": "SE", "SGP": "SG", "SHN": "SH", "SVN": "SI", "SJM": "SJ", "SVK": "SK", "SLE": "SL", "SMR": "SM", "SEN": "SN", "SOM": "SO", "SUR": "SR", "SSD": "SS", "STP": "ST", "SLV": "SV", "SXM": "SX", "SYR": "SY", "SWZ": "SZ", "TCA": "TC", "TCD": "TD", "ATF": "TF", "TGO": "TG", "THA": "TH", "TJK": "TJ", "TKL": "TK", "TLS": "TL", "TKM": "TM", "TUN": "TN", "TON": "TO", "TUR": "TR", "TTO": "TT", "TUV": "TV", "TWN": "TW", "TZA": "TZ", "UKR": "UA", "UGA": "UG", "UMI": "UM", "USA": "US", "URY": "UY", "UZB": "UZ", "VAT": "VA", "VCT": "VC", "VEN": "VE", "VGB": "VG", "VIR": "VI", "VNM": "VN", "VUT": "VU", "WLF": "WF", "WSM": "WS", "YEM": "YE", "MYT": "YT", "ZAF": "ZA", "ZMB": "ZM", "ZWE": "ZW"};
  function invertLookupIso2(value){
    const s=String(value||'').trim().toUpperCase();
    if(!s) return '';
    if(s.length===2) return s;
    return ISO3_TO_ISO2[s] || '';
  }
  function getSideMembers(side){
    const state=getStore()?.getState?.()||{};
    const obj=state?.[side]||{};
    const out=[];
    const pushMember=(m)=>{
      if(!m) return;
      const iso3=String(m.iso3||m.iso2||'').trim().toUpperCase();
      const iso2=invertLookupIso2(m.iso2||m.iso3||'');
      const mc=(typeof window.Mc==='function'?window.Mc:null);
      const countryName=m.countryName||m.name||(mc?mc(iso3):iso3)||iso3;
      if(iso3||iso2||countryName) out.push({iso3,iso2,countryName});
    };
    if(Array.isArray(obj.members) && obj.members.length) obj.members.forEach(pushMember);
    else if(obj.iso3){
      String(obj.iso3).split(',').map(v=>v.trim()).filter(Boolean).forEach(v=>pushMember({iso3:v}));
    } else if(obj.iso2){
      String(obj.iso2).split(',').map(v=>v.trim()).filter(Boolean).forEach(v=>pushMember({iso2:v}));
    }
    const seen=new Set();
    return out.filter(m=>{ const k=`${m.iso3}|${m.iso2}`; if(seen.has(k)) return false; seen.add(k); return true; });
  }
  function flagEmoji(code){
    return '';
  }
  const __flatFlagCache=new Map();
  function flagUrlForIso2(iso2){
    const code=String(iso2||'').trim().toLowerCase();
    if(!/^[a-z]{2}$/.test(code)) return '';
    return `https://flagcdn.com/w160/${code}.png`;
  }
  function getFlatFlagAsset(member){
    const iso2=(member?.iso2||invertLookupIso2(member?.iso3)||'').toLowerCase();
    if(!iso2) return null;
    let rec=__flatFlagCache.get(iso2);
    if(rec) return rec;
    const img=new Image();
    rec={status:'loading',img,iso2};
    __flatFlagCache.set(iso2,rec);
    img.crossOrigin='anonymous';
    img.onload=()=>{rec.status='ready';};
    img.onerror=()=>{rec.status='error';};
    try{img.src=flagUrlForIso2(iso2);}catch{rec.status='error';}
    return rec;
  }
  function preloadCurrentSideFlags(){
    try{
      for(const side of ['red','blue']) for(const m of getSideMembers(side)) getFlatFlagAsset(m);
    }catch{}
  }
  function drawStripedFallback(ctx,iso2,x,y,w,h){
    ctx.save();
    ctx.fillStyle='#eef2ff'; drawRoundRect(ctx,x,y,w,h,Math.max(4,h*.1)); ctx.fill();
    ctx.beginPath(); if(ctx.roundRect) ctx.roundRect(x,y,w,h,Math.max(4,h*.1)); else ctx.rect(x,y,w,h); ctx.clip();
    ctx.fillStyle='#dbeafe'; ctx.fillRect(x,y,w,h/3);
    ctx.fillStyle='#ffffff'; ctx.fillRect(x,y+h/3,w,h/3);
    ctx.fillStyle='#fecaca'; ctx.fillRect(x,y+h*2/3,w,h/3);
    ctx.fillStyle='#111827'; ctx.font=`800 ${Math.max(9,Math.round(Math.min(h*.34,w*.22)))}px system-ui,sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText((iso2||'--').toUpperCase(),x+w/2,y+h/2+.5);
    ctx.restore();
  }
  function isBuiltInMember(member){
    const iso2=(member?.iso2||invertLookupIso2(member?.iso3)||'').toLowerCase();
    return /^[a-z]{2}$/.test(iso2) && !!flagUrlForIso2(iso2);
  }
  const __customFlagCache=new Map();
  function getCustomCountryRecord(member){
    const id=String(member?.iso3||member?.iso2||'').trim().toUpperCase();
    if(!id.startsWith('CUSTOM_'))return null;
    try{const arr=JSON.parse(localStorage.getItem('custom_drawn_countries_v2')||'[]');return Array.isArray(arr)?arr.find(c=>String(c?.id||'').toUpperCase()===id)||null:null;}catch{return null;}
  }
  function getCustomFlagAsset(member){
    const rec=getCustomCountryRecord(member),src=rec?.flagData;
    if(!src)return null;
    const key=String(rec.id||'')+'|'+String(src.length||0);
    let cached=__customFlagCache.get(key);if(cached)return cached;
    const img=new Image();cached={status:'loading',img};__customFlagCache.set(key,cached);
    img.onload=()=>cached.status='ready';img.onerror=()=>cached.status='error';
    try{img.src=src}catch{cached.status='error'}
    return cached;
  }
  function drawSolidSideFlag(ctx,side,x,y,w,h,scale=1){
    const aspect=1.5; // 3:2; custom-country fallback occupies the same flag box as standard flags
    const innerH=h*scale, innerW=Math.min(w*scale, innerH*aspect), dx=x+(w-innerW)/2, dy=y+(h-innerH)/2;
    ctx.save();
    ctx.shadowColor='rgba(0,0,0,.34)'; ctx.shadowBlur=Math.max(1,h*.08); ctx.shadowOffsetY=Math.max(1,h*.03);
    ctx.fillStyle=side==='blue'?'#0052fe':'#fe1800';
    drawRoundRect(ctx,dx,dy,innerW,innerH,Math.max(4,innerH*.1)); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.strokeStyle='rgba(255,255,255,.22)'; ctx.lineWidth=Math.max(.8,innerH*.03); drawRoundRect(ctx,dx,dy,innerW,innerH,Math.max(4,innerH*.1)); ctx.stroke();
    ctx.restore();
  }
  function drawFlagImage(ctx,img,x,y,w,h){
    const sw=img.naturalWidth||img.width||1, sh=img.naturalHeight||img.height||1;
    const aspect=sw/Math.max(1,sh);
    const innerH=h, innerW=Math.min(w, innerH*aspect), dx=x+(w-innerW)/2, dy=y;
    ctx.save();
    ctx.shadowColor='rgba(0,0,0,.34)'; ctx.shadowBlur=Math.max(1,h*.08); ctx.shadowOffsetY=Math.max(1,h*.03);
    drawRoundRect(ctx,dx,dy,innerW,innerH,Math.max(4,innerH*.1)); ctx.clip();
    ctx.drawImage(img,dx,dy,innerW,innerH);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle='rgba(255,255,255,.18)'; ctx.lineWidth=Math.max(.8,innerH*.03); drawRoundRect(ctx,dx,dy,innerW,innerH,Math.max(4,innerH*.1)); ctx.stroke();
    ctx.restore();
  }
  function drawMemberFlag(ctx,member,side,x,y,w,h){
    if(!isBuiltInMember(member)){
      const custom=getCustomFlagAsset(member);
      if(custom?.status==='ready'&&custom.img)return drawFlagImage(ctx,custom.img,x,y,w,h);
      // No uploaded flag: use the same 3:2 footprint as a normal national flag, not the old shrunken block.
      return drawSolidSideFlag(ctx,side,x,y,w,h,1);
    }
    const rec=getFlatFlagAsset(member);
    if(rec?.status==='ready' && rec.img) return drawFlagImage(ctx,rec.img,x,y,w,h);
    if(rec?.status==='loading') return drawStripedFallback(ctx,(member?.iso2||invertLookupIso2(member?.iso3)||''),x+(w-Math.min(w,h*1.5))/2,y,Math.min(w,h*1.5),h);
    return drawSolidSideFlag(ctx,side,x,y,w,h,1);
  }
  function drawFlagGroup(ctx,members,x,y,w,h,side){
    const list=(members||[]).slice(0,6);
    if(!list.length){ drawSolidSideFlag(ctx,side,x,y,w,h*.92,1); return; }
    if(list.length===1){ drawMemberFlag(ctx,list[0],side,x,y,w,h*.92); return; }
    const topH=h*.52, gap=Math.max(3,h*.06);
    drawMemberFlag(ctx,list[0],side,x,y,w,topH);
    const rest=list.slice(1), cols=Math.min(3,rest.length), cellW=(w-gap*(cols-1))/cols, rowY=y+topH+gap, rowH=Math.max(10,h-topH-gap);
    rest.forEach((m,i)=>{ const col=i%cols; const row=Math.floor(i/cols); if(row>1) return; drawMemberFlag(ctx,m,side,x+col*(cellW+gap),rowY+row*(rowH*.56),cellW,rowH*.48); });
  }
  window.__SIM_DRAW_VIDEO_CASUALTY_BOX__ = function(ctx,opts={}){
    const orientation=opts.orientation==='portrait'?'portrait':'landscape';
    const ft=Number(opts.scale)||1;
    const membersRed=getSideMembers('red'), membersBlue=getSideMembers('blue');
    const boxW=(orientation==='portrait'?372:350)*ft, boxH=(orientation==='portrait'?214:196)*ft;
    const boxX=34*ft, boxY=(orientation==='portrait'?130:118)*ft;
    ctx.save();
    ctx.fillStyle='rgba(0,0,0,.58)';
    ctx.strokeStyle='rgba(255,255,255,.16)';
    ctx.lineWidth=1.2*ft;
    drawRoundRect(ctx,boxX,boxY,boxW,boxH,14*ft); ctx.fill(); ctx.stroke();
    ctx.textAlign='center'; ctx.textBaseline='alphabetic';
    ctx.fillStyle='#ffffff'; ctx.font=`bold ${23*ft}px sans-serif`;
    ctx.fillText('阵亡人数',boxX+boxW/2,boxY+30*ft);
    const innerPad=18*ft, titleGap=16*ft, rowGap=18*ft;
    const flagColW=(orientation==='portrait'?122:118)*ft, rowH=(orientation==='portrait'?58:54)*ft;
    const numberColX=boxX+flagColW+innerPad*2, numberColW=boxW-flagColW-innerPad*3;
    const numberCenterX=numberColX+numberColW/2;
    const flagX=boxX+innerPad, firstY=boxY+titleGap+26*ft, secondY=firstY+rowH+rowGap;
    drawFlagGroup(ctx,membersRed,flagX,firstY,flagColW,rowH,'red');
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.font=`bold ${34*ft}px monospace, sans-serif`;
    ctx.lineWidth=3.8*ft; ctx.strokeStyle='rgba(127,29,29,.98)'; ctx.fillStyle='#ffffff';
    const redText=(Math.round(Number(opts.redLoss)||0)).toLocaleString();
    ctx.strokeText(redText,numberCenterX,firstY+rowH*.56); ctx.fillText(redText,numberCenterX,firstY+rowH*.56);
    drawFlagGroup(ctx,membersBlue,flagX,secondY,flagColW,rowH,'blue');
    ctx.strokeStyle='rgba(30,64,175,.98)';
    const blueText=(Math.round(Number(opts.blueLoss)||0)).toLocaleString();
    ctx.strokeText(blueText,numberCenterX,secondY+rowH*.56); ctx.fillText(blueText,numberCenterX,secondY+rowH*.56);
    ctx.restore();
  };


  window.__SIM_DRAW_VIDEO_FORCE_BOX__ = function(ctx,opts={}){
    const orientation=opts.orientation==='portrait'?'portrait':'landscape';
    const ft=Number(opts.scale)||1;
    const membersRed=getSideMembers('red'), membersBlue=getSideMembers('blue');
    const boxW=(orientation==='portrait'?372:350)*ft, boxH=(orientation==='portrait'?214:196)*ft;
    const baseY=(orientation==='portrait'?130:118)*ft, boxX=34*ft, boxY=baseY+boxH+12*ft;
    ctx.save();ctx.fillStyle='rgba(0,0,0,.58)';ctx.strokeStyle='rgba(255,255,255,.16)';ctx.lineWidth=1.2*ft;
    drawRoundRect(ctx,boxX,boxY,boxW,boxH,14*ft);ctx.fill();ctx.stroke();
    ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle='#ffffff';ctx.font=`bold ${23*ft}px sans-serif`;ctx.fillText('军力',boxX+boxW/2,boxY+30*ft);
    const innerPad=18*ft,titleGap=16*ft,rowGap=18*ft,flagColW=(orientation==='portrait'?122:118)*ft,rowH=(orientation==='portrait'?58:54)*ft;
    const numberColX=boxX+flagColW+innerPad*2,numberColW=boxW-flagColW-innerPad*3,numberCenterX=numberColX+numberColW/2,flagX=boxX+innerPad,firstY=boxY+titleGap+26*ft,secondY=firstY+rowH+rowGap;
    drawFlagGroup(ctx,membersRed,flagX,firstY,flagColW,rowH,'red');ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`bold ${34*ft}px monospace, sans-serif`;ctx.lineWidth=3.8*ft;ctx.strokeStyle='rgba(127,29,29,.98)';ctx.fillStyle='#ffffff';
    const redText=(Math.round(Number(opts.redForce)||0)).toLocaleString();ctx.strokeText(redText,numberCenterX,firstY+rowH*.56);ctx.fillText(redText,numberCenterX,firstY+rowH*.56);
    drawFlagGroup(ctx,membersBlue,flagX,secondY,flagColW,rowH,'blue');ctx.strokeStyle='rgba(30,64,175,.98)';const blueText=(Math.round(Number(opts.blueForce)||0)).toLocaleString();ctx.strokeText(blueText,numberCenterX,secondY+rowH*.56);ctx.fillText(blueText,numberCenterX,secondY+rowH*.56);ctx.restore();
  };


  // Warm the flat-flag cache in the background so export frames use proper raster flags instead of emoji.
  setTimeout(preloadCurrentSideFlags,700);
  document.addEventListener('click',e=>{const b=e.target?.closest?.('button');if(b&&/导出视频/.test(String(b.textContent||'')))preloadCurrentSideFlags();},{capture:true});

  function looksLikeBaseGeoJsonSource(name, src, raw){
    if(!src || src.type!=='geojson') return false;
    const bad=/(red-territory|blue-territory|captured|frontline|fine-grid|cities|units|newly-|label|marker|point)/i;
    if(bad.test(name)) return false;
    if (/(world|land|country|countries|coast|base)/i.test(name)) return true;
    const feats = raw?.type==='FeatureCollection' ? (raw.features||[]) : raw?.type==='Feature' ? [raw] : [];
    if (feats.length < 8) return false;
    let polyCount = 0;
    for (const f of feats.slice(0, 40)) {
      const t = f?.geometry?.type || '';
      if (t === 'Polygon' || t === 'MultiPolygon') polyCount++;
    }
    return polyCount >= Math.min(feats.length, 8) * 0.6;
  }
  function deepCloneJson(v){ try { return structuredClone(v); } catch { return JSON.parse(JSON.stringify(v)); } }
  function wrapLngAround(lng, centerLng){
    let x=Number(lng); const c=Number(centerLng)||0;
    while(x-c>180) x-=360;
    while(x-c<-180) x+=360;
    return x;
  }
  function fixRingForCenter(ring, centerLng){
    if(!Array.isArray(ring) || !ring.length) return ring;
    const out=[];
    let prevLng=null;
    for(const pt of ring){
      if(!Array.isArray(pt) || pt.length<2) continue;
      let lng=wrapLngAround(+pt[0], centerLng);
      const lat=+pt[1];
      if(prevLng!=null){
        while(lng-prevLng>180) lng-=360;
        while(lng-prevLng<-180) lng+=360;
      }
      prevLng=lng;
      out.push([lng,lat]);
    }
    if(!out.length) return ring;
    let mean=out.reduce((s,p)=>s+p[0],0)/out.length;
    while(mean-centerLng>180){ for(const p of out) p[0]-=360; mean-=360; }
    while(mean-centerLng<-180){ for(const p of out) p[0]+=360; mean+=360; }
    return out;
  }
  function sanitizeGeometryForCenter(geom, centerLng){
    if(!geom || !geom.type) return geom;
    if(geom.type==='Polygon') return {...geom, coordinates:(geom.coordinates||[]).map(r=>fixRingForCenter(r,centerLng))};
    if(geom.type==='MultiPolygon') return {...geom, coordinates:(geom.coordinates||[]).map(poly=>(poly||[]).map(r=>fixRingForCenter(r,centerLng)))};
    if(geom.type==='GeometryCollection') return {...geom, geometries:(geom.geometries||[]).map(g=>sanitizeGeometryForCenter(g,centerLng))};
    return geom;
  }
  function sanitizeGeoJsonForCenter(data, centerLng){
    const src=deepCloneJson(data);
    if(!src) return src;
    if(src.type==='FeatureCollection'){ src.features=(src.features||[]).map(f=>!f?f:{...f, geometry:sanitizeGeometryForCenter(f.geometry,centerLng)}); return src; }
    if(src.type==='Feature') return {...src, geometry:sanitizeGeometryForCenter(src.geometry,centerLng)};
    return sanitizeGeometryForCenter(src, centerLng);
  }
  function findMapInstance(){
    const state=getStore()?.getState?.()||{};
    for(const v of Object.values(state)){ if(v && typeof v.getStyle==='function' && typeof v.getSource==='function' && typeof v.on==='function') return v; }
    if(state.mapInstance && typeof state.mapInstance.getStyle==='function') return state.mapInstance;
    return null;
  }
  function patchBaseGeoJsonSources(map){
    if(!map || typeof map.getStyle!=='function') return;
    const style=map.getStyle(); if(!style || !style.sources) return;
    const centerLng=map.getCenter?.().lng||0;
    for(const [name,meta] of Object.entries(style.sources)){
      const src=map.getSource(name); if(!src || typeof src.setData!=='function') continue;
      const raw=src.__simOriginalData || src._data || meta.data;
      if(!looksLikeBaseGeoJsonSource(name, meta, raw)) continue;
      if(!raw) continue;
      const centerLat=map.getCenter?.().lat||0;
      if(Math.abs(centerLat)<38 && !/(world|land|country|countries|coast|base)/i.test(name)) continue;
      const key=`${Math.round(centerLng/12)*12}:${Math.round(centerLat/8)*8}`;
      if(src.__simHighLatKey===key) continue;
      const fixed=sanitizeGeoJsonForCenter(raw, centerLng);
      src.__simOriginalData = src.__simOriginalData || deepCloneJson(raw);
      src.__simHighLatKey=key;
      try { src.setData(fixed); } catch {}
    }
  }
  function installMapRuntimeGuards(){
    let attempts=0,attached=false,repairBusy=false;
    const attach=()=>{
      attempts++;
      const store=getStore(),state=store?.getState?.()||{},map=state.mapInstance||findMapInstance();
      if(!map){if(attempts<16)setTimeout(attach,500);return;}
      const check=()=>{
        try{map.setRenderWorldCopies?.(false);}catch{}
        const st=getStore()?.getState?.()||{},style=st.mapStyle||'offline';
        if(style!=='offline'||repairBusy)return;
        try{if(Math.abs(map.getCenter?.().lat||0)>=35)patchBaseGeoJsonSources(map);}catch{}
        let ok=true;try{ok=!!map.getSource?.('world-land');}catch{ok=false;}
        if(!ok&&typeof st.setMapStyle==='function'){
          repairBusy=true;
          setTimeout(()=>{try{st.setMapStyle('offline');}finally{setTimeout(()=>{repairBusy=false;},350);}},80);
        }
      };
      if(!attached){try{map.on('styledata',check);map.on('load',check);map.on('moveend',check);}catch{}attached=true;}
      check();
    };
    attach();
  }
  installMapRuntimeGuards();


// ---------- v72: city names ----------
(function(){
  'use strict';
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const fmt=n=>Math.round(Number(n)||0).toLocaleString();
  const fake=/区域城市|交通城市|工业城市|后方城市|北部城市|南部城市|东部城市|西部城市|战略城市|枢纽城市|城市\s*\d+$|前沿据点|弹药整备所|防线中枢|社区堡垒|前沿阵地|后勤军需库|核心枢纽|街区要塞/;
  const store=()=>window.__SIM_STORE__&&typeof window.__SIM_STORE__.getState==='function'?window.__SIM_STORE__:null;
  const h3Center=id=>{const fn=window.__SIM_H3_CENTER__;if(!fn||!id)return null;try{const c=fn(String(id).split(':')[0]);return Array.isArray(c)&&c.length>=2?{lat:+c[0],lng:+c[1]}:null}catch{return null}};

  function cleanName(c){const n=String(c?.cityName||'').trim();return n&&window.__REAL_PLACES__?.isReal(c)?n:''}
  function projectToExport(map,opts,lng,lat){
    if(!map||typeof map.project!=='function')return null;
    try{
      const p=map.project([lng,lat]),canvas=map.getCanvas?.(),container=map.getContainer?.();
      const cssW=Math.max(1,canvas?.clientWidth||container?.clientWidth||1),cssH=Math.max(1,canvas?.clientHeight||container?.clientHeight||1);
      const intW=Math.max(1,canvas?.width||opts.mapCanvasWidth||cssW),intH=Math.max(1,canvas?.height||opts.mapCanvasHeight||cssH);
      const px=p.x*(intW/cssW),py=p.y*(intH/cssH),sc=Math.max(opts.width/intW,opts.height/intH),ox=(opts.width-intW*sc)/2,oy=(opts.height-intH*sc)/2;
      return{x:ox+px*sc,y:oy+py*sc};
    }catch{return null}
  }

  // DOM city-name layer: independent of MapLibre glyph availability, so offline mode still shows names.
  function installCityNameOverlay(){
    const st=store();if(!st)return;
    let map=null,host=null,layer=null,raf=0,lastSig='';
    const ensure=()=>{
      const s=st.getState?.()||{},m=s.mapInstance;if(!m||typeof m.project!=='function')return false;
      if(map!==m||!layer||!layer.isConnected){
        map=m;host=map.getContainer?.();if(!host)return false;
        if(getComputedStyle(host).position==='static')host.style.position='relative';
        layer=host.querySelector('.ux-v72-city-label-overlay');
        if(!layer){layer=document.createElement('div');layer.className='ux-v72-city-label-overlay';Object.assign(layer.style,{position:'absolute',inset:'0',pointerEvents:'none',zIndex:'7',overflow:'hidden'});host.appendChild(layer)}
        try{map.on('move',schedule);map.on('zoom',schedule);map.on('resize',schedule);map.on('styledata',schedule)}catch{}
      }
      return true;
    };
    const render=()=>{
      raf=0;if(!ensure())return;const s=st.getState?.()||{},cells=s.cells||{},zoom=map.getZoom?.()||4,items=[];
      for(const [id,c] of Object.entries(cells)){const name=cleanName(c);if(!name||(!c?.isCapital&&!c?.isImportantCity))continue;const p=h3Center(id);if(!p)continue;let q;try{q=map.project([c.cityLng??p.lng,c.cityLat??p.lat])}catch{continue}if(!q||q.x<-80||q.y<-40||q.x>(host.clientWidth+80)||q.y>(host.clientHeight+40))continue;items.push({name,x:q.x,y:q.y,capital:!!c.isCapital})}
      items.sort((a,b)=>Number(b.capital)-Number(a.capital));const max=zoom<3.2?18:zoom<5?30:48,kept=[],boxes=[];
      for(const it of items){if(kept.length>=max)break;const fs=it.capital?12:10.5,w=Math.max(24,it.name.length*fs*.92),b={x:it.x+7,y:it.y-7,w,h:fs+4};const hit=boxes.some(o=>!(b.x+b.w<o.x||o.x+o.w<b.x||b.y+b.h<o.y||o.y+o.h<b.y));if(hit&&!it.capital)continue;boxes.push(b);kept.push(it)}
      const sig=kept.map(x=>`${x.name}:${Math.round(x.x)}:${Math.round(x.y)}`).join('|');if(sig===lastSig)return;lastSig=sig;layer.replaceChildren();
      for(const it of kept){const el=document.createElement('div');el.textContent=it.name;Object.assign(el.style,{position:'absolute',left:`${it.x+7}px`,top:`${it.y}px`,transform:'translateY(-50%)',whiteSpace:'nowrap',font:`${it.capital?800:700} ${it.capital?12:10.5}px system-ui,sans-serif`,color:'#fff',textShadow:'0 1px 2px #000,0 0 3px #000,1px 0 1px #000,-1px 0 1px #000',opacity:it.capital?'1':'.92'});layer.appendChild(el)}
    };
    const schedule=()=>{if(!raf)raf=requestAnimationFrame(render)};
    const tick=()=>{ensure();schedule()};
    setTimeout(tick,350);setTimeout(tick,1200);setTimeout(tick,2800);
    try{st.subscribe?.(()=>schedule())}catch{}
  }
  installCityNameOverlay();

  // Export city names, drawn on the canvas so they are present in MP4/WebM too.
  window.__SIM_DRAW_VIDEO_CITY_LABELS__=function(ctx,opts={}){
    try{
      const st=store()?.getState?.()||{},cells=st.cells||{},map=opts.map;if(!ctx||!map)return;const scale=+opts.scale||1,items=[];
      for(const [id,c] of Object.entries(cells)){const name=cleanName(c);if(!name||(!c?.isCapital&&!c?.isImportantCity))continue;const p=h3Center(id);if(!p)continue;const q=projectToExport(map,opts,c.cityLng??p.lng,c.cityLat??p.lat);if(q&&q.x>0&&q.x<opts.width&&q.y>0&&q.y<opts.height)items.push({name,...q,capital:!!c.isCapital})}
      items.sort((a,b)=>Number(b.capital)-Number(a.capital));const placed=[];ctx.save();let n=0;
      for(const it of items){if(n>=34)break;const fs=(it.capital?15:12)*scale;ctx.font=`${it.capital?800:700} ${fs}px system-ui,sans-serif`;const tw=ctx.measureText(it.name).width,b={x:it.x+7*scale,y:it.y-fs*.55,w:tw,h:fs*1.1};const hit=placed.some(o=>!(b.x+b.w<o.x||o.x+o.w<b.x||b.y+b.h<o.y||o.y+o.h<b.y));if(hit&&!it.capital)continue;ctx.textAlign='left';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=Math.max(2.2*scale,fs*.20);ctx.strokeStyle='rgba(0,0,0,.84)';ctx.fillStyle='#fff';ctx.strokeText(it.name,it.x+7*scale,it.y);ctx.fillText(it.name,it.x+7*scale,it.y);placed.push(b);n++}
      ctx.restore();
    }catch(e){console.warn('v72 video city labels failed:',e)}
  };

})();

// ---------- v75: hide duplicate city names ----------
(function(){
  'use strict';
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const fmt=n=>Math.round(Number(n)||0).toLocaleString();
  const store=()=>window.__SIM_STORE__&&typeof window.__SIM_STORE__.getState==='function'?window.__SIM_STORE__:null;
  const h3Center=id=>{const fn=window.__SIM_H3_CENTER__;if(!fn||!id)return null;try{const c=fn(String(id).split(':')[0]);return Array.isArray(c)&&c.length>=2?{lat:+c[0],lng:+c[1]}:null}catch{return null}};
  const h3Boundary=id=>{const fn=window.__SIM_H3_BOUNDARY__;if(!fn||!id)return null;try{const b=fn(String(id).split(':')[0]);return Array.isArray(b)?b:null}catch{return null}};
  const h3Neighbors=id=>{const fn=window.__SIM_H3_NEIGHBORS__;if(!fn||!id)return[];try{const a=fn(String(id).split(':')[0]);return Array.isArray(a)?a.map(String):[]}catch{return[]}};

  // Disable the city-name layer added in V72, while retaining city point markers.
  window.__SIM_DRAW_VIDEO_CITY_LABELS__=function(){};
  let __cityNameMap=null;
  const hideCityNames=()=>{
    document.querySelectorAll('.ux-v72-city-label-overlay').forEach(el=>{el.style.display='none';el.replaceChildren()});
    const map=store()?.getState?.()?.mapInstance;
    if(map&&map!==__cityNameMap){__cityNameMap=map;try{map.on?.('styledata',()=>setTimeout(hideCityNames,0))}catch{}}
    if(map&&typeof map.getLayer==='function'&&typeof map.setLayoutProperty==='function'){
      try{if(map.getLayer('city-labels')&&map.getLayoutProperty?.('city-labels','visibility')!=='none')map.setLayoutProperty('city-labels','visibility','none')}catch{}
    }
  };
  setTimeout(hideCityNames,0);setTimeout(hideCityNames,500);setTimeout(hideCityNames,1800);
  try{store()?.subscribe?.(()=>hideCityNames())}catch{}

})();
