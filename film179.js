/* V179. Consume V177's ordered events and its exact output slots sequentially.
   Only two ownership tables are needed for a long movie. Never write to a save. */
(function(w){
'use strict';
function reader(slots,frames){
 const initial=slots[0].cellOwners;
 const rank=new Map(Object.keys(initial).map((id,i)=>[id,i]));
 let cursor=0,previous=null,priorChanges=[],left=null,right=null,legal=null,otherLegal=null,priorLaw=[],sweep=null,done=0;
 function apply(changes,base,spare,previousIds=priorChanges){
  if(!changes.size)return base;
  const out=spare||{...base};
  if(spare)for(const id of previousIds)out[id]=base[id];
  for(const [id,side] of changes)out[id]=side;
  return out;
 }
 return function read(i){
  const f=frames[i];
  if(f===previous)return f;
  if(f.sweepStep){
   const {stage:s,end,last}=f.sweepStep;
   if(sweep!==s){sweep=s;done=0;legal=s.legal;otherLegal=null;priorLaw=[];left={...s.before.cellOwners};right=null;priorChanges=[];}
   const changes=new Map,law=new Map;
   for(;done<end;done++){
    const id=s.order[done];changes.set(id,s.f.cellOwners[id]);
    if(s.legal!==s.nextLegal&&Object.prototype.hasOwnProperty.call(s.nextLegal||{},id))law.set(id,s.nextLegal[id]);
   }
   if(changes.size){const next=apply(changes,left,right);right=left===initial?null:left;left=next;priorChanges=[...changes.keys()];}
   if(law.size){
    const next=apply(law,legal,otherLegal,priorLaw);
    otherLegal=legal===s.legal?null:legal;legal=next;priorLaw=[...law.keys()];
   }
   // The previous frame needs an immutable view of legal changes for the mask.
   f.cellOwners=last?s.f.cellOwners:left;
   f.cellOriginalOwners=last?s.nextLegal:legal;
   if(!last)f.videoDelta=[...changes.keys()];
  }else if(f.slot!=null&&f.slot>0){
   if(!left)left=initial;
   const changes=new Map;
   while(cursor<f.slot)for(const ev of slots[++cursor].moves){if(ev.joined213&&!rank.has(ev.cellId))rank.set(ev.cellId,rank.size);changes.set(ev.cellId,ev.side)}
   // In a shortened movie the same cell may have changed several times.
   for(const [id,v] of changes)if(left[id]===v)changes.delete(id);
   if(changes.size){
    const next=apply(changes,left,right);right=left===initial?null:left;left=next;priorChanges=[...changes.keys()];
   }
   if(f.videoExactFinal){
    const exact=f.cellOwners;
    for(const id in exact)if(left[id]!==exact[id])changes.set(id,exact[id]);
    left=exact;right=null;priorChanges=[];
   }else f.cellOwners=left;
   f.videoDelta=[...changes.keys()].sort((a,b)=>rank.get(a)-rank.get(b));
  }
  previous=f;
  return f;
 };
}
async function encoder(width,height,framerate,bitrate){
 if(typeof VideoEncoder==='undefined'||typeof VideoFrame==='undefined')return null;
 for(const codec of ['avc1.64002a','avc1.4d002a','avc1.42002a']){
  const cfg={codec,width,height,framerate,bitrate,hardwareAcceleration:'no-preference',avc:{format:'avc'}};
  try{if(!VideoEncoder.isConfigSupported||(await VideoEncoder.isConfigSupported(cfg)).supported)return cfg;}catch{}
 }
 return null;
}
w.__FILM179__=Object.freeze({reader,encoder});
})(window);