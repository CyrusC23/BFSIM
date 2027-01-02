/* V109: full-size shaded relief and public place display. Does not write simulation or geographic rules. */
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.__TNO_MAP__=api;})(typeof window==='undefined'?globalThis:window,function(root){'use strict';
const KEY='geo-sandbox-map-appearance-v101'; // preserve existing settings
const DEFAULT=Object.freeze({style:'baidu',cities:true,names:true,relief:true,cleanLines:false});
// V169: target dark charcoal and violet map reference; only active control is tinted.
// Values are pre-film RGB; the export scanline layer slightly lowers brightness.
const TFR_PALETTE=Object.freeze({sea:'#191820',land:'#1a1920',red:'#450a1a',blue:'#304b85',coast:'#8870c0',boundary:'#77737e',edge:'#a89abc',inner:'#8057dd',glow:'#6335d4',city:'#eee5ff',label:'#c5b9d8',trail:'#f8f9ff'});
const TFR_FILL_OPACITY=.82;
const PALETTE=Object.freeze({sea:'#070809',land:'#201e1c',red:'#89252b',blue:'#253a78',coast:'#235961',boundary:'#22535b',edge:'#64e2e7',inner:'#14c4d5',glow:'#009dbd',city:'#dff3f5',label:'#b0c9dc',trail:'#f8f9f5'});
const FILL_OPACITY=.60;

const TILE='tno-relief://{z}/{x}/{y}';
const CREDIT='Relief: Natural Earth SR_HR 2.0.0 (display only)';
const validStyle=s=>['baidu','offline','tno','tfr','minimal','satellite'].includes(s);
const normalize=x=>({style:validStyle(x?.style)?x.style:DEFAULT.style,cities:typeof x?.cities==='boolean'?x.cities:true,names:typeof x?.names==='boolean'?x.names:true,relief:typeof x?.relief==='boolean'?x.relief:true,cleanLines:x?.cleanLines===true});
function preferences(storage){let value={...DEFAULT};try{value=normalize(JSON.parse(storage?.getItem(KEY)||'null'));}catch(_){}if(root.__BOOT225__?.safe)value.style="offline";return {get:()=>({...value}),save(patch){value=normalize({...value,...patch});try{storage?.setItem(KEY,JSON.stringify(value));}catch(_){}return {...value};}};}
let storage;try{storage=root.localStorage;}catch(_){}const prefs=preferences(storage);
// Per-basemap local appearance. No ownership or simulation values are modified.
const COLOR_KEY='geo-sandbox-country-colors-v128';
const defaultColors=style=>style==='satellite'?{...root.__SAT216__.palette}:style==='tno'?{red:PALETTE.red,blue:PALETTE.blue,redCaptured:PALETTE.red,blueCaptured:PALETTE.blue,frontline:'#ffffff'}:style==='tfr'?{red:'#63172c',blue:'#2c4b92',redCaptured:'#63172c',blueCaptured:'#2c4b92',frontline:'#ffffff'}:{red:'#7a0b00',blue:'#002574',redCaptured:'#fe1800',blueCaptured:'#0052fe',frontline:'#ffffff'};
function colorPreferences(storage){let value={};try{value=JSON.parse(storage?.getItem(COLOR_KEY)||'{}')||{};}catch{}const clean=(style,patch)=>{const out=defaultColors(style);for(const k of Object.keys(out))if(/^#[0-9a-f]{6}$/i.test(patch?.[k]||''))out[k]=patch[k];return out;};const persist=()=>{try{storage?.setItem(COLOR_KEY,JSON.stringify(value));}catch{}};return {get:style=>clean(style,value[style]),save(style,patch){if(!validStyle(style))return defaultColors(style);value[style]=clean(style,{...value[style],...patch});persist();return this.get(style);},reset(style){if(style)delete value[style];else value={};persist();}};}
const colorPrefs=colorPreferences(storage);
// Older saves of a different colour field may have carried along the old default.
if(root.__SAT216__&&colorPrefs.get('satellite').blueCaptured.toLowerCase()==='#193f91')
 colorPrefs.save('satellite',{blueCaptured:defaultColors('satellite').blueCaptured});
function applyColors(map,style){if(!map||!validStyle(style))return;const c=colorPrefs.get(style);if(style==='minimal'){paint(map,'frontline-core',{'line-color':c.frontline});return;}for(const side of ['red','blue']){const home=c[side],cap=(style==='tno'||style==='tfr')?home:c[side+'Captured'];for(const id of [side+'-country-base-fill',side+'-fill'])paint(map,id,{'fill-color':home});paint(map,side+'-line',{'line-color':home});paint(map,side+'-captured-fill',{'fill-color':cap});paint(map,side+'-captured-line',{'line-color':cap});}if(style==='satellite')paint(map,'frontline-core',{'line-color':c.frontline});if(style==='tfr'){paint(map,'frontline-glow',{'line-color':c.frontline});paint(map,'frontline-core',{'line-color':c.frontline});}map.__uxBaseBorderRev=null;}
function updateColors(style,patch){if(patch===null)colorPrefs.reset(style);else colorPrefs.save(style,patch);const s=root.__SIM_STORE__?.getState?.();if(s?.mapStyle===style&&!s.isRecordingVideo)applyColors(s.mapInstance,style);return colorPrefs.get(style);}
// Keep a dynamic capital-only overlay above static public place labels.
function capitalOverlay(map,style,p,imported){if(!map.getSource?.('cities'))return;const filter=['==',['get','type'],'capital'];if(imported){add(map,(style==='tno'||style==='tfr')?{id:'sim-capital-marker',type:'circle',source:'cities',filter,paint:{'circle-radius':style==='tfr'?2.6:4,'circle-color':style==='tfr'?'#d5baff':'#dff3f5','circle-stroke-width':1.1,'circle-stroke-color':'#161b26'}}:{id:'sim-capital-marker',type:'symbol',source:'cities',filter,layout:{'icon-image':'capital-star','icon-size':.65,'icon-allow-overlap':true,'icon-ignore-placement':true}});add(map,{id:'sim-capital-name',type:'symbol',source:'cities',filter,layout:{'text-field':['get','name'],'text-font':['Open Sans Semibold','Arial Unicode MS Bold'],'text-size':12,'text-offset':[0,.8],'text-anchor':'top','text-allow-overlap':true},paint:{'text-color':'#ffffff','text-halo-color':'#111827','text-halo-width':1.2}});}vis(map,'sim-capital-marker',!!imported&&p.cities);vis(map,'sim-capital-name',!!imported&&p.names);}
function tfrCapitalOverlay(map,style,p,imported){if(!map.getSource?.('cities'))return;const filter=['==',['get','type'],'capital'];if(imported){if(style==='tno'||style==='tfr')add(map,{id:'sim-capital-glow',type:'circle',source:'cities',filter,paint:{'circle-radius':8,'circle-color':'#a16bff','circle-opacity':.65,'circle-blur':.85}});add(map,(style==='tno'||style==='tfr')?{id:'sim-capital-marker',type:'circle',source:'cities',filter,paint:{'circle-radius':3,'circle-color':'#eee5ff','circle-stroke-width':1.1,'circle-stroke-color':'#161b26'}}:{id:'sim-capital-marker',type:'symbol',source:'cities',filter,layout:{'icon-image':'capital-star','icon-size':.65,'icon-allow-overlap':true,'icon-ignore-placement':true}});add(map,{id:'sim-capital-name',type:'symbol',source:'cities',filter,layout:{'text-field':['get','name'],'text-font':['Open Sans Semibold','Arial Unicode MS Bold'],'text-size':12,'text-offset':[0,.8],'text-anchor':'top','text-allow-overlap':true},paint:{'text-color':'#ffffff','text-halo-color':'#111827','text-halo-width':1.2}});}vis(map,'sim-capital-marker',!!imported&&p.cities);vis(map,'sim-capital-name',!!imported&&p.names);}
const zoom=(a,b,c)=>['interpolate',['linear'],['zoom'],2,a,6,b,10,c];
const empty=()=>({type:'FeatureCollection',features:[]});
const collection=x=>x?.type==='FeatureCollection'?x:x?.type==='Feature'?{type:'FeatureCollection',features:[x]}:empty();
let protocolReady=false;
function registerProtocol(lib){if(protocolReady)return true;if(typeof lib?.addProtocol!=='function'||!root.__TNO_RELIEF_TILES__)return false;
 lib.addProtocol('tno-relief',async(req,abort)=>{const key=String(req.url).replace(/^tno-relief:\/\//,'');if(abort?.signal?.aborted)throw new Error('Relief request aborted');const data=root.__TNO_RELIEF_TILES__[key]||await root.__RELIEF225__?.(key);if(abort?.signal?.aborted)throw new Error('Relief request aborted');if(!data)throw new Error('Unknown offline relief tile: '+key);const binary=root.atob(data),bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);return {data:bytes.buffer};});root.__SAT216__?.register(lib);protocolReady=true;return true;
}
function polygons(value){return collection(value).features.flatMap(f=>f.geometry?.type==='Polygon'?[f.geometry.coordinates]:f.geometry?.type==='MultiPolygon'?f.geometry.coordinates:[]);}
function ringKey(r){if(!r?.length)return '';return `${r.length}:${r[0].join(',')}:${r[Math.floor(r.length/2)].join(',')}:${r[r.length-2]?.join(',')}`;}
function base(offline,countries){const s=JSON.parse(JSON.stringify(offline));for(const l of s.layers){if(l.type==='background')l.paint['background-color']=PALETTE.sea;else if(l.type==='fill')l.paint['fill-color']=PALETTE.land;else if(l.type==='line'){l.paint['line-color']=PALETTE.coast;l.paint['line-opacity']=.78;l.paint['line-width']=zoom(.55,.8,1.1);l.paint['line-blur']=0;}}
 if(root.__TNO_LAKES__)s.sources['tno-lakes']={type:'geojson',data:root.__TNO_LAKES__,maxzoom:12,tolerance:.08,buffer:128};if(Array.isArray(countries))s.sources['tno-countries']={type:'geojson',data:{type:'FeatureCollection',features:countries.map(f=>({...f,properties:{...f.properties,__tnoKey:ringKey(polygons(f)[0]?.[0])}}))},maxzoom:10,tolerance:.05,buffer:256};return s;}
function tfrBase(offline,countries){const s=JSON.parse(JSON.stringify(offline));for(const l of s.layers){if(l.type==='background')l.paint['background-color']=TFR_PALETTE.sea;else if(l.type==='fill')l.paint['fill-color']=TFR_PALETTE.land;else if(l.type==='line'){l.paint['line-color']=TFR_PALETTE.coast;l.paint['line-opacity']=.84;l.paint['line-width']=zoom(.65,.9,1.15);l.paint['line-blur']=0;}}
 if(root.__TNO_LAKES__)s.sources['tno-lakes']={type:'geojson',data:root.__TNO_LAKES__,maxzoom:12,tolerance:.08,buffer:128};if(Array.isArray(countries))s.sources['tno-countries']={type:'geojson',data:{type:'FeatureCollection',features:countries.map(f=>({...f,properties:{...f.properties,__tnoKey:ringKey(polygons(f)[0]?.[0])}}))},maxzoom:10,tolerance:.05,buffer:256};if(Array.isArray(countries)){const named=countries.map(f=>({...f,properties:{...f.properties,name:tfrCountryName(f)}}));s.sources['tno-country-labels']={type:'geojson',data:countryLabels(named),maxzoom:6};}s.sources['tno-ocean-labels']={type:'geojson',data:oceanLabels,maxzoom:5};return s;}
// TFR only: prefer Chinese ISO metadata; map non-ISO geographic labels explicitly.
const tfrSpecialNames=Object.freeze({'Somaliland':'索马里兰','Kosovo':'科索沃','N. Cyprus':'北塞浦路斯','Indian Ocean Ter.':'印度洋领地','Siachen Glacier':'锡亚琴冰川'});
function tfrCountryName(f){const p=f?.properties||{},raw=p.name||p.NAME||p.admin||'',meta=root.__TFR_COUNTRY_META__||{},id=String(f?.id??p.id??'').padStart(3,'0');const m=meta[id]||Object.values(meta).find(x=>x.iso3===(p.ISO_A3||p.iso3||id)||x.name===raw);return m?.cnName||tfrSpecialNames[raw]||p.name_zh||p.name_cn||(/[\u3400-\u9fff]/.test(raw)?raw:'');}
function countryLabelPoint(feature,minArea=.7){
 const polys=polygons(feature);let best=null,bestArea=0;
 for(const poly of polys){const ring=poly?.[0];if(!Array.isArray(ring)||ring.length<4)continue;const origin=ring[0][0],pts=ring.map(([x,y])=>[origin+((x-origin+540)%360)-180,y]);let area2=0,cx=0,cy=0;
  for(let i=0;i<pts.length-1;i++){const [x1,y1]=pts[i],[x2,y2]=pts[i+1],cross=x1*y2-x2*y1;area2+=cross;cx+=(x1+x2)*cross;cy+=(y1+y2)*cross;}
  const area=Math.abs(area2/2);if(area<bestArea)continue;let point=area2? [cx/(3*area2),cy/(3*area2)]:null;
  if(!point||!point.every(Number.isFinite))point=[pts.reduce((v,q)=>v+q[0],0)/pts.length,pts.reduce((v,q)=>v+q[1],0)/pts.length];
  best={point,area};bestArea=area;
 }
 if(!best||best.area<minArea)return null;
 let lng=best.point[0];while(lng>180)lng-=360;while(lng< -180)lng+=360;
 return [lng,Math.max(-80,Math.min(82,best.point[1]))];
}
const countryLabelCache=new WeakMap();
function countryLabels(countries){if(!Array.isArray(countries))return {type:'FeatureCollection',features:[]};const cached=countryLabelCache.get(countries);if(cached)return cached;const features=[];
 for(const f of countries){const name=f?.properties?.name||f?.properties?.NAME||f?.properties?.admin;if(!name)continue;const major=countryLabelPoint(f),point=major||countryLabelPoint(f,0);if(!point)continue;features.push({type:'Feature',geometry:{type:'Point',coordinates:point},properties:{name:String(name),small:!major}});}
 const data={type:'FeatureCollection',features};countryLabelCache.set(countries,data);return data;
}
const oceanLabels={type:'FeatureCollection',features:[
 {type:'Feature',geometry:{type:'Point',coordinates:[65,15]},properties:{name:'Arabian Sea'}},
 {type:'Feature',geometry:{type:'Point',coordinates:[88,13]},properties:{name:'Bay of Bengal'}},
 {type:'Feature',geometry:{type:'Point',coordinates:[113,13]},properties:{name:'South China Sea'}},
 {type:'Feature',geometry:{type:'Point',coordinates:[128,27]},properties:{name:'East China Sea'}},
 {type:'Feature',geometry:{type:'Point',coordinates:[137,41]},properties:{name:'Sea of Japan'}},
 {type:'Feature',geometry:{type:'Point',coordinates:[137,15]},properties:{name:'Philippine Sea'}},
 {type:'Feature',geometry:{type:'Point',coordinates:[-148,5]},properties:{name:'Pacific Ocean'}},
 {type:'Feature',geometry:{type:'Point',coordinates:[151,-17]},properties:{name:'Pacific Ocean'}},
 {type:'Feature',geometry:{type:'Point',coordinates:[-34,18]},properties:{name:'Atlantic Ocean'}},
 {type:'Feature',geometry:{type:'Point',coordinates:[78,-25]},properties:{name:'Indian Ocean'}},
 {type:'Feature',geometry:{type:'Point',coordinates:[5,76]},properties:{name:'Arctic Ocean'}},
 {type:'Feature',geometry:{type:'Point',coordinates:[5,-66]},properties:{name:'Southern Ocean'}}
]};
function setupTfr(map){return apply(map,'tfr');}
// V112: a display-only wireframe style. No raster, fill, glyph or city sources.
function minimalBase(countries){return {version:8,sources:{'minimal-outline':{type:'geojson',data:{type:'FeatureCollection',features:Array.isArray(countries)?countries:[]},maxzoom:9,tolerance:.12,buffer:128}},layers:[{id:'background',type:'background',paint:{'background-color':'#20252b'}},{id:'minimal-outline',type:'line',source:'minimal-outline',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#7b858f','line-width':zoom(.55,.8,1.1),'line-opacity':.9,'line-blur':0}}]};}
function setupMinimal(map){if(!map.getSource('frontline'))map.addSource('frontline',{type:'geojson',data:empty(),maxzoom:15,tolerance:0,buffer:128});add(map,{id:'frontline-core',type:'line',source:'frontline',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#ffffff','line-width':1.2,'line-opacity':1,'line-blur':0}});}
function exportStyle(style){return style==='minimal'?'offline':style;}
function paint(map,id,props){if(!map.getLayer(id))return;for(const [k,v] of Object.entries(props))map.setPaintProperty(id,k,v);}
function layout(map,id,props){if(!map.getLayer(id))return;for(const [k,v] of Object.entries(props))map.setLayoutProperty(id,k,v);}
function vis(map,id,on){layout(map,id,{visibility:on?'visible':'none'});}
function add(map,layer,before){if(!map.getLayer(layer.id))map.addLayer(layer,before&&map.getLayer(before)?before:undefined);}
function move(map,id,before){if(map.getLayer(id)&&map.getLayer(before))map.moveLayer(id,before);}
// V113: optional presentation-only reduction of decorative strokes. Do not filter geometry.
const cleanLineState=new WeakMap();
function applyCleanLines(map,style,enabled){
 if(!map||style==='minimal')return;
 const ids=(style==='tno'||style==='tfr')?['tno-control-outer','tno-control-inner']:['frontline-glow','red-captured-line','blue-captured-line'];
 let state=cleanLineState.get(map);if(!state){state=new Map();cleanLineState.set(map,state);}
 for(const id of ids){const layer=map.getLayer(id);if(!layer){state.delete(id);continue;}if(enabled){if(!state.has(id))state.set(id,map.getLayoutProperty?.(id,'visibility')??layer.layout?.visibility??'visible');vis(map,id,false);}else if(state.has(id)){layout(map,id,{visibility:state.get(id)});state.delete(id);}}
}
function exportEffects(map,enabled){if(!map)return;frameUploads=new WeakMap();map.__v150Frontline=null;if(!enabled&&map.__tnoScene){map.__tnoScene.cr=null;map.__tnoScene.cb=null;}map.__tnoExportEffects=!!enabled;map.__tfrExportEffects=!!enabled;const style=map.__sharedMapStyle||null;if(style)try{applyVisibility(map,style);}catch(e){console.warn('Map export effects:',e?.message||e);}}
function previewEffects(map,enabled){if(!map)return;map.__tnoPreviewEffects=!!enabled;if(map.__sharedMapStyle==='tfr'){applyVisibility(map,'tfr');map.triggerRepaint?.();}}
// V167: Classic Gaode export alone suppresses place names, including raster annotations.
function classicGaodeStyle(style){const src=style?.sources?.baidu;if(!src||!Array.isArray(src.tiles))return style;return {...style,sources:{...style.sources,baidu:{...src,tiles:src.tiles.map(u=>u.includes('ltype=11')?u:u+'&ltype=11')}}};}
function classicGaodeVideo(map,enabled,base){
 if(!map)return;
 map.__classicGaodeNoNames=!!enabled;
 if(map.getLayer?.('baidu'))applyVisibility(map,'baidu');
}
function legacyVisibility(map,style,p=prefs.get()){if(!map||style==='minimal')return;if(style==='baidu'&&map.__classicGaodeNoNames)p={...p,names:false};const tno=style==='tno',tfr=style==='tfr';applyCleanLines(map,style,p.cleanLines===true);vis(map,'cities-layer',p.cities&&!tno&&!tfr);vis(map,'tno-city-glow',p.cities&&tno);vis(map,'tno-city-core',p.cities&&tno);vis(map,'tno-city-ring',p.cities&&tno);vis(map,'tfr-city-glow',p.cities&&tfr);vis(map,'tfr-city-core',p.cities&&tfr);vis(map,'tfr-city-capital-ring',p.cities&&tfr);vis(map,'tfr-city-labels',p.names&&tfr);vis(map,'tfr-country-labels',p.names&&tfr);vis(map,'tfr-ocean-labels',p.names&&tfr);vis(map,'tfr-country-glow',tfr&&!p.cleanLines);vis(map,'tfr-country-outline',tfr);vis(map,'tfr-country-core',tfr);vis(map,'city-labels',p.names&&!tfr);vis(map,'tno-relief',tno&&p.relief);const imported=root.__MAP_PLACE_LABELS__?.install(map,style,p);if(imported)for(const id of ['cities-layer','city-labels','tno-city-glow','tno-city-core','tno-city-ring','tfr-city-glow','tfr-city-core','tfr-city-capital-ring','tfr-city-labels'])vis(map,id,false);capitalOverlay(map,style,p,imported);if(tno){const rich=map.__tnoExportEffects===true;for(const id of ['tno-control-outer','tno-control-inner'])vis(map,id,rich&&!p.cleanLines);vis(map,'tno-lake-halo',rich);vis(map,'tno-city-glow',rich&&p.cities&&!imported);paint(map,'newly-captured-outline',{'line-blur':rich?1.5:0,'line-opacity':rich?.17:0});}if(tfr){const rich=map.__tfrExportEffects===true;vis(map,'tfr-country-glow',!p.cleanLines);vis(map,'tfr-city-glow',p.cities&&!imported);paint(map,'frontline-glow',{'line-opacity':rich?.72:.58,'line-blur':rich?2.5:2.2});paint(map,'newly-captured-fill',{'fill-opacity':rich?.82:.78});}}
function tfrVisibility(map,style,p=prefs.get()){if(!map||style==='minimal')return;if(style==='baidu'&&map.__classicGaodeNoNames)p={...p,names:false};const shared=style==='tno'||style==='tfr',rich=shared&&(map.__tnoExportEffects===true||map.__tnoPreviewEffects===true);applyCleanLines(map,style,!rich&&p.cleanLines===true);vis(map,'cities-layer',p.cities&&!shared);vis(map,'city-labels',p.names);vis(map,'tno-relief',shared&&p.relief);const imported=root.__MAP_PLACE_LABELS__?.installTfr(map,'tno',p);if(imported){vis(map,'cities-layer',false);vis(map,'city-labels',false);}tfrCapitalOverlay(map,shared?'tno':style,p,imported);if(shared){for(const id of ['tno-control-outer','tno-control-inner','tno-coast-glow','tno-coast-inner','tno-lake-halo','tno-country-halo'])vis(map,id,rich);vis(map,'tno-control-border',true);vis(map,'tno-city-core',p.cities&&!imported);vis(map,'tno-city-ring',p.cities&&!imported);vis(map,'tno-city-glow',rich&&p.cities&&!imported);vis(map,'tno-country-labels',p.names);vis(map,'tfr-small-country-labels',p.names);vis(map,'tno-ocean-labels',p.names);paint(map,'newly-captured-outline',{'line-blur':rich?1.5:0,'line-opacity':rich?.17:0});for(const tier of ['major','medium','local'])vis(map,'public-place-glow-'+tier,rich&&p.cities);vis(map,'sim-capital-glow',rich&&p.cities&&!!imported);}}
function applyVisibility(map,style,p=prefs.get()){
 if(style==='satellite'){legacyVisibility(map,style,p);root.__SAT216__.apply(map,p);return;}
 return style==='tfr'?tfrVisibility(map,style,p):legacyVisibility(map,style,p);}
function legacyApply(map,style){if(!map)return;try{const canvasContainer=map.getCanvasContainer?.();canvasContainer?.classList.toggle('tno-display',false);canvasContainer?.classList.toggle('tfr-display',style==='tfr');if(style==='minimal'){applyColors(map,style);return;}if(style==='tno'){
 // Below all transparent territory fills. Local embedded tiles, no network/CORS.
 if(!map.getSource('tno-relief'))map.addSource('tno-relief',{type:'raster',tiles:[TILE],tileSize:512,minzoom:0,maxzoom:5,attribution:CREDIT});
 add(map,{id:'tno-relief',type:'raster',source:'tno-relief',layout:{visibility:prefs.get().relief?'visible':'none'},paint:{'raster-opacity':1,'raster-brightness-max':.35,'raster-fade-duration':0,'raster-resampling':'linear'}},'red-country-base-fill');
 for(const side of ['red','blue']){const c=PALETTE[side];for(const id of [side+'-country-base-fill',side+'-fill',side+'-captured-fill'])paint(map,id,{'fill-color':c,'fill-opacity':FILL_OPACITY,'fill-antialias':true});for(const id of [side+'-line',side+'-captured-line']){paint(map,id,{'line-color':c,'line-width':.45,'line-opacity':.32,'line-blur':.2});vis(map,id,false);}vis(map,side+'-captured-fill',false);
  // Unlike V101, the glow source is independent of whether the simulation clipped a country.
  const source='tno-'+side+'-country';if(!map.getSource(source))map.addSource(source,{type:'geojson',data:empty(),maxzoom:10,tolerance:.035,buffer:384});
 }
 // GSHHG lakes are decorative geography, independent of ownership and movement.
 if(map.getSource('tno-lakes')){add(map,{id:'tno-lake-fill',type:'fill',source:'tno-lakes',paint:{'fill-color':'#09232c','fill-opacity':.88}},'cities-layer');add(map,{id:'tno-lake-halo',type:'line',source:'tno-lakes',minzoom:3,paint:{'line-color':'#087f91','line-width':zoom(1.7,2.3,3.0),'line-opacity':.33,'line-blur':.7}},'cities-layer');add(map,{id:'tno-lake-core',type:'line',source:'tno-lakes',minzoom:3,paint:{'line-color':'#299ba8','line-width':zoom(.5,.75,1),'line-opacity':.85,'line-blur':0}},'cities-layer');}
 // Glow is rendered from current control boundaries, not the initial political border.
 if(map.getSource('tno-countries'))add(map,{id:'tno-country-outline',type:'line',source:'tno-countries',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':PALETTE.boundary,'line-width':zoom(.5,.75,1),'line-opacity':.65,'line-blur':0}},'cities-layer');
 if(!map.getSource('tno-control-outline'))map.addSource('tno-control-outline',{type:'geojson',data:empty(),maxzoom:14,tolerance:.015,buffer:384});
 for(const part of ['outer','inner','border']){const source='tno-control-outline',id='tno-control-'+part;const p=part==='outer'?{'line-color':PALETTE.glow,'line-width':zoom(3,3.8,4.6),'line-opacity':.28,'line-blur':1.15}:part==='inner'?{'line-color':PALETTE.inner,'line-width':zoom(1.6,2.1,2.7),'line-opacity':.52,'line-blur':.45}:{'line-color':PALETTE.edge,'line-width':zoom(.9,1.15,1.45),'line-opacity':1,'line-blur':0};add(map,{id,type:'line',source,layout:{'line-join':'round','line-cap':'round'},paint:p},'cities-layer');}
 for(const id of ['tno-country-outline','world-land-outline',...['outer','inner','border'].map(part=>'tno-control-'+part)])move(map,id,'cities-layer');
 // The moving control outline now supplies the cyan battle boundary. Retain the pale change trail.
 vis(map,'frontline-glow',false);vis(map,'frontline-core',false);paint(map,'frontline-core',{'line-color':'#080d15','line-width':zoom(.45,.7,.95),'line-opacity':.45,'line-blur':.2});move(map,'frontline-core','cities-layer');
 vis(map,'newly-captured-fill',true);vis(map,'newly-captured-outline',true);paint(map,'newly-captured-fill',{'fill-color':PALETTE.trail,'fill-opacity':.67,'fill-antialias':false});paint(map,'newly-captured-outline',{'line-color':PALETTE.trail,'line-width':zoom(1.5,2.5,3.5),'line-opacity':.17,'line-blur':1.5});move(map,'newly-captured-outline','cities-layer');move(map,'newly-captured-fill','cities-layer');
 if(map.getSource('cities')){const major=['==',['get','type'],'capital'];add(map,{id:'tno-city-glow',type:'circle',source:'cities',minzoom:2,paint:{'circle-radius':zoom(2.1,3.0,3.8),'circle-color':'#afdfe8','circle-opacity':.24,'circle-blur':.55}},'city-labels');add(map,{id:'tno-city-ring',type:'circle',source:'cities',minzoom:2,filter:major,paint:{'circle-radius':zoom(2.1,2.8,3.5),'circle-color':'rgba(0,0,0,0)','circle-stroke-color':'#afdee8','circle-stroke-opacity':.78,'circle-stroke-width':.65}},'city-labels');add(map,{id:'tno-city-core',type:'circle',source:'cities',minzoom:2,paint:{'circle-radius':['interpolate',['linear'],['zoom'],2,['case',major,1.1,.75],6,['case',major,1.5,1],10,['case',major,1.9,1.25]],'circle-color':PALETTE.city,'circle-opacity':.94}},'city-labels');}
 layout(map,'city-labels',{'text-size':zoom(8,9,10.5),'text-font':['Arial','sans-serif'],'text-offset':[.55,0],'text-anchor':'left','text-allow-overlap':false});paint(map,'city-labels',{'text-color':PALETTE.label,'text-opacity':.88,'text-halo-color':'#05090e','text-halo-width':.85,'text-halo-blur':.25});
 }applyColors(map,style);applyVisibility(map,style);}catch(e){console.warn('Map appearance:',e?.message||e);}}
function tfrApply(map,style){if(!map)return;try{const shared=style==='tno'||style==='tfr';map.__sharedMapStyle=shared?style:null;const canvasContainer=map.getCanvasContainer?.();canvasContainer?.classList.toggle('tno-display',false);canvasContainer?.classList.toggle('tfr-display',false);if(style==='minimal'){applyColors(map,style);return;}if(shared){
 // Below all transparent territory fills. Local embedded tiles, no network/CORS.
 if(!map.getSource('tno-relief'))map.addSource('tno-relief',{type:'raster',tiles:[TILE],tileSize:512,minzoom:0,maxzoom:5,attribution:CREDIT});
 add(map,{id:'tno-relief',type:'raster',source:'tno-relief',layout:{visibility:prefs.get().relief?'visible':'none'},paint:{'raster-opacity':.23,'raster-brightness-max':.55,'raster-fade-duration':0,'raster-resampling':'linear'}},'red-country-base-fill');
 for(const side of ['red','blue']){const c=colorPrefs.get(style)[side];for(const id of [side+'-country-base-fill',side+'-fill',side+'-captured-fill'])paint(map,id,{'fill-color':c,'fill-opacity':TFR_FILL_OPACITY,'fill-antialias':true});for(const id of [side+'-line',side+'-captured-line']){paint(map,id,{'line-color':c,'line-width':.45,'line-opacity':.32,'line-blur':.2});vis(map,id,false);}vis(map,side+'-captured-fill',false);
  // Unlike V101, the glow source is independent of whether the simulation clipped a country.
  const source='tno-'+side+'-country';if(!map.getSource(source))map.addSource(source,{type:'geojson',data:empty(),maxzoom:10,tolerance:.035,buffer:384});
 }
 // GSHHG lakes are decorative geography, independent of ownership and movement.
 if(map.getSource('tno-lakes')){add(map,{id:'tno-lake-fill',type:'fill',source:'tno-lakes',paint:{'fill-color':'#1b1922','fill-opacity':.88}},'cities-layer');add(map,{id:'tno-lake-halo',type:'line',source:'tno-lakes',minzoom:3,paint:{'line-color':'#7044cb','line-width':zoom(1.7,2.3,3.0),'line-opacity':.33,'line-blur':.7}},'cities-layer');add(map,{id:'tno-lake-core',type:'line',source:'tno-lakes',minzoom:3,paint:{'line-color':'#a590dc','line-width':zoom(.5,.75,1),'line-opacity':.85,'line-blur':0}},'cities-layer');}
 // Glow is rendered from current control boundaries, not the initial political border.
 if(map.getSource('tno-countries'))add(map,{id:'tno-country-outline',type:'line',source:'tno-countries',layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':TFR_PALETTE.boundary,'line-width':zoom(.48,.75,1),'line-opacity':.55,'line-blur':0}},'cities-layer');
 // Violet shoreline glow and muted grey political lines; no neutral-country fill.
 if(map.getSource('world-land')){for(const [id,width,opacity,blur] of [['tno-coast-glow',4.1,.30,2.0],['tno-coast-inner',2.0,.55,.65]])add(map,{id,type:'line',source:'world-land',paint:{'line-color':TFR_PALETTE.glow,'line-width':zoom(width,width*1.15,width*1.3),'line-opacity':opacity,'line-blur':blur}},'cities-layer');}
 if(map.getSource('tno-countries'))add(map,{id:'tno-country-halo',type:'line',source:'tno-countries',paint:{'line-color':'#8e839e','line-width':1.8,'line-opacity':.14,'line-blur':1}},'cities-layer');
 for(const [id,size,color,spacing] of [['tno-country-labels',11,'#e0dce6',.18],['tno-ocean-labels',8,'#bba2e6',.24]])if(map.getSource(id))add(map,{id,type:'symbol',source:id,minzoom:2,...(id==='tno-country-labels'?{filter:['==',['get','small'],false]}:{}),layout:{'text-field':id==='tno-country-labels'?['get','name']:['upcase',['get','name']],'text-font':['Open Sans Semibold','Arial Unicode MS Bold'],'text-size':zoom(size*.7,size,size*1.3),'text-letter-spacing':spacing,'text-max-width':9,'text-allow-overlap':false},paint:{'text-color':color,'text-halo-color':'#17131e','text-halo-width':1.1,'text-halo-blur':.4}},'cities-layer');
 if(map.getSource('tno-country-labels'))add(map,{id:'tfr-small-country-labels',type:'symbol',source:'tno-country-labels',minzoom:5,filter:['==',['get','small'],true],layout:{'text-field':['get','name'],'text-font':['Open Sans Semibold','Arial Unicode MS Bold'],'text-size':zoom(7.7,11,14.3),'text-letter-spacing':.18,'text-max-width':9,'text-allow-overlap':false},paint:{'text-color':'#e0dce6','text-halo-color':'#17131e','text-halo-width':1.1,'text-halo-blur':.4}},'cities-layer');
 if(!map.getSource('tno-control-outline'))map.addSource('tno-control-outline',{type:'geojson',data:empty(),maxzoom:14,tolerance:.015,buffer:384});
 for(const part of ['outer','inner','border']){const source='tno-control-outline',id='tno-control-'+part;const p=part==='outer'?{'line-color':TFR_PALETTE.glow,'line-width':zoom(2.7,3.5,4.1),'line-opacity':.23,'line-blur':1.15}:part==='inner'?{'line-color':TFR_PALETTE.inner,'line-width':zoom(1.6,2.1,2.7),'line-opacity':.52,'line-blur':.45}:{'line-color':TFR_PALETTE.edge,'line-width':zoom(.65,.9,1.2),'line-opacity':.86,'line-blur':0};add(map,{id,type:'line',source,layout:{'line-join':'round','line-cap':'round'},paint:p},'cities-layer');}
 for(const id of ['tno-country-halo','tno-country-outline','tno-coast-glow','tno-coast-inner','world-land-outline',...['outer','inner','border'].map(part=>'tno-control-'+part)])move(map,id,'cities-layer');
 // The moving control outline now supplies the cyan battle boundary. Retain the pale change trail.
 vis(map,'frontline-glow',false);vis(map,'frontline-core',false);paint(map,'frontline-core',{'line-color':'#080d15','line-width':zoom(.45,.7,.95),'line-opacity':.45,'line-blur':.2});move(map,'frontline-core','cities-layer');
 vis(map,'newly-captured-fill',true);vis(map,'newly-captured-outline',true);paint(map,'newly-captured-fill',{'fill-color':TFR_PALETTE.trail,'fill-opacity':.67});paint(map,'newly-captured-outline',{'line-color':TFR_PALETTE.trail,'line-width':zoom(1.5,2.5,3.5),'line-opacity':.17,'line-blur':1.5});move(map,'newly-captured-outline','cities-layer');move(map,'newly-captured-fill','cities-layer');
 if(map.getSource('cities')){const major=['==',['get','type'],'capital'];add(map,{id:'tno-city-glow',type:'circle',source:'cities',minzoom:2,paint:{'circle-radius':zoom(2.1,3.0,3.8),'circle-color':'#aa79ff','circle-opacity':.24,'circle-blur':.55}},'city-labels');add(map,{id:'tno-city-ring',type:'circle',source:'cities',minzoom:2,filter:major,paint:{'circle-radius':zoom(2.1,2.8,3.5),'circle-color':'rgba(0,0,0,0)','circle-stroke-color':'#c4a9ff','circle-stroke-opacity':.78,'circle-stroke-width':.65}},'city-labels');add(map,{id:'tno-city-core',type:'circle',source:'cities',minzoom:2,paint:{'circle-radius':['interpolate',['linear'],['zoom'],2,['case',major,1.1,.75],6,['case',major,1.5,1],10,['case',major,1.9,1.25]],'circle-color':TFR_PALETTE.city,'circle-opacity':.94}},'city-labels');}
 layout(map,'city-labels',{'text-size':zoom(8,9,10.5),'text-font':['Open Sans Semibold','Arial Unicode MS Bold'],'text-offset':[.55,0],'text-anchor':'left','text-allow-overlap':false});paint(map,'city-labels',{'text-color':TFR_PALETTE.label,'text-opacity':.88,'text-halo-color':'#05090e','text-halo-width':.85,'text-halo-blur':.25});
 }applyColors(map,style);applyVisibility(map,style);}catch(e){console.warn('Map appearance:',e?.message||e);}}
function apply(map,style){if(!map)return;map.__sharedMapStyle=(style==='tno'||style==='tfr')?style:null;return style==='tfr'?tfrApply(map,style):legacyApply(map,style);}
// Render-only source synchronization. Preserve clipped country backdrops outside the
// simulated grid, but subtract the grid coverage so translucency is applied once.
// Current ownership polygons and the glow are synchronized in the same render pass.
function outline(geos){
 const edges=new Map(),points=new Map(),adj=new Map();const key=p=>p.map(x=>Math.round(x*1e8)).join(',');
 for(const geo of geos)for(const poly of polygons(geo))for(const ring of poly)for(let i=1;i<ring.length;i++){
  const p=ring[i-1],q=ring[i];if(!p.every(Number.isFinite)||!q.every(Number.isFinite))continue;const a=key(p),b=key(q);if(a===b)continue;const k=a<b?a+'|'+b:b+'|'+a;if(edges.has(k))continue;edges.set(k,[a,b]);points.set(a,p);points.set(b,q);for(const v of [a,b]){if(!adj.has(v))adj.set(v,[]);adj.get(v).push(k);}}
 const used=new Set(),lines=[];function walk(at,k){const line=[points.get(at)];while(k&&!used.has(k)){used.add(k);const e=edges.get(k);at=e[0]===at?e[1]:e[0];line.push(points.get(at));const ns=adj.get(at);k=ns.length===2?ns.find(x=>!used.has(x)):null;}if(line.length>1)lines.push(line);}
 for(const [v,ks] of adj)if(ks.length!==2)for(const k of ks)walk(v,k);for(const [k,e] of edges)if(!used.has(k))walk(e[0],k);
 return {type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:lines}};
}
function syncScene(map,red,blue,era,baseData,homeRed,homeBlue,lookup,difference,currentRed=homeRed,currentBlue=homeBlue,union){try{if(!map?.getSource('tno-red-country'))return;
 const source=map.getSource('tno-red-country');let memo=map.__tnoScene;if(!memo||memo.source!==source)memo=map.__tnoScene={source};
 const keys=[red?.iso3||red?.iso2||'',blue?.iso3||blue?.iso2||'',era||'modern'],revision=root.__SIM_TERRITORY_BORDER_REV__||0;
 if(!memo.keys||keys.some((k,i)=>k!==memo.keys[i])||memo.base!==baseData||memo.rev!==revision){
  const initial=[];for(const k of keys.slice(0,2))try{if(k)initial.push(lookup(k,keys[2]));}catch(e){console.warn('TNO outline lookup:',e?.message||e);}
 const activeKeys=initial.flatMap(g=>polygons(g).map(p=>ringKey(p[0])));if(map.getLayer?.('tno-country-outline')&&map.setFilter)map.setFilter('tno-country-outline',['!', ['in',['get','__tnoKey'],['literal',activeKeys]]]);
  memo.keys=keys;memo.rev=revision;memo.base=baseData;memo.remainders=null;memo.cr=null;memo.cb=null;
 }
 if(!memo.remainders||memo.hr!==homeRed||memo.hb!==homeBlue){const covers=[...collection(homeRed).features,...collection(homeBlue).features].filter(f=>f.geometry?.coordinates?.length);const remainders={};for(const side of ['red','blue']){const original=collection(baseData?.[side]);try{remainders[side]=original.features.length&&covers.length?collection(difference({type:'FeatureCollection',features:[...original.features,...covers]})):original;}catch(e){remainders[side]=empty();console.warn('TNO backdrop clip failed; avoid duplicate tint:',e?.message||e);}}memo.hr=homeRed;memo.hb=homeBlue;memo.remainders=remainders;memo.cr=null;memo.cb=null;for(const side of ['red','blue'])map.getSource(side+'-country-base')?.setData(remainders[side]);}
 if(memo.cr!==currentRed||memo.cb!==currentBlue){const geos=[];for(const [side,current] of [['red',currentRed],['blue',currentBlue]]){const b=memo.remainders[side],sourceId='tno-'+side+'-country',source=map.getSource(sourceId),prior=memo[side+'Merged'],upload=!root.__VIDEO_VERSION__?.isBusy?.()||root.__TNO_VIDEO__?.sourceVisible(map,sourceId)!==false;if(prior&&prior.current===current&&prior.remainder===b&&prior.source===source){if(upload&&!prior.uploaded){source?.setData(prior.data);prior.uploaded=true;}geos.push(prior.data);continue;}const a=collection(current),features=[...a.features,...b.features].filter(f=>f.geometry?.coordinates?.length);let data={type:'FeatureCollection',features};if(features.length>1&&typeof union==='function')try{data=collection(union(data));}catch(e){console.warn('TNO outline union failed:',e?.message||e);data=a;}if(upload)source?.setData(data);memo[side+'Merged']={current,remainder:b,source,data,uploaded:upload};geos.push(data);}map.getSource('tno-control-outline')?.setData(outline(geos));memo.cr=currentRed;memo.cb=currentBlue;}
}catch(e){console.warn('TNO scene display:',e?.message||e);map.__tnoScene=null;}}
function clearScene(map){for(const side of ['red','blue'])map.getSource('tno-'+side+'-country')?.setData(empty());map.getSource('tno-control-outline')?.setData(empty());if(map.getLayer?.('tno-country-outline')&&map.setFilter)map.setFilter('tno-country-outline',null);map.__tnoScene=null;}
function update(patch){const p=prefs.save(patch),s=root.__SIM_STORE__?.getState?.();if(s){if('style' in patch&&s.mapStyle!==p.style)s.setMapStyle(p.style);else applyVisibility(s.mapInstance,s.mapStyle,p);}return p;}
// Static label data already memoized by the renderer; avoid re-uploading identical data.
const labelUploads=new WeakMap();
// Export-scoped source reuse. MapLibre keeps static terrain/country/label tiles;
// never re-upload unchanged immutable GeoJSON or consecutive empty collections.
let frameUploads=new WeakMap();
function submitFrameSource(source,data){if(!source||!data)return false;const busy=root.__VIDEO_VERSION__?.isBusy?.();const session=busy?root.__VIDEO_VERSION__?.session?.():-1,last=frameUploads.get(source),blank=data.type==='FeatureCollection'&&data.features?.length===0;if(last&&last.session===session&&(last.data===data||last.blank&&blank))return false;source.setData(data);frameUploads.set(source,{data,blank,session});return true;}
function submitFrontline(map,edges,build){
 const source=map.getSource('frontline');if(!source)return false;
 const old=map.__v150Frontline,session=root.__VIDEO_VERSION__?.session?.(),mode=root.__EDGE191__?.mode;
 const same=old&&old.mode===mode&&old.source===source&&old.session===session&&
  (old.edges===edges||mode!=='c'&&edges&&edges.length===old.edges?.length&&edges.every((row,i)=>row.length===old.edges[i].length&&row.every((p,j)=>p[0]===old.edges[i][j][0]&&p[1]===old.edges[i][j][1])));
 const data=same?old.data:build(),changed=submitFrameSource(source,data);
 map.__v150Frontline={edges,data,source,session,mode};return changed;}
function submitStaticLabels(source,data){if(!source||!data)return false;if(labelUploads.get(source)===data)return false;source.setData(data);labelUploads.set(source,data);return true;}
return Object.freeze({classicGaodeStyle,classicGaodeVideo,submitFrameSource,submitFrontline,exportEffects,previewEffects,colorPrefs,colorPreferences,defaultColors,applyColors,updateColors,minimalBase,tfrBase,tfrCountryName,setupMinimal,setupTfr,exportStyle,submitStaticLabels,applyCleanLines,KEY,DEFAULT,PALETTE,FILL_OPACITY,TFR_PALETTE,TFR_FILL_OPACITY,TILE,normalize,preferences,prefs,registerProtocol,base,apply,applyVisibility,syncScene,clearScene,outline,update});
});
