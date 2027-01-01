/* V109: optional public cartographic label layer. No simulation or grid access. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.__MAP_PLACE_LABELS__=api;})(typeof window==='undefined'?globalThis:window,function(root){'use strict';
const KEY='geo-sandbox-display-places-v1',MAX=50000,empty=()=>({type:'FeatureCollection',features:[]});
const CJK=/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;
function parse(input){
 if(input?.type!=='FeatureCollection'||!Array.isArray(input.features))throw Error('需要 GeoJSON FeatureCollection 格式');
 if(input.features.length>MAX)throw Error('记录超过 50000 条，请分批整理为地图标注文件');
 const seen=new Set(),features=[];let missingChinese=0,invalid=0,duplicates=0;
 for(const f of input.features){const p=f?.properties||{},g=f?.geometry,c=g?.coordinates;
  if(g?.type!=='Point'||!Array.isArray(c)||c.length<2||!Number.isFinite(c[0])||!Number.isFinite(c[1])||Math.abs(c[0])>180||Math.abs(c[1])>85.051129){invalid++;continue;}
  const name=[p.name_zh_hans,p.NAME_ZH_HANS,p['name:zh-Hans'],p.name_zh,p.NAME_ZH,p['name:zh']].find(n=>typeof n==='string'&&CJK.test(n)&&n.trim().length<=120)?.trim();
  if(!name||!root.__REAL_PLACES__?.known(name,c[1],c[0])){missingChinese++;continue;}
  const k=name+'|'+c[0].toFixed(5)+'|'+c[1].toFixed(5);if(seen.has(k)){duplicates++;continue;}seen.add(k);
  const raw=p.scalerank??p.SCALERANK??p.rank;const rank=raw!==null&&raw!==''&&Number.isFinite(Number(raw))?Math.max(0,Math.min(10,Number(raw))):8;
  features.push({type:'Feature',geometry:{type:'Point',coordinates:[c[0],c[1]]},properties:{name_zh:name,rank}});
 }
 return {data:{type:'FeatureCollection',features},count:features.length,missingChinese,invalid,duplicates};
}
const bundled=root.__DEFAULT_MAP_PLACES__?parse(root.__DEFAULT_MAP_PLACES__).data:empty();
let data=bundled,saved=false,custom=false;try{const raw=root.localStorage?.getItem(KEY);if(raw){const parsed=parse(JSON.parse(raw));if(parsed.count){data=parsed.data;saved=true;custom=true;}}}catch{}
function replace(input){const r=parse(input);if(!r.count)throw Error('没有包含中文名和有效坐标的记录；原图层未更改');data=r.data;saved=false;custom=true;try{root.localStorage?.setItem(KEY,JSON.stringify(data));saved=!!root.localStorage;}catch{}return {...r,saved};}
function clear(){data=bundled;saved=false;custom=false;try{root.localStorage?.removeItem(KEY);}catch{}}
function info(){return {count:data.features.length,saved,custom,bundled:bundled.features.length};}
const SID='public-place-labels',TIERS=[{id:'major',minzoom:2,filter:['<=',['get','rank'],2]},{id:'medium',minzoom:4,filter:['all',['>',['get','rank'],2],['<=',['get','rank'],5]]},{id:'local',minzoom:6,filter:['>',['get','rank'],5]}];
function install(map,style,p){if(!map||!map.getLayer?.('city-labels'))return false;const active=data.features.length>0,source=map.getSource(SID);if(!active&&!source)return false;
 if(!source){if(!active)return false;map.addSource(SID,{type:'geojson',data,maxzoom:12});}
 const s=map.getSource(SID);if(s&&map.__publicPlacesData!==data){if(source&&typeof s.setData==='function')s.setData(data);map.__publicPlacesData=data;}
 const tno=style==='tno',tfr=style==='tfr';
 for(const tier of TIERS){const dot='public-place-dot-'+tier.id,name='public-place-name-'+tier.id;
  if(!map.getLayer(dot))map.addLayer({id:dot,type:'circle',source:SID,filter:tier.filter,minzoom:tier.minzoom,paint:{'circle-color':tno?'#dff3f5':tfr?'#b38af0':'#f6e575','circle-stroke-color':tno?'#8db9c3':tfr?'#3b2b54':'#252525','circle-stroke-width':tno?.45:tfr?.5:.65,'circle-radius':tno?['interpolate',['linear'],['zoom'],2,.75,7,1.05,12,1.65]:tfr?['interpolate',['linear'],['zoom'],2,.85,7,1.25,12,1.8]:['interpolate',['linear'],['zoom'],2,1.1,7,1.7,12,2.7]}},'city-labels');
  if(!map.getLayer(name))map.addLayer({id:name,type:'symbol',source:SID,filter:tier.filter,minzoom:tier.minzoom,layout:{'text-field':['get','name_zh'],'text-font':['Open Sans Semibold','Arial Unicode MS Bold'],'text-size':tno?['interpolate',['linear'],['zoom'],2,8,7,9,12,10.5]:tfr?['interpolate',['linear'],['zoom'],2,7,7,8.5,12,10]:['interpolate',['linear'],['zoom'],2,9,7,11,12,13],'text-anchor':(tno||tfr)?'left':'bottom','text-offset':(tno||tfr)?[.55,0]:[0,-.5],'text-allow-overlap':false,'text-ignore-placement':false,'symbol-sort-key':['get','rank']},paint:{'text-color':tno?'#b0c9dc':tfr?'#c5b0e8':'#ffffff','text-halo-color':'#05090e','text-halo-width':(tno||tfr)?.65:1,...((tno||tfr)?{'text-opacity':tier.id==='major'?.88:.72}: {})}},'city-labels');
  map.setLayoutProperty(dot,'visibility',active&&p.cities?'visible':'none');map.setLayoutProperty(name,'visibility',active&&p.names?'visible':'none');
 }
 return active;
}
function installTfr(map,style,p){if(!map||!map.getLayer?.('city-labels'))return false;const active=data.features.length>0,source=map.getSource(SID);if(!active&&!source)return false;
 if(!source){if(!active)return false;map.addSource(SID,{type:'geojson',data,maxzoom:12});}
 const s=map.getSource(SID);if(s&&map.__publicPlacesData!==data){if(source&&typeof s.setData==='function')s.setData(data);map.__publicPlacesData=data;}
 const tno=style==='tno',tfr=style==='tfr';
 for(const tier of TIERS){const dot='public-place-dot-'+tier.id,name='public-place-name-'+tier.id;
  if(tno&&!map.getLayer('public-place-glow-'+tier.id))map.addLayer({id:'public-place-glow-'+tier.id,type:'circle',source:SID,filter:tier.filter,minzoom:tier.minzoom,paint:{'circle-color':'#a87aff','circle-radius':tier.id==='major'?6:3,'circle-opacity':tier.id==='major'?.6:.35,'circle-blur':.85}},'city-labels');
  if(!map.getLayer(dot))map.addLayer({id:dot,type:'circle',source:SID,filter:tier.filter,minzoom:tier.minzoom,paint:{'circle-color':tno?'#eee5ff':tfr?'#b38af0':'#f6e575','circle-stroke-color':tno?'#9473dd':tfr?'#3b2b54':'#252525','circle-stroke-width':tno?.45:tfr?.5:.65,'circle-radius':tno?['interpolate',['linear'],['zoom'],2,.75,7,1.05,12,1.65]:tfr?['interpolate',['linear'],['zoom'],2,.85,7,1.25,12,1.8]:['interpolate',['linear'],['zoom'],2,1.1,7,1.7,12,2.7]}},'city-labels');
  if(!map.getLayer(name))map.addLayer({id:name,type:'symbol',source:SID,filter:tier.filter,minzoom:tier.minzoom,layout:{'text-field':['get','name_zh'],'text-font':['Open Sans Semibold','Arial Unicode MS Bold'],'text-size':tno?['interpolate',['linear'],['zoom'],2,8,7,9,12,10.5]:tfr?['interpolate',['linear'],['zoom'],2,7,7,8.5,12,10]:['interpolate',['linear'],['zoom'],2,9,7,11,12,13],'text-anchor':(tno||tfr)?'left':'bottom','text-offset':(tno||tfr)?[.55,0]:[0,-.5],'text-allow-overlap':false,'text-ignore-placement':false,'symbol-sort-key':['get','rank']},paint:{'text-color':tno?'#c5b9d8':tfr?'#c5b0e8':'#ffffff','text-halo-color':'#05090e','text-halo-width':(tno||tfr)?.65:1,...((tno||tfr)?{'text-opacity':tier.id==='major'?.88:.72}: {})}},'city-labels');
  map.setLayoutProperty(dot,'visibility',active&&p.cities?'visible':'none');map.setLayoutProperty(name,'visibility',active&&p.names?'visible':'none');
 }
 return active;
}
return Object.freeze({KEY,parse,replace,clear,info,install,installTfr});});
