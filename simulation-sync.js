/* V155: one confirmed board transaction per render, no stale callback or partial display. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.__SIM_RENDER_SYNC__=api;})(typeof window==='undefined'?globalThis:window,function(root){'use strict';
const pending=new WeakMap(),acked=new WeakMap(),lastRequest=new WeakMap(),covers=new WeakMap();
const dynamic=['road-network-178','red-territory','blue-territory','red-country-base','blue-country-base','red-captured-territory','blue-captured-territory','newly-captured-territory','frontline','cities','units','tno-control-outline','tno-red-country','tno-blue-country'];
const styleOf=s=>s?.mapStyle||'offline';
function same(a,b){return !!a&&!!b&&a.cells===b.cells&&a.lastTickCapturedCells===b.lastTickCapturedCells&&a.frontlineEdges===b.frontlineEdges&&a.tick===b.tick&&styleOf(a)===styleOf(b);}
function uncover(map){const c=covers.get(map);if(c)c.style.display='none';}
function freeze(map){if(!root.document||!acked.has(map)||map.isMoving?.())return;try{const src=map.getCanvas();if(!src.width||!src.height)return;let c=covers.get(map);if(!c){c=root.document.createElement('canvas');c.setAttribute('aria-hidden','true');Object.assign(c.style,{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none',zIndex:'1',display:'none'});map.getCanvasContainer().appendChild(c);covers.set(map,c);}if(c.style.display==='block')return;if(c.width!==src.width||c.height!==src.height){c.width=src.width;c.height=src.height;}const ctx=c.getContext('2d');ctx.globalCompositeOperation='copy';ctx.drawImage(src,0,0);ctx.globalCompositeOperation='source-over';c.style.display='block';}catch{uncover(map);}}
function invalidate(map){if(!map)return;root.__MOTION192__?.cancel(map);pending.delete(map);acked.delete(map);lastRequest.delete(map);uncover(map);}
const listeners193=new Set();
let clock194=null;
function subscribeDate(fn,hud=false){
 if(hud){clock194=fn;return ()=>{if(clock194===fn)clock194=null;};}
 listeners193.add(fn);return ()=>listeners193.delete(fn);
}
function settled194(map,now,interval){
 const prev=acked.get(map);
 return !prev?.paint194||now-prev.paint194>=.64*interval;
}
function shownTeam(s,side){
 const shown=acked.get(s?.mapInstance);
 return s.status==='running'&&shown&&shown.mapStyle===s.mapStyle&&shown.tick<=s.tick&&shown[side]?shown[side]:s[side];
}
function shownDate(){
 const s=root.__SIM_STORE__?.getState(),prev=acked.get(s?.mapInstance);
 return prev?.date193&&s.status==='running'&&s.tick===prev.tick+1?prev.date193:s?.currentDate;
}
function begin(map,state){
 if(!map)return;
 root.__MOTION192__?.cancel(map);
 if(root.__VIDEO_VERSION__?.isBusy?.()){invalidate(map);return;}
 const s=root.__SIM_STORE__?.getState(),old=acked.get(map);
 state.start193=performance.now();
 const step=old&&old.mapStyle===state.mapStyle&&state.index192===old.index192+1;
 const final225=state.mapStyle==='satellite'&&old?.mapStyle===state.mapStyle&&state.index192>old.index192&&root.__TNO_VIDEO__.homeFrame(s?.history?.[state.index192]);
 const smooth=final225||step&&s?.replayIndex!=null&&state.status!=='running'&&!s?.isEditMode&&state.lastTickCapturedCells?.length;
 if(smooth||!root.__LIVE194__.usable(map,s)&&state.status!=='setup'&&!same(old,state))freeze(map);else uncover(map);
 pending.set(map,{state,submitted:false});
}
function submit(map,state){
 if(!map)return;
 if(root.__VIDEO_VERSION__?.isBusy?.()){invalidate(map);return;}
 pending.set(map,{state,submitted:true,readyPass:false});
 if(state.status==='running'&&root.__LIVE194__.reused(map)&&(!root.__SIM_STORE__.getState().showUnits||!root.__TNO_VIDEO__.sourceVisible(map,'units'))&&!map.isMoving?.()&&rendered(map))return;
 map.triggerRepaint?.();
}
function sourcesReady(map,style){try{const required=style==='minimal'?['frontline']:['red-territory','blue-territory','newly-captured-territory','frontline',...((style==='tno'||style==='tfr')?['tno-control-outline']:[])];if(!required.every(id=>map.getSource(id)&&map.isSourceLoaded(id)))return false;for(const id of dynamic){
 if(id==='units'&&(!root.__SIM_STORE__?.getState?.()?.showUnits||!root.__TNO_VIDEO__.sourceVisible(map,id)))continue;
 const src=map.getSource(id);if(!src)continue;if(src._isUpdatingWorker===true||src._hasPendingWorkerUpdate?.())return false;if(!map.isSourceLoaded(id))return false;}return true;}catch{return false;}}
function rendered(map){if(root.__VIDEO_VERSION__?.isBusy?.()){uncover(map);return false;}const p=pending.get(map);if(!p?.submitted){return false;}const state=p.state;const live194=state.status==='running'&&root.__LIVE194__.active(map)&&acked.get(map)?.mapStyle===state.mapStyle;
 if(!same(state,root.__SIM_STORE__.getState())){pending.delete(map);uncover(map);return false;}
 if(!root.__LIVE194__.ready(map)||!(live194&&map.isMoving?.())&&!sourcesReady(map,styleOf(state))){p.readyPass=false;if(map.isMoving?.()){uncover(map);}return false;}pending.delete(map);
 const prev=acked.get(map),cover=covers.get(map);
 state.paint194=performance.now();acked.set(map,state);
 if(root.__SAT216__.short(state.mapStyle)&&!root.__LIVE194__.active(map)&&
   (prev?.mapStyle!==state.mapStyle||prev?.index192!==state.index192||prev?.tick!==state.tick))root.__SAT216__.pulse(map,state.mapStyle);
 let showing=false;
 try{if(state.status!=='running'&&(root.__SIM_STORE__.getState().replayIndex!=null||state.status==='finished'&&state.mapStyle==='satellite'))showing=root.__MOTION192__?.between(map,cover,prev,state);}catch{root.__MOTION192__?.cancel(map);}
 if(!showing)uncover(map);
 if(prev?.date193!==state.date193||prev?.tick!==state.tick||prev?.red!==state.red||prev?.blue!==state.blue){
  clock194?.(state.date193);
  for(const fn of listeners193)fn(state.date193);
 }
 return true;}
function canAdvance(map,state){return !!map&&!pending.has(map)&&same(acked.get(map),state);}
function request(map,now){if(!map)return;if(now-(lastRequest.get(map)??-Infinity)<100)return;lastRequest.set(map,now);map.triggerRepaint?.();}
return Object.freeze({begin,submit,rendered,canAdvance,invalidate,request,sourcesReady,subscribeDate,shownDate,shownTeam,shownFrame:m=>acked.get(m),settled194});
});
