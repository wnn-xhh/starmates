import {dayKey} from '../public/members.js';
import {pairs,pairing} from '../public/pairs.js';
import {episodes} from './episodes.mjs';

export const levels=['初识','熟悉','好友','默契搭档','最佳拍档'];
export const gates=[0,10,40,100,200];
export const dayLimit=60;
const minute=60000;
const valid=n=>Number.isSafeInteger(n)&&n>=0?n:0;
const date=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)?s:'';
const level=r=>gates.filter(n=>n<=(r?.points||0)).length;
const storyId=p=>'story-'+p.id;
// Prop slots are one-based so that ordinary visits default to no gift in the native player.
export const gifts={
  gpt:[2,'咖啡还有半壶，分你一杯。','这回换我替你盯着计时器。'],
  deepseek:[2,'给你留了条最脆的小鱼饼干！','来，咬一口就能满血出发。'],
  gemini:[1,'毛线球借你摸，爪印是我的！','我先替你试试看好不好玩。'],
  claude:[1,'挑一颗马卡龙吧，今天特许。','收下了。请允许我回一份茶点。'],
  grok:[3,'贴个闪电，谁都不敢动你的桌子。','先说好，我可没在偷笑。'],
  qwen:[3,'这卷竹简，留一半给你题字。','此礼甚好，容我写句诗相谢。'],
  kimi:[2,'把这弯月亮夹在你喜欢的那页吧。','我会记下收到它的这个夜晚。'],
  glm:[3,'分你一沓便签，按颜色排好啦。','记在今天的珍藏栏里。'],
  minimax:[3,'爆米花给你，下一场坐我旁边！','这一幕值得拍个特写！'],
  doubao:[2,'果汁刚榨好，尝一口呀！','好喜欢！下次节目要好好夸你。'],
  intern:[1,'面包掰一半，前辈先选！','收到！我也要记得给你留一份。']
};
export class Bonds {
  constructor(saved={}){
    this.rows={};
    this.dirty=false;
    this.pending=new Map();
    for(const p of pairs){
      const r=saved?.[p.id];
      if(!date(r?.first))continue;
      this.rows[p.id]={first:r.first,ms:valid(r.ms),count:valid(r.count),points:Math.min(200,valid(r.points)),
        day:date(r.day),today:Math.min(dayLimit,valid(r.today)),bonus:Math.min(10,valid(r.bonus)),
        ...(r.story===storyId(p)&&valid(r.unlocked)&&r.points>=200?{story:r.story,unlocked:r.unlocked}:{})};
    }
  }
  level(a,b){return level(this.rows[pairing(a,b)?.id]);}
  direct(m,share=false){
    const {from,to}=m,p=pairing(from,to),lv=this.level(from,to);
    if(share&&lv>=3){
      m.gift=gifts[from][0];
      m.lines=[gifts[from][1],gifts[to][2]];
      delete m.duet;
    }else if(m.scene==='help'&&lv>=4){
      const [a,b,lead]=episodes[p.id].team;
      m.lines=from===p.a?[a,b]:[lead,a];
      m.kind='join';
      m.personal=true;
      for(const [i,beat] of m.beats.entries()){
        const moves=p.moves[(from===p.a?0:1)^i];
        beat.feature=Number(moves[1]);
        beat.hold=(i?3240:2520)+beat.lead;
      }
    }else if(m.scene==='celebrate'&&lv>=5){
      const [a,b]=episodes[p.id].cheer;
      m.lines=from===p.a?[a,b]:[b,a];
      m.personal=true;
      delete m.duet;
      for(const [i,beat] of m.beats.entries()){
        beat.feature=Number(p.moves[(from===p.a?0:1)^i][2]);
        beat.hold=(i?3320:2840)+beat.lead;
      }
    }
    return m;
  }
  earn(p,at,elapsed,bonus){
    const day=dayKey(at);
    const r=this.rows[p.id]??={first:day,ms:0,count:0,points:0,day,today:0,bonus:0};
    if(r.day<day)Object.assign(r,{day,today:0,bonus:0});
    const work=Math.floor((r.ms%minute+elapsed)/minute);
    r.ms+=elapsed;
    const extra=Math.min(bonus,10-r.bonus,dayLimit-r.today);
    r.bonus+=extra;
    const gain=Math.min(work+extra,dayLimit-r.today,200-r.points);
    r.today+=gain;
    r.points+=gain;
    if(r.points===200&&!r.story){
      r.story=storyId(p);
      r.unlocked=at+elapsed;
    }
    this.dirty=true;
  }
  // Each family has already been merged into a single [start, end) span.
  work(spans,start){
    const active=[...spans];
    for(const [i,[a,end]] of active.entries())for(const [b,other] of active.slice(i+1)){
      const p=pairing(a,b);
      let t=start;
      while(t<Math.min(end,other)){
        const midnight=new Date(t);midnight.setHours(24,0,0,0);
        const next=Math.min(+midnight,end,other);
        this.earn(p,t,next-t,0);
        t=next;
      }
    }
  }
  milestone(a,b,at,kind){
    const p=pairing(a,b);
    if(p&&(kind==='handoff'||(kind==='celebrate'&&this.rows[p.id])))this.earn(p,at,0,kind==='handoff'?2:3);
  }
  // An actual desktop performance has to reach the return to the desks.
  // Acknowledgements may arrive just before or after the final service tick.
  offered(m){
    const id=pairing(m.from,m.to)?.id;
    if(this.rows[id]&&!this.pending.has(m.start))this.pending.set(m.start,{id,end:m.end});
  }
  tick(now){
    for(const [key,item] of this.pending)if(now<key||now>item.end+15000)this.pending.delete(key);
  }
  complete(key,now){
    this.tick(now);
    const item=this.pending.get(key);
    if(!item||now<item.end)return false;
    this.pending.delete(key);
    this.rows[item.id].count++;
    this.dirty=true;
    return true;
  }
  summary(){
    const records={};
    for(const p of pairs){
      const r=this.rows[p.id];
      if(!r)continue;
      const {first,ms,count,points,unlocked}=r;
      records[p.id]={first,ms,count,points,level:level(r),unlocked,
        ...(unlocked?{badge:episodes[p.id].badge}:{})};
    }
    return {levels,gates,dayLimit,records};
  }
  story(id){
    const p=pairs.find(p=>p.id===id);
    if(!p||!this.rows[id]?.unlocked)return;
    const {badge,setting,lines}=episodes[p.id];
    return {title:p.story,badge,setting,lines};
  }
}
