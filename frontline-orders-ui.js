(function(root,doc){'use strict';
const api=root.__FRONTLINE_ORDERS__,ns='http://www.w3.org/2000/svg';
let orderListKey="",panel,overlay,map,side='red',drawing=false,points=[],drafts=[],pointer=null,restoreRunning=false,renderHook=null,notice='',raf=0,locked=null;
const traceCache=new WeakMap();
const store=()=>root.__SIM_STORE__,state=()=>store()?.getState?.();
const live=s=>s&&(s.status==='running'||s.status==='paused')&&!s.winner&&!s.isRecordingVideo&&s.replayIndex==null&&s.mapInstance&&!s.isEditMode&&!s.isCedeTerritoryMode;
const colors={red:'#ff6767',blue:'#62adff'};
const advantageNames={auto:'自动判定',red:'红方优势',stalemate:'拉锯',blue:'蓝方优势'};
const node=(tag,attrs={})=>{const el=doc.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);return el;};
function attach(m){if(map===m&&overlay?.isConnected)return;detach();map=m;const holder=m.getContainer?.()||m.getCanvasContainer();overlay=node('svg',{'aria-hidden':'true'});overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;overflow:hidden;z-index:5;pointer-events:none;touch-action:none';holder.appendChild(overlay);overlay.addEventListener('pointerdown',down);overlay.addEventListener('pointermove',move);overlay.addEventListener('pointerup',up);overlay.addEventListener('pointercancel',e=>{if(drawing&&e.pointerId===pointer)cancelStroke('本笔已取消，可继续绘制');});overlay.addEventListener('lostpointercapture',e=>{if(drawing&&e.pointerId===pointer)cancelStroke('本笔已取消，可继续绘制');});renderHook=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;paint();});};m.on?.('move',renderHook);m.on?.('resize',renderHook);}
const gestureNames=['dragPan','dragRotate','scrollZoom','boxZoom','doubleClickZoom','keyboard','touchZoomRotate','touchPitch'];
function lockMap(m){
 if(locked)unlockMap();m.stop?.();const handlers=[];
 for(const name of gestureNames){const h=m[name];if(h?.isEnabled?.()){handlers.push(h);h.disable();}}
 const holder=m.getContainer?.()||m.getCanvasContainer?.();
 // Block native map controls and secondary gestures, while allowing the SVG pointer stream.
 const blocked=['wheel','dblclick','contextmenu','keydown','pointerdown','pointermove','pointerup','mousedown','mousemove','mouseup','touchstart','touchmove','touchend','click'];
 const block=e=>{if(panel?.contains(e.target))return;if(e.type.startsWith('pointer')&&overlay?.contains(e.target))return;e.preventDefault();e.stopImmediatePropagation();};
 for(const type of blocked)holder?.addEventListener(type,block,{capture:true,passive:false});
 const controls=[...(holder?.querySelectorAll('.maplibregl-control-container,.mapboxgl-control-container')||[])].map(el=>[el,el.inert]);for(const [el] of controls)el.inert=true;
 locked={handlers,holder,blocked,block,controls};
}
function unlockMap(){if(!locked)return;const {handlers,holder,blocked,block,controls}=locked;locked=null;for(const type of blocked)holder?.removeEventListener(type,block,true);for(const [el,value] of controls)el.inert=value;for(const h of handlers)try{h.enable();}catch{}}
function detach(){if(drawing)stop(false,'');else unlockMap();if(map&&renderHook){map.off?.('move',renderHook);map.off?.('resize',renderHook);}overlay?.remove();overlay=null;map=null;renderHook=null;}
function paint(){if(!overlay||!map)return;const canvas=map.getCanvas?.()||map.getContainer?.()||overlay;const w=canvas.clientWidth||canvas.getBoundingClientRect().width,h=canvas.clientHeight||canvas.getBoundingClientRect().height;if(w&&h)overlay.setAttribute('viewBox',`0 0 ${w} ${h}`);const s=state();overlay.replaceChildren();if(!live(s))return;const defs=node('defs');for(const k of ['red','blue']){const marker=node('marker',{id:'v124-arrow-'+k,viewBox:'0 0 10 10',refX:'8',refY:'5',markerWidth:'4',markerHeight:'4',orient:'auto-start-reverse'});marker.appendChild(node('path',{d:'M0 0 L10 5 L0 10 Z',fill:colors[k]}));defs.appendChild(marker);}overlay.appendChild(defs);
for(const k of ['red','blue']){for(const {original,active:o} of api.activeAll(s.frontlineOrders,k,s.cells)){const coords=remainingPath(original,o,s);if(coords.length>1)line(coords,k,.85);}}
if(drawing){for(const o of drafts){const a=api.active({[side]:o},side,s.cells);if(a){const coords=remainingPath(o,a,s);if(coords.length>1)line(coords,side,.72);}}if(points.length>1)line(points,side,1);}
}
function line(coords,k,opacity){let d='';for(const c of coords){const p=map.project(c);if(!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;d+=(d?' L':'M')+p.x.toFixed(1)+' '+p.y.toFixed(1);}if(!d)return;overlay.appendChild(node('path',{d,fill:'none',stroke:'#142235','stroke-width':'8','stroke-linecap':'round','stroke-linejoin':'round',opacity:String(opacity*.8)}));overlay.appendChild(node('path',{d,fill:'none',stroke:colors[k],'stroke-width':'4','stroke-linecap':'round','stroke-linejoin':'round','marker-end':'url(#v124-arrow-'+k+')',opacity:String(opacity)}));}
// MapLibre's projection uses logical canvas pixels, not the SVG's viewport or physical pixels.
function coord(e){const canvas=map.getCanvas?.()||map.getContainer?.()||overlay,r=canvas.getBoundingClientRect(),w=canvas.clientWidth||r.width,h=canvas.clientHeight||r.height;if(!r.width||!r.height)throw Error('地图尺寸无效');const p=map.unproject([(e.clientX-r.left)*w/r.width,(e.clientY-r.top)*h/r.height]);if(!Number.isFinite(p.lng)||!Number.isFinite(p.lat))throw Error('地图坐标无效');return [p.lng,p.lat];}
function down(e){if(!drawing)return;e.preventDefault();e.stopPropagation();if(pointer!==null||e.button>0)return;try{pointer=e.pointerId;overlay.setPointerCapture(pointer);points=[coord(e)];paint();update();}catch(err){cancelStroke('绘制失败：'+(err?.message||'地图坐标无效'));}}
function move(e){if(!drawing)return;e.preventDefault();e.stopPropagation();if(pointer!==e.pointerId)return;try{const p=coord(e),prev=map.project(points.at(-1)),now=map.project(p);if(Math.hypot(now.x-prev.x,now.y-prev.y)>=3&&points.length<1500){points.push(p);paint();}}catch(err){cancelStroke('绘制失败：'+(err?.message||'地图坐标无效'));}}
// Preserve the hand-drawn curve and associate samples with route-cell indices.
// The route uses the original V124 adjacency/ownership validator after screen-coordinate sampling.
// Use the current board resolution and current owners; originalOwner is never read here.
// A display-smoothed border may cover a small portion of an adjacent empty H3 cell.
// Snap only such edge points, never a real opposing cell or a disconnected land route.
function traceRoute(coords,s,clipSide=null,anchors=[]){
 const first=Object.keys(s.cells||{}).find(id=>root.__SIM_H3_RESOLUTION__(id)>=0);if(!first||!coords?.length)throw Error('棋盘尚未就绪');
 const res=root.__SIM_H3_RESOLUTION__(first),raw=p=>root.__SIM_H3_CELL__(Math.max(-90,Math.min(90,p[1])),((p[0]+180)%360+360)%360-180,res),neighbors=root.__SIM_H3_NEIGHBORS__,valid=id=>s.cells[id]&&['red','blue'].includes(s.cells[id].owner);
 const get=p=>{const id=raw(p);if(valid(id))return id;const near=new Set(neighbors(id).filter(valid));if(!near.size)return id;const q=map.project(p);if(!Number.isFinite(q.x)||!Number.isFinite(q.y))return id;
  // Check at most one H3 ring and six CSS pixels; never invent a board cell.
  for(const r of [1,2,3,4,6])for(let i=0;i<12;i++){const angle=i*Math.PI/6,u=map.unproject([q.x+r*Math.cos(angle),q.y+r*Math.sin(angle)]),n=raw([u.lng,u.lat]);if(near.has(n))return n;}return id;
 };
 const rawStart=raw(coords[0]);let from214=null,water214=false,seaStart=!!clipSide&&(!s.cells[rawStart]||s.cells[rawStart]?.owner!==clipSide&&root.__SIM_COAST_CELL__?.(rawStart,s.cells))&&root.__SIM_WATER_POINT__?.(...coords[0])===true,startId=seaStart?rawStart:get(coords[0]);const enemy=clipSide==='red'?'blue':'red',chainStart=!!clipSide&&api.chainedStart(startId,anchors,s.cells,neighbors,2);if(clipSide&&!seaStart&&s.cells[startId]?.owner!==clipSide&&!chainStart)throw Error(s.cells[startId]?'起点须位于本方控制区或已有箭头末端附近':'起点须位于本方控制区、已有箭头末端附近或海上');if(seaStart&&s.disableLanding)throw Error('当前已关闭登陆');
 let ids=seaStart?[]:[startId],trace=seaStart?[]:[[0,coords[0]]],previous=coords[0],lastRaw=raw(coords[0]),work=0,entered=!seaStart&&chainStart&&s.cells[startId]?.owner===enemy,done=false;
 // The complete gesture can leave the playable board. Track raw H3 cells independently
 // from the saved route, then retain only the first connected enemy segment.
 function accept(id,entry,end){const owner=s.cells[id]?.owner;
  if(!clipSide){if(ids.at(-1)!==id)ids.push(id);trace.push([ids.length-1,entry],[ids.length-1,end]);return;}
  if(entered&&owner!==enemy){trace.push([ids.length-1,entry]);done=true;return;}
  if(!valid(id)){
   if(seaStart&&!entered)return;
   const last=ids.at(-1);
   if(!entered&&clipSide&&s.cells[last]?.owner===clipSide&&root.__SIM_COAST_CELL__?.(last,s.cells))from214=last;
   if(from214&&!entered){
    const [lat,lon]=root.__SIM_H3_CENTER__(id);
    if(root.__SIM_WATER_POINT__?.(lon,lat))water214=true;
    else {water214=false;from214=null}
   }
   ids=[];trace=[];return;
  }
  if(!entered&&owner===clipSide){from214=null;water214=false;if(seaStart)seaStart=false}
  if(!entered&&owner===enemy&&from214&&water214){
   if(s.disableLanding)throw Error('当前已关闭登陆');
   seaStart=true;
  }
  if(!entered&&owner===enemy&&!seaStart&&!ids.length&&!chainStart)throw Error('路线跨越了不可通行的陆地，请从本方沿海重新绘制。');
  if(seaStart&&!entered){if(owner!==enemy||!root.__SIM_COAST_CELL__?.(id,s.cells))throw Error("海上指令须先进入敌方有效海岸格");trace=[];}
  if(ids.length&&!neighbors(ids.at(-1)).includes(id)&&ids.at(-1)!==id){if(entered){done=true;return;}ids=[];trace=[];}
  if(ids.at(-1)!==id){if(ids.length>=4096)throw Error('路线过长，请分段绘制');ids.push(id);}
  if(owner===enemy)entered=true;
  trace.push([ids.length-1,entry],[ids.length-1,end]);
 }
 if(seaStart&&valid(rawStart))accept(rawStart,coords[0],coords[0]);
 function segment(a,b,depth){if(done)return;if(++work>40000)throw Error('路线过长，请分段绘制');const id=raw(b),last=lastRaw;
  if(id===last){if(ids.at(-1)===id)trace.push([ids.length-1,b]);return;}
  if(neighbors(last).includes(id)){let lo=a,hi=b;for(let i=0;i<14;i++){const mid=[(lo[0]+hi[0])/2,(lo[1]+hi[1])/2];if(raw(mid)===last)lo=mid;else hi=mid;}lastRaw=id;accept(id,hi,b);return;}
  if(depth>=24){lastRaw=id;accept(id,b,b);return;}const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];segment(a,mid,depth+1);segment(mid,b,depth+1);
 }
 for(const p of coords.slice(1)){if(done)break;if(!p.every(Number.isFinite))throw Error('地图坐标无效');let lng=p[0];while(lng-previous[0]>180)lng-=360;while(lng-previous[0]<-180)lng+=360;const next=[lng,p[1]];segment(previous,next,0);previous=next;}
 if(clipSide&&!entered)throw Error('路线未经过敌方当前控制区');return {ids,trace,seaStart,from214};
}
function route(coords,s){const anchors=[...drafts,...api.activeAll(s.frontlineOrders,side,s.cells).map(x=>x.original)];const r=traceRoute(coords,s,side,anchors);const o=api.make(side,r.ids,s.cells,root.__SIM_H3_NEIGHBORS__,true);if(!o)throw Error('未识别到连续的敌方控制格，请重新绘制');if(r.seaStart){o.landingEntry=r.ids[0];o.from214=r.from214;}o.points=r.trace.map(([,p])=>p);o.trace=r.trace;traceCache.set(o,r.trace);return o;}
function remainingPath(original,o,s){const index=o.ids.indexOf(o.next);if(index<0)return [];
 let trace=traceCache.get(original)||original.trace;if(!trace){try{const r=traceRoute(original.points,s);if(r&&r.ids.length===o.ids.length&&r.ids.every((id,i)=>id===o.ids[i]))trace=r.trace;}catch{}if(!trace)trace=o.ids.map((id,i)=>{const [a,b]=root.__SIM_H3_CENTER__(id);return [i,[b,a]];});traceCache.set(original,trace);}
 if(original.landingEntry&&index===0){const firstLand=trace.findIndex(([i,p])=>i===0&&root.__SIM_WATER_POINT__?.(...p)!==true);if(firstLand>0)trace=trace.slice(firstLand);}
 const start=trace.findIndex(([i])=>i===index);if(start<0)return [];const coords=trace.slice(start).map(([,p])=>p);if(coords.length===1||coords.every(p=>p[0]===coords[0][0]&&p[1]===coords[0][1])){if(start>0)coords.unshift(trace[start-1][1]);else if(original.landingEntry){const [lat,lng]=root.__SIM_H3_CENTER__(o.next);if(Number.isFinite(lat)&&Number.isFinite(lng)&&coords[0]&&(coords[0][0]!==lng||coords[0][1]!==lat))coords.push([lng,lat]);}}return coords;
}
function cancelStroke(msg){const captured=pointer;pointer=null;points=[];if(captured!==null&&overlay?.hasPointerCapture?.(captured))try{overlay.releasePointerCapture(captured);}catch{}notice=msg;paint();update();}
function up(e){if(!drawing)return;e.preventDefault();e.stopPropagation();if(pointer!==e.pointerId)return;try{points.push(coord(e));const s=state();if(!live(s))throw Error('当前不是实时推演状态');const o=route(points,s);drafts.push(o);cancelStroke('已绘制 '+drafts.length+' 条，继续绘制或结束保存。');}catch(err){console.warn('frontline order',err);cancelStroke('路线无效：'+(err?.message||'地图坐标转换失败，请重新绘制'));}}
function stop(resume,msg){const captured=pointer;drawing=false;pointer=null;points=[];drafts=[];if(overlay){overlay.style.pointerEvents='none';if(captured!==null&&overlay.hasPointerCapture?.(captured))try{overlay.releasePointerCapture(captured);}catch{}}unlockMap();const s=state();if(resume&&restoreRunning&&live(s)&&s.status==='paused')s.play?.();restoreRunning=false;notice=msg||'';paint();update();}
function finish(){
 if(!drawing)return;const s=state();if(!live(s)){stop(false,'绘制已取消');return;}
 // A canceled or interrupted pointer stream must never lock the save/exit control.
 // Only completed, validated strokes are committed; an unfinished stroke is discarded.
 if(pointer!==null)cancelStroke('未完成的笔画已取消');
 const count=drafts.length;
 try{if(count)store().setState({frontlineOrders:{...s.frontlineOrders,[side]:[...api.list(s.frontlineOrders,side),...drafts]}});}
 catch(err){notice='保存失败：'+(err?.message||'请重试');update();return;}
 stop(true,count?'已保存 '+count+' 条指令':'已结束绘制，没有新增指令');
}
function start(){if(drawing)return;const s=state();if(!live(s)){notice='仅可在实时推演中绘制。';update();return;}attach(s.mapInstance);restoreRunning=s.status==='running';if(restoreRunning)s.pause?.();lockMap(s.mapInstance);drawing=true;pointer=null;points=[];drafts=[];overlay.style.pointerEvents='auto';notice='从本方控制区、已有箭头末端附近或海上起笔；海上箭头须进入敌方海岸格，终点不限。';update();}
function mount(){if(panel)return;panel=doc.createElement('div');panel.id='v124-order-panel';panel.style.cssText='box-sizing:border-box;position:fixed;top:max(8px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:9999;width:min(740px,calc(100vw - 16px));max-width:calc(100vw - 16px);pointer-events:auto;padding:6px 8px;background:rgba(18,27,43,.56);backdrop-filter:blur(14px) saturate(135%);-webkit-backdrop-filter:blur(14px) saturate(135%);color:#fff;border:1px solid #ffffff32;border-radius:12px;font:12px/1.35 system-ui;box-shadow:0 4px 18px #0004';panel.innerHTML='<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><button type="button" data-draw>开始绘制</button><strong>介入战线</strong><button data-red>红方</button><button data-blue>蓝方</button><button data-auto></button><button data-done></button><button data-undo hidden>撤销</button><button data-cancel hidden>取消绘制</button><button data-road178>路网策略</button><button data-close>关闭</button></div><div data-advantage-group style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;margin-top:5px" role="group" aria-label="战线优势切换"><strong>战线态势</strong><button type="button" data-adv-auto>自动判定</button><button type="button" data-adv-red>红方优势</button><button type="button" data-adv-stalemate>拉锯</button><button type="button" data-adv-blue>蓝方优势</button></div><div data-road-summary style="margin-top:5px;font-size:11px;color:#ffe2a4"></div><div data-status style="margin-top:4px;max-width:720px;overflow-wrap:anywhere" role="status"></div><details data-details style="margin-top:3px"><summary>管理已有指令</summary><div data-orders style="display:flex;gap:5px;flex-wrap:wrap;max-height:90px;overflow:auto"></div><button data-clear>清除本方全部指令</button></details>';for(const b of panel.querySelectorAll('button'))b.style.cssText='background:#ffffff16;color:white;border:1px solid #ffffff35;border-radius:7px;padding:5px 8px;cursor:pointer;min-height:30px;font:inherit';doc.body.appendChild(panel);const b=k=>panel.querySelector('[data-'+k+']');b('road178').onclick=()=>{if(!drawing)root.__ROAD_UI__.open();};b('close').onclick=()=>{if(drawing)stop(true,'');panel.hidden=true;};for(const k of ['red','blue'])b(k).onclick=()=>{if(!drawing){side=k;notice='';update();}};for(const mode of api.advantageModes)b('adv-'+mode).onclick=()=>{const s=state();if(!live(s)||drawing||api.normalizeAdvantage(s.frontlineAdvantage)===mode)return;store().setState({frontlineAdvantage:mode,frontlineAdvantageStart:s.tick});notice=mode==='auto'?'已恢复自动优势判定。':mode==='stalemate'?'拉锯：双方轮流小幅推进，保留已指定箭头。':advantageNames[mode]+'：下回合起优先本态势推进，保留已指定箭头。';update();};b('auto').onclick=()=>{const s=state();if(!live(s)||drawing)return;const paused=!s.frontlineAutoPaused?.[side];store().setState({frontlineAutoPaused:{...s.frontlineAutoPaused,[side]:paused}});notice=paused?'本方仅在箭头指定区域内按普通规则推进，不额外开辟普通扇区。':'本方自动进攻已恢复，箭头作为优先方向。';update();};b('done').onclick=()=>{const s=state();if(!live(s)||drawing||!s.frontlineAutoPaused?.[side])return;const enabled=!s.frontlinePauseOnDone?.[side];store().setState({frontlinePauseOnDone:{...s.frontlinePauseOnDone,[side]:enabled}});notice=enabled?'本方全部指定指令完成后自动暂停整个模拟。':'已关闭执行完成自动暂停。';update();};b('draw').style.cssText='flex:0 0 108px;width:108px;box-sizing:border-box;min-height:42px;border:1px solid #b6d9ff;border-radius:9px;background:#1763bd;color:#fff;font:700 15px/1.2 system-ui;cursor:pointer;touch-action:manipulation;box-shadow:0 2px 8px #0005;white-space:nowrap';b('draw').onclick=()=>drawing?finish():start();b('undo').onclick=()=>{if(!drawing)return;if(pointer!==null)cancelStroke('未完成的笔画已取消');drafts.pop();notice='待保存 '+drafts.length+' 条，可继续绘制。';paint();update();};b('cancel').onclick=()=>stop(true,'已取消本批绘制');b('clear').onclick=()=>{const s=state();if(!live(s)||drawing)return;const next={...s.frontlineOrders};delete next[side];store().setState({frontlineOrders:next});notice='已清除本方全部指令';paint();update();};}
function update(){if(!panel)return;const s=state(),b=k=>panel.querySelector('[data-'+k+']');b('road-summary').textContent=root.__ROAD_UI__.caption(s);b('road178').disabled=drawing;for(const k of ['red','blue']){b(k).style.background=k===side?(k==='red'?'#9d3232':'#285b9a'):'#ffffff16';b(k).disabled=drawing;}const mode=api.normalizeAdvantage(s?.frontlineAdvantage);for(const k of api.advantageModes){const btn=b('adv-'+k),selected=k===mode;btn.style.background=selected?({auto:'#485569',red:'#9d3232',stalemate:'#84611e',blue:'#285b9a'}[k]):'#ffffff16';btn.style.borderColor=selected?'#ffffffb0':'#ffffff35';btn.setAttribute('aria-pressed',String(selected));btn.disabled=drawing||!live(s);}b('auto').textContent=s?.frontlineAutoPaused?.[side]?'恢复自动进攻':'暂停自动进攻';b('auto').disabled=drawing||!live(s);b('done').hidden=!s?.frontlineAutoPaused?.[side];b('done').disabled=drawing||!live(s);b('done').textContent='完成自动暂停：'+(s?.frontlinePauseOnDone?.[side]?'开':'关');b('done').setAttribute('aria-pressed',String(!!s?.frontlinePauseOnDone?.[side]));const primary=b('draw');primary.textContent=drawing?'结束绘制':'开始绘制';primary.style.background=drawing?'#087a4f':'#1763bd';primary.style.borderColor=drawing?'#9cf5c3':'#b6d9ff';primary.setAttribute('aria-label',drawing?'结束绘制':'开始绘制');primary.disabled=!drawing&&!live(s);for(const k of ['undo','cancel'])b(k).hidden=!drawing;b('undo').disabled=!drafts.length;b('details').hidden=drawing;b('clear').disabled=drawing||!live(s)||!api.list(s?.frontlineOrders,side).length;const lines=['red','blue'].map(k=>{const a=live(s)?api.activeAll(s.frontlineOrders,k,s.cells):[];return (k==='red'?'红':'蓝')+' '+a.length+' 条 · 自动'+(s?.frontlineAutoPaused?.[k]?'暂停':'开启');});const list=b('orders'),key=JSON.stringify([side,drawing,live(s)?api.activeAll(s.frontlineOrders,side,s.cells).map(x=>[x.original.ids,x.active.next]):[]]);if(key!==orderListKey){orderListKey=key;list.replaceChildren();if(live(s))for(const {original,active:a} of api.activeAll(s.frontlineOrders,side,s.cells)){const row=doc.createElement('div'),btn=doc.createElement('button');row.style.cssText='display:flex;gap:4px;align-items:center';row.append(doc.createTextNode('路线 '+(api.list(s.frontlineOrders,side).indexOf(original)+1)+' · '+(a.ids.indexOf(a.next)+1)+'/'+a.ids.length));btn.textContent='撤销';btn.disabled=drawing;btn.onclick=()=>{const current=state();if(drawing||!live(current))return;const next={...current.frontlineOrders},remaining=api.list(next,side).filter(x=>x!==original);if(remaining.length)next[side]=remaining;else delete next[side];store().setState({frontlineOrders:next});paint();update();};row.append(btn);list.append(row);}}b('status').textContent='态势：'+advantageNames[mode]+' | '+lines.join(' | ')+(drawing?' | 待保存 '+drafts.length+' 条':'')+(notice?' · '+notice:'');}
function open(){const s=state();if(!live(s)){root.alert('请在实时推演中使用介入战线。');return;}mount();attach(s.mapInstance);panel.hidden=false;notice='';update();paint();}
setInterval(()=>{const s=state();if(!live(s)){if(drawing)stop(false,'');if(panel)panel.hidden=true;if(overlay)detach();return;}if(overlay&&map!==s.mapInstance){if(drawing)stop(true,'地图已切换，绘制取消');detach();}const old=s.frontlineOrders;if(old&&Object.keys(old).length){const next=api.prune(old,s.cells);if(["red","blue"].some(k=>api.list(old,k).length!==api.list(next,k).length)){store().setState({frontlineOrders:next});notice='已清除完成或失效的路线。';}if(!overlay)attach(s.mapInstance);}if(overlay)paint();if(panel&&!panel.hidden)update();},250);
root.addEventListener('pointerup',e=>{if(drawing&&pointer===e.pointerId&&!overlay?.contains(e.target))cancelStroke('本笔已取消，可继续绘制或结束保存');},true);root.addEventListener('pointercancel',e=>{if(drawing&&pointer===e.pointerId)cancelStroke('本笔已取消，可继续绘制');},true);
root.addEventListener('keydown',e=>{if(drawing&&e.key==='Escape'){e.preventDefault();stop(true,'已取消绘制');}},true);root.addEventListener('blur',()=>{if(drawing&&pointer!==null)cancelStroke('当前笔画已取消，已完成的箭头仍可保存');});root.addEventListener('pagehide',()=>{if(drawing)stop(false,'');else unlockMap();});
root.__FRONTLINE_ORDER_UI__=Object.freeze({open});
})(window,document);
