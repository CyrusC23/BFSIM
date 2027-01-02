/* V78 fine-map / replay acceleration + reusable HD Amap base, 2026-09-21 */
(() => {
  'use strict';

  const cleanId = v => String(v || '').split(':')[0];
  const capturedIds = list => {
    const out=[];
    if(!Array.isArray(list)) return out;
    const seen=new Set();
    for(const v of list){ const id=cleanId(v); if(id&&!seen.has(id)){seen.add(id);out.push(id);} }
    return out;
  };
  const h3Neighbors = id => {
    const fn=window.__SIM_H3_NEIGHBORS__; if(!fn||!id) return [];
    try { const a=fn(cleanId(id)); return Array.isArray(a)?a:[]; } catch { return []; }
  };
  const h3Boundary = id => {
    const fn=window.__SIM_H3_BOUNDARY__; if(!fn||!id) return null;
    try { const a=fn(cleanId(id)); return Array.isArray(a)?a:null; } catch { return null; }
  };
  const expand = (cells,seeds,radius=1,limit=12000) => {
    const out=new Set(), q=[];
    for(const raw of seeds||[]){ const id=cleanId(raw); if(id&&cells?.[id]&&!out.has(id)){out.add(id);q.push([id,0]);} }
    for(let i=0;i<q.length&&out.size<limit;i++){
      const [id,d]=q[i]; if(d>=radius) continue;
      for(const nb of h3Neighbors(id)){ if(nb===id||!cells?.[nb]||out.has(nb)) continue; out.add(nb);q.push([nb,d+1]);if(out.size>=limit)break; }
    }
    return out;
  };

  // ---------- Incremental front cache: one whole-map build, then only changed neighborhoods ----------
  let frontCache=null,frontCacheCalls=0;
  function scenarioKeyFromSides(red,blue){
    return [red?.countryName||'r',blue?.countryName||'b',red?.initialCellCount||0,blue?.initialCellCount||0].join('|');
  }
  function isFrontCell(cells,id){
    const side=cells?.[id]?.owner; if(side!=='red'&&side!=='blue') return false;
    const enemy=side==='red'?'blue':'red';
    for(const nb of h3Neighbors(id)) if(nb!==id&&cells?.[nb]?.owner===enemy) return true;
    return false;
  }
  function buildFrontCache(cells,key){
    const red=new Set(),blue=new Set(),owners=new Map(); let sample='';
    for(const id in cells){ if(!sample) sample=id; const side=cells[id]?.owner; owners.set(id,side); if((side==='red'||side==='blue')&&isFrontCell(cells,id)) (side==='red'?red:blue).add(id); }
    frontCache={key,sample,red,blue,owners};
    return frontCache;
  }
  function ensureFrontCache(cells,red,blue,changed){
    const key=scenarioKeyFromSides(red,blue);
    frontCacheCalls++;
    if(!frontCache||frontCache.key!==key||!frontCache.sample||!cells?.[frontCache.sample]) return buildFrontCache(cells,key);
    // State can be modified in place and the supplied trail can be incomplete.
    // Check ownership, including additions/removals, before reusing cached geometry.
    const owners=frontCache.owners,actual=new Set();
    let count=0;for(const id of window.__GRID178__.keys(cells)){count++;const side=cells[id]?.owner;if(!owners.has(id)||owners.get(id)!==side)actual.add(id);}
    if(count!==owners.size||actual.size&&[...actual].some(id=>!owners.has(id))){for(const id of owners.keys())if(!Object.prototype.hasOwnProperty.call(cells,id))actual.add(id);}
    if(actual.size>Math.max(1000,count/8))return buildFrontCache(cells,key);
    const dirty=new Set();
    for(const id of actual){dirty.add(id);for(const nb of h3Neighbors(id))dirty.add(nb);if(Object.prototype.hasOwnProperty.call(cells,id))owners.set(id,cells[id]?.owner);else owners.delete(id);}
    for(const id of dirty){frontCache.red.delete(id);frontCache.blue.delete(id);const side=cells[id]?.owner;if((side==='red'||side==='blue')&&isFrontCell(cells,id))(side==='red'?frontCache.red:frontCache.blue).add(id);}
    return frontCache;
  }
  function frontCandidates(cells,red,blue,changed,side=null,radius=0){
    const fc=ensureFrontCache(cells,red,blue,changed);
    const base=side==='red'?fc.red:side==='blue'?fc.blue:new Set([...fc.red,...fc.blue]);
    return radius>0?[...expand(cells,base,radius,16000)]:[...base];
  }

  window.__SIM_FAST_RESET__ = () => {
    window.__V94_TOPOLOGY__?.reset(); frontCache=null; frontCacheCalls=0; territoryCache=null; cityCache=null; exportCityCache=null; replayTracker.lastIndex=null; window.__SIM_TERRITORY_BORDER_REV__=0;
  };

  window.__SIM_ACTIVE_ATTACK_CELLS__ = (cells,attacker,defender,state) => {
    const changed=state?.lastTickCapturedCells||[];
    const fc=ensureFrontCache(cells,state?.red,state?.blue,changed);
    const set=defender==='red'?fc.red:fc.blue;
    // V82: restore the V80 penetration/front selection model. Distance is limited later
    // by the salient-depth guard instead of suppressing narrow thrusts at their source.
    const out=[];
    for(const id of set) if(cells?.[id]?.owner===defender) out.push(id);
    return out;
  };

  window.__SIM_LOCAL_CHANGE_CELLS__ = (cells,red,blue,changed,radius=2) => frontCandidates(cells,red,blue,changed,null,radius);

  // ---------- Incremental frontline edges for replay / local topology changes ----------
  // V87: canonical edge segments and verified local changes, never truncate a dirty region.
  window.__SIM_FRONTLINE_VERSIONED__ = new WeakSet();
  const pointKey = p => `${Math.round((((+p[0]+180)%360+360)%360-180)*1e7)},${Math.round(+p[1]*1e7)}`;
  const edgeKey = edge => {
    if(!Array.isArray(edge)||edge.length!==2) return '';
    const a=pointKey(edge[0]),b=pointKey(edge[1]); return a<b?`${a}|${b}`:`${b}|${a}`;
  };
  window.__SIM_FAST_UPDATE_FRONTLINE__ = (oldEdges,cells,changedIds) => {
    const full=()=>window.__SIM_FULL_FRONTLINE__(cells);
    if(window.__V94_TOPOLOGY__?.report().enabled) {
      // V94 independently compares actual ownership, not just caller hints.
      return full();
    }
    const changed=capturedIds(changedIds),valid=window.__SIM_FRONTLINE_VERSIONED__;
    if(!Array.isArray(oldEdges)||!valid.has(oldEdges)) return full();
    if(!changed.length) return oldEdges;
    if(changed.length>1500||changed.some(id=>!cells?.[id])) return full();
    try{
      const map=new Map(),pairs=new Set();
      for(const e of oldEdges){const k=edgeKey(e);if(k)map.set(k,e);}
      for(const id of changed){
        for(const nb of h3Neighbors(id)){
          if(nb===id||!cells?.[nb]) continue;
          const pair=id<nb?`${id}|${nb}`:`${nb}|${id}`;
          if(pairs.has(pair))continue;pairs.add(pair);
          const a=cells[id].owner,b=cells[nb].owner;
          for(const segment of window.__SIM_H3_SHARED_SEGMENTS__(id,nb)){
            const k=edgeKey(segment);map.delete(k);
            if((a==='red'&&b==='blue')||(a==='blue'&&b==='red'))map.set(k,segment);
          }
        }
      }
      const result=[...map.values()];valid.add(result);return result;
    }catch{return full();}
  };

  // V100 candidate: presentation-only snapshot reconciliation. Trail metadata is
  // not authoritative; a same-index interpolated video frame can also differ.
  const replayTracker={lastIndex:null};
  const has=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
  window.__SIM_REPLAY_CELL_IDS__ = (state,targetIndex,owners,trail) => {
    replayTracker.lastIndex=targetIndex;
    const frame=state?.history?.[targetIndex], legal=frame?.cellOriginalOwners||{}, cells=state?.cells||{};
    const final=/^【(?:战后边界|平定融入|领土确认)】/.test(frame?.dailyEventText||'');
    const ids=[];
    for(const id of Object.keys(owners||{})){
      if(!has(cells,id))continue;
      const c=cells[id];if(!c||owners[id]===undefined)continue;
      const original=c.initialOriginalOwner||c.originalOwner;
      const nextOriginal=legal[id]??(final?owners[id]??original:original);
      if(c.owner!==owners[id]||c.originalOwner!==nextOriginal)ids.push(id);
    }
    // Core updates the legal-border revision upon actual change; do not bump twice.
    return ids;
  };
  window.__SIM_FRAME_CHANGED_IDS__ = (prev,next,allIds) => {
    const a=prev?.cellOwners,b=next?.cellOwners;
    if(!a||!b||typeof a!=='object'||typeof b!=='object')return allIds||[];
    if(a===b&&prev?.cellOriginalOwners===next?.cellOriginalOwners)return [];
    const ids=new Set();
    if(a!==b){for(const id in b)if(a[id]!==b[id]||!has(a,id))ids.add(id);
    for(const id in a)if(!has(b,id))ids.add(id);}
    const al=prev?.cellOriginalOwners||{},bl=next?.cellOriginalOwners||{};
    if(al!==bl){for(const id in bl)if(al[id]!==bl[id]||!has(al,id))ids.add(id);
    for(const id in al)if(!has(bl,id))ids.add(id);}
    return [...ids];
  };

  // ---------- Map territory rendering: static home polygons + small changed overlays ----------
  let territoryCache=null;
  function territorySignature(red,blue,cells){
    const sample=red?.headquartersCell||blue?.headquartersCell||Object.keys(cells||{})[0]||'';
    return `${scenarioKeyFromSides(red,blue)}|${sample}|b${window.__SIM_TERRITORY_BORDER_REV__||0}`;
  }
  function safeCollection(jr,features){try{return jr(features||[])}catch{return {type:'FeatureCollection',features:[]}}}
  // V99.1: read the authoritative current cells even if the trail is incomplete.
  // Cache only display geometry; never mutate shared polygon features or ownership.
  const sameIds=(a,b)=>!!a&&a.length===b.length&&a.every((v,i)=>v===b[i]);
  function cachedPolygon(previous,ids,Ic,jr){
    if(previous&&sameIds(previous.ids,ids))return previous;
    try{const data=ids.length?jr([Ic(ids,true)]):jr([]);return {ids:ids.slice(),data};}
    catch{return {ids:null,data:safeCollection(jr,[])};}
  }
  window.__SIM_FAST_TERRITORY_RENDER__ = (cells,status,trail,Ic,jr,red,blue,theme,groups195) => {
    const sig=territorySignature(red,blue,cells),old=territoryCache?.sig===sig?territoryCache:null;
    const exporting=window.__VIDEO_VERSION__?.isBusy?.()===true;
    // During replay applyReplayFrame replaces cells on any ownership or city change.
    // Do not rely on object identity in live simulation, which may mutate cells in place.
    const session=window.__VIDEO_VERSION__?.session?.();
    // A live finish appends several history entries at once. Use the last
    // legal snapshot for paint only, never rewrite the live cells or replay.
    const st225=theme==='satellite'&&!exporting&&status==='finished'?window.__SIM_STORE__?.getState():null;
    const end225=st225&&st225.replayIndex==null?st225.history?.at(-1):null;
    const legal225=window.__TNO_VIDEO__.homeFrame(end225)?end225.cellOriginalOwners:null;
    const sameBoard=exporting&&old?.exportCells===cells&&old?.theme===theme&&old?.session===session;
    const {redHome,blueHome,redCap,blueCap,redNow,blueNow}=groups195|| (sameBoard?old.groups:{redHome:[],blueHome:[],redCap:[],blueCap:[],redNow:[],blueNow:[]});
    if(!groups195&&!sameBoard)for(const id of window.__GRID178__.keys(cells)){
      const cell=cells[id],base=legal225?.[id]||cell?.originalOwner||cell?.initialOriginalOwner;
      if((theme==='tno'||theme==='tfr')){if(cell?.owner==='red')redNow.push(id);else if(cell?.owner==='blue')blueNow.push(id);}
      if(base==='red'){redHome.push(id);if(cell.owner==='blue')blueCap.push(id);}
      else if(base==='blue'){blueHome.push(id);if(cell.owner==='red')redCap.push(id);}
    }
    const hidden=exporting&&(theme==='tno'||theme==='tfr');
    const rh=cachedPolygon(old?.rh,redHome,Ic,jr),bh=cachedPolygon(old?.bh,blueHome,Ic,jr),rc=cachedPolygon(old?.rc,hidden?[]:redCap,Ic,jr),bc=cachedPolygon(old?.bc,hidden?[]:blueCap,Ic,jr);
    const tr=(theme==='tno'||theme==='tfr')?cachedPolygon(old?.tr,redNow,Ic,jr):null,tb=(theme==='tno'||theme==='tfr')?cachedPolygon(old?.tb,blueNow,Ic,jr):null;
    territoryCache={sig,rh,bh,rc,bc,tr,tb,theme,session,exportCells:exporting?cells:null,groups:{redHome,blueHome,redCap,blueCap,redNow,blueNow}};
    const fRed=[],fBlue=[],flash=[],flashGroups=[];
    // RC8: never render an unverified event as a white change. This check is
    // strictly visual; it does not change ownership, history, or game rules.
    let verified=[];
    try{const state=window.__SIM_STORE__?.getState?.();const video=exporting?window.__TNO_VIDEO__?.verified(cells):null;if(video!==null&&video!==undefined)verified=video;else if(state?.cells===cells&&Array.isArray(state.history)){const idx=state.replayIndex??state.history.length-1,prev=state.history[idx-1],cur=state.history[idx];if(prev?.cellOwners&&cur?.cellOwners&&(state.replayIndex!=null||cur.tick===state.tick)){for(const id of window.__FRONT178__.changes(prev,cur)){const a=prev.cellOwners[id],b=cur.cellOwners[id];if((a==='red'||a==='blue')&&(b==='red'||b==='blue')&&a!==b&&cells[id]?.owner===b)verified.push(id);}}else verified=window.__V98_INTEGRATION__?.trailAudit?.(cells,trail,state)?.verifiedIds??[];}}catch{}
    if(legal225)verified=[];
    for(const id of verified){const side=cells?.[id]?.owner;if(side==='red')fRed.push(id);else if(side==='blue')fBlue.push(id);}
    const dark208=theme==='tno'||theme==='tfr';
    for(const ids of dark208?[[...new Set([...fRed,...fBlue])]]:[fRed,fBlue]){
      if(!ids.length)continue;
      const bands=new Map();for(const id of ids){const a=exporting?window.__TNO_VIDEO__?.trailOpacity?.(id):null,bin=a==null?null:Math.max(.025,Math.round(a*20)/20);if(!bands.has(bin))bands.set(bin,[]);bands.get(bin).push(id);}
      for(const [opacity,group] of bands)try{const prior=old?.flashGroups?.find(g=>sameIds(g.ids,group));const f=prior?.geometry||Ic(group,true);if(f?.geometry){const feature=prior&&prior.opacity===opacity?prior.feature:{...f,properties:{...(f.properties||{}),trailColor:'#fefefe',...(opacity==null?{}:{trailOpacity:opacity})}};flash.push(feature);flashGroups.push({ids:group,geometry:f,feature,opacity});}}catch{}
    }
    const flashData=old?.flashData&&old.flashData.features.length===flash.length&&flash.every((f,i)=>f===old.flashData.features[i])?old.flashData:safeCollection(jr,flash);
    territoryCache.flashGroups=flashGroups;territoryCache.flashData=flashData;
    return window.__EDGE191__.render({redHome,blueHome,redCaptured:redCap,blueCaptured:blueCap,redData:rh.data,blueData:bh.data,redCapturedData:rc.data,blueCapturedData:bc.data,flashData,tnoRedData:tr?.data,tnoBlueData:tb?.data},cells);
  };

  // ---------- City GeoJSON does not change with territory ownership visually; build once ----------
  let cityCache=null,exportCityCache=null;
  window.__SIM_FAST_CITY_DATA__ = (cells,centerFn,pointFn,collectionFn) => {
    const store=window.__SIM_STORE__?.getState?.(), red=store?.red,blue=store?.blue;
    const sig=territorySignature(red,blue,cells)+'|'+(red?.capitalCell||'')+'|'+(blue?.capitalCell||'')+'|'+(store?.replayIndex??'live');
    const exporting=window.__VIDEO_VERSION__?.isBusy?.()===true;
    if(!exporting){exportCityCache=null;}
    else if(exportCityCache?.cells===cells&&exportCityCache.sig===sig&&exportCityCache?.session===window.__VIDEO_VERSION__?.session?.())return exportCityCache.data;
    const fake=/区域城市|交通城市|工业城市|后方城市|北部城市|南部城市|东部城市|西部城市|战略城市|枢纽城市|城市\s*\d+$|前沿据点|弹药整备所|防线中枢|社区堡垒|前沿阵地|后勤军需库|核心枢纽|街区要塞|指挥部$|首都$/;
    const feats=[];let sample='';const entries=[];
    for(const id of window.__GRID178__.keys(cells)){if(!sample)sample=id;const d=cells[id];if((d?.isCapital||d?.isImportantCity)&&d.cityName&&window.__REAL_PLACES__?.isReal(d))entries.push([id,d.cityName,(id===red?.capitalCell||id===blue?.capitalCell)?'capital':'city',d.owner,d.cityLat,d.cityLng]);}
    // Compare actual visible fields, not playback index; capital moves and captures invalidate.
    const key=JSON.stringify(entries);if(!exporting&&cityCache?.key===key)return cityCache.data;if(exporting&&exportCityCache?.key===key){exportCityCache.cells=cells;exportCityCache.session=window.__VIDEO_VERSION__?.session?.();return exportCityCache.data;}
    for(const [id,name,type,owner,cityLat,cityLng] of entries){const p=centerFn(id),lat=cityLat!==void 0?cityLat:p[0],lng=cityLng!==void 0?cityLng:p[1];feats.push(pointFn([lng,lat],{name,type,owner,icon:'city-dot'}));}
    const data=collectionFn(feats);if(exporting)exportCityCache={key,cells,data,sig,session:window.__VIDEO_VERSION__?.session?.()};else cityCache={sig,sample,data,key};return data;
  };

})();