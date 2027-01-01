/* V172: wall-clock replay pacing and delayed capital relocation. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.__V172_RUNTIME__=api;})(typeof window==='undefined'?globalThis:window,function(){'use strict';
const WAIT_DAYS=5,DAILY_CHANCE=.25;
function replayTarget(index,last,elapsed,speed){const step=400/(Number(speed)||1);return Math.min(last,index+Math.max(0,Math.floor(Math.max(0,elapsed)/step)));}
function capitalStep(side,cells,day,random,isReal){
 const id=side.capitalCell,capital=cells[id];if(!capital)return null;
 side.capitalEvacuating=false;side.evacuationCountdown=0;
 if(capital.owner===side.id){const was=side.capitalOccupied||side.capitalLostDay!=null;side.capitalOccupied=false;side.capitalLostDay=null;side.capitalLastAttemptDay=null;return was?'【首都收复】'+side.countryName+'收复首都['+side.capitalName+']。':null;}
 if(capital.owner!=='red'&&capital.owner!=='blue')return null;
 side.capitalOccupied=true;
 if(!Number.isFinite(side.capitalLostDay)||side.capitalLostDay>day){side.capitalLostDay=day;side.capitalLastAttemptDay=null;return '【首都陷落】'+side.countryName+'首都['+side.capitalName+']被占领。';}
 if(day-side.capitalLostDay<WAIT_DAYS||side.capitalLastAttemptDay===day)return null;
 side.capitalLastAttemptDay=day;
 if(random()>=DAILY_CHANCE)return null;
 const next=Object.keys(cells).find(k=>{const c=cells[k];return k!==id&&c.owner===side.id&&c.originalOwner===side.id&&c.isImportantCity&&isReal(c)&&c.supplyConnected!==false;});
 if(!next)return null;
 const dest=cells[next],oldName=side.capitalName;
 capital.isCapital=false;capital.isFormerCapital=true;capital.isImportantCity=true;
 dest.isCapital=true;dest.isFormerCapital=false;dest.isImportantCity=false;
 side.capitalCell=next;side.capitalName=dest.cityName||oldName;side.capitalOccupied=false;side.capitalRelocated=true;side.capitalLostDay=null;side.capitalLastAttemptDay=null;
 return '【成功迁都】'+side.countryName+'从['+oldName+']迁至['+side.capitalName+']。';
}
function seededChance(seed,side,day){let h=2166136261;for(const ch of String(seed)+'|capital|'+side+'|'+day)h=Math.imul(h^ch.charCodeAt(0),16777619);h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16;return (h>>>0)/4294967296;}
function afterConfirmedTick(before,state,isReal){
 if(!state||state.tick<=before.tick||state.winner||!['running','paused'].includes(state.status))return null;
 const patch={},events=[];let cells=state.cells,moved=false;
 for(const id of ['red','blue']){const old=state[id];if(!old?.capitalCell||!cells[old.capitalCell])continue;const side={...old,capitalOccupied:!!before[id]?.capitalOccupied};
  if(cells[side.capitalCell].owner!==id&&Number.isFinite(side.capitalLostDay)&&state.tick-side.capitalLostDay>=WAIT_DAYS&&seededChance(state.seed,id,state.tick)<DAILY_CHANCE){if(cells===state.cells)cells={...cells};for(const k of Object.keys(cells)){const c=cells[k];if(k===side.capitalCell||(c.owner===id&&c.originalOwner===id&&c.isImportantCity&&isReal(c)&&c.supplyConnected!==false))cells[k]={...c};}}
  const event=capitalStep(side,cells,state.tick,()=>seededChance(state.seed,id,state.tick),isReal);if(event)events.push(event);if(side.capitalCell!==old.capitalCell)moved=true;
  patch[id]=side;
 }
 if(!Object.keys(patch).length)return null;
 if(moved)patch.cells=cells;
 if(events.length)patch.dailyEventText=[state.dailyEventText,...events].filter(Boolean).join(' ');
 if(state.history?.length){const history=state.history.slice(),i=history.length-1,last={...history[i]};for(const id of ['red','blue']){const side=patch[id]||state[id];last[id+'CapitalCell']=side.capitalCell;last[id+'CapitalName']=side.capitalName;last[id+'CapitalRelocated']=!!side.capitalRelocated;}
  if(moved)last.cityFlags=Object.fromEntries(Object.entries(cells).filter(([id,c])=>c.isCapital||c.isImportantCity||c.isFormerCapital).map(([id,c])=>[id,[!!c.isCapital,!!c.isImportantCity,!!c.isFormerCapital,c.cityName||null]]));if(events.length)last.dailyEventText=patch.dailyEventText;history[i]=last;patch.history=history;
 }
 return patch;
}
return Object.freeze({replayTarget,capitalStep,seededChance,afterConfirmedTick,WAIT_DAYS,DAILY_CHANCE});});
