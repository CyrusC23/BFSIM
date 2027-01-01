/* Seeded selection on the source image (independent of overlay opacity and zoom). */
(function(w){
'use strict';
function pixels(image){
 const scale=Math.min(1,2048/Math.max(image.naturalWidth,image.naturalHeight));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(image.naturalWidth*scale));c.height=Math.max(1,Math.round(image.naturalHeight*scale));
 const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,c.width,c.height);
 return ctx.getImageData(0,0,c.width,c.height);
}
function simplify(ps,epsilon){
 if(ps.length<3)return ps;
 const keep=new Uint8Array(ps.length),work=[[0,ps.length-1]];
 keep[0]=keep[ps.length-1]=1;
 while(work.length){
  const [i,j]=work.pop(),a=ps[i],b=ps[j],dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy||1;
  let worst=epsilon*epsilon,k=-1;
  for(let m=i+1;m<j;m++){
   const x=ps[m][0]-a[0],y=ps[m][1]-a[1],t=Math.min(1,Math.max(0,(x*dx+y*dy)/den)),d=(x-t*dx)**2+(y-t*dy)**2;
   if(d>worst){k=m;worst=d;}
  }
  if(k>0){keep[k]=1;work.push([i,k],[k,j]);}
 }
 return ps.filter((p,i)=>keep[i]);
}
function trace(img,uv,tolerance,mode="mixed",edgeTolerance=34){
 const {width:W,height:H,data:d}=img,[u,v]=uv;
 if(!(u>=0&&u<1&&v>=0&&v<1))throw Error('请点在参考图内。');
 const sx=Math.floor(u*W),sy=Math.floor(v*H),stride=W+2,start=(sy+1)*stride+sx+1;
 // Obtain a real sample near the local colour mode. A label, pin or road need not be the fill colour.
 const hist=new Map(),radius=Math.max(5,Math.min(12,Math.round(7+Math.min(W,H)*.003)));
 for(let y=Math.max(0,sy-radius);y<=Math.min(H-1,sy+radius);y++)
 for(let x=Math.max(0,sx-radius);x<=Math.min(W-1,sx+radius);x++){
  const i=(y*W+x)*4;if(d[i+3]<55)continue;
  const key=(d[i]>>5)*64+(d[i+1]>>5)*8+(d[i+2]>>5);
  const v=hist.get(key)||{weight:0,dist:Infinity};
  const dist=(x-sx)**2+(y-sy)**2;
  v.weight+=1/(1+dist/(radius*radius*2.4));
  if(dist<v.dist){v.dist=dist;v.i=i;v.pos=(y+1)*stride+x+1}
  hist.set(key,v);
 }
 if(!hist.size||d[(sy*W+sx)*4+3]<40)throw Error('这里是透明区域，请点在国家色块内部。');
 const samples=[...hist.values()];
 for(const a of samples){
  a.votes=0;
  for(const b of samples){
   const e=(d[b.i]-d[a.i])**2+(d[b.i+1]-d[a.i+1])**2+(d[b.i+2]-d[a.i+2])**2;
   if(e<2304)a.votes+=b.weight*(1-e/4608);
  }
  a.votes*=1-.25*Math.min(1,a.dist/(radius*radius));
 }
 const pick=samples.sort((a,b)=>b.votes-a.votes||a.dist-b.dist)[0];
 let ref=pick.i,seed=pick.pos;
 // A small enclosed shape should not inherit a larger neighbour's sample.
 const center=(sy*W+sx)*4;
 if(d[center+3]>=55){
  let equal=0;
  for(let y=Math.max(0,sy-1);y<=Math.min(H-1,sy+1);y++)
   for(let x=Math.max(0,sx-1);x<=Math.min(W-1,sx+1);x++){
    const j=(y*W+x)*4;
    if(d[j+3]>=55&&Math.max(Math.abs(d[center]-d[j]),Math.abs(d[center+1]-d[j+1]),Math.abs(d[center+2]-d[j+2]))<16)equal++;
   }
  if(equal>=6||mode==="edge"){seed=start;ref=center;}
 }
 const tol=Math.min(80,Math.max(4,+tolerance||26));
 const byEdge=mode!=="color",byColor=mode!=="edge";
 const edge=Math.max(6,Math.min(96,Number(edgeTolerance)||34));
 // Store blocked transitions, not blocked pixels, so narrow strips remain selectable.
 const walls=byEdge?new Uint8Array(stride*(H+2)):null;
 const contrast=(a,b)=>Math.max(Math.abs(d[a]-d[b]),Math.abs(d[a+1]-d[b+1]),Math.abs(d[a+2]-d[b+2]));
 const mask=new Uint8Array(stride*(H+2)),q=new Int32Array(W*H);
 const dirs=[1,stride,-1,-stride],lim=tol*tol*3;
 const R=d[ref],G=d[ref+1],B=d[ref+2],sat=Math.max(R,G,B)-Math.min(R,G,B);
 for(let y=0,i=0;y<H;y++)for(let x=0,k=(y+1)*stride+1;x<W;x++,k++,i+=4){
  if(d[i+3]<55)continue;
  if(byEdge){
   if(x&&contrast(i,i-4)>=edge){walls[k]|=4;walls[k-1]|=1;}
   if(y&&contrast(i,i-W*4)>=edge){walls[k]|=8;walls[k-stride]|=2;}
  }
  if(!byColor){mask[k]=1;continue;}
  const r=d[i]-R,g=d[i+1]-G,b=d[i+2]-B,brightness=(r+g+b)/3;
  const chroma=(r-brightness)**2+(g-brightness)**2+(b-brightness)**2;
  // Shaded relief changes brightness much more than hue.
  const cost=chroma*1.13+brightness*brightness*(sat>30?1.08:2.35);
  if(cost<=lim)mask[k]=1;
  else if(mode==="mixed"&&cost<lim*4.6)mask[k]=3;
 }
 if(mode==="mixed")
 // Bridge only soft, very thin strokes flanked by matching interiors.
 // Never traverse transparent gaps or strongly contrasting outlines.
 for(let y=0;y<H;y++)for(let x=0,k=(y+1)*stride+1;x<W;x++,k++){
  if(mask[k]!==3)continue;
  for(const step of [1,stride]){
   if(mask[k-step]!==1||mask[k-2*step]!==1)continue;
   let j=1;while(j<4&&mask[k+j*step]===3)j++;
   if(mask[k+j*step]===1&&mask[k+(j+1)*step]===1){
    for(let t=0;t<j;t++)mask[k+t*step]=4;
    break;
   }
  }
 }
 let count=0,top=seed;
 function flood(soft){
  count=0;top=seed;
  q[count++]=seed;mask[seed]=2;
  for(let j=0;j<count;j++){
   const i=q[j];if(i<top)top=i;
   for(let h=0;h<4;h++){
    if(walls&&(walls[i]&(1<<h)))continue;
    const k=i+dirs[h];
    if(mask[k]!==1&&!(soft&&mask[k]===4))continue;
    mask[k]=2;q[count++]=k;
   }
  }
 }
 flood(true);
 if(count>W*H*.94)throw Error('选区覆盖了几乎整张图，请降低容差或切换识别方式。');
 if(count<12)throw Error('选区过小，请避开标记或提高容差。');
 // Follow directed outside edges clockwise, keeping the selected face on the right.
 const right=[0,-1,-stride-1,-stride],left=[-stride,0,-1,-stride-1];
 const path=[],outside=[],crop=[];
 let cur=top,dir=0;
 do{
  const px=cur%stride-1,py=Math.floor(cur/stride)-1;
  path.push([px,py]);const ext=cur+left[dir],x=ext%stride-1,y=Math.floor(ext/stride)-1;
  crop.push(x<0||x>=W||y<0||y>=H);
  const i=4*(y*W+x);
  outside.push(crop.at(-1)?-1:d[i+3]<55?0xfff:((d[i]>>5)<<6)|((d[i+1]>>5)<<3)|(d[i+2]>>5));
  cur+=dirs[dir];let next=-1;
  for(const turn of [1,0,3]){
   const a=(dir+turn)%4;
   if(mask[cur+right[a]]===2&&mask[cur+left[a]]!==2){next=a;break;}
  }
  if(next===-1||path.length>150000)throw Error('轮廓过于复杂，请调低容差或分区描点。');
  dir=next;
 }while(cur!==top||dir!==0);
 const n=path.length,flags=new Uint8Array(n);
 if(n<12)throw Error('无法提取有效轮廓。');
 const at=i=>(i%n+n)%n;
 const mark=(i,j)=>{for(let k=i;k<=j;k++)flags[at(k)]=1;};
 for(let i=0;i<n;i++)if(crop[i])flags[i]=1;
 // Keep natural bays and irregular terrain. Flag cropped edges and stroke-like intrusions only.
 const size=Math.max(9,Math.min(48,Math.round(Math.sqrt(count)*.15)));
 const ink=i=>{
  const value=outside[at(i)];if(value<0||value>511)return false;
  const a=value>>6,b=(value>>3)&7,c=value&7;
  return Math.max(a,b,c)<=1||Math.min(a,b,c)>=6;
 };
 for(let i=0;i<n;i+=2){
  if(flags[i])continue;
  const a=path[i];
  for(let span=14;span<=Math.min(size*3,n*.14);span+=2){
   const b=path[at(i+span)],dx=b[0]-a[0],dy=b[1]-a[1],dist=Math.hypot(dx,dy);
   if(!dist||dist>Math.min(18,size)||span<dist*2.15+5)continue;
   const depth=k=>{const p=path[at(i+k)];return (dx*(p[1]-a[1])-dy*(p[0]-a[0]))/dist};
   if(Math.abs(depth(-5))>2.8||Math.abs(depth(span+5))>2.8)continue;
   let high=0,low=0,inkCount=0;
   for(let j=1;j<span;j+=2){
    const v=depth(j);high=Math.max(high,v);low=Math.min(low,v);if(ink(i+j))inkCount++;
   }
   if(high>=Math.max(4,dist*.64)&&low>=-1.5&&inkCount>=span*.25){
    if(!ink(i-3)||!ink(i+span+3)||high>=dist*1.45){
     mark(i,i+span-1);i+=span-2;break;
    }
   }
  }
 }
 // Short intervening runs between letters belong to the same missing segment.
 const bridge=Math.max(3,Math.min(12,Math.floor(size*.19)));
 for(let i=0;i<n;i++)if(flags[i]&&!flags[at(i+1)]){
  let j=2;while(j<=bridge&&!flags[at(i+j)])j++;
  if(j<=bridge)mark(i,i+j);
 }
 let missing=flags.reduce((a,b)=>a+b,0);
 if(missing>.28*n){for(let k=0;k<n;k++)flags[k]=crop[k]?1:0;missing=flags.reduce((a,b)=>a+b,0)}
 if(missing>.76*n)throw Error('边界大部分被遮挡或超出图片，请改用描点。');
 const pieces=[],eps=Math.min(1.75,Math.max(.72,Math.sqrt(count)/560));
 if(!missing)pieces.push(simplify([...path,path[0]],eps).slice(0,-1));
 else{
  let i=flags.findIndex((v,k)=>!v&&flags[at(k-1)]),end=i+n;
  while(i<end){
   const part=[path[at(i)]];
   while(i<end&&!flags[at(i)])part.push(path[at(++i)]);
   if(part.length>=3)pieces.push(simplify(part,eps));
   while(i<end&&flags[at(i)])i++;
  }
 }
 if(!pieces.length||pieces.length>60||pieces.flat().length>2600)throw Error('断点过多，请调整容差或使用更清晰的参考图。');
 return {parts:pieces.map(part=>part.map(([x,y])=>[x/W,y/H])),pending:!!missing};
}
w.__FILL180__={pixels,trace};
})(window);