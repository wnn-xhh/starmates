import {pairs,moments} from '../../public/pairs.js';
import {Bonds} from '../../src/bonds.mjs';
import {preview,defaults} from '../../src/state-engine.mjs';
import {members,workstations} from '../../public/members.js';
import fs from 'node:fs';
const cast=[['claude','qwen'],['gpt','deepseek'],['doubao','gemini'],['kimi','grok'],['glm','intern'],['minimax','gpt']];
const fixtures=['tea','handoff','snack','join','print','highfive'].map((name,i)=>{
  const data=preview(...cast[i],name,Date.now(),defaults);
  data.settings=defaults;
  for(const p of data.pets)Object.assign(p,{name:members[p.id][0],color:members[p.id][1],desk:workstations[p.id].tile});
  return data;
});
fs.writeFileSync('.build/visits/fixtures.json',JSON.stringify(fixtures));

const actors=Object.keys(members);
const others=[
  ['handoff','intern','glm'],['handoff','grok','claude'],['handoff','qwen','deepseek'],
  ['highfive','gpt','gemini'],['highfive','minimax','kimi'],['highfive','doubao','intern'],
  ['tea','kimi','claude'],['snack','deepseek','gemini'],['join','grok','minimax'],
  ['print','qwen','glm'],['handoff','doubao','gpt'],['highfive','intern','gemini'],
  ['handoff','intern','glm','deepseek'],['highfive','gpt','gemini','claude'],
  ['handoff','intern','glm'],['handoff','grok','claude'],['handoff','qwen','deepseek'],
  ['handoff','doubao','gpt'],['tea','kimi','claude'],['snack','deepseek','gemini'],
  ['handoff','gpt','kimi'],['handoff','gemini','glm'],['handoff','minimax','grok'],
  ['handoff','claude','intern'],['handoff','glm','doubao'],['handoff','kimi','qwen'],
  ['handoff','deepseek','grok'],['print','glm','gemini'],['snack','claude','kimi'],
  ['handoff','grok','qwen'],['handoff','gemini','gpt'],['handoff','qwen','minimax'],
  ['chat','gpt','claude'],['chat','gemini','deepseek'],['chat','grok','doubao'],
  ['chat','qwen','kimi'],['chat','minimax','intern'],['chat','glm','claude'],
  ['join','claude','gpt'],['chat','gpt','claude'],['help','claude','gpt'],
  ['handoff','gpt','claude'],['farewell','claude','gpt'],['celebrate','gpt','claude'],
  ['chat','gemini','grok'],['chat','qwen','gemini'],['chat','claude','minimax'],
  ['chat','deepseek','kimi'],['chat','gpt','qwen'],['chat','minimax','intern'],
  ['join','grok','gpt'],['chat','gemini','qwen'],['help','doubao','deepseek'],
  ['handoff','qwen','minimax'],['farewell','kimi','doubao'],['celebrate','intern','minimax']
];
function make([name,a,b,c]){
  const s=preview(a,b,name,Date.now(),defaults);
  s.settings=defaults;
  if(c){
    const extra=preview(c,a,'start',Date.now(),defaults).pets[0];
    Object.assign(extra,{action:'',line:'',level:2});
    s.pets.splice(1,0,extra);
  }
  for(const p of s.pets)Object.assign(p,{name:members[p.id][0],color:members[p.id][1],desk:workstations[p.id].tile});
  return s;
}
fs.writeFileSync('.build/visits/others.json',JSON.stringify(others.map(make)));
const all=actors.flatMap((a,i)=>actors.filter(b=>b!==a).map((b,j)=>{
  const kind=['tea','snack','handoff','print','highfive','join'][(i+j)%6];
  return make([kind,a,b,j%2?actors.find(x=>x!==a&&x!==b):null]);
}));
fs.writeFileSync('.build/visits/all.json',JSON.stringify([...fixtures,...all]));

fs.writeFileSync('.build/visits/paired.json',JSON.stringify(pairs.flatMap(p=>[
  make(['chat',p.a,p.b]),make(['chat',p.b,p.a])
])));

const friends=new Bonds();
for(const p of pairs)for(let i=0;i<4;i++)friends.earn(p,Date.now()+(i-4)*86400000,3600000,0);
for(const scene of ['snack','help','celebrate']){
  const list=pairs.flatMap(p=>[make([scene,p.a,p.b]),make([scene,p.b,p.a])]);
  for(const s of list)friends.direct(s.meeting,scene==='snack');
  fs.writeFileSync('.build/visits/partners-bond-'+scene+'.json',JSON.stringify(list));
}

for(const scene of Object.keys(moments)){
  if(scene==='chat')continue;
  const list=pairs.flatMap(p=>[make([scene,p.a,p.b]),make([scene,p.b,p.a])]);
  fs.writeFileSync('.build/visits/partners-'+scene+'.json',JSON.stringify(list));
}
