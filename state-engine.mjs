import {members,family,dayKey} from './public/members.js';

export const defaults={enabled:true,dialogue:true,crowns:true,pass:false,fullScreen:true,paused:false,
  mode:'normal',area:'taskbar',size:100,opacity:100,maxVisiblePets:4,idlePetCount:1,idleFirst:'',idleSecond:'',
  idleToWaitSec:15,waitToIdleSec:25,handoffWindowSec:30,doneToLeaveSec:45,minStaySec:20,mapping:{}};
export function preferences(change){
  if(!change||Array.isArray(change)||typeof change!=='object')throw Error('settings');
  const output={};
  const limits={size:[50,150],opacity:[40,100],maxVisiblePets:[2,6],idlePetCount:[1,2],
    idleToWaitSec:[5,120],waitToIdleSec:[5,300],handoffWindowSec:[0,60],doneToLeaveSec:[0,120],minStaySec:[0,60]};
  for(const [key,value] of Object.entries(change)){
    if(!Object.hasOwn(defaults,key))throw Error('key');
    if(key==='mapping'){
      if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length>150)throw Error('map');
      const map=Object.create(null);
      for(const [k,v] of Object.entries(value)){
        if(!/^[a-zA-Z0-9._:+/@ -]{1,128}$/.test(k)||!Object.hasOwn(members,v))throw Error('model');
        map[k.trim().toLowerCase()]=v;
      }
      output[key]=map;
      continue;
    }
    if(key==='idleFirst'||key==='idleSecond'){
      if(typeof value!=='string'||(value!==''&&!Object.hasOwn(members,value)))throw Error('idle member');
    }else if(key in limits){
      if(!Number.isInteger(value)||value<limits[key][0]||value>limits[key][1])throw Error('range');
    }else if(key==='mode'||key==='area'){
      if(!(key==='mode'?['quiet','normal','playful']:['fixed','taskbar','free']).includes(value))throw Error('option');
    }else if(typeof value!=='boolean')throw Error('boolean');
    output[key]=value;
  }
  return output;
}
const lines={
  done:['收工，伸个懒腰！','这一轮完成啦。'],error:['这次没成功，我先停一下。'],stop:['好，先停在这里。'],
  join:['一起开工吧。','给我留个位置！'],busy:['两只手快不够用啦！','这边也交给我。'],
  handoff:['文件交给你啦。','下一棒，到你了！'],receive:['接住了！','换我上场。'],
  crown:['今天暂时领先！','这顶皇冠很合适。'],highfive:['配合默契！'],recent:['刚记下一笔用量。']
};
const priority={error:1,stop:1,done:2,start:2,busy:2,handoff:3,receive:3,join:3,highfive:3,crown:4,recent:5};
const bios=Object.keys(members).filter(id=>id!=='intern');
const breaks={
  intern:['read','我在整理今天的笔记。'],
  gpt:['stretch','伸个懒腰，下一轮再比。'],claude:['tea','到下午茶时间了吗？'],
  deepseek:['snack','再吃一口，就一口。'],gemini:['stretch','窗外好像有只小鸟！'],
  kimi:['sleep','让我眯一小会儿。'],qwen:['tea','茶还热着呢。'],
  grok:['stretch','今天谁加班？'],doubao:['snack','给你也留了一份。'],
  glm:['read','这页还没读完。'],minimax:['read','让我看看下一场的剧本。']
};
export class Office {
  constructor(settings={},stats={},random=Math.random){
    this.settings={...defaults,...settings};
    this.stats=stats;
    this.random=random;
    this.tasks=new Map();
    this.effects=new Map();
    this.residents=new Map();
    this.lastHandoff=new Map();
    this.lastLines=new Map();
    this.seq=0;
    this.shift=[];
    this.nextShift=0;
    this.nextBreak=0;
    this.lastTick=0;
    this.finish=null;
  }
  // Integrate elapsed evidence once per family. Never grant speculative future seconds.
  tick(now){
    if(now<this.lastTick || (this.lastTick && now-this.lastTick>60000)){
      this.tasks.clear();this.effects.clear();this.residents.clear();this.finish=null;
    }
    const spans=new Map();
    for(const [key,t] of this.tasks){
      const end=t.waitAt;
      if(this.lastTick&&end>this.lastTick)spans.set(t.id,Math.max(spans.get(t.id)||0,Math.min(now,end)));
      if(now>=end+1000*this.settings.waitToIdleSec){
        this.tasks.delete(key);
        if(!this.count(t.id))this.residents.delete(t.id);
      }
    }
    for(const [id,end] of spans){
      let start=this.lastTick;
      while(start<end){
        const midnight=new Date(start);midnight.setHours(24,0,0,0);
        const stop=Math.min(+midnight,end), day=this.stats[dayKey(start)]??={};
        day[id]=(day[id]||0)+stop-start;
        this.dirty=true;
        start=stop;
      }
    }
    this.lastTick=now;
    for(const [id,fx] of this.effects)if(fx.until<=now)this.effects.delete(id);
    for(const [id,end] of this.residents)if(end<=now&&!this.count(id))this.residents.delete(id);
  }
  count(id){return [...this.tasks.values()].filter(t=>t.id===id).length;}
  effect(id,kind,now,text='',duration=3500){
    const old=this.effects.get(id);
    // A phase transition supersedes the old pose. Decorative effects cannot interrupt it.
    if(old&&old.until>now&&priority[kind]>=4&&priority[old.kind]<priority[kind])return;
    const pool=lines[kind]?.filter(s=>s!==this.lastLines.get(id));
    const line=text||pool?.[Math.floor(this.random()*pool.length)]||lines[kind]?.[0]||members[id][2];
    this.lastLines.set(id,line);
    this.effects.set(id,{kind,line,since:now,until:now+duration,serial:++this.seq});
  }
  event({key,model,kind,source,turn,running=false},now=Date.now()){
    this.tick(now);
    let old=this.tasks.get(key);
    const closing=['done','error','stop'].includes(kind);
    if(closing&&(!old||(turn&&old.turn&&turn!==old.turn)))return;
    if(old&&model&&old.id==='intern'&&family(model,this.settings.mapping)!=='intern'){
      const id=family(model,this.settings.mapping);
      this.tasks.delete(key);
      if(!this.count('intern')){this.residents.delete('intern');this.effects.delete('intern');}
      if(closing){
        old={...old,id,model};
        this.finish=null;
      }else old=null;
    }
    if(kind==='recent'){
      const id=family(model,this.settings.mapping);
      if(!this.count(id)){
        this.residents.set(id,now+10000);
        this.effect(id,'recent',now);
      }
      return;
    }
    if(closing){
      this.tasks.delete(key);
      const {id}=old;
      if(this.count(id)){
        if(this.count(id)===1&&this.effects.get(id)?.kind==='busy')this.effects.delete(id);
        return;
      }
      this.residents.set(id,Math.max(old.start+this.settings.minStaySec*1000,now+this.settings.doneToLeaveSec*1000));
      this.effect(id,kind,now);
      if(kind==='done'){
        if(this.finish&&this.finish.id!==id&&now-this.finish.at<2500&&old.start<this.finish.at){
          for(const who of [id,this.finish.id])this.effect(who,'highfive',now);
          this.finish=null;
        }else this.finish={id,at:now};
      }
      return;
    }
    model=model||old?.model||'';
    const id=family(model,this.settings.mapping);
    if(old&&old.id!==id){
      this.tasks.delete(key);
      if(!this.count(old.id)){this.effects.delete(old.id);this.residents.delete(old.id);}
    }
    const same=old?.id===id, count=this.count(id);
    // Explicit in-progress markers can precede the first token by over a minute.
    // Bound them so a crashed client cannot keep a pet at work indefinitely.
    const waitAt=now+1000*Math.max(this.settings.idleToWaitSec,running?120:0);
    this.tasks.set(key,{id,model,source,at:now,waitAt,start:same?old.start:now,turn:turn||old?.turn});
    this.residents.set(id,Infinity);
    if(same)return;
    const prev=this.finish;
    if(id!=='intern')this.finish=null;
    const gap=prev?now-prev.at:Infinity;
    const pair=prev?.id+'-'+id;
    if(count)this.effect(id,'busy',now);
    else if(!old && id!=='intern' && prev&&prev.id!==id && this.tasks.size===1 && this.residents.has(prev.id) &&
      gap<this.settings.handoffWindowSec*1000 && (gap<=10000||this.random()<.45) &&
      now-(this.lastHandoff.get(pair)??-Infinity)>=180000){
      this.lastHandoff.set(pair,now);
      this.residents.set(prev.id,Math.max(this.residents.get(prev.id),now+3500));
      this.effect(prev.id,'handoff',now);
      this.effect(id,'receive',now,pair==='gpt-claude'?'让我来收尾吧。':'');
    }else if(this.tasks.size>1){
      const peer=[...this.tasks.values()].find(t=>t.id!==id);
      this.effect(id,'join',now,peer?.id==='gpt'&&id==='claude'?'这次也要比速度吗？':'');
    }else this.effect(id,'start',now);
  }
  snapshot(now=Date.now()){
    this.tick(now);
    const cfg=this.settings;
    const tasks=[...this.tasks.values()].sort((a,b)=>b.at-a.at);
    const ids=[...new Set([...tasks.map(t=>t.id),...this.residents.keys()])];
    if(!ids.length){
      if(now>=this.nextShift||!this.shift.length){
        const first=Math.floor(this.random()*bios.length);
        this.shift=[bios[first],bios[(first+1+Math.floor(this.random()*(bios.length-1)))%bios.length]];
        this.nextShift=now+480000+this.random()*420000;
        this.nextBreak=now+12000;
      }
      const slots=[cfg.idleFirst,cfg.idleSecond].slice(0,cfg.idlePetCount);
      for(const fixed of slots){
        const id=fixed&&!ids.includes(fixed)?fixed:this.shift.find(k=>!slots.includes(k)&&!ids.includes(k));
        ids.push(id||bios.find(k=>!ids.includes(k)));
      }
      if(now>=this.nextBreak){
        const id=ids[Math.floor(this.random()*ids.length)];
        const [kind,text]=breaks[id];
        this.effect(id,kind,now,text,kind==='sleep'?20000:6000);
        this.nextBreak=now+({quiet:180000,normal:85000,playful:30000}[cfg.mode])+this.random()*20000;
      }
    }
    // Most recent work decides visibility, but ongoing writes must not swap desks.
    const visible=ids.slice(0,cfg.maxVisiblePets);
    const ordered=[...this.residents.keys()].filter(id=>visible.includes(id));
    for(const id of visible)if(!ordered.includes(id))ordered.push(id);
    const giving=ordered.find(id=>this.effects.get(id)?.kind==='handoff');
    const receiving=ordered.find(id=>this.effects.get(id)?.kind==='receive');
    if(giving&&receiving)ordered.splice(0,ordered.length,giving,receiving,...ordered.filter(id=>id!==giving&&id!==receiving));
    const pets=ordered.map(id=>{
      const current=tasks.filter(t=>t.id===id);
      const fx=this.effects.get(id);
      const status=current.length?(current.some(t=>now<t.waitAt)?'work':'wait'):'idle';
      const model=current[0]?.model;
      const sources=[...new Set(current.map(t=>t.source).filter(Boolean))];
      return {id,count:current.length,status,sources,model:/^[a-z0-9_+.:@/-]{1,100}$/i.test(model||'')?model:'',
        action:fx?.kind||'',serial:fx?.serial||0,until:fx?.until||0,
        line:cfg.dialogue&&cfg.mode!=='quiet'?fx?.line||'':''};
    });
    return {pets,hiddenCount:ids.length-pets.length};
  }
}
export const scenarios=['start','busy','join','handoff','done','error','stop','wait','sleep','crown','highfive'];
export function preview(id,peer,scene,now,settings){
  if(!Object.hasOwn(members,id)||!Object.hasOwn(members,peer)||id===peer||!scenarios.includes(scene))throw Error('scene');
  const office=new Office({...settings,mapping:{},minStaySec:20,doneToLeaveSec:45});
  const send=(key,kind,ms,model=key)=>office.event({key,kind,model},ms);
  send(id,'start',now-1000);
  if(scene==='busy')for(let i=1;i<4;i++)send(id+i,'start',now-500+i,id);
  if(['join','highfive'].includes(scene))send(peer,'start',now-500);
  if(['done','error','stop'].includes(scene))send(id,scene,now);
  if(scene==='highfive'){send(id,'done',now-100);send(peer,'done',now);}
  if(scene==='handoff'){office.settings.handoffWindowSec=30;send(id,'done',now-100);send(peer,'start',now);}
  if(scene==='crown'){office.effects.clear();office.effect(id,'crown',now);}
  const view=office.snapshot(now);
  for(const p of view.pets){
    if(scene==='sleep'||scene==='wait'){
      p.action=scene;p.status=scene;p.line='';p.count=scene==='sleep'?0:1;
    }
    p.serial=now;p.until=now+9000;
  }
  return {...view,crown:scene==='crown'?id:'',demo:scene,expires:now+9000};
}
