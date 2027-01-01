/* V93: optional read-only diagnostic foundation. No simulation hooks or state writes. */
(function (root) {
  'use strict';
  if (root.__V93_FOUNDATION__) return;
  const VERSION = '93.0.0';
  const config = Object.freeze({ schema: 1, engine: 'classic', newEngineAvailable: false });
  const contracts = Object.freeze(['__SIM_STORE__','__SIM_H3_NEIGHBORS__','__SIM_H3_CENTER__','__SIM_H3_BOUNDARY__','__SIM_H3_SHARED_SEGMENTS__','__SIM_FULL_FRONTLINE__','__SIM_FAST_UPDATE_FRONTLINE__','__SIM_REPLAY_CELL_IDS__']);
  const clock = () => root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now();
  const scalar = v => typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) ? v : null;
  function store() { const s=root.__SIM_STORE__; return s && typeof s.getState==='function' ? s : null; }
  function probe() {
    const s=store();
    return {version:VERSION, config:{...config}, interfaces:Object.fromEntries(contracts.map(k=>[k,k==='__SIM_STORE__'?!!s:typeof root[k]==='function'])), subscription:!!s&&typeof s.subscribe==='function'};
  }
  // Exact canonical membership representation; only for explicit diagnostics, never as a live engine cache key.
  function membership(cells) { return JSON.stringify(Object.keys(cells && typeof cells==='object'?cells:{}).sort()); }
  function snapshot(s) {
    if(!s || typeof s!=='object') return null;
    const start=clock(), cells=s.cells&&typeof s.cells==='object'?s.cells:{}, ids=Object.keys(cells);
    const history=Array.isArray(s.history)?s.history:[];
    return {status:scalar(s.status), tick:scalar(s.tick), date:scalar(s.currentDate), replayIndex:scalar(s.replayIndex), cellCount:ids.length, historyLength:history.length, geometryCount:Array.isArray(s.frontlineEdges)?s.frontlineEdges.length:null, sampleMs:Math.max(0,clock()-start)};
  }
  let detach=null, active=false, entries=[], dropped=0, limit=128, sequence=0;
  function meta(s) { return {status:scalar(s?.status),tick:scalar(s?.tick),date:scalar(s?.currentDate),replayIndex:scalar(s?.replayIndex),historyLength:Array.isArray(s?.history)?s.history.length:null}; }
  function push(kind, data) { if(entries.length>=limit){entries.shift();dropped++;} entries.push({sequence:++sequence,kind,atMs:clock(),...data}); }
  function begin(options={}) {
    if(active) return {ok:true,alreadyActive:true};
    const s=store(); if(!s||typeof s.subscribe!=='function') return {ok:false,reason:'store subscription unavailable'};
    const requested=Number(options.limit); limit=Number.isFinite(requested)?Math.max(8,Math.min(1024,Math.floor(requested))):128;
    entries=[]; dropped=0; sequence=0;
    try {
      const unsubscribe=s.subscribe((next,prev)=>{
        if(!active)return;
        try { const a=meta(next), b=meta(prev); if(Object.keys(a).some(k=>a[k]!==b[k]))push('state',a); }catch(_){ /* diagnostics must not break store */ }
      });
      if(typeof unsubscribe!=='function') return {ok:false,reason:'unsubscribe unavailable'};
      detach=unsubscribe; active=true; push('start',meta(s.getState())); return {ok:true};
    }catch(e){ stop();return {ok:false,reason:String(e?.message||e)}; }
  }
  function stop(){ active=false; const fn=detach;detach=null; if(fn)try{fn();}catch(_){} return {ok:true}; }
  function sample(){ try{const s=store();return s?{ok:true,data:snapshot(s.getState())}:{ok:false,reason:'store unavailable'};}catch(e){return {ok:false,reason:String(e?.message||e)};} }
  function mark(label){ if(!active)return false;push('mark',{label:String(label).slice(0,100)});return true; }
  function report(){return {version:VERSION,active,limit,dropped,entries:entries.map(e=>({...e}))};}
  root.__V93_FOUNDATION__=Object.freeze({version:VERSION,config,probe,sample,begin,stop,mark,report,membership});
})(typeof window!=='undefined'?window:globalThis);
