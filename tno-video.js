/* V111: presentation-only video timeline, verified change masks and film finish. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.__TNO_VIDEO__=api;})(typeof window==='undefined'?globalThis:window,function(root){'use strict';
const TRAIL_SECONDS=.5, HOLD_SECONDS=.7;
// Dedicated terminal sweep: destination ownership and highlight share the same output frame.
function isSettlement(f){return /^【(?:终局时刻|战后管制|战后秩序|战线停火|平定融入|领土确认|停战协议|战后边界)】|恢复战前边界|双方签订紧急停战协议|双方签署和平条约|赢得全面胜利并占领全境/.test(f?.dailyEventText||'');}
// When rounds have unequal screen time, limit abrupt changes of label
// speed at slot boundaries. Never alter map, count, manual or date timing.
function paceLabels(output,fps,active){
 const n=Math.min(active,output.length),radius=Math.max(1,Math.round(fps*.115));
 const day=f=>f.movieDay??f.originalHistoryIdx;
 for(let i=1;i<n-1;i++){
  const f=output[i],d=day(f);
  if(f.movieDay==null||f.settlementSweep||f.settlementSweepBase||f===output[i-1]||f===output[i+1])continue;
  const span=Math.min(i,n-1-i,radius);
  let shift=0,weight=0;
  for(let k=1;k<=span;k++){
   const l=day(output[i-k]),r=day(output[i+k]);
   if(!(l<=d&&d<=r))break;
   const w=span+1-k;shift+=(l+r-2*d)*w;weight+=2*w;
  }
  const offset=Math.max(-.45,Math.min(.45,shift/(weight+span+1)));
  if(Math.abs(offset)>.0001)output[i]={...f,captionDay225:d+offset};
 }
 return output;
}
function homeFrame(f){return /^【(?:平定融入|领土确认|战后边界)】/.test(f?.dailyEventText||'');}
// Use the actual output clock (including the hold), independent of the date
// and of how many output frames were assigned to each turn.
function ending(frames,history,fps,style){
 // Raw and interpolated exports have different numbers of frames per turn.
 // Time all caption dissolves in video seconds, independent of playback speed.
 const cfg=root.__SIM_STORE__?.getState?.().captions219;
 if(cfg?.enabled&&history?.length){
  const at=new Map();
  let cursor=0;
  frames=frames.map((frame,i)=>{
   const day=Math.floor((frame.movieDay??frame.originalHistoryIdx??0)+1e-7);
   while(cursor<=day&&cursor<history.length){
    at.set(history[cursor].tick??cursor,i/fps);cursor++;
   }
   return {...frame,clock226:{seconds:i/fps,at}};
  });
 }
 const last=frames.length-1;
 if(!history?.length||!isSettlement(history.at(-1))||last<1)return frames;
 let first=last;
 while(first>0&&isSettlement(history[frames[first-1].originalHistoryIdx]||frames[first-1]))first--;
 const duration=Math.max(1,Math.min(last-first,Math.round(.58*fps)));
 const base=history[Math.max(0,(frames[first].originalHistoryIdx??1)-1)];
 for(let i=first;i<=last;i++){
  const f=frames[i],u=Math.min(1,(i-first+1)/duration);
  const next={...f,fade225:1-u*u*(3-2*u),freeze225:base?.tick,
   red225:base?.redActiveTroops,blue225:base?.blueActiveTroops};
  if(style==='satellite'&&homeFrame(f)){
   // The final legal boundary is a recolour. Render the true merged map
   // once, never a second territorial sweep across the same captured area.
   const target=history[f.originalHistoryIdx]||f;
   next.cellOriginalOwners=target.cellOriginalOwners;
   next.cellOwners=target.cellOwners;
   delete next.sweepStep;delete next.videoDelta;delete next.slot;
   next.settlementSweep=true;
  }
  frames[i]=next;
 }
 return frames;
}
function sameState(a,b){return a?.cellOwners===b?.cellOwners&&a?.cellOriginalOwners===b?.cellOriginalOwners;}
function sweepOrder(before,after,legalBefore,legalAfter,neighbors,controlOnly=false){
 const ids=Object.keys(after).filter(id=>(after[id]==='red'||after[id]==='blue')&&(before[id]!==after[id]||(!controlOnly&&legalBefore?.[id]!==legalAfter?.[id]))).sort();
 const pending=new Set(ids),dist=new Map(),queue=[];const adjacent=id=>{try{return neighbors(id)||[];}catch{return [];}};
 const target=id=>after[id]+(controlOnly?'':'|'+(legalAfter?.[id]??''));
 for(const id of ids)if(adjacent(id).some(nb=>!pending.has(nb)&&target(nb)===target(id))){dist.set(id,0);queue.push(id);}
 const visit=()=>{for(let j=0;j<queue.length;j++){const id=queue[j];for(const nb of adjacent(id))if(pending.has(nb)&&!dist.has(nb)&&target(nb)===target(id)){dist.set(nb,dist.get(id)+1);queue.push(nb);}}queue.length=0;};visit();
 for(const id of ids)if(!dist.has(id)){dist.set(id,0);queue.push(id);visit();}
 return ids.sort((a,b)=>dist.get(a)-dist.get(b)||(a<b?-1:a>b?1:0));
}
function planTerminal(history,active,fps,neighbors,style){
 const controlOnly=style==='tno'||style==='tfr';
 if(!Array.isArray(history)||history.length<2||typeof neighbors!=='function')return null;
 let start=history.length;while(start>1&&isSettlement(history[start-1]))start--;if(start===history.length)return null;
 const stages=[];let before=history[start-1],legal=before.cellOriginalOwners;
 if(!legal){for(let i=start-2;i>=0&&!legal;i--)legal=history[i].cellOriginalOwners;legal=legal||history[0].cellOwners;}
 const base={...before,originalHistoryIdx:start-1,cellOriginalOwners:legal,settlementSweepBase:true};
 for(let i=start;i<history.length;i++){const f=history[i],nextLegal=f.cellOriginalOwners||legal;const order=sweepOrder(before.cellOwners||{},f.cellOwners||{},legal,nextLegal,neighbors,controlOnly);stages.push({f,i,before,legal,nextLegal,order});before=f;legal=nextLegal;}
 if(!stages.some(s=>s.order.length||(controlOnly&&Object.keys(s.nextLegal||{}).some(id=>s.legal?.[id]!==s.nextLegal[id])))||active<=stages.length+1)return null;
 const changing=stages.filter(s=>s.order.length).length,desired=stages.reduce((n,s)=>n+(s.order.length?Math.max(2,Math.round(fps*.8)):1),0);
 const reserve=Math.min(active-1,Math.max(stages.length,Math.min(desired,Math.max(stages.length+changing,Math.floor(active*.45)))));
 const extra=reserve-stages.length;for(const s of stages)s.count=1+(s.order.length?Math.floor(extra/changing):0);
 let left=reserve-stages.reduce((n,s)=>n+s.count,0);for(const s of stages)if(s.order.length&&left>0){s.count++;left--;}
 return {start,base,stages,prefixCount:active-reserve,controlOnly};
}
function terminalFrames(frames,history,active,fps,neighbors,style,planned){
 const plan=planned===undefined?planTerminal(history,active,fps,neighbors,style):planned;if(!plan)return null;
 const {start,base,stages,prefixCount,controlOnly}=plan,ordinary=frames.filter(f=>f.originalHistoryIdx<start),source=ordinary.length?ordinary:[base];
 const out=Array.from({length:prefixCount},(_,i)=>source[Math.round(i/Math.max(1,prefixCount-1)*(source.length-1))]);out[out.length-1]=base;
 let first=true;
 for(const s of stages){let owners=s.before.cellOwners||{},legalOwners=s.legal,done=0;
  for(let k=1;k<=s.count;k++){const end=Math.ceil(s.order.length*k/s.count);if(plan.compact){
    out.push({...s.f,originalHistoryIdx:s.i,cellOwners:null,cellOriginalOwners:null,
     sweepStep:{stage:s,end,last:k===s.count},movieDay:s.i-1+k/s.count,settlementSweep:true,
     settlementControlOnly:controlOnly,settlementSweepStart:first,lastTickCapturedCells:[]});
    first=false;continue;
   }
   if(end>done){owners={...owners};if(legalOwners!==s.nextLegal)legalOwners={...legalOwners};for(;done<end;done++){const id=s.order[done];owners[id]=s.f.cellOwners[id];if(legalOwners&&legalOwners!==s.nextLegal&&s.nextLegal&&Object.prototype.hasOwnProperty.call(s.nextLegal,id))legalOwners[id]=s.nextLegal[id];}}
   if(k===s.count){owners=s.f.cellOwners;legalOwners=s.nextLegal;}
   out.push({...s.f,originalHistoryIdx:s.i,cellOwners:owners,cellOriginalOwners:legalOwners,settlementSweep:true,settlementControlOnly:controlOnly,settlementSweepStart:first,lastTickCapturedCells:[]});first=false;
  }
 }
 return out;
}
// Compute the available ordinary frames before interpolation, not after it.
function outputPlan(history,total,fps=30,neighbors=root.__SIM_H3_NEIGHBORS__,style){
 total=Math.max(1,Math.floor(total));const hold=history?.length>1?Math.min(Math.round(fps*HOLD_SECONDS),Math.max(0,total-2)):0,active=total-hold;
 const terminal=planTerminal(history,active,fps,neighbors,style);
 return {active,terminal,endIndex:terminal?terminal.start-1:Math.max(0,(history?.length||1)-1),count:terminal?terminal.prefixCount:active};
}
// V202: time allocation for video playback only. Keep at least one sample per round,
// preserve event order and blend activity weights across adjacent rounds.
function roundSlots(rounds,count,fallback,activity){
 const slots=[0],offsets=[0],budget=Math.max(0,Math.floor(count)-1),exact=rounds>0&&budget>=rounds;
 if(!exact||!Array.isArray(activity)||activity.length!==rounds+1){
  for(let i=1;i<=rounds;i++){slots[i]=exact?Math.floor(i*budget/rounds)-Math.floor((i-1)*budget/rounds):fallback;offsets[i]=offsets[i-1]+slots[i];}
  return {slots,offsets,exact};
 }
 const levels=activity.slice(1).map(n=>Math.max(0,Number(n)||0));
 const moving=levels.filter(n=>n>0),mean=moving.reduce((a,b)=>a+b,0)/Math.max(1,moving.length);
 // V204: nearly constant event throughput, rather than equal-duration batches.
 // Quiet rounds keep a metadata sample but do not dominate the motion clock.
 const weights=levels.map(v=>mean? (v? .94*v/mean+.06 : .025):1);
 const sum=weights.reduce((a,b)=>a+b,0),extra=budget-rounds;
 let cumulative=0,used=0;
 for(let i=1;i<=rounds;i++){
  cumulative+=weights[i-1];
  const target=i===rounds?extra:Math.floor(extra*cumulative/sum+1e-8);
  slots[i]=1+target-used;used=target;offsets[i]=offsets[i-1]+slots[i];
 }
 return {slots,offsets,exact};
}
function timeline(frames,total,fps=30,history=null,neighbors=root.__SIM_H3_NEIGHBORS__,style,plan){if(!Array.isArray(frames)||!frames.length)return {frames:[],active:0};total=Math.max(1,Math.floor(total));const hold=(history?.length||frames.length)>1?Math.min(Math.round(fps*HOLD_SECONDS),Math.max(0,total-2)):0,active=plan?.active??(total-hold);const sweep=terminalFrames(frames,history,active,fps,neighbors,style,plan?.terminal);let lastDate=null,lastKey='';const output=Array.from({length:total},(_,i)=>{const f=sweep?sweep[Math.min(i,active-1)]:frames[Math.round(Math.min(1,i/Math.max(1,active-1))*(frames.length-1))],key=dateText(f?.currentDate);if(key==='----.--.--')return f;if(lastKey&&key<lastKey)return {...f,currentDate:lastDate};lastDate=f.currentDate;lastKey=key;return f;});return {active,frames:ending(paceLabels(output,fps,active),history,fps,style)};}
// Render-only pacing. Every real event remains within its historical round.
// Stable rank spreads simultaneous front events across available output slots,
// without reordering their existing smoothed spatial sequence or inventing changes.
function spreadEvents(events,slots,frame){
 slots=Math.max(1,Math.floor(slots));
 const ordered=events.slice().sort((a,b)=>a.smoothedGlobalTime-b.smoothedGlobalTime||a.rawGlobalTime-b.rawGlobalTime);
 // Reuse the original slots for each axis. Spatial smoothing may put the
 // far end before the entry on a curved line. Reorder only that chain.
 const report=frame?.front178;
 if(report?.rail&&ordered.length>1){
  const position=new Map(ordered.map((e,i)=>[e.cellId,i]));
  for(const side of ['red','blue']){
   const route=report.rail[side],state=report.railState?.[side];
   if(!route?.ids||!state?.axes)continue;
   let cursor=0;
   for(const axis of state.axes){
    const indices=[];
    for(let j=0;j<axis.steps;j++){
     const k=position.get(route.ids[cursor++]);if(k!=null&&ordered[k].side===side)indices.push(k);
    }
    if(indices.length<=1)continue;
    const chain=indices.map(k=>ordered[k]);indices.sort((a,b)=>a-b);
    for(let j=0;j<indices.length;j++)ordered[indices[j]]=chain[j];
   }
  }
 }
 return ordered.map((event,k)=>({event,slot:Math.min(slots,Math.max(1,Math.floor(k*slots/ordered.length)+1))}));
}
// No synthetic frames, including terminal sweeps. Reuse exact historical states at 30FPS.
function rawTimeline(history,total,fps=30){if(!Array.isArray(history)||!history.length)return {frames:[],active:0};total=Math.max(1,Math.floor(total));const hold=history.length>1?Math.min(Math.round(fps*HOLD_SECONDS),Math.max(0,total-2)):0,active=total-hold;const states=history.map((f,i)=>({...f,originalHistoryIdx:i}));const frames=Array.from({length:total},(_,i)=>states[active<=1?states.length-1:Math.floor(Math.min(i,active-1)*(states.length-1)/(active-1))]);return {frames:ending(frames,history,fps),active};}
function progress(i,active){return Math.min(1,Math.max(0,i/Math.max(1,active-1)));}
let current=null,trailMap=null,ordinaryMask=null;
// Display-only layers, based on the same verified history mask as V105.
const TRAIL_LAYERS=[{id:'tno-video-trail-outer',width:5.5,opacity:.07,blur:2.5},{id:'tno-video-trail-inner',width:2.8,opacity:.10,blur:1.1}];
const TFR_TRAIL_LAYERS=[{id:'tfr-video-trail-outer',width:4.8,opacity:.12,blur:2.2},{id:'tfr-video-trail-inner',width:2.1,opacity:.20,blur:.85}];
const FADE_OPACITY=['coalesce',['get','trailOpacity'],.34];
let trailStyle=null,maskState=null,trailMode=null;
function stopTrail(){const map=trailMap,style=trailStyle;trailMap=null;trailStyle=null;trailMode=null;if(!map)return;try{for(const l of [...TRAIL_LAYERS,...TFR_TRAIL_LAYERS])if(map.getLayer(l.id))map.removeLayer(l.id);if(map.getLayer('newly-captured-fill'))map.setPaintProperty('newly-captured-fill','fill-opacity',style?.opacity??.67);if(map.getLayer('newly-captured-outline'))map.setLayoutProperty('newly-captured-outline','visibility',style?.visibility??'visible');}catch(e){console.warn('Restore video trail:',e);}}
function startTrail(map,terminal=false){if(!map||!map.getSource('newly-captured-territory')||!map.getLayer('newly-captured-fill'))return false;const tno=!!map.getLayer('tno-control-border'),tfr=!!map.getLayer('tfr-country-outline'),layers=terminal?[]:tno?TRAIL_LAYERS:tfr?TFR_TRAIL_LAYERS:[];if(trailMap===map&&trailMode===terminal&&layers.every(l=>map.getLayer(l.id)))return true;if(trailMap)stopTrail();if(!terminal&&!layers.length)return false;trailMap=map;trailMode=terminal;trailStyle={opacity:map.getPaintProperty?.('newly-captured-fill','fill-opacity')??(tno||tfr?.67:.94),visibility:map.getLayoutProperty?.('newly-captured-outline','visibility')??'visible'};try{for(const l of layers)if(!map.getLayer(l.id))map.addLayer({id:l.id,type:'line',source:'newly-captured-territory',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#ffffff','line-width':l.width,'line-opacity':terminal?['*',l.opacity,['coalesce',['get','trailOpacity'],.34]]:l.opacity,'line-blur':l.blur}},tfr?'frontline-glow':'newly-captured-fill');map.setLayoutProperty('newly-captured-outline','visibility','none');map.setPaintProperty('newly-captured-fill','fill-opacity',terminal?FADE_OPACITY:tfr?.72:.64);return true;}catch(e){stopTrail();return false;}}
// Only actual output-frame ownership changes create a highlight. The newest
// transition wins, so an obsolete color/outline cannot cover a later state.
function prepare(frames,index,fps=30){const b=frames[index]?.cellOwners;if(!b){current=null;maskState=null;return;}const life=Math.max(1,Math.round(fps*TRAIL_SECONDS)),terminal=!!frames[index]?.settlementSweep;let m=maskState;if(!m||m.frames!==frames||m.life!==life||index!==m.index+1){m={frames,life,index:Math.max(0,index-life),recent:new Map()};}for(let i=m.index+1;i<=index;i++){const prev=frames[i-1],next=frames[i],old=prev?.cellOwners,now=next?.cellOwners;if(next?.settlementSweepStart&&!prev?.settlementSweepStart)m.recent.clear();if(!old||!now||sameState(prev,next))continue;for(const id of next.videoDelta??Object.keys(now)){if((now[id]==='red'||now[id]==='blue')&&Object.prototype.hasOwnProperty.call(old,id)&&(old[id]!==now[id]||(next.settlementSweep&&!next.settlementControlOnly&&prev.cellOriginalOwners?.[id]!==next.cellOriginalOwners?.[id])))m.recent.set(id,{owner:now[id],at:i});}}m.index=index;const strengths=new Map(),ids=[];for(const [id,v] of m.recent){const age=index-v.at;if(age>=life||b[id]!==v.owner){m.recent.delete(id);continue;}ids.push(id);if(terminal)strengths.set(id,.40*Math.pow(1-age/life,1.25));}maskState=m;current={b,ids,...(terminal?{strengths}:{})};}
function prepareLegacy(frame){const b=frame?.cellOwners,ids=Array.from(new Set((frame?.lastTickCapturedCells||[]).map(v=>String(v).split(":")[0])));current=b?{b,ids}:null;}
function prepareClean(frame){current={b:frame?.cellOwners||{},ids:[]};}
function clear(){current=null;maskState=null;ordinaryMask=null;stopTrail();}
function verified(cells){if(!current)return null;const {a,b}=current,ids=[];if(current.ids)return current.ids.filter(id=>(b[id]==="red"||b[id]==="blue")&&cells[id]?.owner===b[id]);for(const id of Object.keys(b)){const owner=b[id];if(Object.prototype.hasOwnProperty.call(a,id)&&(owner==='red'||owner==='blue')&&a[id]!==owner&&cells[id]?.owner===owner)ids.push(id);}return ids;}
function trailOpacity(id){return current?.strengths?.get(id)??null;}
function ready(map,style){try{if(!map.isStyleLoaded()||!map.getLayer('red-fill')||!map.getLayer('blue-fill'))return false;const shared=style==='tno'||style==='tfr';if(shared&&(!map.getLayer('tno-control-border')||map.__sharedMapStyle!==style))return false;if(!shared&&map.getLayer('tno-control-border'))return false;if(style==='baidu'&&!map.getSource('baidu'))return false;if((style==='offline'||style==='tfr')&&!map.getSource('world-land'))return false;const ids=['road-network-178','red-territory','blue-territory','red-country-base','blue-country-base','red-captured-territory','blue-captured-territory','newly-captured-territory','frontline','units','cities','public-place-labels'];if(shared){ids.push('tno-control-outline','tno-red-country','tno-blue-country','tno-relief','tno-lakes','tno-countries','tno-country-labels','tno-ocean-labels');}return ids.every(id=>{const src=map.getSource(id);return !src||(!src._isUpdatingWorker&&!src._hasPendingWorkerUpdate?.()&&map.isSourceLoaded(id));});}catch{return false;}}
// Await the exact display-state references submitted by the map effect, then a completed render.
// A previous idle event cannot acknowledge a new capture. No geometry or state writes here.
function markFrame(map,cells,trail,style){if(map)map.__videoDisplayFrame={cells,trail,style};}
function frameMatches(map,state,style){const f=map?.__videoDisplayFrame;return !!f&&!!state&&f.cells===state.cells&&f.trail===state.lastTickCapturedCells&&f.style===style;}
// While parked the only consumer of a repaint is waitFrame. Keep the actual
// MapLibre renderer and its source workers; coalesce partial tile notifications
// into a single repaint when the matching board has been submitted.
const batches=new WeakMap();
function batch(map){
 if(batches.has(map)||!map.triggerRepaint||!map.loaded)return ()=>{};
 const paint=map.triggerRepaint,own=Object.prototype.hasOwnProperty.call(map,'triggerRepaint');
 let queued=false,stopped=false;
 const job={need:null,force:()=>paint.call(map)};
 function request(){
  if(stopped||map.isMoving())return paint.call(map);
  if(!job.need||queued)return;
  queued=true;queueMicrotask(()=>{
   queued=false;
   if(!stopped&&job.need?.())paint.call(map);
  });
 }
 map.triggerRepaint=request;map.on('sourcedata',request);batches.set(map,job);
 return ()=>{
  if(stopped)return;stopped=true;map.off('sourcedata',request);batches.delete(map);
  if(map.triggerRepaint===request){if(own)map.triggerRepaint=paint;else delete map.triggerRepaint;}
  paint.call(map);
 };
}
function waitFrame(map,state,style,aborted=()=>false,timeout=10000){
 return new Promise((resolve,reject)=>{
  let timer,settled=false,passed=false,started=Date.now();
  const job=batches.get(map);
  const end=err=>{
   if(settled)return;settled=true;clearTimeout(timer);
   if(job)job.need=null;
   map.off('render',onRender);
   err?reject(err):resolve();
  };
  const valid=()=>frameMatches(map,state,style)&&ready(map,style);
  function onRender(){
   if(aborted())return end(Error('USER_ABORTED'));
   if(!valid()){passed=false;return;}
   if(passed)return end();
   passed=true;
   // The first frame and unsettled cameras use the original second paint.
   // A completed stationary render gets a second check after MapLibre returns.
   const complete=job&&!map.isMoving()&&map.loaded();
   queueMicrotask(()=>{
    if(settled)return;
    if(complete&&valid()&&!map.isMoving())end(aborted()?Error('USER_ABORTED'):null);
    else map.triggerRepaint();
   });
  }
  function check(){
   if(settled)return;
   if(aborted())return end(Error('USER_ABORTED'));
   if(Date.now()-started>=timeout)return end(Error('地图帧更新超时，已停止导出，避免重复旧画面'));
   // Advance style changes or a tile source that requires another render.
   if(job)job.force();else map.triggerRepaint();
   timer=setTimeout(check,120);
  }
  map.on('render',onRender);
  if(job){
   job.need=valid;
   map.triggerRepaint();
   timer=setTimeout(check,120);
  }else check();
 });
}
// Causal, bounded frame blending of already rendered pixels; never modifies snapshots.
// At 30 fps the retention is 0.32; normalize for other frame rates.
function blendWeight(fps=30){return Math.pow(.32,30/Math.max(1,Number(fps)||30));}
function createFrameBlend(w,h,fps=30,document=root.document){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const history=canvas.getContext('2d',{alpha:false});let initialized=false;
 if(!history)throw new Error('无法初始化帧混合画布');
 return {draw(ctx,source,exact=false){ctx.save();try{ctx.globalAlpha=1;ctx.drawImage(source,0,0,w,h);if(initialized&&!exact){ctx.globalAlpha=blendWeight(fps);ctx.drawImage(canvas,0,0,w,h);ctx.globalAlpha=1;}history.drawImage(ctx.canvas,0,0,w,h);initialized=true;}finally{ctx.restore();}},dispose(){initialized=false;canvas.width=canvas.height=0;}};
}
// Presentation-only two-sample screen dissolve. No geographical interpolation.
function samplePair(index,total,active,stride=2){
 total=Math.max(1,Math.floor(total));index=Math.max(0,Math.min(total-1,Math.floor(index)));stride=Math.max(1,Math.floor(stride));
 const end=Math.max(0,Math.min(total-1,Math.floor(active)-1)),start=index<=end?0:end,stop=index<=end?end:total-1;
 const left=start+Math.floor((index-start)/stride)*stride,right=Math.min(stop,left+stride);
 return {left,right:index===left?left:right,mix:right===left?0:(index-left)/(right-left)};
}
function createSampleCompositor(w,h,total,active,document=root.document,frames=null){
 // Exact V149 samples never blend. Draw the already validated candidate directly;
 // no two extra full-resolution buffers or copy per frame.
 if(frames){let disposed=false;return {async draw(ctx,index,capture){if(disposed)throw Error('视频采样已释放');const source=await capture(index);if(disposed)throw Error('视频采样已释放');ctx.save();try{ctx.globalAlpha=1;ctx.drawImage(source,0,0,w,h);}finally{ctx.restore();}},dispose(){disposed=true;}};}

 const slots=Array.from({length:2},()=>{const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('无法初始化视频采样画布');return {canvas,ctx,index:-1};});
 let disposed=false;
 async function acquire(index,keep,capture){let slot=slots.find(s=>s.index===index);if(slot)return slot;slot=slots.find(s=>s.index!==keep);if(!slot)throw Error('视频采样缓存不可用');slot.index=-1;const source=await capture(index);if(disposed)throw Error('视频采样已释放');slot.ctx.globalAlpha=1;slot.ctx.drawImage(source,0,0,w,h);slot.index=index;return slot;}
 return {async draw(ctx,index,capture){if(disposed)throw Error('视频采样已释放');let p=frames?{left:index,right:index,mix:0}:samplePair(index,total,active);const a=await acquire(p.left,p.right,capture),b=p.right===p.left?a:await acquire(p.right,p.left,capture);ctx.save();try{ctx.globalAlpha=1;ctx.drawImage(a.canvas,0,0,w,h);if(p.mix>0&&a!==b){ctx.globalAlpha=p.mix;ctx.drawImage(b.canvas,0,0,w,h);}}finally{ctx.restore();}},dispose(){disposed=true;for(const s of slots){s.index=-1;s.canvas.width=s.canvas.height=0;}}};
}
// Reuse only identical immutable export sample references and a stationary camera.
function cameraKey(map){try{if(map.isMoving()||!map.isStyleLoaded())return null;const c=map.getCenter(),canvas=map.getCanvas();return JSON.stringify([c.lng,c.lat,map.getZoom(),map.getBearing(),map.getPitch(),canvas.width,canvas.height]);}catch{return null;}}
function sampleKey(frames,index,fps=30,fade=false){prepare(frames,index,fps);const prior=frames[Math.max(0,index-Math.round(fps*TRAIL_SECONDS))]?.cellOwners,ids=current?.ids||[],ageKey=fade?ids.map(id=>id+':'+Math.round((current.strengths?.get(id)||0)*20)).join('|'):ids.join('|');return {frame:frames[index],prior,ageKey,ids};}
function sameSample(a,b){return !!a&&!!b&&a.frame===b.frame&&a.ageKey===b.ageKey;}
// A parked renderer keeps the original viewport and WebGL context alive, but never
// composites the main map to the screen. Restore exactly on all exit paths.
function parkMap(map){const container=map?.getContainer?.(),app=root.document?.getElementById?.('root'),overlay=root.document?.querySelector?.('.v92-video-overlay');const el=app&&overlay&&app.contains(container)&&!app.contains(overlay)?app:container;if(!el)return ()=>{};const style=el.style,old={opacity:style.opacity,pointerEvents:style.pointerEvents,aria:el.getAttribute('aria-hidden'),inert:el.inert};style.opacity='0';style.pointerEvents='none';el.setAttribute('aria-hidden','true');el.inert=true;let done=false;return ()=>{if(done)return;done=true;style.opacity=old.opacity;style.pointerEvents=old.pointerEvents;old.aria===null?el.removeAttribute('aria-hidden'):el.setAttribute('aria-hidden',old.aria);el.inert=old.inert;};}
function sourceVisible(map,id){try{
 const order=map.getLayersOrder?.();
 if(Array.isArray(order))return order.some(k=>map.getLayer(k)?.source===id&&map.getLayoutProperty(k,'visibility')!=='none');
 const layers=map.getStyle()?.layers;if(!Array.isArray(layers))return true;return layers.some(l=>l.source===id&&(map.getLayoutProperty?.(l.id,'visibility')??l.layout?.visibility)!=='none');}catch{return true;}}
// Geometry, legal ownership, city flags and capitals are fixed within the same
// history index. Unit interpolation is irrelevant only if there is no visible unit layer.
function sameMapSample(a,b,unitsVisible=true){if(sameSample(a,b))return true;if(!a||!b||a.ageKey!==b.ageKey)return false;const x=a.frame,y=b.frame;if(!x||!y||x.originalHistoryIdx!==y.originalHistoryIdx||x.cellOwners!==y.cellOwners||x.cellOriginalOwners!==y.cellOriginalOwners||!!x.settlementSweep!==!!y.settlementSweep||!!x.settlementSweepBase!==!!y.settlementSweepBase||!!x.settlementSweepStart!==!!y.settlementSweepStart)return false;return !unitsVisible||(x.redUnits===y.redUnits&&x.blueUnits===y.blueUnits);}
function sameHud(a,b){return !!a&&!!b&&a.length===b.length&&a.every((v,i)=>v===b[i]);}
// Do not spin indefinitely when an encoder stalls. Dequeue wakes early, polling is a compatibility fallback.
function waitEncoder(encoder,aborted=()=>false,limit=12,timeout=15000){return new Promise((resolve,reject)=>{let done=false,timer=null;const start=Date.now();const finish=err=>{if(done)return;done=true;clearTimeout(timer);encoder.removeEventListener?.('dequeue',check);err?reject(err):resolve();};function check(){if(done)return;clearTimeout(timer);if(aborted())return finish(new Error('USER_ABORTED'));if(encoder.state!=='configured')return finish(new Error('视频编码器已停止'));if(encoder.encodeQueueSize<=limit)return finish();if(Date.now()-start>=timeout)return finish(new Error('视频编码队列超时'));timer=setTimeout(check,25);}encoder.addEventListener?.('dequeue',check);check();});}
let finish=null;
function film(ctx,w,h,style='tno'){if(!ctx||!root.document)return;const key=style+':'+w+'x'+h;if(!finish||finish.key!==key){const tile=root.document.createElement('canvas');tile.width=1;tile.height=3;const t=tile.getContext('2d');t.fillStyle=style==='tfr'?'rgba(0,0,0,.12)':'rgba(0,0,0,.24)';t.fillRect(0,0,1,1);t.fillStyle='rgba(0,0,0,.04)';t.fillRect(0,1,1,1);t.fillStyle='rgba(0,0,0,.015)';t.fillRect(0,2,1,1);const c=root.document.createElement('canvas');c.width=w;c.height=h;const o=c.getContext('2d',{willReadFrequently:true});o.fillStyle=o.createPattern(tile,'repeat');o.fillRect(0,0,w,h);const g=o.createRadialGradient(w/2,h/2,Math.min(w,h)*.18,w/2,h/2,Math.hypot(w,h)/2);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,style==='tfr'?'rgba(0,0,0,.12)':'rgba(0,0,0,.19)');o.fillStyle=g;o.fillRect(0,0,w,h);finish={key,c};}ctx.save();ctx.drawImage(finish.c,0,0);ctx.restore();}
// Original 5x7 dot-matrix glyphs, no font download or external assets.
const DOTS={0:['01110','10001','10011','10101','11001','10001','01110'],1:['00100','01100','00100','00100','00100','00100','01110'],2:['01110','10001','00001','00010','00100','01000','11111'],3:['11110','00001','00001','01110','00001','00001','11110'],4:['00010','00110','01010','10010','11111','00010','00010'],5:['11111','10000','10000','11110','00001','00001','11110'],6:['01110','10000','10000','11110','10001','10001','01110'],7:['11111','00001','00010','00100','01000','01000','01000'],8:['01110','10001','10001','01110','10001','10001','01110'],9:['01110','10001','10001','01111','00001','00001','01110'],'.':['00000','00000','00000','00000','00000','00100','00100'],'-':['00000','00000','00000','11111','00000','00000','00000']};
function sideName(side,fallback){if(!side)return fallback;return side.countryName||side.name||(Array.isArray(side.members)&&side.members.length?side.members.map(m=>m.countryName||m.name||m.iso3).filter(Boolean).join(' / '):side.iso3)||fallback;}
function dateText(v){const m=String(v||'').match(/(\d{1,6})[-/.](\d{1,2})[-/.](\d{1,2})/);return m?m[1].padStart(4,'0')+'.'+m[2].padStart(2,'0')+'.'+m[3].padStart(2,'0'):'----.--.--';}
function hudLayout(w,h){const s=Math.min(w,h)/1080,p=24*s,bw=Math.min(w-2*p,292*s),dh=82*s,ch=126*s;return {s,p,bw,dh,ch,bottom:h-p-ch};}
function dots(ctx,text,x,y,step){ctx.fillStyle='#b9cdd1';for(const ch of text){const glyph=DOTS[ch]||DOTS['-'];for(let row=0;row<7;row++)for(let col=0;col<5;col++)if(glyph[row][col]==='1')ctx.fillRect(x+col*step,y+row*step,step*.58,step*.58);x+=6*step;}}
function hud(ctx,w,h,opt={}){const {s,p,bw,dh,ch,bottom}=hudLayout(w,h);ctx.save();ctx.lineWidth=Math.max(.7,s);ctx.textBaseline='middle';function box(y,height){ctx.fillStyle='rgba(3,14,23,.89)';ctx.fillRect(p,y,bw,height);ctx.strokeStyle='rgba(53,137,151,.72)';ctx.strokeRect(p+.5,y+.5,bw-1,height-1);}box(p,dh);box(bottom,ch);const inset=12*s,date=dateText(opt.date),step=Math.min(4*s,(bw-2*inset)/(date.length*6));dots(ctx,date,p+inset,p+12*s,step);ctx.textAlign='left';ctx.fillStyle='#5298a7';ctx.font=`${11*s}px sans-serif`;ctx.fillText('架空历史 / ALTERNATE HISTORY',p+inset,p+62*s,bw-2*inset);ctx.fillStyle='#b4c6ca';ctx.font=`${13*s}px sans-serif`;ctx.fillText('累计模拟伤亡',p+inset,bottom+20*s);ctx.strokeStyle='rgba(53,137,151,.28)';ctx.beginPath();ctx.moveTo(p+inset,bottom+33*s);ctx.lineTo(p+bw-inset,bottom+33*s);ctx.stroke();for(const [i,name,value,color] of [[0,opt.redName||'红方',opt.redLoss,'#d56b78'],[1,opt.blueName||'蓝方',opt.blueLoss,'#87aed8']]){const y=bottom+(54+38*i)*s;ctx.fillStyle=color;ctx.fillRect(p+inset,y-10*s,4*s,20*s);ctx.textAlign='left';ctx.font=`${15*s}px sans-serif`;ctx.fillText(String(name),p+inset+12*s,y,bw*.47);ctx.textAlign='right';ctx.font=`${20*s}px monospace`;ctx.fillText(Math.max(0,Math.round(Number(value)||0)).toLocaleString('en-US'),p+bw-inset,y,bw*.43);}ctx.restore();}
return Object.freeze({isSettlement,homeFrame,sweepOrder,terminalFrames,outputPlan,roundSlots,spreadEvents,samplePair,createSampleCompositor,cameraKey,sampleKey,sameSample,sameMapSample,sameHud,parkMap,sourceVisible,createFrameBlend,blendWeight,waitEncoder,startTrail,stopTrail,TRAIL_LAYERS,TFR_TRAIL_LAYERS,dateText,sideName,hudLayout,hud,TRAIL_SECONDS,HOLD_SECONDS,batch,markFrame,frameMatches,waitFrame,timeline,rawTimeline,progress,prepare,prepareLegacy,prepareClean,clear,verified,trailOpacity,ready,film});});
