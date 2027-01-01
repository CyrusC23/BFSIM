(function(w){
 const N=w.__NETWORK178__, modes={rail:['铁路优先','优先沿通车铁路连续推进。平原、盆地从后段跟进，其他地形等本段行程结束再展开。两地铁路不相通时可沿公路接驳。'],trunk:['高速公路优先','优先沿高速及主要干道推进，铁路仍可接续。'],off:['常规进攻','关闭路网突击加成，补给仍按实际路网计算。']};
 const menu=Object.entries(modes).map(([id,[name]])=>'<option value="'+id+'">'+name+'</option>').join('');
 const html=`${w.__EDGE191__.html}<section id="roads178">
 <h3 style="display:flex;gap:7px;align-items:center"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="#ffc36b" stroke-width="1.7"><path d="M3 16l4-6 5-2 3-6M7 10L3 3M12 8l3 7"/><circle cx="7" cy="10" r="2" fill="#203140"/></svg> 战线与路网</h3>
 <label>动态战线<input type="checkbox" data-rn="dynamic"></label>
 <p data-rh="dynamic"></p>
 <label>启用路网<input type="checkbox" data-rn="enabled"></label>
 <p data-rh="network"></p>
 <div data-network215>
 <label>显示路网线路<input type="checkbox" data-rn="visible"></label>
 <p>仅影响地图与导出画面，保留路网规则。</p>
 <label><span style="color:#ffaba6">红方策略</span><select data-rn="red">${menu}</select></label><p data-rh="red"></p>
 <label><span style="color:#a0ccff">蓝方策略</span><select data-rn="blue">${menu}</select></label><p data-rh="blue"></p>
 <label>路网影响<select data-rn="weight"><option value="50">轻微 · 50%</option><option value="100">标准 · 100%</option><option value="150">强化 · 150%</option></select></label>
 <div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin:12px 0 4px;font-size:13px">
 <span style="display:flex;align-items:center;gap:7px"><i data-line207="1" style="width:34px;border-top:1px solid #e8bf53;opacity:.42"></i>高速公路 / 干道</span>
 <span style="display:flex;align-items:center;gap:7px"><i data-line207="2" style="width:34px;border-top:1px solid #f5dfa0;opacity:.48"></i>铁路</span></div>
 <p>TFR、TNO 使用半透明灰白线，其他底图使用金色线。较亮的线为铁路。</p>
 </div>
 <div data-rh="stats" style="border-radius:8px;background:#0e1b27;padding:9px 11px;font-weight:500;line-height:1.8;font-size:12px;white-space:pre-wrap;color:#d8e5ed"></div>
 <button type="button" data-trace185 hidden style="width:100%;margin-top:8px;border:1px solid #a89256;border-radius:8px;background:#313328;color:#ffeca9;font-size:13px;padding:9px">在地图上查看本回合路线与目标</button>
 <button type="button" data-inspect180 style="width:100%;margin-top:8px;border:1px solid #547181;border-radius:8px;background:#20394c;color:#effaff;font-size:13px;padding:9px">点图查询地形与补给</button>
 <details style="margin-top:10px"><summary style="cursor:pointer;font-size:12px;color:#b6d8ed">补给、合围与地形规则</summary>
 <p><b>沿线穿插</b>　铁路优先会寻找深入战线后方的首都、重点城市或枢纽。可分路推进，路线不能重叠。前锋顺利推进时缩小同回合的正面攻势。常规部队优先接应后段，遇阻时恢复正面进攻。前锋遭遇密集防守或远离主力时会减速、停下或改走另一条线。关闭首都穿插后，首都只接受常规进攻。前锋会保留未走完的目标，连续穿插后减速。整顿、拉锯和指定手动进攻时不额外穿插。</p>
 <p><b>后方防守</b>　沿相连的本土计算到前线的距离，后方有补给支撑时，预备力量和物资更充足。断轨、封锁或被围不会带来后方加成。</p>
 <p><b>突出部回撤</b>　自动作战中，明显处于劣势且两翼受压时，部队可从敌境内的突出部末端退回。没有退路、仍承担铁路通行、首都和总部所在格不适用。回撤处短期内避免反复抢夺。</p>
 <p><b>前线纵深</b>　双方接近均势时，沿线突击受主力距离和已外伸兵力的共同限制。对方深入时先收复失地，主力跟进后再向前推。占优且对方防守稀疏时可分路深入。换铁路、转公路、改目标不重置距离。自动推进遵循此规则，手动指令仍由你决定。</p>
 <p><b>铁路突出部</b>　自动反攻先从前锋压回。沿当前实际运补的铁轨和转运段向后追踪，保护通往前锋的中段。连续退却、士气崩溃且局部长期失守时仍可能被切断。手动指令、首都和总部争夺照常结算。</p>
 <p><b>连续作战</b>　持续推进、密集交战、补给不足和近期战损都会积累疲劳。战线稳定并获得补给后逐步恢复。当回合士气由基础士气与近期战况共同决定。狭窄正面能集中驻守，但后备部队不全部计入当回合接触伤亡。</p>
 <p><b>布兵与交战</b>　布兵率是前沿每格有部队驻守的估计概率。兵力集中、士气高、补给好时更容易驻守。连续后退、伤亡和漫长战线会分散兵力。高原与沙漠较难驻守，国力与运输条件较好或整条战线都在恶劣地形时，会保留更多部署。</p>
 <p><b>交战率</b>　按双方相邻前沿同时布兵的概率估算。密集交战使普通推进和铁路穿插变慢，伤亡上升。面板展示上回合开战时的估计，地图上的布兵标记代表部队分布。</p>
 <p><b>战区轮换</b>　连续在一处进攻后，如果其他方向也有支撑，会把普通部队的主攻方向移到较少活动的地段。正在执行的铁路突袭会优先延续。只有狭窄接触面时仍可在原地推进。</p>
 <p><b>连片推进</b>　动态战线会先找相邻且有补给的进攻位置。每块新占领土都要与本轮的推进区域相连，遇到阻力会转向邻格。受压的窄带可以单独收拢。</p>
 <p><b>公路接驳铁路</b>　如果战区内双方铁路原本不相通，部队可以沿现有公路抵达接轨点。通往后方的路段都受控后，下一回合才能沿铁轨继续前进。公路转运计入总里程，通道失守后停止该处转运。</p>
 <p><b>铁路先行</b>　铁路沿线先结算当回合行程，常规部队不能同步占领两侧。平原与盆地允许从已经过的后段跟进。丘陵、山地、高原和沙漠等地要等前锋到达本次目标或停止穿插，才恢复常规进攻。断供、超距或持续受阻时会放弃未完成的行程。地貌由内置高程和周边起伏估算。</p>
 <p><b>铁路运输</b>　铁路有基础运输距离，国土越大，里程上限和依赖度越高。铁路密集、国内通车比例高的国家更容易持续推进。距离从首都或总部经附近接入点沿己方铁路累计，以格心间距估算。允许从己方控制的本土短途转运到各原有铁路网的固定接入点，局部地图放宽转运距离，转运折算为 1.35 倍里程。点地图可查已用里程和余量。改绘棋盘与旧存档缺少完整面积时用初始格网估算。</p>
 <p><b>断线与恢复</b>　失守路段会影响周边和下游。超距或断线时，城镇、公路和地方储备仍提供部分补给，依赖度越高，脱离铁路损失越大。本土没有铁路时免除依赖惩罚。新占线路两回合恢复运力。地图可查运补线路、断线、超距与补给中心失守。</p>
 <p><b>铁路封锁</b>　只剩 1～5 格的包围圈直接按普通包围清扫。圈内铁轨不提供外援。6 格起，外围至少有两格由通车铁路推进，且占当前包围边界一半以上，才按铁路封锁处理。外部铁路补给中断，圈内仍可依靠当地储备和生产。常规部队会逐步向圈内推进，普通进攻和正式包围仍优先。累计占领约 16% 的圈内格子（最多 12 格）、缩小到 5 格以内或连续 5 回合未向内推进后，转为普通包围。包围方的铁路断开后重新判定，守方接通主体可解除封锁。</p>
 <p><b>孤立区补给</b>　大片相连的本土可以维持接近正常的补给。随着面积缩小和围困延长，地方储备会减少，守军更难维持防线。大包围圈按接触面的长度和双方补给逐步收拢，重新连通后恢复常规补给。</p>
 <p><b>清扫</b>　沿相连的外围向内推进，优先收拢狭长末端。合围前，常规部队会沿两侧持续受压的狭窄通道逐段推进。海岸和地图边缘可以形成阻隔，但不算作友军。合围部队补给较低时，持续接触仍可逐步清扫，完全断供的部队不能发起清扫。暂停一方自动进攻时，该方的自动清扫也会暂停。海岸和中立边界不能输送物资。完整的原有岛屿和有登陆点的滩头保留各自补给规则。点图可查看孤立区大小、储备和清扫条件。</p>
 <p><b>地形</b>　海拔和起伏叠加减速。沙漠以小规模推进为主，合围策应、圈内作战及手动指令可放宽规模，仍受减速限制。</p>
 <p>面积取开局值，战区裁剪和临时占领不改变国家体量。上限与依赖度为游戏平衡参数。</p>
 <p>高程采用 GMT SRTM15+ v2.7，约 10 角分一格，低于海平面的地区按 0 米处理。Natural Earth 1∶1000 万地理区域提供概略沙漠范围，公路含主要干道，各年代共用同一套线路。局部山口、道路与沙漠边界可能有偏差。</p></details>
 </section>`;
 let live185=null;
 function paint(){
  const el=document.getElementById('roads178');if(!el)return;
  if(!live185){
   let last,style207;
   live185=setInterval(()=>{
    if(!el.closest('dialog')?.open){clearInterval(live185);live185=null;return;}
    const s=w.__SIM_STORE__?.getState(),f=s?.history?.[s.replayIndex??s.history.length-1];
    if(last!==f||style207!==s?.mapStyle){last=f;style207=s?.mapStyle;paint();}
   },450);
  }
  const s=w.__SIM_STORE__?.getState(),cfg=N.settings(),stats=N.stats(),busy=w.__VIDEO_VERSION__.isBusy();
  const enabled=cfg.enabled!==false;
  el.querySelector('[data-network215]').hidden=!enabled;
  el.querySelector('[data-rh="network"]').textContent=enabled?'关闭后停用铁路、公路的推进和补给效果，并隐藏线路。':'路网已关闭，保留地形和常规补给。重新开启可恢复原策略。';
  const muted=['tno','tfr'].includes(s?.mapStyle);
  el.querySelector('[data-line207="1"]').style.borderTopColor=muted?'#d5dbe0':'#e8bf53';
  el.querySelector('[data-line207="2"]').style.borderTopColor=muted?'#f2f4f6':'#f5dfa0';
  const inspect=el.querySelector('[data-inspect180]');
  inspect.disabled=busy||!s?.mapInstance||s.replayIndex!=null;
  inspect.onclick=()=>{w.__V98_UI__.close();inspect180(s.mapInstance);};
  for(const input of el.querySelectorAll('[data-rn]')){
   const k=input.dataset.rn;if(input.type==='checkbox')input.checked=cfg[k]!==false;else input.value=cfg[k];
   input.disabled=busy||(k==='weight'&&cfg.red==='off'&&cfg.blue==='off');
   input.onchange=()=>{N.change({[k]:input.type==='checkbox'?input.checked:input.value});paint();};
  }
  for(const side of ['red','blue'])el.querySelector('[data-rh="'+side+'"]').textContent=modes[cfg[side]][1];
  el.querySelector('[data-rh="dynamic"]').textContent=cfg.dynamic?'根据近六回合的归属变化调整活跃范围，连续争夺后可短暂整顿。':'沿用经典节奏。双方策略仍可单独设置。';
  const r=s?.history?.[s.replayIndex??s.history.length-1]?.front178;
  const trace=el.querySelector('[data-trace185]');
  trace.hidden=!enabled||busy||!s?.mapInstance||!Object.keys(r?.rail||{}).some(k=>r.railState?.[k]?.axes?.some(x=>x.goal));
  trace.onclick=()=>{w.__V98_UI__.close();trace185(w.__SIM_STORE__.getState());};
  el.querySelector('[data-rh="stats"]').hidden=!enabled;
  el.querySelector('[data-rh="stats"]').textContent=busy?'导出中，设置暂时锁定。':!stats||s?.status==='setup'?'开局后显示路网连接、地形与平均补给。':(stats.links?
    '公路连接 '+stats.trunk.toLocaleString()+'   ·   铁路连接 '+stats.rail.toLocaleString():'当前棋盘没有跨格线路，补给依赖城市与本地储备。')+
   (stats.logistics&&s.replayIndex==null?summary180(stats.logistics):'')+
   (r?.stage?'\n第 '+(s.history?.[s.replayIndex??s.history.length-1]?.tick??s.tick)+' 回合  ·  '+(r.side==='red'?'红方 ':r.side==='blue'?'蓝方 ':'')+r.stage+(r.front?'  ·  可选前沿 '+r.front+' 格':''):'')+
   (r?.retreat192?'\n'+(r.retreat192.side==='red'?'红方':'蓝方')+'主动收缩突出部 '+r.retreat192.ids.length+' 格':'')+
   (r?.line191?['red','blue'].map(k=>{const f=r.line191[k];return '\n'+(k==='red'?'红方':'蓝方')+' · '+f.label+'　外伸 '+f.extent+' 格 / 参考 '+f.limit+' 格';}).join(''):'')+
   (r?recentRail210(s):'')+
   (r?.rail?Object.entries(r.rail).map(([k,v])=>'\n'+(k==='red'?'红方':'蓝方')+' '+(v.axes||1)+' 路穿插　铁路 '+v.rails+' 格 · 公路 '+(v.steps-v.rails)+' 格'+(v.rails&&r.rhythm194?.[k]?.held?'  ·  铁路先行':'')).join(''):'')+goals185(r)+(s.replayIndex!=null?'\n回放保留历史归属，策略只影响新回合。':'');
 }
 function recentRail210(s){
  const h=s.history,end=s.replayIndex??h.length-1;
  if(end<=0)return '';
  let red=0,blue=0;
  for(let i=end;i>=Math.max(1,end-5);i--){
   const rail=h[i]?.front178?.rail;
   red+=rail?.red?.rails||0;blue+=rail?.blue?.rails||0;
  }
  return '\n近 '+Math.min(6,end)+' 回合铁路推进　红 '+red+' 格 · 蓝 '+blue+' 格';
 }
 function open(){w.__V98_UI__.open();paint();const el=document.querySelector('.view191');if(el)el.scrollIntoView({block:'start'});}
 function caption(s){
  const cfg=s.rules178||N.initial(),r=s.history?.[s.replayIndex??s.history.length-1]?.front178;
  const rec=r?.rail?.[r?.side],cut=s.replayIndex==null?N.stats()?.logistics?.screens:0;
  if(cfg.enabled===false)return '路网已关闭';
  return '红方 '+modes[cfg.red][0]+'　·　蓝方 '+modes[cfg.blue][0]+(r?'　|　'+r.stage:'')+
   (rec?' '+rec.steps+' 格'+(rec.axes>1?' · '+rec.axes+' 路':''):'')+(cut?'　封锁 '+cut+' 格':'');
 }
 let closeTrace185=null;
 function trace185(s){
  closeTrace185?.();stop180?.();
  const map=s.mapInstance,container=map?.getContainer?.();
  if(!container)return;
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),exit=document.createElement('button');
  svg.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:5';
  exit.type='button';exit.style.cssText='position:fixed;z-index:2147483599;left:50%;transform:translateX(-50%);bottom:max(78px,env(safe-area-inset-bottom));max-width:94vw;width:max-content;border:1px solid #d0b163;background:#102233ee;color:#fff5d6;font:600 12px/1.6 system-ui;padding:7px 12px;border-radius:12px;white-space:pre-wrap';
  container.append(svg);(document.fullscreenElement||document.body).append(exit);
  let timer,frame,items=[];
  function close(){
   clearInterval(timer);map.off('move',draw);map.off('resize',draw);
   svg.remove();exit.remove();closeTrace185=null;
  }
  function add(tag,attrs){
   const el=document.createElementNS(ns,tag);
   for(const k in attrs)el.setAttribute(k,attrs[k]);svg.append(el);return el;
  }
  function draw(){
   svg.replaceChildren();
   const center=map.getCenter().lng;
   for(const {coords,cut,color} of items){
    const pts=coords.map(([lng,lat])=>map.project([lng+360*Math.round((center-lng)/360),lat]));
    const line=(p,c,w,dash)=>{if(p.length<2)return;add('polyline',{points:p.map(q=>q.x+','+q.y).join(' '),fill:'none',stroke:c,'stroke-width':w,'stroke-linejoin':'round','stroke-linecap':'round','stroke-dasharray':dash||'none'});};
    line(pts.slice(0,cut+1),'#19212f',5);
    line(pts.slice(0,cut+1),color,3);
    line(pts.slice(cut),'#19212f',4.4,'6 6');line(pts.slice(cut),'#ffe295',2.6,'6 6');
    const tip=pts[cut],goal=pts.at(-1);
    add('circle',{cx:tip.x,cy:tip.y,r:4,fill:color,stroke:'#111f26','stroke-width':1.5});
    add('circle',{cx:goal.x,cy:goal.y,r:7,fill:'none',stroke:'#fff4bd','stroke-width':2.3});
   }
  }
  function sync(){
   const x=w.__SIM_STORE__.getState(),f=x.history?.[x.replayIndex??x.history.length-1];
   if(x.mapInstance!==map||x.status==='setup'||!f||w.__VIDEO_VERSION__.isBusy())return close();
   if(frame===f)return;frame=f;items=[];
   for(const k of ['red','blue']){
    const r=f.front178?.rail?.[k],b=f.front178?.railState?.[k];if(!r?.ids||!b?.axes)continue;
    let offset=0;
    for(const axis of b.axes){
     const steps=r.ids.slice(offset,offset+axis.steps);offset+=axis.steps;
     const ids=[axis.origin,...steps,...(axis.tail||[])];
     if(!steps.length||!ids.every(id=>x.cells[id]))continue;
     items.push({coords:ids.map(id=>{const [lat,lng]=w.__SIM_H3_CENTER__(id);return [lng,lat];}),cut:steps.length,color:k==='red'?'#ff887b':'#84d1ff'});
    }
   }
   exit.textContent='第 '+f.tick+' 回合　'+(items.length?'实线已走 · 虚线计划 · 圆环目标':'本回合无沿线穿插')+'　× 关闭';
   draw();
  }
  closeTrace185=close;exit.onclick=close;map.on('move',draw);map.on('resize',draw);timer=setInterval(sync,350);sync();
 }
 function goals185(r){
  if(!r)return '';
  let result='';
  const combat=r.battle189;
  if(combat){
   const pct=x=>Math.round(100*x)+'%';
   result+='\n交战率 '+pct(combat.contact)+'　·　回合开始时';
   for(const k of ['red','blue']){
    const a=combat[k],lines=r.lines189?.[k];
    result+='\n'+(k==='red'?'红':'蓝')+'　布兵率 '+pct(a.mean)+'　驻守 '+a.held+'/'+a.front+' 格　约 '+a.width+' km';
    if(a.fatigue190!=null)result+='\n　　疲劳 '+pct(a.fatigue190)+' · 士气 '+pct(a.morale190)+' · 前沿补给 '+pct(a.supply190);
    if(r.strain190?.[k])result+='\n　　运补线受压 '+r.strain190[k]+' 回合';
    if(lines?.blocked||lines?.regroup)result+='\n　　'+[lines.blocked?'铁路遇阻 '+lines.blocked+' 处':'',lines.regroup?'等待主力 '+lines.regroup+' 处':''].filter(Boolean).join(' · ');
   }
  }
  for(const k of ['red','blue']){
   const flag=k==='red'?'红':'蓝',axes=r.rail?.[k]?r.railState?.[k]?.axes:null;
   for(const x of axes||[]){
    if(!x.label)continue;
    result+='\n'+flag+' · '+(x.raid?'铁路突袭':x.kind===2?'铁路':'公路')+' → '+x.label+'　'+(x.continued?'续进':'推进')+x.steps+' 格'+(x.kind===2&&x.run188>x.steps?' · 连续 '+x.run188+' 格':'')+(x.left?' · 余 '+x.left+' 格':' · 已到达');
   }
   if(!axes?.length&&r.pause?.[k]&&r.pause[k]!==r.stage)result+='\n'+flag+' · '+r.pause[k];
   const a=r.pockets?.probe?.[k]||0,b=r.pockets?.swept?.[k]||0;
   if(a||b)result+='\n'+flag+' · '+[a?'封锁圈内推进 '+a+' 格':'',b?'清扫 '+b+' 格':''].filter(Boolean).join('　');
  }
  return result;
 }
 function railSummary184(p){
  if(!p)return '';
  return ['red','blue'].map(k=>{
   const x=p[k];
   return '\n'+(k==='red'?'红':'蓝')+'　'+(x.area/10000).toFixed(x.area<10000?2:1)+' 万 km²　·　铁路上限 '+x.limit.toLocaleString()+' km'+
    '\n　　 依赖度 '+Math.round(100*x.dependence)+'%　·　'+(x.has?'干线连通 '+x.online.toLocaleString()+' 格'+(x.service190!=null?' · 本土通车 '+Math.round(x.service190*100)+'%':''):'本土无铁路');
  }).join('');
 }
 function summary180(v){
  const avg=a=>Math.round(a[0]*100/Math.max(1,a[1]))+'%';
  return '\n平均补给　红 '+avg(v.red)+'　蓝 '+avg(v.blue)+'　封锁 '+v.screens+' 格\n海拔 ≥ 2000 m　'+v.high+' 格　沙漠 '+v.sand+' 格'+railSummary184(v.profiles);
 }
 let stop180=null;
 function inspect180(map){
  closeTrace185?.();stop180?.();
  const p=document.createElement('button');
  p.type='button';p.style.cssText='position:fixed;z-index:2147483600;bottom:max(74px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);width:max-content;max-width:94vw;white-space:pre-wrap;font:600 12px/1.75 system-ui;color:#fff0b2;border:1px solid #ad955f;border-radius:12px;padding:9px 14px;background:#101c2df5;box-shadow:0 3px 16px #0006';
  (document.fullscreenElement||document.body).append(p);
  let point=null,odds189=null;
  function paint(){
   const state=w.__SIM_STORE__.getState();
   if(state.mapInstance!==map||state.replayIndex!=null||w.__VIDEO_VERSION__?.isBusy())return stop();
   if(!point){p.textContent='点地图查看地形与补给　× 关闭';return;}
   const net=state.status==='setup'?null:N.ensure(state.cells);
   const id=net&&w.__SIM_H3_CELL__(point.lat,point.lng,net.res);
   const g=net?.geo.get(id)||w.__WORLD180__.sample(point.lat,point.lng);
   const c=state.cells?.[id],type=[...(net?.nodes.get(id)?.values()||[])].reduce((s,t)=>s|t,0);
   const ring=c?._screen180;
   const frame=state.history?.at(-1)?.front178;
   let target='';
   for(const k of ['red','blue'])if(frame?.rail?.[k]){
    const axis=frame.railState?.[k]?.axes?.find(x=>x.tip===id||x.goal===id||x.tail?.includes(id));
    if(axis?.label)target='\n'+(k==='red'?'红':'蓝')+'方'+(axis.kind===2?'铁路':'公路')+'目标 · '+axis.label+(axis.left?' · 余 '+axis.left+' 格':' · 已到达');
   }
   if(c&&(ring||c.supplyMode==='pocket')){
    const enemy=c.owner==='red'?'blue':'red',other=state[enemy];
    const q=[id],seen=new Set(q),nb=w.__SIM_H3_NEIGHBORS__;
    let contact=0,pressure=0;
    for(let j=0;j<q.length;j++)for(const n of nb(q[j])){
     const x=state.cells[n];if(!x||seen.has(n))continue;
     seen.add(n);
     if(x.owner===c.owner)q.push(n);
     else if(x.owner===enemy){
      contact++;
      if(!x._screen180&&x.supplyMode!=='pocket'&&w.__WORLD180__.level(x)>0)pressure++;
     }
    }
    const reason=state.frontlineAutoPaused?.[enemy]?'包围方已暂停自动进攻':!other?.activeTroops?'包围方暂无兵力':!pressure?'外围部队尚无补给':ring?'低优先级 · 上次进展距今 '+Math.max(0,state.tick-(ring.last189??ring.since))+' 回合':'沿接触面逐步收拢';
    const area208=w.__V100_GAME_RESOURCE__.region208(q.length,net.km,net.transport184?.profiles[c.owner]?.area).area;
    target+='\n孤立区 '+q.length+' 格 · 约 '+Math.round(area208).toLocaleString()+' km²\n'+((c._bulk208||0)>.65?'大面积守区 · ':'')+'外围有补给 '+pressure+'/'+contact+' 格\n'+reason;
   }
   const line=c?'\n'+(c.owner==='red'?'红方':'蓝方')+' · '+['无跨格线路','高速 / 干道','铁路','公铁交汇'][type]+(ring||c.supplyMode==='pocket'?' · 地方补给 ':' · 补给 ')+Math.round(w.__WORLD180__.level(c)*100)+'%'+(ring?(ring.railMajor?' · 铁路封锁 ':' · 路网封锁 ')+ring.inside+'/'+ring.goal:c.supplyMode==='pocket'?' · 包围':c.supplyMode==='landing'?' · 登陆':''):'';
   const tr=net?.transport184,prof=tr?.profiles[c?.owner],km=tr?.dist[tr.idx.get(id)];
   let status190='';
   if(c&&tr&&type&2){
    const team=state[c.owner],side=c.owner;
    if(Number.isFinite(km)){
     if(tr.trunk190?.[tr.idx.get(id)]===(side==='red'?1:2))status190='\n正在向铁路前锋运补';
     else if(c._move180?.type===2)status190='\n铁路推进段';
    }else if(team&&![team.capitalCell,team.headquartersCell].some(k=>state.cells[k]?.owner===side)){
     status190='\n补给中心失守';
    }else{
     const q=[id],visited=new Set(q);let connected=false;
     for(let j=0;j<q.length&&!connected;j++)for(const [n,g]of net.nodes.get(q[j])||[]){
      if(!(g&2)||visited.has(n)||state.cells[n]?.owner!==side)continue;
      if(Number.isFinite(tr.dist[tr.idx.get(n)])){connected=true;break;}
      visited.add(n);q.push(n);
     }
     status190=connected?'\n超过铁路里程上限':'\n未接入后方或线路中断';
    }
   }
   if(c?._move180?.by===c?.owner&&c?._move180?.type===1)status190+='\n公路推进段';
   const details=prof&&type&2?'\n铁路 '+(Number.isFinite(km)?Math.round(km)+' / '+prof.limit+' km · 剩余 '+Math.max(0,Math.floor(prof.limit-km))+' km':'运输中止 · 铁路供给 0')+' · 依赖度 '+Math.round(prof.dependence*100)+'%':'';
   if(c&&state.status!=='setup'){
    if(odds189?.tick!==state.tick||odds189?.board!==state.cells)odds189={tick:state.tick,board:state.cells,battle:w.__FRONT178__.contact189(state,state.cells)};
    const a=odds189.battle.field.get(id);
    const depth=net?.reserve192?.depth?.[tr?.idx.get(id)];
    if(!a&&depth>0){
     const back=odds189.battle.defense(id,c.owner);
     target+='\n后方支援 · 遇袭时预计布兵 '+Math.round(back.p*100)+'%';
    }
    if(a)target+='\n下回合预计布兵 '+Math.round(a.p*100)+'% · '+(a.stationed?'有部队驻守':'防守稀疏');
   }
   p.textContent=w.__WORLD180__.terrainName(g)+'　约 '+g.height+' m　地形耗时 ×'+g.cost+line+details+status190+target+'　 × 关闭';
  }
  function tap(ev){point=ev.lngLat;paint();}
  function stop(){map.off('click',tap);p.remove();clearInterval(timer);stop180=null;}
  const timer=setInterval(paint,600);p.onclick=stop;stop180=stop;map.on('click',tap);paint();
 }
 w.__ROAD_UI__={paint,open,html,caption};
})(window);
