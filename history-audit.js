/* V96 preparation: read-only validation of legacy history snapshots. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./territory.js'));else root.__V96_HISTORY__=factory(root.__V95_TERRITORY__);})(typeof window==='undefined'?globalThis:window,function(T){
'use strict';
function inspect(frames,{limit=365}={}){
 if(!Array.isArray(frames)||!Number.isInteger(limit)||limit<1||limit>365)throw Error('invalid history or limit');
 const start=Math.max(0,frames.length-limit),issues=[];let prior=null,priorIndex=null,verified=0,transitions=0,changes=0;
 for(let i=start;i<frames.length;i++){
  const f=frames[i];let current;
  try{current=T.readOwners(f?.cellOwners,true);}catch(e){issues.push({index:i,kind:'invalid-snapshot'});prior=null;continue;}
  verified++;
  const totals=new Map();for(const owner of current.values())totals.set(owner,(totals.get(owner)||0)+1);
  for(const side of ['red','blue'])if(typeof f[side+'Cells']==='number'&&f[side+'Cells']!==(totals.get(side)||0))issues.push({index:i,kind:'count-mismatch',side,declared:f[side+'Cells'],actual:totals.get(side)||0});
  if(prior){const delta=T.diff(prior,current),ledger=T.createLedger('audit',Object.fromEntries(prior));ledger.commit({scene:'audit',baseVersion:0,changes:delta});const forward=T.diff(T.readOwners(ledger.snapshot().owners,true),current);ledger.commit({scene:'audit',baseVersion:ledger.snapshot().version,changes:delta.map(c=>({id:c.id,from:c.to,to:c.from}))});const reverse=T.diff(T.readOwners(ledger.snapshot().owners,true),prior);if(forward.length||reverse.length)issues.push({index:i,kind:'roundtrip-mismatch',from:priorIndex});transitions++;changes+=delta.length;}
  prior=current;priorIndex=i;
 }
 return {start,totalFrames:frames.length,verified,transitions,changes,issues};
}
function inspectCurrent(options){const s=globalThis.__SIM_STORE__;if(!s||typeof s.getState!=='function')throw Error('store unavailable');return inspect(s.getState().history,options);}
return Object.freeze({inspect,inspectCurrent});
});
