/* RC4: normalized, fictional board-game resource indicator. No geography or
   external data. The existing engine's binary availability flag is derived
   from the resource indicator, not from a one-ring marker search. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.__V100_GAME_RESOURCE__=api;})(typeof window==='undefined'?globalThis:window,function(){
'use strict';
const sides=['red','blue'],valid=s=>s==='red'||s==='blue';
const idOf=id=>String(id||'').split(':')[0];
const origin=c=>c?.initialOriginalOwner||c?.originalOwner;
const bounded=x=>Math.max(0,Math.min(1,x));
const round=x=>Math.round(bounded(x)*1000)/1000;
function landing(c,side){return !!c?.isLandingCell&&(c.landingOwner?c.landingOwner===side:valid(origin(c))&&origin(c)!==side);}
// V208: use board area, not a new pocket's always-100% initial cell ratio.
// A small home country scales down the area needed for local self-support.
// This is an internal reserve, never an external transport source.
function region208(size,edge,homeArea,homeCells=size){
 const area=Math.max(0,size)*2.598076*(edge||3.725)**2;
 const scale=Math.min(34500,Math.max(3800,(homeArea||340000)*.10));
 const home=bounded(homeCells/Math.max(1,size));
 const bulk=(1-Math.exp(-area/scale))*bounded((size-2)/12);
 return {area,bulk:bulk*(.72+.28*home)};
}
function score(mode,size,ref,bulk=1-Math.exp(-Math.max(0,size-3)/160)){
 const ratio=size/Math.max(1,ref);
 if(mode==='landing')return round(.25*Math.min(1,ratio)+.55*(1-1/Math.max(1,ratio)));
 if(mode!=='pocket'&&mode!=='screen')return 1;
 if(!size)return 0;
 const local=.04+.20*(1-Math.exp(-size/16));
 const reserve=local+(.98-local)*bulk;
 const shrink=1-(1-bounded(ratio))*(.50-.43*bulk);
 return round(reserve*shrink*(mode==='screen'?.82+.16*bulk:1));
}
function refresh(cells,neighbors,roots={},tick=0){
 const grid=window.__GRID178__.scan(cells,neighbors),all=grid.ids,anchors=new Set(),summary={full:0,landing:0,pocket:0,screen:0,independent:0,empty:0};
 for(const side of sides){const ids=(roots[side]||[]).map(idOf).filter(Boolean);let found=false;for(const id of ids)if(cells[id]?.owner===side){anchors.add(id);found=true;}if(!found&&!ids.length){const old=all.find(id=>cells[id]?.owner===side&&cells[id]?.isCapital);if(old)anchors.add(old);}}
 const rr={red:[],blue:[]};
 for(const id of anchors)rr[cells[id].owner].push(id);
 const classified=window.__GRID178__.classify(grid,cells,rr);
 for(const id of anchors)if(!classified.mainRoots.has(id))anchors.delete(id);
 const tr189=window.__WORLD180__.tracks189(cells,grid,anchors);
 const net208=window.__NETWORK178__.ensure(cells);
 for(const part of grid.parts){const q=part.ids,side=part.side,open=part.invalid||part.open,enemy=part.boundary>0;
  if(part.anchor193&&!part.cut193){
   summary.full+=q.length;
   for(let j=0;j<part.positions194.length;j++){
    const c=grid.refs193[part.positions194[j]];
    if(c._screen180||c._confirmed180||c._blockade180!=null||c._pocketDays)window.__WORLD180__.clear(c);
    if(c._resourceOwner!==undefined)c.supplyMode=c._usual208=c._bulk208=c._resourceOwner=c._resourceTick=c._resourceRef=c._seaResource=undefined;
    c.supplyConnected=true;c.daysDisconnected=0;c.supplyLevel=1;
   }
   continue;
  }
  let home=false,hasLanding=false,newLanding=false,priorLanding=0,priorPocket=0,seaOrigin=false;
  for(let i=0;i<q.length;i++){const id=q[i],c=cells[id];if(!part.cut193&&(c._screen180||c._confirmed180||c._blockade180!=null||c._pocketDays))window.__WORLD180__.clear(c);
   home=home||anchors.has(id);hasLanding=hasLanding||landing(c,side);newLanding=newLanding||(landing(c,side)&&!!c._landingGroup);
   if(c._resourceOwner===side){seaOrigin=seaOrigin||c._seaResource===true;if(c.supplyMode==='landing')priorLanding=Math.max(priorLanding,Number(c._resourceRef)||0);if(c.supplyMode==='pocket'||c.supplyMode==='screen')priorPocket=Math.max(priorPocket,Number(c._resourceRef)||0);}
  }
  const cut=part.cut193;
  
  const mode=home?'full':cut?(window.__WORLD180__.screen(cells,q,side,neighbors,tick)?'screen':'pocket'):hasLanding||priorLanding>0||seaOrigin?'landing':'independent';
  const ref=mode==='landing'?(newLanding?1:priorLanding||q.length):cut?Math.max(priorPocket,q.length):q.length;
  const bulk=cut?region208(q.length,net208?.km,tr189?.profiles[side]?.area,part.home193).bulk:0;
  const value=mode==='landing'&&seaOrigin&&!hasLanding?0:score(mode,q.length,ref,bulk);summary[mode]+=q.length;if(value===0)summary.empty+=q.length;
  for(const id of q){const c=cells[id],same=c._resourceOwner===side,already=same&&c._resourceTick===tick;
   if(cut){
    if(!same||!(c.supplyMode==='pocket'||c.supplyMode==='screen'))
     c._usual208=Number.isFinite(c.supplyLevel)?bounded(c.supplyLevel):undefined;
   }else if(c._usual208!==undefined)c._usual208=undefined;
   c.supplyConnected=value>0;c.daysDisconnected=value>0?0:already?(Number(c.daysDisconnected)||0):same?(Number(c.daysDisconnected)||0)+1:1;
   if(mode==='full'||mode==='independent'){
    c.supplyLevel=1;
    if(c._resourceOwner!==undefined){c.supplyMode=c._usual208=c._bulk208=c._resourceOwner=c._resourceTick=c._resourceRef=c._seaResource=undefined;}
   }
   else {c.supplyLevel=value;c.supplyMode=mode;if(cut)c._bulk208=bulk;else delete c._bulk208;c._resourceRef=ref;c._resourceOwner=side;c._resourceTick=tick;if(newLanding||seaOrigin)c._seaResource=true;else delete c._seaResource;}
  }
 }
 window.__WORLD180__.supply(cells,grid,anchors,tick,tr189);return summary;
}
function syncUnits(cells,sideObj){for(const u of sideObj?.units||[]){if(!u||u.status==='destroyed')continue;const c=cells[idOf(u.cellId)];if(!c||c.owner!==(u.side||sideObj.id))continue;
 const level=Number.isFinite(c.supplyLevel)?bounded(c.supplyLevel):c.supplyConnected===false?0:1;
 u.supplyLevel=level;u.supplyMode=c.supplyMode||'full';u.supplyConnected=level>0;
 if(level>0){u.daysIsolated=0;if(u.status==='isolated')u.status='active';}else if(u.status!=='retreating')u.status='isolated';
 }return sideObj;}
function refreshState(state){if(!state?.cells)return null;const roots={red:[state.red?.headquartersCell,state.red?.capitalCell],blue:[state.blue?.headquartersCell,state.blue?.capitalCell]};return roots;}
function label(u){const x=Number.isFinite(u?.supplyLevel)?u.supplyLevel:u?.supplyConnected===false?0:1;return u?.supplyMode==='screen'?'路网封锁 · '+Math.round(x*100)+'%':x<=0?'❌ 断绝 · 0%':x>=1?'✅ 连通 · 100%':`⚠ 部分补给 · ${Math.round(bounded(x)*100)}%`;}
return Object.freeze({refresh,syncUnits,refreshState,score,label,region208});
});
