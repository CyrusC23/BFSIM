/* Abstract turn scheduling. 5 km sensitivity band in 296 adjacent WWI
   snapshots: p25/50/75 = 0.1211/0.1953/0.3047; dates 3/3/6 days apart.
   Used as relative sampling widths only, never as a movement rate. */
(function(w){
'use strict';
const N=w.__NETWORK178__,OLD=w.__FRONTLINE_ORDERS__,widths=[.1211,.1953,.3047],modes=['局部争夺','连续推进','多段活跃'];
function capacity(state,side){
 const score=Math.max(1,Number(state.local214?.stats[side].score??state.geminiAssessment?.[side+'Score'])||100);
 const p=N.ensure(state.cells)?.transport184?.profiles?.[side],net=p?.network190||0;
 const readiness=Math.min(1.03,Math.max(.5,(state[side].logistics??1)*.56+(state[side].morale??1)*.44));
 const organization=.27+.57*Math.sqrt(score/(score+610));
 return Math.max(.28,Math.min(1,readiness*(organization+.35*net)));
}
const diffs=new WeakMap(),delta194=new WeakMap();
function changes(a,b){
 if(!a||!b||!a.cellOwners||!b.cellOwners)return [];
 const cached=diffs.get(b);if(cached?.prev===a&&cached.owners===b.cellOwners&&cached.old===a.cellOwners)return cached.ids;
 const known=delta194.get(b.cellOwners);if(known&&known.prior===a.cellOwners)return known.ids;
 const ids=[];if(a.cellOwners!==b.cellOwners)for(const id in b.cellOwners)if(a.cellOwners[id]&&a.cellOwners[id]!==b.cellOwners[id])ids.push(id);
 diffs.set(b,{prev:a,owners:b.cellOwners,old:a.cellOwners,ids});return ids;
}
function ageMap(h,n=6){
 const ages=new Map;
 for(let i=h.length-1;i>=Math.max(1,h.length-n);i--)for(const id of changes(h[i-1],h[i]))if(!ages.has(id))ages.set(id,h.length-i);
 return ages;
}
function noise(id,seed){let h=seed;for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619);return (h>>>0)/4294967296;}
// Snapshot once per turn. Never resample a sector when the path planner
// considers it twice. No extra draws from the global combat RNG.
function contact189(s,cells){
 const nb=w.__SIM_H3_NEIGHBORS__,net=w.__NETWORK178__.ensure(cells),grid=w.__GRID178__.scan(cells,nb);
 const {front,edges,degree,ptr,owners,ids}=grid,world=w.__WORLD180__,h=s.history||[];
 const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
 const round=x=>Math.round(x*1000)/1000;
 const sides=['red','blue'],other=k=>k==='red'?'blue':'red',pitch=net.km*1.732;
 const salt=Math.floor(noise(String(s.seed),2166136261)*4294967296);
 const roll=(id,i)=>noise(id,salt^Math.imul(i+731,0x9e3779b1));
 const tick=s.tick+1,tr=net.transport184;
 const profiles={},field=new Map(),summary={},column=new Set();
 for(const k of sides)for(const id of front[k]){
  const m=cells[id]._move180;
  if(m?.type===2&&m.by===k&&nb(id).filter(n=>n!==id&&cells[n]?.owner===k).length<=3)column.add(id);
 }
 const rough=id=>{
  const g=net.geo.get(id);if(!g)return 0;
  return clamp(Math.max(g.desert?.86:0,(g.height-700)/3500,g.relief/1700));
 };
 function pressure(k){
  const a=s[k],troops=s.local214?.stats[k].live??Math.max(0,Number(a.activeTroops)||0),line=front[k];
  let contact=0,harsh=0,span=0,localSupply=0;
  for(const id of line){
   const i=ptr.get(id);let count=0;
   for(let z=6*i;z<6*i+degree[i];z++){
    const j=edges[z];if(j>=0&&owners[j]&&owners[j]!==owners[i])count+=column.has(id)||column.has(ids[j])?.26:1;
   }
   const weight=cells[id]._screen180||cells[id].supplyMode==='pocket'?.22+.78*(cells[id]._bulk208||0):1;
   span+=count*weight;contact+=weight;harsh+=rough(id)*weight;localSupply+=world.level(cells[id])*weight;
  }
  const km=Math.max(pitch,span*net.km*.86),adverse=harsh/Math.max(1,contact);
  const score=Math.max(1,Number(s.local214?.stats[k].score??s.geminiAssessment?.[k+'Score'])||100);
  const area=tr?.profiles[k]?.area||a.nationalArea184||0;
  const capacity=clamp(.34*Math.sqrt(area/5000000)+.38*Math.sqrt(troops/1400000)+.28*Math.sqrt(score/1100));
  const losses=(a.militaryLosses||0)+(a.surrendered||0);
  let falling=0,advance=0;
  for(let i=h.length-1;i>=Math.max(1,h.length-5);i--){
   const diff=(h[i][k+'Cells']||0)-(h[i-1][k+'Cells']||0);
   if(diff<0)falling+=1;else if(diff>0)advance+=1;
  }
  const prev=h[Math.max(0,h.length-6)],shock=Math.max(0,losses-(prev?.[k+'Losses']||0)-(prev?.[k+'Surrendered']||0))/Math.max(1,troops);
  const feed=contact?localSupply/contact:1,prior=h.at(-1)?.front178,rec=prior?.battle189?.[k];
  const tempo=prior?.rail?.[k]?.steps||0,assault=prior?.side===k&&prior?.stage!=='整顿'&&(tempo>0||prior?.ordinary186?.[k]?.length);
  const spent=rec?.fatigue190||0,fire=prior?.battle189?.intensity||0;
  const cost=assault?.062+.052*Math.min(1,tempo/7):0;
  const rest=assault?0:.061+.065*feed;
  const fatigue=clamp(spent*.88+cost+.086*fire+.05*adverse*(1-capacity)+.058*(1-feed)+Math.min(.065,shock*.36)-rest);
  const spirit=clamp((a.morale??1)*(1-.24*fatigue-Math.min(.15,shock*.74)+.012*Math.min(3,advance)),.12,1.26);
  const readiness=clamp(.28+.72*spirit,.24,1.15)*clamp(.47+.53*(a.logistics??1),.35,1.1)
    *clamp(1-.36*losses/Math.max(1,troops+losses)-Math.min(.30,shock*2.6),.43,1)
    *clamp(1-.054*falling+.018*advance,.64,1.08)*clamp((score/140)**.115,.73,1.30);
  const density=Math.pow(troops/(km*450),.76)*readiness;
  const exposed=troops?Math.min(1,(km*1650+Math.sqrt(troops*km*360))/troops):0;
  profiles[k]={km,capacity,density,adverse,troops,exposed};
  summary[k]={width:Math.round(km),fatigue190:round(fatigue),morale190:round(spirit),supply190:round(feed),exposed190:round(exposed),harsh:round(adverse),retreat:falling,front:line.length,held:0,mean:0};
 }
 sides.forEach(pressure);
 function sector(id,k,rear=false){
  const c=cells[id],p=profiles[k],terrain=rough(id),local=world.level(c);
  const isolated=c._screen180||c.supplyMode==='pocket';
  const corridor=Number.isFinite(tr?.dist[tr.idx.get(id)])&&local>=.48;
  const access=corridor?.15*local:0;
  const difficult=terrain*(.86-.34*p.capacity-access)*(1-.55*p.adverse);
  const base=(1-difficult)*(.38+.62*local)*(isolated?.22+.78*(c._bulk208||0):1);
  const key=c.isCapital?1.55:c.isImportantCity?1.28:Number.isFinite(tr?.dist[tr.idx.get(id)])?1.10:1;
  const mobile=c._move180?.type===2&&tick-c._move180.at<=3?.78:1;
  const position=ptr.get(id),depth=isolated?0:(net.reserve192?.depth[position]||0);
  const support=depth*(.38+.62*local)*(.65+.35*clamp(summary[k].morale190));
  const reserve=(key>1.15?.72:.34)+support*(key>1.15?.73:1.05);
  const load=p.density*base*key*mobile*(rear?reserve:1)*(s.local214?.density(k,id)??1);
  const prob=clamp(1-Math.exp(-load),0,.986);
  const stationed=roll(id,Math.floor((tick+Math.floor(roll(id,40)*3))/3)*7+(k==='red'?1:2))<prob;
  const weight=(.61*prob+.39*Number(stationed))*(.8+.2*clamp(load/1.7));
  return {side:k,p:prob,stationed,weight,load,fight:0};
 }
 for(const k of sides){
  let count=0;
  for(const id of front[k]){
   const v=sector(id,k);field.set(id,v);
   summary[k].held+=+v.stationed;count+=v.p;
  }
  summary[k].mean=round(count/Math.max(1,front[k].length));
 }
 let contacts=0,violence=0,expect=0;
 for(const k of sides)for(const id of front[k]){
  const a=field.get(id),i=ptr.get(id);let active=0,adj=0;
  for(let z=i*6;z<i*6+degree[i];z++){
   const j=edges[z];if(j<0||owners[i]===owners[j]||!owners[j])continue;
   const b=field.get(ids[j]);if(!b)continue;
   const prob=clamp(a.p*b.p*(.90+.10*clamp((a.load+b.load)/4)));
   const event=a.stationed&&b.stationed&&roll(k==='red'?id+ids[j]:ids[j]+id,317+tick*13)<.93;
   active+=.6*prob+.4*Number(event);adj++;
   if(k==='red'){expect+=prob;contacts++;violence+=.56*prob+.44*Number(event);}
  }
  a.fight=active/Math.max(1,adj);
 }
 const intensity=violence/Math.max(1,contacts);
 summary.contact=round(expect/Math.max(1,contacts));
 summary.intensity=round(intensity);
 const engagement=Math.sqrt(profiles.red.exposed*profiles.blue.exposed);
 const fatigueLoss=1+.065*(summary.red.fatigue190+summary.blue.fatigue190);
 const casualty=contacts?clamp((.27+1.29*Math.sqrt(intensity))*fatigueLoss*(.16+.84*engagement),.055,1.52):0;
 const back=new Map();
 function defense(id,k){
  const a=field.get(id);if(a?.side===k)return a;
  const prev=back.get(id);if(prev?.side===k)return prev;
  const v=sector(id,k,true);back.set(id,v);return v;
 }
 function drag(id,k){
  const d=defense(id,other(k));
  return clamp(.78*d.weight+.22*d.fight+.1*clamp(d.load-1));
 }
 function pace(k){
  const ours=summary[k].mean,theirs=summary[other(k)].mean;
  const a=summary[k];
  return clamp((.62+.52*Math.sqrt(ours))*(1.13-.38*theirs-.28*intensity)*(1-.16*a.fatigue190)*(.91+.09*a.supply190),.33,1.16);
 }
 // Only weight placements on the new real front. Allocate existing icons
 // by stratified sampling; this layer cannot create troops or losses.
 function stations(list,k){
  let total=0;
  for(const u of list){
   const v=field.get(u.id),a=v?.side===k?v:sector(u.id,k);
   total+=.04+.29*a.p+(a.stationed?1+.22*Math.min(3,a.load):0);
   u.cum189=total;
  }
  let index=0;
  return (j,count)=>{
   const target=(j+.5)*total/count;
   while(index<list.length-1&&list[index].cum189<target)index++;
   return list[index];
  };
 }
 return {field,summary,casualty,pace,drag,stations,roll,defense};
}
// Measure depth against the formed body on this tick's actual board. Ignore
// route identities, elapsed time, and changes of transport or destination.
function fronts191(s,cells,net,battle,phase,nb){
 const {edges,degree,ptr,ids,owners,origins,n,front}=w.__GRID178__.scan(cells,nb);
 const pitch=net.km*1.732,bs=battle.summary,prev=s.history?.at(-1)?.front178?.line191;
 const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
 const colors=['','red','blue'],byTeam=[null,{extent:0,load:0,lost:0},{extent:0,load:0,lost:0}];
 const depth=new Uint16Array(n),thin=new Set(),queue=[],reach=65535;
 // Only foreign / exposed edge cells can add unsupported length. Include
 // junctions behind the edge so that a fork cannot act as a new supply base.
 for(let k=1;k<=2;k++)for(const id of front[colors[k]]){
  const i=ptr.get(id);if(owners[i]===origins[i])continue;
  for(let z=6*i-1;z<6*i+degree[i];z++){
   const j=z<6*i?i:edges[z];if(j<0||owners[j]!==k||origins[j]===k||thin.has(j))continue;
   let friends=0,line=0;
   for(let p=6*j;p<6*j+degree[j];p++){
    const v=edges[p];if(v<0||owners[v]!==k)continue;
    friends++;if(origins[v]===k||!(cells[ids[v]]._move180?.type>0))line++;
   }
   if(friends>=4&&line>=3&&cells[ids[j]].supplyConnected!==false)continue;
   depth[j]=reach;thin.add(j);
  }
 }
 for(const j of thin)for(let p=6*j;p<6*j+degree[j];p++){
  const v=edges[p];if(v<0||owners[v]!==owners[j]||thin.has(v))continue;
  const c=cells[ids[v]];if(c._screen180||c.supplyMode==='pocket'||c.supplyConnected===false)continue;
  depth[j]=1;queue.push(j);break;
 }
 for(let q=0;q<queue.length;q++){
  const i=queue[q];
  for(let p=6*i;p<6*i+degree[i];p++){
   const v=edges[p];if(v<0||owners[v]!==owners[i]||depth[v]!==reach)continue;
   depth[v]=depth[i]+1;queue.push(v);
  }
 }
 for(const i of thin){
  const c=cells[ids[i]],d=depth[i],r=byTeam[owners[i]];
  if(d===reach||c.supplyMode==='pocket'||c._screen180)continue;
  r.extent=Math.max(r.extent,d);
  if(d>=2||c._move180?.type>0){
   let backing=0;
   if(d<=2&&c._move180?.type===2&&c.supplyConnected!==false){
    for(let e=i*6;e<i*6+degree[i];e++){
     const j=edges[e];if(j<0||owners[j]!==owners[i]||depth[j]>1)continue;
     const v=cells[ids[j]];
     if(!(v._move180?.type>0)&&!v._screen180&&v.supplyConnected!==false&&v.supplyMode!=='pocket')backing++;
    }
   }
   r.load+=Math.min(1,d/2)*(backing>=2?.25:backing?.85:1);
  }
 }
 function power(k){
  const side=s[k],a=s.geminiAssessment,b=bs[k],score=Number(a?.[k+'Score'])||100;
  const base=s.local214?s.local214.stats[k].power:a?.presetVersion&&w.__V123_MATCHUP__?w.__V123_MATCHUP__.effective(score,side):
   Math.max(1,side.activeTroops)*score/100;
  return Math.max(.01,base*clamp(b.morale190,.25,1.14)*(.50+.5*b.supply190)*
   (.72+.28*clamp(side.logistics??1))*(1-.18*b.fatigue190));
 }
 const raw=Math.log(power('red')/power('blue'));
 const log=clamp(raw,-3,3)*.58+clamp(prev?.trend??raw,-3,3)*.42;
 const record={trend:+log.toFixed(3)},sideState={};
 for(let k=1;k<=2;k++){
  const me=colors[k],enemy=colors[3-k],own=byTeam[k],opp=byTeam[3-k],a=bs[me],b=bs[enemy];
  const ratio=Math.exp(k===1?log:-log),room=clamp((Math.log(ratio)-.22)/1.03);
  const collapse=clamp((.64-b.morale190)*1.55)*clamp((b.retreat-1)/3);
  const opening=clamp(room*(1.06-.44*b.mean)+collapse*.28);
  const base=Math.max(1,Math.min(5,Math.round(21/pitch)));
  const threat=clamp((opp.extent-.65*base)/(1.5*base)+opp.load/Math.max(9,front[me].length*.52));
  const recover=threat>.32&&opening<.6;
  const drive=opening*(1-threat*.86);
  const empty211=!(s[enemy]?.activeTroops>0);
  const depthMax=Math.min(35,base+Math.round(drive*Math.min(30,(empty211?252:195)/pitch+1)));
  const capacity=Math.max(2,Math.ceil((base+1)*(1+Math.min(1.8,a.width/1450))+(depthMax-base)*1.75));
  let left=Math.max(0,Math.floor(capacity-own.load));
  // Old road spurs on a different sector cannot consume the entire front.
  // Use a small, paid rail reserve only if there is room locally.
  let extra198=0;
  const local211=s.rules178?.dynamic&&own.load>=capacity*2.3&&drive>.64&&b.mean<.40&&!empty211;
  if(s.rules178?.[me]==='rail'&&drive>.30&&!recover&&(own.load<capacity*2.3||local211||empty211)){
   const relief=clamp(1-(own.load/capacity-1)*.68,.28,1);
   const service=clamp(a.supply190,.4,1);
   const open211=drive*Math.max(0,1-b.mean*1.65);
   const floor211=empty211?.96:Math.min(.83,.36+open211*.54);
   const headroom=Math.min(depthMax,Math.round((2+Math.min(10,143/pitch))*drive*Math.max(relief,floor211)*(1-.54*b.mean)*(.8+.20*service)));
   extra198=Math.max(0,(local211?Math.min(headroom,Math.max(3,Math.round(91/pitch))):headroom)-left);left+=extra198;
  }
  const label=recover?'回防突出部':!left||own.extent>=depthMax?'主力跟进':drive>.36?'突破推进':ratio<.8?'守线反击':'正面推进';
  record[me]={extent:own.extent,limit:depthMax,ratio:+ratio.toFixed(2),label};
  const home=id=>(cells[id]?.initialOriginalOwner||cells[id]?.originalOwner)===me;
  const dist=id=>depth[ptr.get(id)]??reach;
  const canEnter=(from,id)=>home(id)||(!recover&&left>0&&dist(from)<depthMax);
  function priority(id){
   if(home(id))return 1.15+threat*2.4+(dist(id)>0&&dist(id)<reach?1.4:0);
   let regular=0,joins=0;
   for(const x of nb(id)){
    const v=cells[x];if(v?.owner!==me)continue;
    if(dist(x)<=1&&v._move180?.type>0)joins++;
    if(dist(x)<=1&&!(v._move180?.type>0))regular++;
   }
   return (regular&&joins?2.55*(1-drive):0)+(regular>=2?.56:regular?0:-1.1)-threat;
  }
  sideState[me]={extent:own.extent,local211,extra198,recover,drive,base,depthMax,dist,left,home,canEnter,priority,threat,label,
   budget:Math.max(1,Math.round(Math.max(1,base*.68)+drive*12)),single:drive<.28};
 }
 return {record,...sideState};
}
function start(state,cells,phase,battle=contact189(state,cells)){
 const cfg=state.rules178||N.initial(),recent=ageMap(state.history||[]),nb=w.__SIM_H3_NEIGHBORS__;
 const guards209={red:new Set,blue:new Set};
 const hold=new Set,report={battle189:battle.summary,railState:{...state.history?.at(-1)?.front178?.railState},stage:'本回合无自动扩展',red:cfg.red,blue:cfg.blue},net=N.ensure(cells);
 const lines=fronts191(state,cells,net,battle,phase,nb);report.line191=lines.record;
 for(const [id,age] of recent)if(age<=(cfg.dynamic?3:5))hold.add(id);
 function plan(list,side,quota,manual,ratio,quiet,defensive=false,lanes211=null){const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const line=lines[side],mode=cfg[side],width=list.length,mesh=mode!=='off'&&net?.links?(mode==='rail'&&net.transport184?{rail194:net.transport184}:N.field(net,cells,state)):null;
   const ability=capacity(state,side);(report.capacity??={})[side]=Math.round(ability*100);
  if(mesh){
   report.access=mesh.rail194?{red:mesh.rail194.profiles.red.online,blue:mesh.rail194.profiles.blue.online}:{...net.summary};
   let roads=0;for(const c of list)if(N.roadScore(net,mesh,cells,c.id,side,mode)>0)roads++;
   (report.sectors??={})[side]={roads,total:width};
  }
  const history=state.history||[],prev=history.at(-1)?.front178,stable=state.tick%6;
  let nearby=0;const focus=new Set,hot=new Set;
  for(const [id,age] of recent)if(cells[id]?.owner===side){
   for(const n of nb(id)){if(age<=3)hot.add(n);focus.add(n);}
  }
  for(const c of list)if(hot.has(c.id))nearby++;
  const fraction=nearby/Math.max(1,width),load=prev?.side===side?prev.load||0:0;
  const band=phase.manualMode==='stalemate'?0:ratio>3||phase.opening?2:quiet&&Math.abs(phase.momentum||0)<.12?0:1;
  const cap=Math.max(4,Math.ceil(width*widths[band]));
  const rest=cfg.dynamic&&!manual&&!phase.manualMode&&quiet&&!phase.opening&&!history.slice(-3).some(f=>f.front178?.stage==='整顿')&&
      (fraction>widths[2]&&load>.22||load>.38&&nearby>0);
  if(cfg.dynamic&&!manual)quota=rest?0:Math.min(quota,cap);
  // The old cap scaled with line length, although each cell is an area.
  // Recover part of the missing second dimension on dense boards.
  const scale=Math.min(3.45,Math.max(1,Math.sqrt(net.ids.length/2400)));
  if(!manual&&quota>0){
   const mult=cfg.dynamic?1+(scale-1)*(.70+.2*line.drive):1;
   quota=Math.min(Math.max(4,Math.ceil(width*(.23+.1*line.drive)*scale)),Math.max(1,Math.round(quota*battle.pace(side)*mult)));
  }
  const stage=manual?'指令介入':!cfg.dynamic?'经典节奏':rest?'整顿':modes[band];
  const heat=.52*load+.48*fraction;
  if(!report.side||side===phase.side||manual)Object.assign(report,{side,stage,load:heat,front:width,quota,nearby,band:widths[band]});
  const seed=Math.floor(noise(String(state.seed)+side,2166136261)*4294967296)^Math.imul(state.tick-stable,2654435761);
  function road(id){return mesh?N.roadScore(net,mesh,cells,id,side,mode)*cfg.weight/100*(.25+.35*ability):0;}
  function shape(id){
   if(!cfg.dynamic)return 0;
   let own=0,enemy=0,supply=0;
   for(const n of nb(id)){
    if(n===id)continue;
    const c=cells[n];if(!c)continue;
    if(c.owner===side){own++;supply+=c.supplyConnected===false?0:c.supplyLevel??1;}
    else if(c.owner==='red'||c.owner==='blue')enemy++;
   }
   const age=recent.get(id),h=hot.has(id);
   return Math.min(4,own)*.68-Math.max(0,enemy-own)*.15+.3*supply/Math.max(1,own)
    +(focus.has(id)?.52:0)+(h?(heat>.24?-.77:.35):0)-(age?(7-age)*.20:0)
    -(own<=1&&enemy>=4?.42:0)-Math.max(-.2,Math.min(.35,((cells[id]?.terrainModifier||1)-1)*.35));
  }
  // Reserve the ordinary front budget for compact advances. Only a connected
  // transport corridor can spend additional movement points.
  const world=w.__WORLD180__,now=state.tick+1,enemy=side==='red'?'blue':'red';
  const prior=prev?.railState?.[side];
  const regroup192=new Set();
  if(!manual)for(const f of history.slice(-5)){
   const z=f.front178?.retreat192;
   if(z?.side===side)for(const id of z.ids)for(const x of nb(id))regroup192.add(x);
  }
  const preferred=mode==='rail'?2:1;
  const pressure=new Map(),reserved=new Set(),planned=[],narrow186=new Set();
  const guard=guards209[side],waiting209=new Map(),resume209=new Map();
  const wave210=!!(cfg.dynamic&&!manual&&!defensive&&!rest&&phase.manualMode!=='stalemate');
  const actual210=new Set(),rear210=new Map();
  let depth211=0;
  const fast211=mode==='rail'&&cfg.dynamic&&!manual&&!defensive&&!line.recover&&line.drive>.32;
  const empty211=!(state[enemy]?.activeTroops>0);
  const run211=fast211?line.drive*(1-.86*battle.summary[enemy].mean)*Math.min(1,cfg.weight/100):0;
  const recentFront210=prev?.wave210?.[side]?.seeds||[];
  let aim210=[];

  const schedule209=!!mesh&&!manual&&!defensive&&!rest&&!line.recover&&phase.manualMode!=='stalemate';
  const commute209=mode==='rail'&&schedule209;
  // Approximate plains and basin floors using the bundled elevation model.
  // A flat plateau or a desert does not qualify just because its slope is low.
  function open209(id){
   const g=net.geo.get(id);if(!g||g.desert||g.relief>350||g.height>=1500)return false;
   if(g.height<=500&&g.relief<=250)return true;
   if(g.basin209!==undefined)return g.basin209;
   const d=Math.min(.8,Math.max(.32,net.km*.032)),dx=d/Math.max(.2,Math.cos(g.lat*Math.PI/180));
   let rim=0,lower=0;
   for(let j=0;j<8;j++){
    const h=world.sample(g.lat+d*Math.cos(j*Math.PI/4),g.lon+dx*Math.sin(j*Math.PI/4)).height;
    if(h>=g.height+120)rim++;else if(h<g.height-100)lower++;
   }
   return g.basin209=rim>=4&&lower<=1;
  }
  function shade209(id,hard){
   for(const k of nb(id))if(cells[k]?.owner===enemy&&(hard||!open209(id)||!open209(k)))guard.add(k);
  }
  function shield209(from){
   // Follow only the actual, still-connected segment, not its visual polyline.
   // On rough ground it is the chosen trip to a goal that must finish first.
   for(let j=0;j<36;j++){
    const c=cells[from],m=c?._move180;
    if(c?.owner!==side||m?.by!==side||m.type!==2||c._screen180||c.supplyMode==='pocket'||
       !Number.isFinite(net.transport184?.dist[net.transport184.idx.get(from)]))break;
    if(m.end209)break;
    shade209(from,j===0);
    if(!m.from||!(net.nodes.get(from)?.get(m.from)&2))break;
    from=m.from;
   }
  }
  if(schedule209){
   for(const x of prev?.rail209?.[side]?.wait||[])if(x.since<now&&now-x.since<=24)waiting209.set(x.id,x);
   for(let j=history.length-1;j>=Math.max(0,history.length-3);j--){
    const f=history[j],b=f.front178?.railState?.[side];
    if(!b||b.at!==f.tick)continue;
    for(const x of b.axes||[]){
     if(x.kind!==2||!x.left||now-x.at>3||cells[x.tip]?.owner!==side||cells[x.tip]._move180?.at!==x.at||
        cells[x.goal]?.owner!==enemy||cells[x.tail?.[0]]?.owner!==enemy||!line.canEnter(x.tip,x.tail[0])||
        !Number.isFinite(net.transport184?.dist[net.transport184.idx.get(x.tip)]))continue;
     if(cells[x.tip]._move180.end209)continue;
     resume209.set(x.tip,x);shield209(x.tip);
     for(const id of x.tail.slice(0,2))guard.add(id);
    }
   }
  }
  // Remember successful ordinary sectors only. These IDs live in each saved
  // history frame, so rewinding or switching armies cannot leak future orders.
  const past186=[];
  if(cfg.dynamic&&!manual)for(let i=history.length-1;i>=Math.max(1,history.length-12)&&past186.length<5;i--){
   const f=history[i],ids=f.front178?.ordinary186?.[side];
   const id=ids?.find(k=>f.cellOwners?.[k]===side&&history[i-1].cellOwners?.[k]!==side);
   if(id&&net?.geo.has(id))past186.push(id);
  }
  function dist186(id,k){
   const a=net?.geo.get(id),b=net?.geo.get(k);
   if(!a||!b)return Infinity;
   const dx=(((a.lon-b.lon+540)%360)-180)*Math.cos((a.lat+b.lat)*Math.PI/360);
   return Math.hypot(dx,a.lat-b.lat)*111/(net.km*1.732);
  }
  function fatigue186(id){
   let load=0;for(let j=0;j<past186.length;j++){
    const d=dist186(id,past186[j]);
    if(d<6)load+=(1-j*.15)*Math.min(1,(6-d)/2.5);
   }
   return load;
  }
  // Evaluate the corridor as it stood before this side moved. A forward
  // reversal must not expose the entire chain to a same-turn flood fill.
  const statuses=new Map(),frontIds=new Set(list.map(c=>c.id));
  const unitLoad=new Map(),ownLevel=world.level;
  function effective(team){
   const s=state[team],score=Math.max(1,Number(state.geminiAssessment?.[team+'Score'])||100);
   let total=0;
   for(const u of s.units||[]){
    if(u.status!=='active'||!u.cellId||!(u.strength>0)||cells[u.cellId]?.owner!==team)continue;
    const v=u.strength*(.45+.55*ownLevel(cells[u.cellId]));
    total+=v;unitLoad.set(u.cellId,(unitLoad.get(u.cellId)||0)+v);
   }
   const count=Math.max(1,s.units?.length||1);
   return {mean:Math.max(1,total/count),force:(state.local214?state.local214.stats[team].power:state.geminiAssessment?.presetVersion&&w.__V123_MATCHUP__?Math.max(.1,w.__V123_MATCHUP__.effective(score,s)):Math.max(1,s.activeTroops)*Math.pow(score,.65))*Math.max(.3,s.morale??1)*Math.max(.3,s.logistics??1)};
  }
  const ours=effective(side),theirs=effective(enemy),balance=Math.max(.38,Math.min(3.4,Math.sqrt(ours.force/theirs.force))),baseBalance214=balance;
  const directed190=manual?OLD.directedRegion(state.frontlineOrders,side,cells,nb,4):null;
  // Reconstruct only contested rail cells from committed frames. Cached
  // per plan, so route search, sector scoring and execution see one battle.
  const contests199=new Map();
  function contest199(id){
   if(contests199.has(id))return contests199.get(id);
   const tr=net?.transport184,i=tr?.idx.get(id);
   if(!cfg.dynamic||manual||!history.length||!tr||!net.nodes.has(id))return null;
   const onRail=tr.rail[i];
   if(!onRail&&!cells[id]._move180)return null;
   let losses=0,age=Infinity,held=null,last=history.length-1,mobile=onRail||cells[id]._move180?.type>0;
   for(let j=last;j>=Math.max(1,last-29);j--){
    const here=history[j].cellOwners?.[id],before=history[j-1].cellOwners?.[id];
    if(!here||!before||here===before)continue;
    if(!mobile){
     const r=history[j].front178?.rail?.[here];
     mobile=r?.ids?.includes(id);
    }
    if(!held){held=history[j].cellOwners;age=last-j+1;}
    if(++losses>=4)break;
   }
   if(!held||!mobile){contests199.set(id,null);return null;}
   let gains=0,ground=0;
   for(const x of nb(id)){
    if(x===id)continue;
    const v=cells[x],m=v?._move180;
    if(v?.owner!==side||m?.at===now||v.supplyMode==='pocket'||v._screen180||ownLevel(v)<.18)continue;
    if(!(m?.type>0)){
     ground++;
     // A neighbouring flip in the same exchange is not a new approach.
     if(held[x]===enemy&&history[last-2]?.cellOwners?.[x]===side&&history[last-1]?.cellOwners?.[x]===side)gains++;
    }
   }
   const wear=Math.min(3,losses-1);
   const v={age,wear,gains,ground};
   contests199.set(id,v);return v;
  }
  function assessment(id){
   if(statuses.has(id))return statuses.get(id);
   const balance=state.local214?Math.max(.12,Math.min(3.4,Math.sqrt(state.local214.rel(side,id,cells)))):baseBalance214;
   const c=cells[id],m=c?._move180;
   if(!c||c.owner!==enemy||directed190?.has(id))return null;
   const track=m?.type>0&&m.by===enemy,roadUnit=track&&m.type===1;
   let child=false,cover=0,pressure=0,supply=0,flanks=0,forces=0,guard=unitLoad.get(id)||0;
   for(const n of nb(id)){
    if(n===id)continue;
    const x=cells[n];if(!x)continue;
    const z=x._move180;
    if(x.owner===enemy){
     if(z?.by===enemy&&z.type>0&&z.from===id)child=true;
     cover+=ownLevel(x);guard+=.65*(unitLoad.get(n)||0);
    }else if(x.owner===side&&!x._screen180&&x.supplyMode!=='pocket'&&z?.at!==now){
     const v=ownLevel(x);pressure+=v;supply=Math.max(supply,v);
     if(v>=.38)flanks++;
     forces+=unitLoad.get(n)||0;
    }
   }
   const tr=net?.transport184;
   const ti=tr?.idx.get(id),stem=!!(tr?.spine188?.[ti]&10);
   const upstream=tr?.trunk190?.[ti]===(enemy==='red'?1:2)&&!c.isCapital&&id!==state[enemy].capitalCell&&id!==state[enemy].headquartersCell;
   if(upstream)child=true;
   if(stem&&nb(id).filter(n=>n!==id&&cells[n]?.owner===enemy).length<=3)child=true;
   const seam=seams207.get(id);
   if(child&&!upstream&&seam?.age>=3&&seam.ground>=2&&balance>1.1&&
      !(track&&now-m.at<=5)&&!(tr?.spine188?.[ti]&10)&&!tr?.required190?.[ti])child=false;
   const node=track||child;
   const contest=contest199(id);
   const recentRail=!!contest||recent.has(id)&&net?.nodes.has(id)&&[...net.nodes.get(id).values()].some(g=>g&2);
   if(!node&&!frontIds.has(id)&&!recentRail){statuses.set(id,null);return null;}
   const defended=ownLevel(c);
   const mass=(1+.20*Math.min(3,forces/ours.mean))/(1+.20*Math.min(3,guard/theirs.mean));
   const local=balance*mass*(.56+.44*supply)/(.6+.4*defended)*(.85+.07*Math.min(4,pressure))/(.88+.06*Math.min(4,cover));
   let blocked=false,bias=Math.max(-.48,Math.min(.48,(local-1)*.42)),retry199=false;
   const fed199=Number.isFinite(tr?.dist[ti])&&tr.lastOwner189?.[ti]===(enemy==='red'?1:2)&&
    !c._screen180&&c.supplyMode!=='pocket'&&defended>=.32;
   const intense199=balance>=1.42&&local>=1.42&&supply>=.36||battle.summary[enemy].retreat>=4&&local>=1.28;
   if(contest&&!c._screen180&&c.supplyMode!=='pocket'){
    const {age,wear,gains,ground}=contest;
    // Lost ground can be retaken when the situation changes. A new approach
    // by supplied regulars or a decisive reversal matters more than a timer.
    const broken=defended<.22||battle.summary[enemy].morale190<.46&&battle.summary[enemy].retreat>=4;
    const decisive=broken||intense199&&balance>=1.30&&local>=1.45;
    const close=flanks>=4&&ground>=3&&local>=1.05;
    const breach=decisive||close&&gains>0||gains>=2&&ground>=2&&local>=1.20;
    const rally=breach||gains>0&&ground>=2&&supply>.35&&local>=1.15;
    const floor=decisive?(local>=2.2?1:2):breach?3:rally?4:fed199?6+Math.min(4,wear*2):3;
    blocked=age<=floor;
    const horizon=Math.min(28,13+wear*6);
    if(!decisive&&age<=horizon){
     // The train cannot immediately answer a lost tip with another
     // unsupported raid. Regulars can still reduce an exposed projection.
     retry199=wear>0&&age<=12+wear*2||!rally&&(ground<2||balance<1.12||wear>0||local<1.08);
     if(!rally&&fed199){
      const needed=.97+.11*wear+(ground<2?.14:0);
      if(!close&&local<needed&&flanks<5)blocked=true;
      if(wear&&age<=10+wear*2&&ground<3)blocked=true;
     }
     if(!rally)bias-=1.45+.95*wear;
    }
   }else if(recentRail){
    const rest=track&&!child&&fed199&&balance<=1.22?4:local>=2.45?1:local>=1.65?2:3;
    blocked=recent.get(id)<=rest;
   }
   if(node&&!c._screen180&&c.supplyMode!=='pocket'){
    if(child){
     // A real side attack can sever the line. Narrow geometry on its own
     // cannot. Poor supply or overwhelming force lowers the threshold.
     const live=Number.isFinite(tr?.dist[tr.idx.get(id)]);
     const roadLink=!upstream&&(roadUnit||!!(tr?.spine188?.[ti]&8));
     const need=live?2.85:defended<.20?1.72:roadLink?2.16:2.38;
     const pinch=local>=need&&balance>=(live?1.8:1.25)&&flanks>=3&&supply>=.48;
     const prior=history.at(-1)?.front178?.pressure188?.[side]?.[id]||0;
     const fallback=!upstream&&!tr?.required190?.[ti]&&seam?.age>=4&&seam.ground>=2&&
      local>=1.6&&balance>=1.28&&supply>=.34&&(!track||now-m.at>6);
     const sustained=pinch?prior+1:fallback?seam.age:0;
     if(pinch)((report.pressure188??={})[side]??={})[id]=sustained;
     // Strong pressure affects the exposed end first, even when the
     // attacking route arrives by train rather than by ordinary movement.
     const collapse=(state[enemy].morale??1)<.42&&battle.summary[enemy].retreat>=4&&local>=3.2;
     if(upstream||live&&track&&!roadUnit&&!fallback){
      blocked||=!collapse||sustained<5;
      if(pinch)(report.strain190??={})[enemy]=Math.max(sustained,report.strain190?.[enemy]||0);
     }else blocked||=!fallback&&sustained<(live?4:roadLink&&defended>=.20?3:2);
     bias-=live?5.5:3;
    }else{
     const stressed=Math.min(.20,(prev?.strain190?.[enemy]||0)*.055);
     const supported=fed199&&defended>.4||roadUnit&&defended>=.23&&cells[m.from]?.owner===enemy&&
      cells[m.from].supplyConnected!==false&&cells[m.from].supplyMode!=='pocket'&&!cells[m.from]._screen180;
     const exposed=flanks>=4&&cover<1.45||!supported;
     const pressing=intense199||local>=1.25&&flanks>=2||stressed>=.11;
     const even=supported&&!pressing&&!exposed;
     const rate=Math.min(.98,Math.max(.12,.58*local+.16*(1-defended)+stressed))*
      (even?.40:supported&&!pressing?.68:1);
     blocked||=flanks===0||even&&balance<.96&&local<1||battle.roll(id,4881+now*43)>=rate;
     bias+=pressing||exposed?Math.min(3.3,1.25+local):local>1.08?.24:-.72;
    }
   }
   // Relax the structural veto only. The same budget, terrain, supply
   // and local resistance tests still apply to a contested rail cell.
   const worn=seam?.worn216&&local>=.78;
   if(worn){
    const chance=Math.min(.94,.23+.25*(local-.78)+.06*(seam.age-4)+.045*flanks);
    blocked=battle.roll(id,21631+now*17)>=chance;
    bias=blocked?-1:2+Math.min(3,local); retry199=false;
   }
   const info={blocked,bias,retry199,tip:track&&!child,root:child,local,node};
   statuses.set(id,info);return info;
  }
  function resist186(id){
   if(directed190?.has(id))return false;
   const c=cells[id];
   if(!frontIds.has(id)&&!recent.has(id)&&!contest199(id)&&!net?.transport184?.trunk190?.[net.transport184.idx.get(id)]&&!(net?.transport184?.spine188?.[net.transport184.idx.get(id)]&10)&&!(c?._move180?.type>0)&&!nb(id).some(x=>cells[x]?._move180?.from===id))return false;
   return !!assessment(id)?.blocked;
  }

  // The last ordinary front is a focus for a few turns. Transport-only
  // tips do not pull the entire ordinary budget into a one-cell column.
  const focus184=new Map();
  if(cfg.dynamic&&!manual)for(const [id,age] of recent){
   const c=cells[id],m=c?._move180;
   if(c?.owner!==side||m?.by!==side||m.type!==0||m.inside||age>3)continue;
   for(const n of nb(id))focus184.set(n,Math.max(focus184.get(n)||0,1.65-.32*age));
  }
  function coherence(id){
   if(!cfg.dynamic||manual)return 0;
   let line=0,tip=0,base=0;
   for(const n of nb(id)){
    const c=cells[n];if(c?.owner!==side)continue;
    const m=c._move180;
    if(m?.by===side&&m.type>0&&now-m.at<6){
     if(now-m.at<=1)tip++;else base++;
    }else if(m?.at!==now)line++;
   }
   const shoulder=base&&!line?-1.2:0;
   return (focus184.get(id)||0)+shoulder+Math.min(2,line)*.42-(tip&&!line?2.6:0)-(base===1&&!line?1.35:0);
  }
  let desertUsed=0;
  function support(id){
   let own=0,supply=0;
   for(const n of nb(id)){
    if(n===id||cells[n]?.owner!==side)continue;
    own++;
    supply=Math.max(supply,world.level(cells[n]));
   }
   return {own,supply};
  }
  // Once a transport segment has a formed rear, it can support the local
  // front. Re-evaluate from the board, never turn an unbacked tip into a depot.
  const settled200=new Map();
  function formed200(id){
   if(settled200.has(id))return settled200.get(id);
   const v=cells[id],m=v?._move180;
   const empty=!(state[enemy]?.activeTroops>0);
   let ok=false;
   if(m?.type>0&&m.by===side&&v.owner===side&&now-m.at>=(empty?3:6)&&
      !v._screen180&&v.supplyMode!=='pocket'&&world.level(v)>=.10&&
      line.dist(id)<=(empty?2:1)&&cells[m.from]?.owner===side){
    let friends=0,regular=0;
    for(const n of nb(id)){
     if(n===id)continue;
     const q=cells[n];
     if(q?.owner!==side||q._move180?.at===now||q._screen180||q.supplyMode==='pocket'||!q.supplyConnected)continue;
     friends++;
     if(!(q._move180?.type>0)&&line.dist(n)<=2)regular++;
    }
    ok=empty?friends>=3&&regular>=1:friends>=4&&regular>=2;
   }
   settled200.set(id,ok);return ok;
  }
  function pass(id){
   if(state.local214&&!state.local214.available(side,id,cells))return false;
   const c=cells[id];
   if(c?.owner!==enemy||reserved.has(id)||regroup192.has(id))return false;
   if(guard.has(id)&&!(peeling207&&seams207.get(id)?.worn216))return false;
   if(manual&&!directed190?.has(id)&&resist186(id))return false;
   const p=c._screen180;
   if(!manual){
    const seam=seams207.get(id);
    if(seam?.railBank&&!peeling207)return false;
    if(p||c._pocketTimed||c.supplyMode==='pocket'||narrow186.has(id)&&!seam?.worn216&&!gates198.has(id)&&!(seam?.ground>=2&&seam.age>=2)||resist186(id))return false;
    if(!wave210&&depth207&&depth207.depth[depth207.ptr.get(id)]>ground207&&!gates198.has(id)&&!line.home(id))return false;
    let ordinary=0,older=0,flank=0,rear=0;
    for(const n of nb(id)){
     const x=cells[n];if(x?.owner!==side)continue;
     const m=x._move180;
     if(m?.type>0){
      if(formed200(n)){ordinary++;rear++;continue;}
      if(now-m.at<=3){flank++;continue;}
      if(now-m.at<=6){older++;continue;}
     }
     if(m?.at!==now&&!(m?.type>0)&&!m?.inside){ordinary++;if(line.dist(n)<=1)rear++;}
    }
    const pinch=seam?.worn216||seam?.railBank||peeling207&&seam?.section&&seam.age>=3||gates198.has(id)&&support(id).own>=2&&nb(id).some(x=>{
     const v=cells[x];return v?.owner===side&&!v._screen180&&v.supplyMode!=='pocket'&&world.level(v)>=.12&&
      (!(v._move180?.type>0)||now-v._move180.at>=2&&line.dist(x)<line.depthMax);
    });
    const backed=wave210&&rear210.has(id);
    if((older||flank)&&!ordinary&&!pinch&&!backed)return false;
    if(flank&&(!rear||line.drive>.38)&&!seam&&!backs194.has(id)&&!follow198.has(id)&&!pinch&&!backed)return false;
    // Ordinary sectors can fill the shoulders, but the next attack cannot
    // jump off the side of a transport prong, even after it ages.
    if(!ordinary&&!pinch&&!backed&&!line.home(id)&&!nb(id).some(x=>cells[x]?.owner===side&&cells[x]._move180?.at===now&&cells[x]._move180?.type===0))return false;
    if(!rear&&!seam?.worn216&&!line.home(id)&&ordinary===1&&line.single&&support(id).own<2)return false;
    if(!ordinary&&!backed&&!seam?.worn216&&c.isImportantCity&&mode!=='off'&&!assessment(id)?.tip)return false;
   }
   if(p&&(p.since>=now||(pressure.get(p.key)||0)>=Math.max(1,p.goal-p.inside)))return false;
   const {own,supply}=support(id);
   if(!own||!supply)return false;
   const desert=net?.geo.get(id)?.desert;
   const assist=manual||p||own>=3||gates198.has(id)||follow198.has(id)||seams207.get(id)?.shore;
   if(desert&&!(peeling207&&seams207.get(id)?.shore&&seams207.get(id).age>=6&&desertUsed<2)&&desertUsed>=(assist?Math.max(1,Math.min(4,Math.ceil(quota*.2))):1))return false;
   const cost=c.terrainModifier||1;
   if(!manual&&!assessment(id)?.tip){
    const drag=battle.drag(id,side);
    const block=(seams207.has(id)?.72:1)*drag*(.48+.15*Math.max(0,1-supply))*(own>=3?.62:1);
    if(battle.roll(id,517+now*11)<block)return false;
   }
   if(cost<=1.2&&supply>=.45)return true;
   const access198=follow198.has(id)&&own>=2?.36*Math.min(1,line.drive)*supply:0;
   const bank211=seams207.get(id);
   if(bank211?.shore&&bank211.age>=5&&supply>=.045&&(empty211||bank211.age>=8))return true;
   const rate=Math.min(1,(.6+.4*supply)/(1+.65*(cost-1))*(1+access198))*(desert&&!assist?.3:1);
   return (now*rate+noise(id,1871))%1<rate;
  }
  function note(id){
   if(gates198.has(id))gates198.get(id).taken++;
   if(net?.geo.get(id)?.desert)desertUsed++;
   const p=cells[id]._screen180;
   if(p)pressure.set(p.key,1+(pressure.get(p.key)||0));
   if(!manual&&!p){
    const entries=((report.ordinary186??={})[side]??=[]);
    if(entries.length<16)entries.push(id);
   }
   const info=assessment(id);
   world.mark(cells[id],side,now);
   // A committed short gate or supported rear connection is a deliberate
   // step, even when rough terrain allowed only one cell of the sector.
   const formed=state[enemy]?.activeTroops===0&&!manual&&
    (net?.geo.get(id)?.desert||nb(id).some(formed200));
   if(gates198.has(id)||follow198.has(id)||seams207.has(id)||formed){
    let anchors=0,ground=0;
    for(const n of nb(id)){
     const b=cells[n];
     if(b?.owner!==side||b._move180?.at===now||b.supplyMode==='pocket'||b._screen180||world.level(b)<.08)continue;
     anchors++;
     if(!(b._move180?.type>0)&&line.dist(n)<=3||formed&&formed200(n))ground++;
    }
    if(gates198.has(id)?anchors>=2||ground:(ground||seams207.get(id)?.ground)&&anchors>=2)cells[id]._move180.link198=gates198.has(id)?1:2;
   }
   if(info?.node){
    cells[id]._move180.push187=info.tip?'tip':'cut';
    (report.counter187??=[]).push([side,id,info.tip?'tip':'cut']);
   }
  }
  const backs194=new Map();
  const coordinate194=cfg.dynamic&&!manual&&!defensive&&mode==='rail'&&mesh&&!line.recover&&phase.manualMode!=='stalemate';
  if(coordinate194){
   const tr=net.transport184;
   for(const id of frontIds){
    let rail=0,regular=0;
    for(const n of nb(id)){
     const c=cells[n];if(c?.owner!==side||c._screen180||c.supplyConnected===false||c.supplyMode==='pocket')continue;
     const m=c._move180;
     if(!m?.type&&line.dist(n)<=1)regular++;
     if(m?.type!==2||m.by!==side||now-m.at<3||line.dist(n)>2||!Number.isFinite(tr?.dist[tr.idx.get(n)]))continue;
     rail=Math.max(rail,Math.min(1,world.level(c)*1.35));
    }
    if(rail&&regular)backs194.set(id,rail*(regular>=2?2.7:1.95));
   }
  }
  const gates198=new Map(),follow198=new Map(),seams207=new Map();
  let depth207=null,lead207=0,ground207=Infinity,peeling207=false;
  function peel207(limit,allowed,take){
   if(!seams207.size||limit<1||manual||defensive||rest||phase.manualMode==='stalemate')return 0;
   const best=[...seams207].filter(([id,q])=>q.age>=(quiet?5:3)&&(!cells[id].isImportantCity||q.worn216||q.shore&&q.age>=5)&&
    (q.friends<=2||q.section)&&(!quiet||q.worn216||q.ground>=2&&balance>1.12));
   if(!best.length)return 0;
   const urgency=x=>x.weight+(x.friends<=2?Math.min(18,2*x.age+1):0);
   best.sort((a,b)=>urgency(b[1])-urgency(a[1])||a[0].localeCompare(b[0]));
   const congested=best.filter(([,x])=>x.friends<=2&&x.age>=4).length>=4;
   const cap=Math.min(quiet?1:congested?7:5,Math.max(1,Math.ceil(limit*(congested?.21:.14))));
   const side211=wave210&&!quiet&&limit>=9&&best.find(([,x])=>x.shore&&x.age>=6);
   if(side211){best.splice(best.indexOf(side211),1);best.unshift(side211);}
   const jobs=wave210?(side211||congested&&limit>=18?2:1):congested&&limit>=15?3:limit>=12?2:1;
   let used=0,groups=0;
   peeling207=true;
   try{
    for(const [id,q] of best){
     if(used>=cap||groups>=jobs)break;
     if(wave210&&!q.worn216&&!q.shore&&((q.friends>2||q.width>1)&&q.age<7||q.age<4&&q.friends>1))continue;
     if(!allowed(id)||!pass(id))continue;
     groups++;
     // Use the same terrain / combat checks as the main front. Move only
     // from committed cells and never jump over a failed attack.
     let at=id;
     for(let n=0;n<3&&used<cap;n++){
      if(n&&(!at||!allowed(at)||!pass(at)))break;
      note(at);cells[at]._move180.link198=3;((report.thin209??={})[side]??=[]).push(at);take(at);used++;
      const last=at;
      at=best.find(([k,x])=>k!==last&&nb(last).includes(k)&&cells[k]?.owner===enemy&&(x.friends<=2||x.shore&&q.shore)&&allowed(k)&&pass(k))?.[0];
     }
    }
   }finally{peeling207=false;}
   return used;
  }
  function margins207(){
   if(!cfg.dynamic||manual||rest||phase.manualMode==='stalemate')return;
   const bank=k=>{
    const v=cells[k];
    return v?.owner===side&&!v._screen180&&v.supplyMode!=='pocket'&&v._move180?.at!==now&&world.level(v)>=.045;
   };
   const valid=k=>{
    const v=cells[k];
    return v?.owner===enemy&&!v._screen180&&!v._pocketTimed&&v.supplyMode!=='pocket'&&!v.isLandingCell&&!v.isCapital&&
     k!==state[enemy]?.capitalCell&&k!==state[enemy]?.headquartersCell&&!(recent.get(k)<=2);
   };
   const previous=history.at(-1)?.front178?.thin209?.[side]||[];
   for(const id of frontIds){
    if(!valid(id))continue;
    const banks=[];let friends=0,ground=0,feed=0,supply=0,changed=false,trail=0;
    for(const k of nb(id)){
     if(k===id)continue;
     const v=cells[k];
     if(v?.owner===enemy){friends++;continue;}
     if(!bank(k))continue;
     banks.push(k);feed+=world.level(v);supply=Math.max(supply,world.level(v));
     if((v.initialOriginalOwner||v.originalOwner)===enemy)changed=true;
     if(!(v._move180?.type>0)||formed200(k)){ground++;if(now-v._move180?.at<=3)trail++;}
    }
    if(!banks.length||friends>5)continue;
    const shore=wave210&&changed&&ground&&balance>1.10&&friends<=5&&world.shore211(id,cells,nb,enemy,valid);
    // Only probe farther on an actual rail. Duration is reconstructed
    // from committed owners so no stale timer survives a relief or recapture.
    const tr216=net?.transport184, ix216=tr216?.idx.get(id);
    const rail216=!!(tr216?.rail?.[ix216]||tr216?.trunk190?.[ix216]||tr216?.spine188?.[ix216]&10);
    let opposite216=bank;
    if(rail216&&friends>2){
     // A curved path that doubles back to the same bank is not a neck.
     // Bound this walk to the four-cell probe and to rail candidates.
     const same=new Set(banks),q=banks.slice();
     for(let depth=0,i=0;depth<4&&i<q.length;depth++){
      for(let end=q.length;i<end;i++)for(const k of nb(q[i])){
       if(!same.has(k)&&bank(k)){same.add(k);q.push(k);}
      }
     }
     opposite216=k=>bank(k)&&(!same.has(k)||banks.includes(k));
    }
    const cross=world.cross209(id,cells,nb,enemy,opposite216,valid,rail216?4:3);
    if(!shore&&!cross&&(friends>2||banks.length<2))continue;
    const width=cross?.path.length||1;
    const supportIds=banks.slice();
    if(cross&&!cross.wall&&!supportIds.includes(cross.last))supportIds.push(cross.last);
    if(supportIds.length<2&&!shore)continue;
    let age=0;
    for(let j=history.length-1;j>=0&&age<16;j--){
     const o=history[j]?.cellOwners;
     if(o?.[id]!==enemy||supportIds.reduce((v,n)=>v+(o[n]===side),0)<Math.min(2,supportIds.length)||
         cross&&!cross.wall&&(o[cross.last]!==side||rail216&&o[cross.first]!==side))break;
     age++;
    }
    // A long, stationary strip loses its extra rail protection under
    // sustained pressure from *both* banks. No passive ownership changes.
    let worn216=false;
    if(rail216&&age>=4&&ground&&supply>=.18&&(cross&&!cross.wall||friends<=2&&banks.length>=3)){
     const link=Number.isFinite(tr216?.dist?.[ix216])&&world.level(cells[id])>.35;
     const core=!!(tr216?.trunk190?.[ix216]||tr216?.spine188?.[ix216]&10);
     const tip=friends<=2||banks.length>=3;
     const need=(link?7:4)+(core?2:0)+(tip?0:2)+(cells[id].isImportantCity?2:0);
     const power=state.local214?Math.sqrt(state.local214.rel(side,id,cells)):balance;
     const active=k=>[k,...nb(k)].some(j=>{
      const m=cells[j]?._move180;
      return m?.by===enemy&&m.type>0&&now-m.at<=4&&cells[j].owner===enemy;
     });
     const threshold=link?Math.max(.97,1.08-.025*Math.max(0,age-need)):.93;
     worn216=age>=need&&power>=threshold&&!(cross?.path||[id]).some(active);
    }
    if(!changed&&!worn216&&(age<4||balance<1.12))continue;
    const pressed=shore&&age>=(empty211?1:3)&&supply>=.045;
    const backing=supply+Math.min(.17,(feed-supply)*.45);
    if(!pressed&&supply<.07&&(age<6||balance<1.35||banks.length<2))continue;
    if(!pressed&&backing<.16&&(age<4||balance<1.13||backing<.085))continue;
    const railBank=!ground&&age>=4&&balance>1.08&&supportIds.filter(h=>now-(cells[h]._move180?.at??0)>=3).length>=2;
    if(!ground&&!railBank)continue;
    const continuing=previous.some(k=>nb(id).includes(k));
    const weight=(friends<=1?6:friends===2?4:1)+(cross?4-width:0)+.83*age+1.2*Math.max(0,age-7)+Math.min(2,trail)+
     (continuing?4:0)+(cross?.wall?.65:0);
    if(worn216)statuses.delete(id);
    seams207.set(id,{age,ground,worn216,weight:weight+(pressed?8-shore:0)+(worn216?(friends<=2?12:5):0),friends,railBank,shore:pressed,section:!!cross||!!pressed,width:pressed?shore:width});
   }
  }
  function focus198(allowed){
   if(!cfg.dynamic||manual||defensive||rest||!quota||!width||phase.manualMode==='stalemate')return;
   const g=w.__GRID178__.scan(cells,nb);
   const ready=id=>frontIds.has(id)&&allowed(id)&&!regroup192.has(id)&&nb(id).some(n=>{
    const v=cells[n];
    return v?.owner===side&&!v._screen180&&v.supplyMode!=='pocket'&&v._move180?.at!==now&&world.level(v)>=.09;
   });
   const cuts=w.__GRID178__.mouths198(g,cells,state[enemy],enemy==='red'?1:2,frontIds,ready,now);
   let best=null;
   const prior=prev?.close198?.[side]?.ids;
   for(const q of cuts){
    const starts=q.gate.filter(ready);
    if(!starts.length)continue;
    const quality=Math.max(...starts.map(id=>support(id).supply+.18*support(id).own-.6*battle.drag(id,side)));
    const score=2*Math.log2(q.size+1)-2.45*q.width+quality+(prior?.some(x=>q.gate.includes(x))?3:0);
    if(!best||score>best.score)best={...q,score};
   }
   if(best){
    const rec={ids:best.gate,size:best.size,taken:0};
    (report.close198??={})[side]=rec;
    for(const id of best.gate)gates198.set(id,rec);
   }
   if(!coordinate194||line.drive<=.18)return;
   // Feed the base of an actual supplied projection. A tip remains a tip
   // until the ground front physically catches up. Never reset its depth.
   const tr=net.transport184;
   if(!tr)return;
   const stems=new Set(),jobs=new Map();
   for(const id of g.front[side]){
    if(cells[id]._move180?.type!==2||!Number.isFinite(tr.dist[tr.idx.get(id)])||line.dist(id)<Math.min(4,line.depthMax))continue;
    if(!nb(id).some(x=>frontIds.has(x)&&((net.nodes.get(id)?.get(x)||0)&2)))continue;
    const stalled=line.dist(id)>=line.depthMax-1||!line.left;
    // Walk the current supply tree, including junctions previously taken
    // by road or regular troops. A historical move type is not connectivity.
    for(let k=0,j=tr.idx.get(id);k<42&&j>=0&&!stems.has(j);k++,j=tr.parent190[j]){
     const a=g.ids[j],v=cells[a];
     if(v?.owner!==side||v._screen180||v.supplyMode==='pocket'||!Number.isFinite(tr.dist[j]))break;
     stems.add(j);
     const depth=line.dist(a);
     if(!depth&&k>=3)break;
     if(depth>4||now-(v._move180?.at||0)<2)continue;
     for(const b of nb(a)){
      if(b===a||!cells[b])continue;
      if(cells[b].owner===enemy)jobs.set(b,Math.max(jobs.get(b)||0,stalled?12:7));
      for(const x of nb(b))if(frontIds.has(x))jobs.set(x,Math.max(jobs.get(x)||0,stalled?9:4));
     }
    }
   }
   const rear=tr.rear188;
   if(rear)for(const id of g.front[side]){
    const m=cells[id]._move180;
    if(m?.type!==1||m.by!==side||line.dist(id)<Math.min(3,line.depthMax)||now-m.at<2)continue;
    const from=tr.idx.get(id);
    if(rear[from]<0||tr.spine188[from]&8)continue;
    const stalled=line.dist(id)>=line.depthMax-1||!line.left||world.level(cells[id])<.30;
    for(let j=from,k=0;k<36&&j>=0&&j!==rear[j]&&!stems.has(j);k++,j=rear[j]){
     const a=g.ids[j],v=cells[a],depth=line.dist(a);
     if(v?.owner!==side||v._screen180||v.supplyMode==='pocket'||!depth)break;
     stems.add(j);
     if(depth>3||now-(v._move180?.at||0)<2)continue;
     for(const b of nb(a))if(frontIds.has(b))jobs.set(b,Math.max(jobs.get(b)||0,stalled?8:3));
    }
   }
   for(const [to,bonus] of jobs){
    if(!ready(to))continue;
    let solid=0;
    for(const u of nb(to)){
     const b=cells[u];
     if(b?.owner===side&&!(b._move180?.type>0)&&b._move180?.at!==now&&!b._screen180&&b.supplyMode!=='pocket'&&b.supplyConnected!==false&&line.dist(u)<=3)solid++;
    }
    if(solid&&!guard.has(to))follow198.set(to,bonus+.55*Math.min(3,solid));
   }
  }
  function relief210(){
   if(!wave210||!mesh)return;
   const tr=net.transport184;
   for(const id of frontIds){
    if(guard.has(id)||cells[id]?.owner!==enemy)continue;
    let rank=0,land=0,stalled211=false;
    for(const k of nb(id)){
     const c=cells[k],m=c?._move180;
     if(c?.owner!==side||c._screen180||c.supplyMode==='pocket'||world.level(c)<.10||m?.at===now)continue;
     if(!(m?.type>0)){if(line.dist(k)<=2)land++;continue;}
     const rail=m.type===2;
     if(!m.from||cells[m.from]?.owner!==side||rail&&!Number.isFinite(tr?.dist[tr.idx.get(k)]))continue;
     if(rail&&now-m.at<=3&&!m.end209&&(!open209(k)||!open209(id))&&
        !nb(k).some(j=>cells[j]?.owner===side&&cells[j]._move180?.from===k&&cells[j]._move180?.end209))continue;
     if(line.dist(k)>Math.min(6,line.base+2)&&now-m.at<3)continue;
     if(rail&&run211>.5&&line.dist(k)>=3&&now-m.at>=2&&
        (open209(id)&&open209(k)||m.end209)&&
        nb(k).some(h=>h!==k&&cells[h]?.owner===side&&cells[h]._move180?.from===k&&cells[h]._move180?.at!==now)){
      stalled211=true;
     }
     rank=Math.max(rank,(rail?3.8:2.5)+1.8*world.level(c)-.34*line.dist(k));
    }
    if(rank&&land)rear210.set(id,rank+Math.min(2,land)+(stalled211?5:0));
   }
  }
  function allocate(allowed,cap,ordinary){
   margins207();
   for(const c of list)if(c._move180?.type>0||recent.has(c.id)||net?.transport184?.spine188?.[net.transport184.idx.get(c.id)]&8)assessment(c.id);
   focus198(allowed);
   const lead=coordinate194&&line.left>0&&cap>=2;
   const hold=lead?Math.min(Math.max(1,Math.floor(cap*.42)),Math.max(1,Math.round(1+line.drive*7)),line.left):0;
   prepare(allowed,Math.max(hold,cap-ordinary));
   for(const r of planned)if(r.kind===2)for(const k of r.ids)actual210.add(k);
   relief210();
   const routes207=cfg.dynamic&&!manual&&!defensive&&mode!=='off'&&!line.recover&&depth207?planned.filter(r=>
    r.entry.supply>=.29&&r.path.length>=2&&(r.kind===1||r.entry.online)):[]; 
   for(const r of routes207)for(const id of r.ids)lead207=Math.max(lead207,depth207.depth[depth207.ptr.get(id)]);
   if(lead207>=2&&line.drive>.13&&cfg.weight>=100){
    // At least two rows on a fine board. Do not penalize sectors for a failed sortie.
    ground207=Math.min(5,Math.max(scale>1.7?2:1,Math.round(lead207*.66)));
   }
   if(!routes207.length)return ordinary;
   let railSteps=0;
   for(const r of routes207)railSteps+=r.ids.length;
   const room=Math.max(0,cap-reserved.size);
   // A short head start, paid out of the broad front. Keep regular pressure
   // elsewhere and restore it immediately on stalled or unsupplied turns.
   const leading=lead207>=2&&routes207.some(r=>r.ids.length>=2&&r.entry.supply>=.37&&r.path.length>=3);
   const emphasis=Math.min(1,cfg.weight/100)*line.drive*(1-.62*battle.summary.contact);
   const fraction=leading?Math.min(.14,emphasis*(railSteps>=4?.19:.12)):0;
   const paid=Math.min(line.extra198,Math.max(0,railSteps-line.left+line.extra198));
   const take=Math.min(room,Math.max(0,ordinary-paid),Math.max(3,Math.round(ordinary*(1-fraction))));
   (report.rhythm194??={})[side]={lead:railSteps,regular:take,held:ordinary-take,depth207:lead207,rows207:Number.isFinite(ground207)?ground207:null};
   return take;
  }
  function fronts210(ranked,count){
   const ready=new Set(ranked.map(x=>x.c.id));
   const pioneers=report.thin209?.[side]||[];
   const occupied=new Set(),choice=[];
   // Count adjacent sites operable on this tick before assigning any group.
   for(const x of ranked){
    const id=x.c.id;
    let pads=0,back=0;
    for(const k of nb(id)){
     if(k===id)continue;
     if(ready.has(k))pads++;
     if(cells[k]?.owner===side&&cells[k]?._move180?.at!==now&&world.level(cells[k])>=.12)back++;
    }
    const linked=pioneers.some(k=>nb(k).includes(id));
    const centre=recentFront210.some(k=>cells[k]?.owner===side&&dist186(k,id)<4.5);
    const pinch=seams207.get(id);
    x.cluster= x.score+Math.min(3,pads)*2.6+(pads?0:-7)+Math.min(3,back)*.58+
     (linked?7:0)+(centre?2:0)+(rear210.get(id)||0);
    x.priority=linked||gates198.has(id)||pinch?.age>=6||cells[id]?.isImportantCity;
    if(!pads&&!x.priority)x.cluster-=4;
   }
   ranked.sort((a,b)=>b.cluster-a.cluster||a.c.id.localeCompare(b.c.id));
   const gap=width<22?2.4:width<64?4:5.5;
   for(const x of ranked){
    if(choice.length>=Math.min(14,count*2+3))break;
    const id=x.c.id;
    if(occupied.has(id)||choice.some(y=>dist186(id,y.id)<gap))continue;
    choice.push(x.c);for(const k of nb(id))occupied.add(k);
   }
   aim210=choice;
   return choice.slice(0,count);
  }
  function grow210(limit,allowed,take,slow){
   if(limit<=0||!aim210.length)return 0;
   const hard=quiet||slow;
   const maxGroups=hard?Math.min(2,Math.max(1,Math.floor(limit/5))):
    Math.min(4,limit>=11?Math.max(2,1+Math.floor(limit/19)):1,1+Math.floor(width/17));
   const open=state[enemy]?.activeTroops<=0;
   const pace=state.delayAdvance?.65:1;
   // A train that made measurable progress leaves a follow-up line.
   // Keep the ground budget; spend it across the front, not through the tip.
   const lead211=depth211>=2&&run211>.14;
   const normalRows=hard?(state.delayAdvance?1:2):Math.max(2,Math.min(5,Math.round((1.65+line.drive*1.7+scale*.31)*pace)));
   const rows=lead211?Math.min(normalRows,Math.max(1,Math.min(3,depth211-1,Math.ceil(depth211*.52)))):normalRows;
   const radius=hard?Math.min(7,Math.ceil(scale+3)):Math.max(3,Math.min(10,Math.round((3+scale*1.23+line.drive*1.35+(lead211?2:0))*pace)));
   const ceiling=Math.min(limit,Math.round(maxGroups*(hard?Math.min(12,7+scale*1.65):7+scale*3.5+line.drive*7)*(open?1.15:1)));
   const seeds=[],seenSeeds=new Set(),seed210=seed;
   let moved=0;
   for(const seed of aim210){
    const retry=limit<32&&moved+3<ceiling&&moved<ceiling*.78&&seeds.length===maxGroups;
    if(moved>=ceiling||seeds.length>=maxGroups&&!retry)break;
    const start=seed.id;
    if(seenSeeds.has(start)||!allowed(start)||!pass(start))continue;
    // No unconnected islands. Every edge of this wave has a committed
    // predecessor; the only seed is an already served front contact.
    const goal=Math.min(ceiling-moved,Math.ceil((ceiling-moved)/Math.max(1,maxGroups-seeds.length)));
    if(goal<3&&moved&&!gates198.has(start)&&!seams207.has(start))break;
    const frontier=new Map([[start,{d:0,row:1}]]),local=new Set();
    let steps=0;
    while(steps<goal&&frontier.size){
     let winner=null,score=-Infinity;
     for(const [id,x] of frontier){
      if(cells[id]?.owner!==enemy){frontier.delete(id);continue;}
      if(x.value!==undefined){if(x.value>score){score=x.value;winner=id;}continue;}
      x.value=-Infinity;
      let stable=0,touch=0,links=0;
      for(const h of nb(id)){
       if(h===id)continue;
       if(local.has(h))touch++;
       if(cells[h]?.owner===side&&cells[h]._move180?.at!==now)stable++;
       if(frontIds.has(h)&&cells[h]?.owner===enemy&&!guard.has(h))links++;
      }
      if(steps&&(!touch||!stable&&touch<2))continue;
      if(!pass(id))continue;
      const ground=net.geo.get(id),seam=seams207.get(id);
      const cover=stable+touch;
      let gap211=0;
      if(touch){
       let exits=0;
       for(const k of nb(id)){
        if(k===id||cells[k]?.owner!==enemy)continue;
        exits++;
        if(!guard.has(k)&&!nb(k).some(h=>h!==k&&h!==id&&cells[h]?.owner===enemy))gap211-=10;
       }
       if(!exits)gap211+=20;
       else if(exits===1&&cover>=3)gap211+=10;
       else if(exits===2&&cover>=4)gap211+=5;
      }
      const value=gap211+Math.min(4,cover)*1.7+Math.min(touch,3)*1.92+
       Math.min(2,links)*.45-.68*x.d-.48*x.row-1.3*battle.drag(id,side)
       -.6*((ground?.cost||1)-1)+(gates198.has(id)?7:0)+Math.min(4,(seam?.weight||0)*.36)+
       Math.min(3,(rear210.get(id)||0)*.6)+.48*coherence(id)+.22*noise(id,seed210);
      x.value=value;
      if(value>score){score=value;winner=id;}
     }
     if(!winner)break;
     const at=frontier.get(winner);frontier.delete(winner);
     if(!allowed(winner)||!pass(winner))continue;
     note(winner);take(winner);local.add(winner);steps++;moved++;
     if(steps===1)seeds.push(winner);
     // Only neighbours change support. Recheck the winner against the
     // live pocket tracker and terrain budget just before occupation.
     for(const k of nb(winner)){const v=frontier.get(k);if(v)v.value=undefined;}
     if(at.d>=radius||cells[winner].isLandingCell)continue;
     for(const k of nb(winner)){
      if(k===winner||cells[k]?.owner!==enemy||guard.has(k)||reserved.has(k))continue;
      const d=at.d+1;
      const row=depth207?depth207.depth[depth207.ptr.get(k)]:(frontIds.has(k)?1:at.row+1);
      if(row<1||row>rows)continue;
      const old=frontier.get(k);
      if(!old||d<old.d)frontier.set(k,{d,row});
     }
    }
    for(const k of local)for(const h of nb(k))seenSeeds.add(h);
   }
   (report.wave210??={})[side]={seeds,moved};
   return moved;
  }
  function select(front,count,opt){
   if(!front.length||!count)return [];
   if(manual)return OLD.focusedSectors(front,count,opt);
   const viable=front.filter(c=>pass(c.id));
   if(!cfg.dynamic&&!mesh)return OLD.focusedSectors(viable,count,opt);
   const repeat=past186.length>=2&&dist186(past186[0],past186[1])<5;
   const alternative=repeat&&viable.some(c=>dist186(c.id,past186[0])>=6&&support(c.id).own>=2&&support(c.id).supply>=.35&&!net?.geo.get(c.id)?.desert);
   const ranked=viable.map(c=>{
    const id=c.id,{own,supply}=support(id);
    let score=shape(id)+coherence(id)+line.priority(id)+.86*supply-.72*(c.terrainModifier-1)+(assessment(id)?.bias||0);
    if(state.local214)score+=clamp(Math.log(Math.max(.01,state.local214.rel(side,id,cells))),-2.7,2.7);score-=1.65*battle.drag(id,side);if(cfg.dynamic)score+=.9*(1-world.level(c))-(c.isImportantCity&&own<3?.65:0);
    score+=noise(id,seed)*.52+noise(id,seed^Math.imul(now,2246822519))*.24;
    if(cfg.dynamic){
     const seam=seams207.get(id);
     if(seam)score+=wave210?Math.min(7,seam.weight*.54):seam.weight;
     score-=Math.max(0,fatigue186(id)-1.2)*(seam?.age>=3?.5:1.55);
     if(alternative&&!seam&&dist186(id,past186[0])<5.5&&!gates198.has(id)&&!follow198.has(id))score-=6.5;
     if(planned.length&&planned.some(r=>dist186(id,r.entry.from)<4)&&!backs194.has(id))score-=.35+2.35*line.drive;
    }
    if(coordinate194)score+=(backs194.get(id)||0)*Math.min(1,cfg.weight/100);
    if(gates198.has(id))score+=10+Math.min(5,Math.log2(gates198.get(id).size))+.5*line.drive;
    if(follow198.has(id))score+=(wave210?Math.min(4,follow198.get(id)):follow198.get(id))*Math.min(1,.42+line.drive)*(now%4===0?.38:1);
    if(own>=2)score+=.55;
    if(opt.recentlyLost?.has(id))score-=.75;
    if(opt.prefer&&opt.capital&&state.tick%(count===1?3:2)===0&&opt.distance(id,opt.capital)<=200)score+=.38;
    return {c,score};
   }).sort((a,b)=>b.score-a.score||a.c.id.localeCompare(b.c.id));
   if(wave210)return fronts210(ranked,count);
   const chosen=[],used=new Set();
   // Prefer a compact cluster of viable front cells, but preserve other sectors
   // when no adjacent candidates exist. Never change ownership to smooth a line.
   const pool=new Map(ranked.map(x=>[x.c.id,x]));
   const adjacent=new Set();
   while(chosen.length<count&&pool.size){
    let best=null;
    for(const x of pool.values()){
     const assigned=chosen.length&&follow198.has(x.c.id)&&chosen.some(u=>follow198.has(u.id));
     const value=x.score-(assigned?follow198.get(x.c.id):0)+(adjacent.has(x.c.id)?(line.single?3.4:2.4):0);
     if(!best||value>best.value)best={x,value};
    }
    const c=best.x.c;chosen.push(c);used.add(c.id);pool.delete(c.id);
    for(const n of nb(c.id))if(!used.has(n))adjacent.add(n);
   }
   return chosen;
  }
  function order(ids){
   if(ids.length<2)return;
   const scores=new Map();
   const score=id=>{
    if(!scores.has(id))scores.set(id,(seams207.get(id)?.weight||0)+(gates198.has(id)?10:0)+(follow198.has(id)||0)*.55+(backs194.get(id)||0)*.54+support(id).own+shape(id)*.28+.72*coherence(id)-.6*(cells[id].terrainModifier-1)+(assessment(id)?.bias||0));
    return scores.get(id);
   };
   ids.sort((a,b)=>score(b)-score(a)||a.localeCompare(b));
  }

  // A turn spends only the first part of a path. Its goal, line of approach
  // and unused suffix live in the history frame, so replay/rollback restores them.
  function prepare(allowed,cap){
   const pause=why=>{(report.pause??={})[side]=why;};
   if(!mesh||manual||defensive||rest||phase.manualMode==='stalemate'||cap<1||!quota||!width){
    return pause(!mesh?(mode==='off'?'常规进攻':'无跨格路网'):manual?'手动指令':defensive?'防守反击':phase.manualMode==='stalemate'?'拉锯':'本回合无余量');
   }
   const tr=net.transport184,p=tr?.profiles[side],pitch=net.km*1.732;
   const last=(prior?.axes||(prior?.tip?[prior]:[])).filter(x=>now-x.at<=7&&cells[x.tip]?.owner===side);
   const kept=new Set(last.map(x=>x.tip)),usedOrigins=new Set(last.map(x=>x.origin));
   for(let i=history.length-2;i>=Math.max(0,history.length-6);i--){
    const batch=history[i].front178?.railState?.[side];
    if(batch?.at!==history[i].tick)continue;
    for(const x of batch.axes||[]){
     if(!x.kind||kept.has(x.tip)||usedOrigins.has(x.tip)||cells[x.tip]?.owner!==side||cells[x.tip]._move180?.at!==x.at)continue;
     if(!nb(x.tip).some(n=>frontIds.has(n)))continue;
     kept.add(x.tip);usedOrigins.add(x.origin);last.push(x);
    }
   }
   const streak=prior?.at===now-1?prior.streak||1:0;
   
   const service=p?.network190||0;
   const compact=service/(1+(p?.area||0)/175000);
   const roadAbility=Math.max(.35,Math.min(1,Math.sqrt((Number(state.local214?.stats[side].score??state.geminiAssessment?.[side+'Score'])||100)/2000)));
   const strength=(.74+.52*(preferred===2?.64*roadAbility+.36*ability:roadAbility))*(state.delayAdvance?.58:1)*(cfg.weight===50?.65:cfg.weight===150?1.24:1);
   const maxSteps=Math.min(17,Math.max(3,Math.round(strength*(3+Math.min(10,104/pitch))+run211*(empty211?2.5:1.15))));
   const separation=Math.max(2.05,Math.min(3.2,60/pitch));
   const maxLook=Math.min(48,Math.max(22,maxSteps*4));
   const geo=net.geo;
   const vec=(u,v)=>{
    const a=geo.get(u),b=geo.get(v);if(!a||!b)return [0,0];
    return [(((b.lon-a.lon+540)%360)-180)*Math.cos((a.lat+b.lat)*Math.PI/360)*111/pitch,(b.lat-a.lat)*111/pitch];
   };
   const gap=(a,b)=>Math.hypot(...vec(a,b));
   const alignment=(a,b)=>Math.max(-1,Math.min(1,(a[0]*b[0]+a[1]*b[1])/(Math.hypot(...a)*Math.hypot(...b)||1)));
   const capital=state[enemy]?.capitalCell,isCapital=id=>id===capital||cells[id]?.isCapital;
   const permit=new Map(),front=frontIds,check187=id=>!regroup192.has(id)&&cells[id]?.owner===enemy&&!cells[id]._screen180&&!cells[id].isLandingCell&&
    (cells[id].supplyMode!=='pocket'||lanes211?.has(id))&&(!state.disableCapitalPenetration||!isCapital(id))&&!resist186(id)&&(!statuses.get(id)?.retry199||frontIds.has(id))&&
    (allowed(id)||lanes211?.has(id)&&cells[id]._move180?.at!==now);
   const eligible=id=>{
    let v=permit.get(id);
    if(v===undefined){v=!!check187(id);permit.set(id,v);}
    return v;
   };
   const axesHistory=[];
   for(let j=history.length-1;j>=Math.max(0,history.length-10)&&axesHistory.length<5;j--){
    const f=history[j],b=f.front178?.railState?.[side];
    if(b?.at===f.tick&&b.axes?.length)axesHistory.push(b.axes[0]);
   }
   const concentrated=axesHistory.length>=3&&axesHistory.slice(1,3).every(z=>gap(z.tip,axesHistory[0].tip)<7);
   const previousTip=axesHistory[0]?.tip;
   const cities185=id=>isCapital(id)||cells[id]?.isImportantCity;
   const entries=[],routes=[],tips=new Map();
   for(const x of last){
    if(!tips.has(x.tip))tips.set(x.tip,x);
    // If the ordinary front entered the planned path, resume at the last
    // contiguous owned cell, without jumping a missing link.
    let a=x.tip;
    for(const id of x.tail||[]){
     if(cells[id]?.owner!==side||!((net.nodes.get(a)?.get(id)||0)&x.kind))break;
     if(!tips.has(id))tips.set(id,x);a=id;
    }
   }
   for(const [id,x] of resume209)tips.set(id,x);
   const paths199=new Map(),ourCode199=side==='red'?1:2;
   const transfer210=new Map();
   if(commute209)for(const r of tr?.links210?.[ourCode199]||[]){
    if(!r.road?.length||r.next<1||!r.road.every(eligible))continue;
    const home=net.ids[r.path[r.next-1]];
    transfer210.set(home+'|'+r.road[0],r);
   }
   function served199(from){
    const start=tr?.idx.get(from);if(!Number.isFinite(tr?.dist[start]))return false;
    if(paths199.has(start))return paths199.get(start);
    const valid=i=>{
     const v=cells[net.ids[i]];
     return tr.lastOwner189?.[i]===ourCode199&&v?.owner===side&&!v._screen180&&v.supplyMode!=='pocket'&&v.supplyConnected!==false;
    };
    const seen=[];
    let ok=true;
    for(let i=start;i>=0;i=tr.parent190[i]){
     if(paths199.has(i)){ok=paths199.get(i);break;}
     seen.push(i);
     if(!valid(i)||tr.parent190[i]<0&&!(tr.access190.get(i)||[]).every(valid)){ok=false;break;}
    }
    for(const i of seen)paths199.set(i,ok);
    return ok;
   }
   let disconnected200=null;
   function usable200(from){
    if(disconnected200===null){
     const g=w.__GRID178__.scan(cells,nb);
     disconnected200=new Set();
     if(g.parts.length>2){
      const roots={red:[state.red.headquartersCell,state.red.capitalCell],blue:[state.blue.headquartersCell,state.blue.capitalCell]};
      for(const p of w.__GRID178__.classify(g,cells,roots).cuts)if(p.side===side)for(const id of p.ids)disconnected200.add(id);
     }
    }
    return !disconnected200.has(from);
   }
   const surge211=run211>.54&&!line.single&&!state.delayAdvance?
    Math.min(7,Math.round((empty211?116:84)*run211/pitch)):0;
   function room211(id,rail,dist){
    if(!surge211||!rail)return dist;
    // A bend may rejoin a second bank. Only established ground or an
    // established supplied branch counts as a shorter link.
    for(const k of nb(id)){
     const v=cells[k];
     if(v?.owner!==side||v._screen180||v.supplyMode==='pocket'||v._move180?.at===now||
        !v.supplyConnected||world.level(v)<.21||v._move180?.type>0&&line.dist(k)>2)continue;
     dist=Math.min(dist,line.dist(k)+1);
    }
    return dist;
   }
   let crossings=0,shortage=0,outOfRange=0,reforming199=0;
   for(const {id} of list){
    if(!eligible(id))continue;
    for(const [from,g] of net.nodes.get(id)||[]){
     const c=cells[from];
     if(c?.owner!==side||c._move180?.at===now||history.at(-1)?.cellOwners?.[from]!==side||c._screen180||c.supplyMode==='pocket')continue;
     if(!line.canEnter(from,id)&&!(surge211&&line.left&&(g&2)&&world.level(c)>=.5&&
         room211(id,true,line.dist(from)+1)<=line.depthMax+surge211)){pause(line.label);continue;}
     crossings++;
     const supply=world.level(c);
     if(supply<.24||!usable200(from)){shortage++;continue;}
     const dist=tr?.dist[tr.idx.get(from)]??Infinity;
     for(const kind of [preferred,3-preferred]){
      if(!(kind&g))continue;
      const online=kind===2&&Number.isFinite(dist)&&served199(from);
      if(!line.home(id)&&line.extra198===line.left&&line.extra198&&(!online||supply<.35)&&
         !(kind===1&&supply>=.24&&transfer210.has(from+'|'+id)))continue;
      const resume=tips.get(from),near=last.length?Math.min(...last.map(t=>gap(t.tip,from))):Infinity;
      if(kind===2&&!online){shortage++;continue;}
      if(line.local211&&!line.home(id)&&(!online||supply<.48||
         supply<.66&&line.dist(from)>Math.max(4,line.depthMax*.67)))continue;
      if(assessment(id)?.retry199){reforming199++;continue;}
      const affinity=resume?(kind===2&&resume.kind===2?19:10):last.length?Math.max(-5,7-near*1.25):0;
      const rotation=concentrated&&previousTip&&gap(from,previousTip)<6&&!resume?.left?12:0;
      const wait=waiting209.get(id);
      const continuing=resume209.get(from)?.tail?.[0]===id;
      const bonus209=kind===2&&online&&commute209?(continuing?35:
        wait?.from===from?Math.min(46,(now-wait.since)*5)+(seams207.get(id)?.age>=5?9:0):0):0;
      const priority=(state.local214?clamp(Math.log(Math.max(.01,state.local214.rel(side,id,cells,from))),-3,3):0)+affinity+bonus209-6*battle.drag(id,side)+(assessment(id)?.bias||0)+(kind===preferred?(kind===2?11:7):0)+(online?3:0)+supply*2+road(id)-rotation;
      const transfer=kind===1&&transfer210.get(from+'|'+id);
      entries.push({id,from,kind,online,dist,priority:priority+(transfer?64:0),supply,resume,near,transfer});
     }
    }
   }
   if(!entries.length)return pause(reforming199?'争夺路段等待主力':crossings?'接入点断线或补给不足':!line.left||line.recover?line.label:'前沿无可用跨格线路');
   entries.sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id));
   // Local Dijkstra over transport edges, with travel time separate from km.
   // A junction on a dense rail grid is less valuable than a named destination.
   const timeCache=new Map(),evalTime=id=>1+1.12*Math.max(0,(cells[id].terrainModifier||1)-1)+(cells[id].isImportantCity?.75:0)+(geo.get(id)?.desert?1.8:0);
   function timeAt(id,rail=false){
    let t=timeCache.get(id);if(t===undefined){t=evalTime(id);timeCache.set(id,t);}
    // V206: abstract game balance; terrain is discounted on rail, city cost is not.
    const city=cells[id].isImportantCity?.75:0;
    return 1+city+(rail?.20:.48)*Math.max(0,t-1-city);
   }
   function mileage(from,id){
    if(!tr)return pitch;
    const i=tr.idx.get(from),j=tr.idx.get(id);
    for(let k=i*6;k<i*6+6;k++)if(tr.index[k]===j)return tr.km[k]||pitch;
    return pitch;
   }
   // A line running alongside friendly cells has not necessarily closed
   // anything. Test the candidate on a temporary cut, without changing owners.
   const search=w.__GRID178__.scan(cells,nb);
   const {edges,degree,owners,ptr}=search,enemyCode=enemy==='red'?1:2;
   // Geometric depth from the whole front, not path length along its edge.
   const depth=search.depth188??=new Int16Array(search.n),queue=search.queue;
   depth.fill(-1);let end188=0;
   for(const id of search.front[enemy]){
    const i=ptr.get(id);depth[i]=1;queue[end188++]=i;
   }
   for(let b=0;b<end188;b++){
    const i=queue[b];if(depth[i]>=maxLook)break;
    for(let k=6*i;k<6*i+degree[i];k++){
     const j=edges[k];if(j<0||owners[j]!==enemyCode||depth[j]>=0)continue;
     depth[j]=depth[i]+1;queue[end188++]=j;
    }
   }

   depth207={depth,ptr};
   const work198={left:Math.min(64000,Math.max(4500,width*130))};
   function encloses(node){
    if(work198.left<=0)return false;
    const path=[];
    for(let t=node;t;t=t.prev)path.push(ptr.get(t.id));
    return w.__GRID178__.cut198(search,cells,state[enemy],path,enemyCode,work198)>=2;
   }
   const pool=[],selected=new Set();
   const slots=Math.max(5,Math.min(14,5+Math.ceil(width/16)));
   for(const kind of [preferred,3-preferred]){
    const group=[],skipped=[],cap194=kind===preferred?slots:pool.length?4:slots;
    for(const x of entries){
     if(x.kind!==kind)continue;
     if(group.length>=cap194)break;
     if(!x.resume?.left&&group.some(a=>gap(a.from,x.from)<separation)){skipped.push(x);continue;}
     if(!selected.has(x.id+kind)){group.push(x);selected.add(x.id+kind);}
    }
    for(const x of skipped){
     if(group.length>=cap194)break;
     if(!selected.has(x.id+kind)){group.push(x);selected.add(x.id+kind);}
    }
    pool.push(...group);
   }
   if(!pool.length){pause(crossings?'接入点断线或补给不足':line.left?'前沿无可用跨格线路':'主力跟进');return;}
   for(const entry of pool){
    const {from,kind,online,resume}=entry;
    if(entry.transfer){
     const path=entry.transfer.road;
     routes.push({score:entry.priority+42+Math.min(16,entry.transfer.size*.15),entry,kind,label:'公路接驳铁路',goal:path.at(-1),join:false,city:false,path});
     continue;
    }
    const old=resume?.goal&&cells[resume.goal]?.owner===enemy?resume.goal:null;
    const heading=resume?.origin?vec(resume.base||resume.origin,from):null;
    // Reuse the same remaining segments while every edge and the
    // mileage are still valid. Ordinary gains may have shortened the tail.
    if(old&&resume.kind===kind&&resume.tail?.length&&!(run211>.46&&kind===2&&resume.tail.length<4&&!isCapital(old)&&resume.label!=="合拢缺口")){
     const seq=[resume.tip,...resume.tail],at=seq.indexOf(from),tail=seq.slice(at+1);
     let back=from,km=0;
     if(at>=0&&tail[0]===entry.id&&tail.at(-1)===old&&tail.every(id=>{
      if(!eligible(id)||statuses.get(id)?.retry199||!(net.nodes.get(back)?.get(id)&kind))return false;
      km+=mileage(back,id);back=id;return !online||entry.dist+km<=p.limit;
     })){
      const city=cities185(old);
      const join=resume.label==='合拢缺口';
      let path=null;
      if(join)for(const id of tail)path={id,prev:path};
      if((!join||encloses(path))&&(city||join||tail.length>1||!front.has(tail[0]))){
       routes.push({score:entry.priority+(kind===2&&online?99:58),entry,kind,label:resume.label,goal:old,join,city,path:tail});
       continue;
      }
     }
    }
    const heap=[],best=new Map();
    const add=(id,parent)=>{
     if(parent&&statuses.get(id)?.retry199)return;
     const back=parent?.id||from,d=(parent?.d||0)+1;
     const km=(parent?.km||0)+mileage(back,id);
     if(online&&entry.dist+km>p.limit){outOfRange++;return;}
     if((parent?.t||0)+1>=(best.get(id)??Infinity))return;
     const bend=parent?1-alignment(vec(parent.prev?.id||from,back),vec(back,id)):0;
     const resistance=online?battle.drag(id,side):0;
     const t=(parent?.t||0)+timeAt(id,kind===2&&online)+.32*bend+resistance*.54;
     if(t>maxLook*1.45||t>=(best.get(id)??Infinity))return;
     best.set(id,t);
     let j=heap.length;
     while(j>0){const k=(j-1)>>1;if(heap[k].t<=t)break;heap[j]=heap[k];j=k;}
     heap[j]={id,prev:parent,t,d,km,peak:Math.max(parent?.peak||0,front.has(id)?0:d)};
    };
    add(entry.id,null);
    let top=null;
    for(let visit=0;heap.length&&visit<(kind===2&&online?210:95);visit++){
     const n=heap[0],end=heap.pop();
     if(heap.length){
      let i=0;
      while(i*2+1<heap.length){
       let k=2*i+1;if(k+1<heap.length&&heap[k+1].t<heap[k].t)k++;
       if(heap[k].t>=end.t)break;
       heap[i]=heap[k];i=k;
      }
      heap[i]=end;
     }
     const {id,d,t,peak}=n,c=cells[id];
     if(t>best.get(id))continue;
     const links=net.nodes.get(id),displacement=vec(from,id),direct=Math.hypot(...displacement);
     const forward=heading?alignment(heading,displacement):0;
     let degree=0,continuations=0;
     for(const [to,g] of links||[])if(g&kind){degree++;if(!best.has(to)&&eligible(to))continuations++;}
     const join=(gates198.has(id)||nb(id).some(x=>x!==id&&x!==from&&
      (!cells[x]||cells[x].owner===side&&!nb(from).includes(x))&&(peak>=2||d<=2)))&&encloses(n);
     const city=cities185(id),capitalRaid=isCapital(id);
     const junction=degree>=3&&(!front.has(id)||d===1&&continuations);
     const finish=old===id&&resume.kind===kind;
     const label=city?(capitalRaid?'首都 · '+(c.cityName||state[enemy]?.capitalName||'首都区'):(c.cityName||'重点城市')):join?'合拢缺口':junction?(kind===2?'铁路枢纽':'公路枢纽'):continuations?'沿线前进':'线路终点';
     const value=capitalRaid?(kind===2?40:26):city?(kind===2?21:16):join?18:junction?6:continuations?1.6:0;
     const worth=finish||join||city||!front.has(id)&&direct>=d*.5||d===1&&(junction||!continuations||resume||forward>=0);
     if(worth){
      const deep=depth[ptr.get(id)],rail=kind===2&&online;
      const reach=rail?Math.min(19,deep)*1.62+Math.min(21,direct)*.69+Math.min(d,14)*.43+(deep>=5?6:0):
       Math.min(12,deep)*1.45+Math.min(12,direct)*.57+Math.min(d,10)*.24;
      const score=entry.priority+value+(join?24:0)+(finish?48:0)+forward*(rail?7:3.6)+Math.min(6,direct)*.74-.35*t-.8*(d-direct)+reach-(front.has(id)&&!join&&!city?3:0);
      if(!top||score>top.score)top={n,score,entry,kind,label,join,city,goal:id};
     }
     if(statuses.get(id)?.tip||capitalRaid||d>=maxLook||geo.get(id)?.desert&&(!online||entry.supply<.54||d>7)||d>3&&front.has(id)&&kind!==2||d>6&&direct<d*.4)continue;
     for(const [to,g] of links||[])if((g&kind)&&eligible(to)&&t+1<(best.get(to)??Infinity))add(to,n);
    }
    if(top){
     const path=[];for(let n=top.n;n;n=n.prev)path.push(n.id);
     path.reverse();
     if(kind===2&&online&&run211>.46&&path.length<5&&!top.join&&!isCapital(top.goal)){
      let at=top.goal,km=top.n.km;
      const start=path.length;
      while(path.length<Math.min(maxSteps,8)&&!statuses.get(at)?.tip){
       const prev=path[path.length-2]||from;
       let pick=null,value=-Infinity;
       for(const [to,g] of net.nodes.get(at)||[]){
        if(!(g&2)||path.includes(to)||!eligible(to)||statuses.get(to)?.retry199||km+entry.dist+mileage(at,to)>p.limit)continue;
        const dir=alignment(vec(prev,at),vec(at,to));
        const d=depth[ptr.get(to)];
        if(dir<-.58||d<depth[ptr.get(at)]-1||d<=1&&dir<.1)continue;
        const score=d+1.4*dir+(cities185(to)?3:0)-battle.drag(to,side);
        if(score>value){value=score;pick=to;}
       }
       if(!pick)break;
       path.push(pick);km+=mileage(at,pick);at=pick;
       if(cities185(at)||gates198.has(at))break;
      }
      if(path.length>start){
       top.goal=at;top.city=cities185(at);
       top.label=top.city?(cells[at].cityName||'重点城市'):'沿线前进';
      }
     }
     routes.push({...top,path});
    }
   }
   if(!routes.length)return pause(!p?.online&&p?.has&&cells[state[side]?.headquartersCell]?.owner!==side&&cells[state[side]?.capitalCell]?.owner!==side?'补给中心失守':!crossings?'前沿无可用跨格线路':outOfRange?'超过铁路里程上限':shortage?'接入点断线或补给不足':'无可达目标');
   // Prefer a complete rail itinerary over a nearby road distraction.
   // Keep an already committed target, unless it cannot be reached.
   const usefulRail=routes.some(r=>r.kind===2&&r.entry.online&&(r.city||r.join||r.path.length>=2&&r.path.some(h=>depth[ptr.get(h)]>=2)));
   for(const r of routes){
    if(preferred===2&&usefulRail&&r.kind!==2&&!r.entry.resume?.left)r.score-=28;
    if(r.kind===2&&r.entry.online&&r.path.length>=3)r.score+=2.5+line.drive*8;
    const progress=Math.max(0,...r.path.slice(0,Math.min(maxSteps,6)).map(h=>depth[ptr.get(h)]));
    if(progress<=1&&!r.city&&!r.join)r.score-=r.path.length===1?23:14;
    else if(progress>=2)r.score+=Math.min(12,(progress-1)*3.6);
    if(r.kind===preferred&&progress>=3)r.score+=7;
    if(concentrated&&previousTip&&!r.entry.resume?.left&&gap(r.entry.from,previousTip)<6&&!isCapital(r.goal))r.score-=10;
   }
   const readyRails=routes.filter(r=>r.kind===2&&r.entry.online);
   const wait209=[];
   if(commute209){
    // Being outside the search/axis budget is not a failed attack.
    // Keep each usable crossing in the rotation until it is attempted.
    const seen=new Set();
    function queue(e,path){
     if(seen.has(e.id))return;
     seen.add(e.id);
     const pending=waiting209.get(e.id);
     const prior=pending?.from===e.from?pending:null;
     const tries=prior?.tries||0;
     if(tries>=3)return; // allow conventional relief after three rebuffs
     wait209.push({id:e.id,from:e.from,since:prior?.since??now,tries});
     // Reserve the crossing itself. An inactive line cannot block
     // both banks or a whole conventional sector.
     if(!seams207.has(e.id)||now-(prior?.since??now)<3)guard.add(e.id);
    }
    for(const r of readyRails){
     if(r.join||r.city||r.entry.resume?.tail?.[0]===r.entry.id||
        r.path.length>=2&&r.path.slice(1,6).some(h=>depth[ptr.get(h)]>=2))queue(r.entry,r.path);
    }
    for(const e of entries){
     if(e.kind!==2||!e.online||selected.has(e.id+2)||seen.has(e.id))continue;
     const d=e.dist+mileage(e.from,e.id);if(d>p.limit)continue;
     for(const [k,v] of net.nodes.get(e.id)||[]){
      if((v&2)&&eligible(k)&&!front.has(k)&&d+mileage(e.id,k)<=p.limit){queue(e,[e.id,k]);break;}
     }
    }
    // A road must not consume an active parallel railway or its shoulders.
    for(const r of readyRails)if(r.path.length>=2||r.join||r.city)r.score+=16;
   }
   const maxAxes=cfg.weight===50||line.single?1:
    commute209&&width>=100&&line.drive>.55&&quota>=13&&readyRails.length>=3?Math.min(4,Math.floor(quota/6)+1):preferred===2&&readyRails.length>1&&quota>=(compact>.35?2:3)?
    (width>=80&&quota>=16&&battle.summary[side].mean>=.62?4:width>=42&&quota>=9&&battle.summary[side].mean>=.45?3:2):width>=18&&quota>=5?2:1;
   const independent=[];
   if(commute209&&usefulRail){
    for(const r of routes){
     if(r.kind!==2){r.score-=35;continue;}
     if(r.path.length===1&&!r.city&&!r.join&&r.entry.resume?.tail?.[0]!==r.entry.id){r.score-=68;continue;}
     const space=line.depthMax+(r.entry.supply>=.5?surge211:0)-room211(r.entry.id,true,line.dist(r.entry.from)+1)+1;
     const legs=Math.max(0,Math.min(r.path.length,maxSteps,space));
     r.score+=Math.min(20,legs*3.4)-(space<=1&&r.path.length>=3?30:0);
     if(run211>0){
      const take=Math.min(legs,line.left,cap,Math.max(3,Math.round(maxSteps*r.entry.supply*1.13)));
      let forward=0;
      for(let j=0;j<take;j++)forward=Math.max(forward,depth[ptr.get(r.path[j])]);
      r.score+=run211*(Math.min(8,forward)*10-(forward<3&&r.path.length>2?22:0));
     }
    }
   }
   for(const r of readyRails.sort((a,b)=>b.score-a.score)){
    if(!independent.some(a=>gap(r.entry.from,a.entry.from)<separation))independent.push(r);
    if(independent.length>=maxAxes)break;
   }
   const axisLog=((report.lines189??={})[side]={available:independent.length,blocked:0});
   const thrust=preferred===2&&routes.some(r=>r.kind===2&&r.entry.online&&r.path.length>=5);
   const driveBudget=Math.max(3,Math.round((maxSteps+2)*(.65+.35*Math.max(run211,battle.summary[side].mean))*(1-.40*battle.summary.contact)));
   const lanes210=commute209&&independent.length>1&&line.drive>.35?Math.min(4,Math.floor(line.drive*(independent.length+1))):0;
   const total=Math.min(cap,line.budget+lanes210,thrust?driveBudget+lanes210:Infinity,Math.max(thrust?Math.min(5,maxSteps):3,Math.min(maxSteps+3,Math.round(quota*1.25+2))),Math.max(thrust?4:2,Math.ceil((state[enemy]?.controlledCells||1)*.026)));
   const occupied=new Set(),repelled=new Set();let committed191=0;
   const idsNear186=(x,path)=>path.some(id=>nb(id).some(y=>x.ids.includes(y)));
   let exposed=0;
   for(const id of recent.keys()){
    const c=cells[id];
    if(c?.owner===side&&c._move180?.type>0&&nb(id).filter(n=>n!==id&&cells[n]?.owner===side).length<=2)exposed++;
   }
   for(const r of routes.sort((a,b)=>b.score-a.score)){
    const {entry,kind,path}=r;
    if(kind===1&&(guard.has(entry.id)||lanes211?.size&&path.some(k=>lanes211.has(k))))continue;
    if(commute209&&planned.length&&kind===2&&path.length===1&&!r.city&&!r.join&&!entry.resume?.left)continue;
    if(commute209&&planned.length&&kind===2&&path.length>1&&total-reserved.size<2&&!entry.resume?.left)continue;
    if(commute209&&kind===1&&planned.length&&planned[0].kind===2&&planned[0].ids.length<planned[0].path.length&&!r.join)continue;
    if(repelled.has(entry.id)||planned.some(x=>x.kind===2&&kind!==2&&idsNear186(x,path)))continue;
    if(planned.length>=maxAxes||total<=reserved.size)break;
    if(planned.length){
     const main=planned[0];
     const tandem=main.kind===2&&kind===2&&entry.online&&entry.supply>=.26&&
      planned.every(x=>gap(x.entry.from,entry.from)>=separation&&!x.ids.includes(entry.from));
     if(!tandem){
      if(kind===2&&main.kind===2)continue;
      if(main.path.length>main.ids.length&&!entry.resume&&!r.join)continue;
      if(!entry.resume&&(!r.join&&!r.city||gap(main.goal,r.goal)>8||gap(main.entry.from,entry.from)>11))continue;
      if(planned.some(x=>x.goal===r.goal||x.ids.includes(entry.from)))continue;
     }
    }
    const traction=entry.online?1:kind===1?(preferred===1?.90:.84)*Math.min(1,(.74+.52*roadAbility)/(.74+.52*(preferred===2?.64*roadAbility+.36*ability:roadAbility))):.48;
    let time=Math.max(1.85,maxSteps*(.53+.47*entry.supply)*traction*(kind===2?.85:1));
    const interval=kind===2&&service>.44&&entry.supply>=.54?4:3;
    const pace=streak>=interval-1&&streak%interval===interval-1&&entry.resume?.kind===kind;
    if(pace)time=Math.max(1.9,time*(kind===2&&entry.online&&entry.resume?.left ? .72+.13*service : .63));
    if(exposed>=Math.max(8,quota*1.6)&&!(kind===2&&entry.online&&entry.resume&&entry.supply>=.5&&!planned.length)){
     if(planned.length&&!r.join&&!entry.online)continue;
     time=Math.max(2,time*.54);
    }
    const ids=[],defense=battle.drag(entry.id,side);
    const leadReserve207=!planned.length&&path.length>=3&&entry.supply>=.35?Math.min(path.length,commute209&&kind===2?Math.max(3,Math.ceil(total*.63)):3,total):1;
    const share=kind===2?Math.min(Math.max(0,independent.length-planned.length-1),Math.max(0,total-reserved.size-leadReserve207),Math.floor((total-reserved.size)/2)):0;
    const available210=Math.max(0,Math.min(total-reserved.size,line.left-committed191));
    const allot210=kind===2&&commute209&&!planned.length&&independent.length>1&&available210>=6?
       Math.max(3,Math.ceil(available210*(.66+.16*run211))):maxSteps;
    const limit=Math.min(total-reserved.size-share,maxSteps,allot210);
    const offense=battle.summary[side].mean;
    const run=entry.resume?.kind===kind?entry.resume.run188||0:0;
    if(kind===2){
     // Look back along the actual narrow route to the last broad support.
     // A planned goal change can't reset exposure; a wide follow-up can.
     let a=entry.from,thin=0;
     for(let k=0;k<35;k++){
      const m=cells[a]?._move180;
      if(m?.by!==side||m.type!==2||cells[m.from]?.owner!==side)break;
      if(nb(a).filter(n=>n!==a&&cells[n]?.owner===side&&cells[n]._move180?.type!==2).length>=2)break;
      thin++;a=m.from;
     }
     const trainHealth=entry.supply*service;
     const homeFactor=Math.max(0,1-entry.dist/p.limit);
     time*=1+.08*compact*entry.supply+.035*trainHealth*homeFactor;
     const stretch=Math.max(0,thin*pitch-75-25*trainHealth)/235,guard=battle.summary[enemy].mean;
     const fatigue=Math.min(.71,stretch*(.24+.33*guard+.14*(1-offense))+.011*Math.max(0,run-8));
     if(thin>=5&&battle.roll(entry.from,677+now*31)<(1-run211*.88)*Math.min(.67,stretch*(.10+.22*guard+.24*(1-offense)))){
      axisLog.regroup=(axisLog.regroup||0)+1;repelled.add(entry.id);narrow186.add(entry.id);continue;
     }
     time*=(.78+.22*offense)*(1-fatigue*(1-.42*run211));
     time*=1-.15*Math.min(1,battle.summary[side].fatigue190||0)-.10*Math.max(0,planned.length-1);
     if(entry.resume&&entry.supply>=.55&&run<=7)time+=.12*service;
    }
    // The sparse-front bonus acts on running time, never on range,
    // penetration depth or the number of axes permitted.
    const linked207=kind===2?entry.online:entry.supply>=.32;
    const run198=cfg.dynamic&&linked207&&path.length>=2&&line.drive>.16?
     Math.min(1,(line.drive-.16)/.62)*Math.min(1,entry.supply/.52)*Math.max(0,1-.89*battle.summary[enemy].mean)*Math.min(1,cfg.weight/100):0;
    const continuing207=entry.resume?.tip===entry.from&&entry.resume.kind===kind&&now-entry.resume.at<=2&&entry.resume.tail?.[0]===path[0];
    if(run198)time*=1+(kind===2?.18:.13)*run198;
    if(continuing207&&linked207)time+=Math.min(1.25,entry.resume.carry198||0)*(now-entry.resume.at===1?1:.5);
    const traction210=commute209&&kind===2&&entry.online&&line.drive>.12&&path.length>1?
     line.drive*Math.min(1,entry.supply/.60)*(1-.77*battle.summary[enemy].mean):0;
    time*=1+traction210*(continuing207?.42:.31);
    if(entry.transfer)time*=1+.26*line.drive;
    let unbacked=line.dist(entry.from),taken191=0;
    for(const id of path){
     const account211=lanes211?.get(id);
     if(account211&&(kind!==2||account211.left<=ids.length))break;
     if(ids.length>=limit||occupied.has(id)||reserved.has(id)||kind===1&&guard.has(id))break;
     if(!line.home(id)){
      const served211=kind===2&&entry.online&&entry.supply>=.50;
      unbacked=room211(id,served211,unbacked+1);
      if(line.recover||unbacked>line.depthMax+(served211?surge211:0)||committed191+(++taken191)>line.left)break;
     }else if(unbacked<65535)unbacked=Math.max(0,unbacked-1);
     const local=battle.drag(id,side),resistance=kind===2?.5*local+.28*defense+.22*battle.summary[enemy].mean:local;
     const hold=kind===2?Math.min(.81,resistance*(.41+.20*(1-offense)+.055*ids.length+.12*(1-entry.supply))):.29*resistance;
     const steady194=kind===2&&preferred===2&&entry.online&&!line.recover&&ids.length<2?
      Math.min(.23,(entry.resume?.left?.30:.19)*entry.supply*line.drive*(1-resistance*.73)):0;
     if(battle.roll(id,1411+now*29)<hold*(1-steady194)*(1-run198*(ids.length<3?.32:.10))*(1-traction210*(ids.length<3?.4:.19))){if(!ids.length&&kind===2){axisLog.blocked++;repelled.add(entry.id);narrow186.add(entry.id);}break;}
     const terrainTime=timeAt(id,kind===2&&entry.online),secured=kind===2&&entry.online&&entry.supply>.58;
     const adjusted=1+(terrainTime-1)*(secured?.95-.12*service:1)*(1-.55*run198);
     const cost=adjusted*(1+resistance*(kind===2?1.34-.32*run198:.78));
     if(time<cost){
      if(ids.length&&linked207)r.carry198=Math.min(1.25,time);
      if(!ids.length&&battle.roll(id,1871+now*17)<time/cost)ids.push(id);
      break;
     }
     time-=cost;ids.push(id);
    }
    if(!ids.length||occupied.has(entry.from))continue;
    committed191+=ids.filter(id=>!line.home(id)).length;planned.push({...r,ids});
    for(const id of ids){
     const account211=lanes211?.get(id);if(account211)account211.left--;
     reserved.add(id);for(const n of nb(id))occupied.add(n);
    }
    if(kind===2){
     for(const id of ids)shade209(id,true);
     if(ids.length<path.length){
      shield209(entry.from);
      for(const id of path.slice(ids.length,ids.length+2))guard.add(id);
     }
    }
    if(kind===2||kind===1&&path.length>=2){
     // Shield only the moving end, never reserve an entire untraveled itinerary.
     for(const id of ids.slice(-2))for(const n of nb(id))if(!seams207.has(n)&&!follow198.has(n))narrow186.add(n);
     // Keep the next target available instead of letting a nearby ordinary
     // sector consume the rest of the route in this same turn.
     for(const id of path.slice(ids.length,ids.length+2))narrow186.add(id);
    }
   }
   if(schedule209){
    for(const x of wait209)if(repelled.has(x.id))x.tries++;

    (report.rail209??={})[side]={wait:wait209.filter(x=>!reserved.has(x.id)),protected:guard.size};
   }
   if(!planned.length)pause(axisLog.blocked?'铁路前锋遇阻':axisLog.regroup?'铁路前锋等待主力':'地形减速或线路拥堵');
  }
  function advance(cap,allowed,capture,ordinary=0){
   const moved=[],axes=[];let rails=0;
   for(const {entry,kind,ids,path,label,goal,carry198} of planned){
    let from=entry.from,steps=0;
    const limit214=state.local214?Math.ceil(ids.length*clamp(Math.sqrt(state.local214.rel(side,entry.id,cells,from)),.12,1)):ids.length;
    for(const id of ids){
     if(steps>=limit214||state.local214&&!state.local214.available(side,id,cells,from)||moved.length>=cap||!allowed(id)||cells[id]?.owner!==enemy||cells[from]?.owner!==side||cells[id]._screen180||cells[id].isLandingCell)break;
     if(!((net.nodes.get(from)?.get(id)||0)&kind))break;
     world.mark(cells[id],side,now,kind,from);
     capture(id);moved.push(id);from=id;steps++;
     if(statuses.get(id)?.tip)break;
    }
    if(!steps)continue;
    if(kind===2){
     rails+=steps;
     if(depth207)for(let j=0;j<steps;j++)depth211=Math.max(depth211,depth207.depth[depth207.ptr.get(ids[j])]);
    }
    const tail=path.slice(steps);
    if(kind===2&&(!tail.length||!line.home(from)&&line.dist(entry.from)+steps>=line.depthMax))cells[from]._move180.end209=true;
    const offset188=entry.resume?.kind===kind&&entry.resume.tip===entry.from?(entry.resume.run188||entry.resume.steps||0):0;
    axes.push({at:now,tip:from,origin:entry.from,carry198:steps===ids.length?carry198:undefined,run188:offset188+steps,base:entry.resume?.goal===goal?(entry.resume.base||entry.resume.origin):entry.from,kind,steps,continued:!!entry.resume,goal,label,tail,left:tail.length,
     raid:kind===2&&(cells[goal]?.isImportantCity||cells[goal]?.isCapital||state[enemy]?.capitalCell===goal)});
   }
   if(!moved.length)return 0;
   if(rails&&report.pause?.[side])delete report.pause[side];
   const streak=prior?.at===now-1?(prior.streak||1)+1:1;
   report.railState[side]={tip:axes[0].tip,at:now,axes,streak};
   (report.rail??={})[side]={steps:moved.length,rails,axes:axes.length,ids:moved,ordinary};
   if(report.side===side)report.stage=rails?'铁路穿插':'公路穿插';
   return moved.length;
  }
  return {select,order,road,quota,rest,pass,note,advance,prepare,allocate,scale,peel207,wave210,grow210,ready:()=>planned.length>0};

 }
 // Give ground only at the end of an exposed arm, never at its neck.
 // Neither a score swing nor a shape pass can remove an isolated army.
 function withdraw192(changed,red,blue,tracker){
  if(!cfg.dynamic||phase.manualMode==='stalemate'||state.isEditMode)return;
  const teams={red,blue},turn=state.tick+1,previous=state.history?.at(-1)?.front178;

  const weak=lines.record.red.ratio<1?'red':'blue',strong=weak==='red'?'blue':'red';
  const ratio=lines.record[weak].ratio,old=previous?.line191?.[weak]?.ratio??1;
  if(phase.manualMode===weak||ratio>.79||old>.86&&ratio>.55||state.frontlineAutoPaused?.[weak]||state.frontlineAutoPaused?.[strong])return;
  if(OLD.activeAll(state.frontlineOrders,weak,cells).length||OLD.activeAll(state.frontlineOrders,strong,cells).length)return;
  const grid=w.__GRID178__.scan(cells,nb),tr=net.transport184,pitch=net.km*1.732;
  const line=lines[weak],s=teams[weak],foe=teams[strong],world=w.__WORLD180__;
  const incoming=lines.record[strong].extent,forced=battle.summary[weak].retreat>=3;
  const cap=Math.min(5,Math.max(1,Math.ceil((.82-ratio)*3.1*Math.min(3,15/pitch))));
  const valid=x=>x&&x.supplyConnected!==false&&x.supplyMode!=='pocket'&&!x._screen180&&!x._pocketTimed;
  const isHome=id=>line.home(id);
  const choices=[];
  for(const id of grid.front[weak]){
   const c=cells[id],d=line.dist(id);
   if(d===65535||!d||isHome(id)||!valid(c)||c.isCapital||c.isLandingCell||c._landingGroup||
      s.headquartersCell===id||s.capitalCell===id||changed.has(id)||c._move180?.at>=turn-1)continue;
   const i=tr?.idx.get(id);
   if(tr?.trunk190?.[i]===(weak==='red'?1:2)||tr?.spine188?.[i]&10)continue;
   let child=false,press=0,open=0;
   const friendly=[];
   for(const x of nb(id)){
    if(x===id)continue;
    const v=cells[x];if(!v)continue;
    if(v.owner===weak){
     friendly.push(x);
     if(v._move180?.from===id&&v._move180?.by===weak&&v._move180?.type>0)child=true;
    }else if(v.owner===strong&&valid(v)&&!changed.has(x)&&world.level(v)>.27){
     press+=world.level(v);open++;
    }
   }
   if(child||open<2||press<.90||!friendly.length||friendly.length>3)continue;
   const support=friendly.filter(x=>valid(cells[x])&&line.dist(x)<d);
   if(!support.length)continue;
   const height=d*pitch;
   if(d===1&&(!incoming||ratio>.58||friendly.length>=2))continue;
   const risk=(.83-ratio)*2.2+.22*Math.min(3,height/36)+.15*(open-2)+
    .20*(1-world.level(c))+(forced?.18:0)+(incoming>=2?.25:0)-(c.isImportantCity?.42:0);
   if(risk<.76||battle.roll(id,8201+turn*13)>Math.min(.98,.35+.32*risk))continue;
   choices.push({id,risk,d,support});
  }
  const ids=[];
  for(const {id,support} of choices.sort((a,b)=>b.risk-a.risk||b.d-a.d||a.id.localeCompare(b.id))){
   if(ids.length>=cap)break;
   const rear=support.find(x=>cells[x].owner===weak&&!changed.has(x));
   if(!rear||ids.some(x=>nb(x).includes(id)))continue;
   // Adjacent survivors must be connected without this tile.
   const remaining={has:x=>x!==id&&cells[x]?.owner===weak};
   if(!world.safeRim186(id,remaining,nb))continue;
   for(const u of s.units||[])if(u.cellId===id&&u.status!=='destroyed'){
    const pos=net.geo.get(rear);u.cellId=rear;if(pos){u.latitude=pos.lat;u.longitude=pos.lon;}
   }
   const c=cells[id];world.mark(c,strong,turn);c._move180.pull192=weak;
   c.owner=strong;changed.add(id);s.controlledCells--;foe.controlledCells++;tracker?.note(id,weak);ids.push(id);
  }
  if(ids.length)report.retreat192={side:weak,ids};
 }
 return {hold,plan,report,withdraw192,guards209};
}
// The board guard can reject a tentative gain. Keep the replay, next goal
// and route layer on the same committed prefix of each movement.
function reconcile(frame,prev,cells,tick){
 const r=frame?.front178;if(!r?.rail)return frame;
 const report={...r,rail:{...r.rail},railState:{...r.railState},pause:{...r.pause}};
 for(const side of Object.keys(r.rail)){
  const batch=r.railState[side],rec=r.rail[side];
  if(!batch?.axes||batch.at!==tick)continue;
  const axes=[],moved=[];let offset=0,rails=0;
  for(const x of batch.axes){
   const seg=rec.ids.slice(offset,offset+x.steps);offset+=x.steps;
   let back=x.origin,n=0;
   for(const id of seg){
    const c=cells[id],m=c?._move180;
    if(cells[back]?.owner!==side||c?.owner!==side||m?.at!==tick||m.from!==back||m.type!==x.kind)break;
    moved.push(id);if(x.kind===2)rails++;
    n++;back=id;
   }
   if(!n)continue;
   const tail=[...seg.slice(n),...x.tail];
   axes.push({...x,tip:back,steps:n,carry198:n===x.steps?x.carry198:undefined,run188:(x.run188||x.steps)-x.steps+n,tail,left:tail.length});
  }
  if(moved.length===rec.steps)continue;
  if(!axes.length){
   delete report.rail[side];
   report.railState[side]=prev?.front178?.railState?.[side];
   report.pause[side]='路线未能保持连通';
   if(r.side===side)report.stage='战线调整';
  }else{
   report.railState[side]={...batch,axes,tip:axes[0].tip};
   report.rail[side]={...rec,axes:axes.length,ids:moved,steps:moved.length,rails};
   if(r.side===side)report.stage=rails?'铁路穿插':'公路穿插';
  }
 }
 return {...frame,front178:report};
}
w.__FRONT178__=Object.freeze({changes,start,ageMap,widths,capacity,reconcile,contact189,remember(prior,next,ids){if(prior&&prior!==next)delta194.set(next,{prior,ids});}});
})(window);
