/* V98: versioned preferences and opt-in, read-only display/state diagnostics. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else{root.__V98_INTEGRATION__=api;api.startup();}})(typeof window==='undefined'?globalThis:window,function(root){
'use strict';
const KEY='geo-sandbox-v98-preferences',DEFAULT=Object.freeze({schema:1,geometry:'topology',legacyCleanup:true});
const validGeometry=x=>x==='legacy'||x==='topology';
function normalize(x){const p={...DEFAULT};if(!x||x.schema!==1)return p;if(validGeometry(x.geometry))p.geometry=x.geometry;if(typeof x.legacyCleanup==='boolean')p.legacyCleanup=x.legacyCleanup;return p;}
function createPreferences(storage){let value={...DEFAULT},storageState='available';try{if(!storage)throw Error('unavailable');const raw=storage.getItem(KEY);if(raw!==null){value=normalize(JSON.parse(raw));const cleaned=JSON.stringify(value);if(raw!==cleaned)storage.setItem(KEY,cleaned);}}catch(_){storageState='unavailable or invalid';}return Object.freeze({get:()=>({...value}),status:()=>storageState,save(patch){value=normalize({...value,...patch,schema:1});try{if(!storage)throw Error('unavailable');storage.setItem(KEY,JSON.stringify(value));storageState='available';return {saved:true,value:{...value}};}catch(_){storageState='unavailable or invalid';return {saved:false,value:{...value}};}},reset(){return this.save(DEFAULT);}});}
let storage;try{storage=root.localStorage;}catch(_){}
// Remove the retired workspace's storage only; preserve all other application data.
try{storage?.removeItem('geo-sandbox:fictional-terrain:workspace:v1');}catch(_){}const preferences=createPreferences(storage);let activeGeometry=null,activeCleanup=preferences.get().legacyCleanup;
function startup(){const top=root.__V94_TOPOLOGY__;if(!top||typeof top.setEnabled!=='function')return null;if(activeGeometry!==null)return activeGeometry;const choice=preferences.get().geometry;top.setEnabled(choice==='topology');activeGeometry=choice;return choice;}
function cleanupStatus(){return {active:activeCleanup,requested:preferences.get().legacyCleanup,restartNeeded:activeCleanup!==preferences.get().legacyCleanup};}
function geometryStatus(){return {active:activeGeometry,requested:preferences.get().geometry,restartNeeded:activeGeometry!==null&&activeGeometry!==preferences.get().geometry,available:activeGeometry!==null};}
const LIMITS=Object.freeze({cells:40000,lines:20000,vertices:60000,history:3});
function sizeAtMost(obj,limit){if(!obj||typeof obj!=='object'||Array.isArray(obj))return null;let n=0;for(const k in obj)if(Object.prototype.hasOwnProperty.call(obj,k)&&++n>limit)return null;return n;}
function geometrySummary(lines,top,clip){if(!Array.isArray(lines))return {status:'unavailable'};if(lines.length>LIMITS.lines)return {status:'limit'};let n=0;for(const line of lines){if(Array.isArray(line))n+=line.length;if(n>LIMITS.vertices)return {status:'limit'};}if(!top||!clip)return {status:'unavailable'};try{const d=top.describe(lines),rendered=clip.clipLines(d.lines);return {status:'checked',inputLines:lines.length,edgeCount:d.edgeCount,components:d.components.length,closed:d.components.filter(c=>c.kind==='closed').length,branched:d.components.filter(c=>c.kind==='branched').length,duplicates:d.duplicates,invalid:d.invalid,degenerate:d.degenerate,renderedLines:rendered.length,totalKm:d.components.reduce((n,c)=>n+c.lengthKm,0),largestEdgeShare:d.edgeCount?d.components.reduce((n,c)=>Math.max(n,c.edgeCount),0)/d.edgeCount:0,singleEdgeComponents:d.components.filter(c=>c.edgeCount===1).length};}catch(e){return {status:'error',reason:String(e.message).slice(0,160)};}}
// RC5: bounded runtime diagnostics; never modify game state or create new events.
let runtime=[],unknownBoundary=0,lastError=null,ownershipAudit=null;
function resetRuntime(){runtime=[];unknownBoundary=0;lastError=null;ownershipAudit=null;}
function noteBoundaryUnknown(){unknownBoundary=Math.min(Number.MAX_SAFE_INTEGER,unknownBoundary+1);}
function noteOwnershipAudit(changed,rejected){ownershipAudit={changed,rejected};}
function noteRuntimeError(e){lastError=String(e?.message||e||'unknown').slice(0,180);}
function recordRuntime(before,after,ms){runtime.push({beforeTick:before?.tick??null,tick:after?.tick??null,beforeDate:before?.date??null,date:after?.currentDate??null,status:after?.status??null,ms:Math.max(0,Number(ms)||0)});if(runtime.length>24)runtime.shift();}
function runtimeSummary(state){const frames=Array.isArray(state?.history)?state.history:[],recent=frames.slice(-12),last=runtime.at(-1),durations=runtime.map(x=>x.ms).sort((a,b)=>a-b);let unchanged=0,compared=0,latestChanged=null;
 // compare actual archived owners, not count differences or the captured-cell trail
 if(!state?.isRecordingVideo&&state?.replayIndex==null)for(let i=recent.length-1;i>0;i--){const a=recent[i-1]?.cellOwners,b=recent[i]?.cellOwners;if(sizeAtMost(a,LIMITS.cells)===null||sizeAtMost(b,LIMITS.cells)===null)break;let diff=0;for(const k in a)if(Object.prototype.hasOwnProperty.call(a,k)&&a[k]!==b[k])diff++;for(const k in b)if(Object.prototype.hasOwnProperty.call(b,k)&&!Object.prototype.hasOwnProperty.call(a,k))diff++;if(latestChanged===null)latestChanged=diff;compared++;if(diff)break;unchanged++;}
 const sameTick=runtime.length?runtime.filter(x=>x.tick===x.beforeTick).length:0,sameDate=runtime.filter(x=>x.date!==null&&x.date===x.beforeDate).length;
 return {sampleCount:runtime.length,sameTick,sameDate,ownershipAudit:ownershipAudit&&{...ownershipAudit},lastTick:last?.tick??null,lastDate:last?.date??null,lastMs:last?.ms??null,maxMs:durations.at(-1)??null,unknownBoundary,lastError,compared,unchanged,latestChanged,finished:!!state?.winner||state?.status==='finished'};
}
function indicatorSummary(state){if(state?.replayIndex!=null||state?.isRecordingVideo)return {status:'skipped-replay'};let units=0,missing=0,partial=0,conflicting=0,stale=0;for(const side of ['red','blue']){const list=state?.[side]?.units;if(!Array.isArray(list))continue;for(const u of list){if(!u||u.status==='destroyed')continue;if(++units>20000)return {status:'limit'};const cell=state.cells?.[String(u.cellId||'').split(':')[0]];if(!cell||cell.owner!==(u.side||side)){missing++;continue;}const value=Number.isFinite(u.supplyLevel)?u.supplyLevel:null,cv=Number.isFinite(cell.supplyLevel)?cell.supplyLevel:null;if(value!==null&&value>0&&value<1)partial++;if(value!==null&&typeof u.supplyConnected==='boolean'&&(value>0)!==u.supplyConnected)conflicting++;if(value!==null&&cv!==null&&Math.abs(value-cv)>0.001)stale++;}}return {status:'checked',units,missing,partial,conflicting,stale};}
// RC8: presentation-only trail verification against adjacent archived snapshots.
// An event list by itself is not proof of a visible ownership change.
function trailAudit(cells,trail,state){
 const ids=new Set();let invalid=0,duplicates=0;
 if(Array.isArray(trail))for(const value of trail){if(typeof value!=='string'||!value.split(':')[0]){invalid++;continue;}const id=value.split(':')[0];if(ids.has(id))duplicates++;else ids.add(id);}
 const out={status:'unavailable',requested:ids.size,invalid,duplicates,unchanged:0,mismatch:0,missing:0,verifiedIds:[]};
 if(!ids.size){out.status='empty';return out;}
 const frames=state?.history;
 if(!Array.isArray(frames)||state?.cells!==cells)return out;
 const replay=state.replayIndex!=null,idx=replay?state.replayIndex:frames.length-1;
 if(!Number.isInteger(idx)||idx<1||idx>=frames.length)return out;
 const previous=frames[idx-1],current=frames[idx];
 if(!replay&&(state.isRecordingVideo||!current||current.currentDate!==state.currentDate||(current.tick!=null&&current.tick!==state.tick)))return out;
 const a=previous?.cellOwners,b=current?.cellOwners;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)||Array.isArray(b))return out;
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 out.status='checked';
 for(const id of ids){
   if(!own(a,id)||!own(b,id)||!own(cells,id)||typeof a[id]!=='string'){out.missing++;continue;}
   const owner=cells[id]?.owner;
   if(a[id]===b[id]){out.unchanged++;continue;}
   if(owner!==b[id]||(owner!=='red'&&owner!=='blue')){out.mismatch++;continue;}
   out.verifiedIds.push(id);
 }
 return out;
}
// Scalar-only fallback for a large scene. Does not build large delta arrays,
// allocate ownership maps, or run geometry operations.
function largeStateSummary(state){
 const cells=state.cells;if(!cells||typeof cells!=='object'||Array.isArray(cells))return {status:'limit-or-unavailable'};
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k),counts={red:0,blue:0},issues=[];
 const last=Array.isArray(state.history)?state.history.at(-1):null;
 const h=last?.cellOwners,compare=!!h&&typeof h==='object'&&!Array.isArray(h)&&last.currentDate===state.currentDate&&(last.tick==null||last.tick===state.tick);
 let checked=0,invalid=0,diff=0;
 for(const id in cells){if(!own(cells,id))continue;checked++;const owner=cells[id]?.owner;if(typeof owner!=='string'||!owner)invalid++;else if(owner==='red'||owner==='blue')counts[owner]++;if(compare&&(!own(h,id)||h[id]!==owner))diff++;}
 if(compare)for(const id in h)if(own(h,id)&&!own(cells,id))diff++;
 if(invalid)issues.push({kind:'invalid-owner',count:invalid});
 for(const side of ['red','blue'])if(typeof state[side]?.controlledCells==='number'&&state[side].controlledCells!==counts[side])issues.push({kind:'live-count',side,declared:state[side].controlledCells,actual:counts[side]});
 if(compare&&diff)issues.push({kind:'history-owners',count:diff});
 return {status:'checked-counts',checked,historyChecked:compare,issues};
}
function inspectState(state,deps){if(!state||typeof state!=='object')throw Error('store unavailable');const {territory,history,topology,clip}=deps;const frames=Array.isArray(state.history)?state.history:[],count=sizeAtMost(state.cells,LIMITS.cells);const replay=state.replayIndex!=null||!!state.isRecordingVideo;const report={version:'100.0.0-rc8',status:typeof state.status==='string'?state.status:null,replay,historyFrames:frames.length,cellCount:count,runtime:runtimeSummary(state),indicators:indicatorSummary(state),geometry:geometrySummary(state.frontlineEdges,topology,clip),current:{status:'unavailable'},history:{status:'unavailable'}};
 if(replay)report.current={status:'skipped-replay'};else if(count===null)report.current=largeStateSummary(state);else if(territory){try{const tail=frames.at(-1);const safeTail=!tail?.cellOwners||sizeAtMost(tail.cellOwners,LIMITS.cells)!==null;const s=safeTail?state:{...state,history:[]};const check=territory.checkState(s).summary;report.current={status:'checked',historyChecked:check.historyChecked,issues:check.issues};}catch(e){report.current={status:'error',reason:String(e.message).slice(0,160)};}}
 const recent=frames.slice(-LIMITS.history);if(!recent.length)report.history={status:'empty'};else if(recent.some(f=>sizeAtMost(f?.cellOwners,LIMITS.cells)===null))report.history={status:'limit-or-unavailable'};else if(history){try{const r=history.inspect(recent,{limit:LIMITS.history});report.history={status:'checked',verified:r.verified,transitions:r.transitions,issues:r.issues.map(i=>({...i,index:i.index+frames.length-recent.length,...(Number.isInteger(i.from)?{from:i.from+frames.length-recent.length}:{})}))};}catch(e){report.history={status:'error',reason:String(e.message).slice(0,160)};}}
 const trail=trailAudit(state.cells,state.lastTickCapturedCells,state);
 const {verifiedIds,...counts}=trail;report.trail={...counts,verified:verifiedIds.length};
 return report;
}
function inspect(){try{const s=root.__SIM_STORE__;if(!s||typeof s.getState!=='function')throw Error('store unavailable');return {ok:true,data:inspectState(s.getState(),{territory:root.__V95_TERRITORY__,history:root.__V96_HISTORY__,topology:root.__V94_TOPOLOGY__,clip:root.__V96_DISPLAY_GEOMETRY__})};}catch(e){return {ok:false,reason:String(e.message).slice(0,160)};}}
return Object.freeze({version:'100.0.0-rc8',KEY,DEFAULT,LIMITS,normalize,createPreferences,preferences,startup,geometryStatus,cleanupStatus,inspectState,inspect,resetRuntime,recordRuntime,noteBoundaryUnknown,noteRuntimeError,noteOwnershipAudit,runtimeSummary,trailAudit});
});
