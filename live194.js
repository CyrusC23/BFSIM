// Current control and change mask are small, frequently replaced datasets.
// Keep fixed labels, home borders and roads on the map. Batch the two changing
// fills into one transparent screen layer drawn before the transport network.
// History, pitched maps, nonstandard styles and recordings keep vector sources.
(function(w){
'use strict';
const key='sim-control-live194',maps=new WeakMap();
// A MapLibre worker can still hold the last vector tile after submitting an
// empty source. Make the owner of the moving layers exclusive during handoff.
function hide(map,j){
 j.hidden=[];
 for(const id of ['red-captured-fill','blue-captured-fill','red-captured-line','blue-captured-line','newly-captured-fill','newly-captured-outline','frontline-glow','frontline-core']){
  const l=map.getLayer(id);if(!l)continue;
  const value=map.getLayoutProperty(id,'visibility')||'visible';
  if(value==='none')continue;
  j.hidden.push([id,value,map.getSource(l.source)]);
  map.setLayoutProperty(id,'visibility','none');
 }
}
const stats={frames:0,built:0,failed:0,tweens:0};
function detach(map){
 const j=maps.get(map);if(!j)return;
 if(map.getLayer(key))map.removeLayer(key);
 maps.delete(map);
 for(const [id,value,src] of j.hidden||[]){
  const l=map.getLayer(id);if(l&&map.getSource(l.source)===src)map.setLayoutProperty(id,'visibility',value);
 }
}
function usable(map,s){
 return !map.__noLive194&&['offline','baidu'].includes(s.mapStyle)&&
  (s.status==='running'||s.status==='paused')&&s.replayIndex==null&&!s.isEditMode&&
  !s.isRecordingVideo&&!w.__VIDEO_VERSION__?.isBusy?.()&&map.getLayer('red-captured-fill')&&
  typeof WebGL2RenderingContext!=='undefined'&&map.getPitch()===0&&!map.getTerrain?.()&&
  map.getCanvas().width*map.getCanvas().height<=5300000;
}
function create(map){
 const c=document.createElement('canvas'),ctx=c.getContext('2d',{alpha:true});
 if(!ctx)throw Error('canvas');
 const j={c,ctx,data:null,stamp:null,shown:null},paths=new WeakMap();
 let program,tex,vao,opacity,gw=0,gh=0;
 function shader(gl,type,src){
  const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\n'+src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);gl.deleteShader(s);
 }
 function init(gl){
  if(!gl.createVertexArray)throw Error('WebGL2');
  program=gl.createProgram();
  shader(gl,gl.VERTEX_SHADER,'out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);uv=vec2(p.x,1.-p.y);}');
  shader(gl,gl.FRAGMENT_SHADER,'precision highp float;uniform sampler2D img;in vec2 uv;out vec4 outColor;void main(){outColor=texture(img,uv);}');
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  vao=gl.createVertexArray();tex=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
  for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
  for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);
  gl.bindTexture(gl.TEXTURE_2D,null);gw=gh=0;j.stamp=null;
 }
 function path(data,stamp){
  if(!data?.features?.length)return;
  let old=paths.get(data);if(old?.stamp===stamp)return old.p;
  const p=new Path2D(),center=map.getCenter().lng,world=512*2**map.getZoom();
  const canvas=map.getCanvas(),angle=map.getBearing()*Math.PI/180;
  const span=Math.abs(Math.cos(angle))*canvas.clientWidth+Math.abs(Math.sin(angle))*canvas.clientHeight;
  const wrap=map.getRenderWorldCopies();let nearEdge=false;
  for(const f of data.features){
   const g=f.geometry;if(!g)continue;
   for(const poly of g.type==='MultiPolygon'?g.coordinates:[g.coordinates]){
    for(const ring of poly){
     let first=true,lon=center;
     for(const point of ring){
      lon=point[0]+360*Math.round((lon-point[0])/360);
      if(Math.abs(lon-center)>180-180*(span+8)/world)nearEdge=true;
      const v=map.project([lon,point[1]]);
      if(first){p.moveTo(v.x,v.y);first=false;}else p.lineTo(v.x,v.y);
     }
     p.closePath();
    }
   }
  }
  if(wrap&&nearEdge){
   const tile=new Path2D(p),dx=world*Math.cos(angle),dy=-world*Math.sin(angle);
   for(let i=1;i<=Math.ceil(span/world);i++)for(const sign of [-1,1])
    p.addPath(tile,new DOMMatrix().translate(sign*i*dx,sign*i*dy));
  }
  paths.set(data,{stamp,p});return p;
 }
 function draw(gl){
  const data=j.data;if(!data)return;
  const canvas=map.getCanvas(),W=canvas.width,H=canvas.height;
  if(!W||!H||!canvas.clientWidth||!canvas.clientHeight)return;
  const v=map.getCenter(),z=map.getZoom(),stamp=[v.lng,v.lat,z,JSON.stringify(map.getPadding?.()),map.getPitch(),map.getBearing(),W,H,canvas.clientWidth,canvas.clientHeight].join('/');
  const colors=['red','blue'].map(s=>map.getPaintProperty(s+'-captured-fill','fill-color'));
  const outline=!w.__TNO_MAP__?.prefs?.get?.()?.cleanLines;
  // The fast canvas hides the vector change layer. Only re-upload during
  // the brief release, with no extra work on the ordinary setting.
  let flash=1;
  const brief=w.__SAT216__.short(j.theme);
  if(brief&&data.flashData?.features?.length){
   const now=performance.now();
   if(j.flashTick!==j.requested){j.flashTick=j.requested;j.flashAt=now;}
   const elapsed=now-j.flashAt;
   flash=Math.min(1,Math.max(0,(250-elapsed)/135));
   if(flash>0&&!j.timer)j.timer=setTimeout(()=>{
    j.timer=null;if(maps.get(map)===j)map.triggerRepaint();
   },elapsed<115?Math.max(16,115-elapsed):28);
  }else j.flashTick=null;
  const style=colors.join('/')+outline+'/'+flash;
  const dirty=stamp!==j.stamp||style!==j.style||j.shown!==data;
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
  if(dirty){
   if(c.width!==W||c.height!==H){c.width=W;c.height=H;}
   ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);
   ctx.scale(W/canvas.clientWidth,H/canvas.clientHeight);ctx.lineJoin='round';
   let i=0;
   for(const d of [data.redCapturedData,data.blueCapturedData,data.flashData]){
    const n=i++,p=path(d,stamp);if(!p)continue;
    ctx.fillStyle=ctx.strokeStyle=n===2?'#fefefe':colors[n];
    ctx.globalAlpha=n===2?.94*flash:1;ctx.fill(p,'evenodd');
    if(n===2||outline){ctx.lineWidth=n===2?.5:Math.min(1.28,Math.max(.64,.86+(z-6)*.078));ctx.globalAlpha=n===2?.63*flash:1;ctx.stroke(p);}
   }
   const flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL),pre=gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
   gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
   try{
    if(gw!==W||gh!==H){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gw=W;gh=H;}
    else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,c);
   }finally{gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flip);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,pre);}
   j.stamp=stamp;j.style=style;stats.built++;
  }
  gl.useProgram(program);gl.bindVertexArray(vao);
  gl.disable(gl.DEPTH_TEST);gl.disable(gl.STENCIL_TEST);gl.disable(gl.CULL_FACE);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.drawArrays(gl.TRIANGLES,0,3);gl.bindVertexArray(null);gl.bindTexture(gl.TEXTURE_2D,null);j.shown=data;j.tick=j.requested;stats.frames++;
 }
 function fail(e){
  if(map.__noLive194)return;
  map.__noLive194=true;stats.failed++;stats.error=String(e);
  queueMicrotask(()=>{
   detach(map);const store=w.__SIM_STORE__,s=store.getState();
   if(s.mapInstance===map&&s.frontlineEdges){w.__SIM_RENDER_SYNC__.invalidate(map);store.setState({frontlineEdges:s.frontlineEdges.slice()});}
  });
 }
 j.layer={type:'custom',id:key,renderingMode:'2d',
  onAdd(m,gl){try{init(gl);}catch(e){fail(e);}},
  render(gl){if(!map.__noLive194)try{if(!gl.isProgram(program))init(gl);draw(gl);}catch(e){fail(e);}},
  onRemove(m,gl){clearTimeout(j.timer);if(program)gl.deleteProgram(program);if(tex)gl.deleteTexture(tex);if(vao)gl.deleteVertexArray(vao);c.width=c.height=1;j.data=j.shown=null;}
 };
 return j;
}
function update(map,s,geo){
 if(!usable(map,s)||!geo){detach(map);return false;}
 try{
  let j=maps.get(map);
  if(!j||!map.getLayer(key)){
   j=create(map);maps.set(map,j);
   const before=['road-network-178-highway','road-network-178-rail','newly-captured-fill','cities-layer'].find(k=>map.getLayer(k));
   map.addLayer(j.layer,before);hide(map,j);
   if(!map.getLayer(key)||map.__noLive194)throw Error('layer');
  }
  j.requested=s.tick;j.theme=s.mapStyle;
  const old=j.shown;
  j.reused=!!old&&s.status==='running'&&j.tick===s.tick-1&&
   old.redData===geo.redData&&old.blueData===geo.blueData&&old.redCapturedData===geo.redCapturedData&&
   old.blueCapturedData===geo.blueCapturedData&&old.flashData===geo.flashData&&!geo.flashData?.features?.length;
  if(j.reused){j.tick=s.tick;j.data=old;}
  else{j.data=geo;j.submitted=performance.now();}
  return true;
 }catch(e){map.__noLive194=true;detach(map);return false;}
}
w.__LIVE194__={update,detach,usable,stats,ready(map){const j=maps.get(map);return !j||j.shown===j.data;},reused:map=>maps.get(map)?.reused,active:map=>maps.has(map)};
})(window);
