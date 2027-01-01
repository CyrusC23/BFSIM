/* V155: built-in Natural Earth Chinese labels only; no invented cities. */
(function(root){'use strict';
const chinese=/[\u3400-\u9fff]/u, items=(root.__DEFAULT_MAP_PLACES__?.features||[]).map(f=>({name:f.properties?.NAME_ZH,lat:f.geometry?.coordinates?.[1],lng:f.geometry?.coordinates?.[0],kind:f.properties?.FEATURECLA,rank:Number(f.properties?.SCALERANK)||0,country:f.properties?.ADM0NAME})).filter(p=>chinese.test(p.name||'')&&Number.isFinite(p.lat)&&Number.isFinite(p.lng));
const names=new Map();for(const p of items){if(!names.has(p.name))names.set(p.name,[]);names.get(p.name).push(p);}
function known(name,lat,lng){return (names.get(name)||[]).find(p=>Math.abs(p.lat-lat)<.006&&Math.abs(((p.lng-lng+540)%360)-180)<.006)||null;}
const isReal=c=>!!known(c?.cityName,c?.cityLat,c?.cityLng);
function populate(cells,side,geometry,contains,cellAt,resolution,capitals=[]){
 const first=Object.keys(cells).find(id=>cells[id]?.owner===side);if(!first)return {cell:'',name:''};
 const res=resolution(first), candidates=[];for(const c of Object.values(cells))if(c?.owner===side&&(c.cityName||c.isCapital||c.isImportantCity||c.isFormerCapital)){delete c.cityName;delete c.cityLat;delete c.cityLng;c.isCapital=false;c.isImportantCity=false;c.isFormerCapital=false;}
 for(const p of items){let id;try{id=cellAt(p.lat,p.lng,res);}catch{continue;}if(cells[id]?.owner!==side)continue;if(geometry&&contains){try{if(!contains(p,geometry))continue;}catch{continue;}}
 const capital=p.kind==='Admin-0 capital'||p.kind==='Admin-0 region capital';candidates.push({...p,id,capital,preferred:capitals.some(c=>Math.hypot(c.lat-p.lat,((c.lng-p.lng+540)%360)-180)<.35)});}
 candidates.sort((a,b)=>Number(b.capital)-Number(a.capital)||Number(b.preferred)-Number(a.preferred)||a.rank-b.rank||a.name.localeCompare(b.name,'zh'));
 let cap=null;const seen=new Set();for(const p of candidates){if(seen.has(p.id))continue;seen.add(p.id);const c=cells[p.id];c.cityName=p.name;c.cityLat=p.lat;c.cityLng=p.lng;c.isCapital=!!p.capital&&!cap;c.isImportantCity=!c.isCapital;c.isFormerCapital=false;if(p.capital&&!cap)cap=p;}
 return cap?{cell:cap.id,name:cap.name}:{cell:'',name:''};
}
function sanitize(state){if(!state?.cells)return state;const cells={...state.cells};for(const [id,c] of Object.entries(cells)){if(!(c.cityName||c.isCapital||c.isImportantCity||c.isFormerCapital)||isReal(c))continue;cells[id]={...c,cityName:undefined,cityLat:undefined,cityLng:undefined,isCapital:false,isImportantCity:false,isFormerCapital:false};}const out={...state,cells};
for(const [id,c] of Object.entries(cells))if(c.isCapital&&id!==state.red?.capitalCell&&id!==state.blue?.capitalCell)cells[id]={...c,isCapital:false,isImportantCity:true};for(const side of ['red','blue']){const old=state[side];if(old&&!isReal(cells[old.capitalCell]))out[side]={...old,capitalCell:'',capitalName:'',capitalEvacuating:false};}out.history=(state.history||[]).map(f=>{const cityFlags={};for(const [id,flags] of Object.entries(f.cityFlags||{})){if(isReal(cells[id])&&flags[3]===cells[id].cityName)cityFlags[id]=flags[0]&&id!==f.redCapitalCell&&id!==f.blueCapitalCell?[false,true,flags[2],flags[3]]:flags;}const next={...f,...(f.cityFlags?{cityFlags}:{})};for(const side of ['red','blue'])if(!isReal(cells[f[side+'CapitalCell']])){next[side+'CapitalCell']='';next[side+'CapitalName']='';}return next;});return out;}
root.__REAL_PLACES__=Object.freeze({items,known,isReal,populate,sanitize});
})(typeof window==='undefined'?globalThis:window);
