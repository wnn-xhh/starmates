import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';
import {Office,preview,scenarios,preferences} from '../src/state-engine.mjs';
import {decode,watchActivity} from '../src/watcher.mjs';
import {family,leaderboard,dayKey,members,profiles,workstations} from '../public/members.js';
import {reactions,createPicker,removeMatte} from '../public/reactions.js';
import {motionAsset} from '../src/office-service.mjs';

test('animation matte profiles clear pale backing without changing ink or hard-cutting the silhouette',async()=>{
  const profiles=JSON.parse(await fs.readFile('public/sprite-mattes.json','utf8'));
  assert.ok(profiles['doubao/motion/02']&&profiles['duet-pair-05']);
  for(const [name,[w,h,cut]] of Object.entries(profiles)){
    if(name.includes('/')){
      const [id,kind,clip]=name.split('/');
      assert.equal(kind,'motion');
      assert.ok(reactions[id][Number(clip)-1]);
    }else{
      const sheet=await fs.readFile('public/'+name+'.png');
      assert.deepEqual([w,h],[sheet.readUInt32BE(16),sheet.readUInt32BE(20)]);
    }
    assert.ok(cut>0&&cut<246);
    const rgba=new Uint8ClampedArray(256*4);
    for(let a=0;a<256;a++)rgba.set([226,196,246,a],4*a);
    removeMatte(rgba,cut);
    assert.equal(rgba[4*cut+3],0);
    assert.deepEqual([...rgba.slice(-4)],[226,196,246,255]);
    assert.equal(rgba[4*246+3],255);
    const mid=rgba[4*Math.round((246+cut)/2)+3];
    assert.ok(mid>120&&mid<135);
  }
});

test('profile reactions pair lines to clips and exhaust each character’s deck before repeating',()=>{
  assert.deepEqual(Object.keys(reactions).sort(),Object.keys(members).sort());
  const pick=createPicker(),last=new Map();
  for(let round=0;round<4;round++){
    const seen=new Map(Object.keys(members).map(id=>[id,new Set()]));
    for(let i=0;i<9;i++)for(const [id,clips] of seen){
      const {clip,line,title}=pick(id);
      assert.match(clip,/^0[1-9]$/);
      assert.notEqual(last.get(id),clip);
      assert.ok(!clips.has(clip)&&line&&title);
      assert.deepEqual(reactions[id][Number(clip)-1],[title,line]);
      last.set(id,clip);
      clips.add(clip);
    }
  }
});

test('gallery only serves numbered motion frames and validated playback timings',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'gallery-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const dir=path.join(root,'gpt');
  await fs.mkdir(path.join(dir,'motion','01'),{recursive:true});
  const get=params=>motionAsset(root,new URLSearchParams({id:'gpt',clip:'01',...params}));
  const write=clip=>fs.writeFile(path.join(dir,'manifest.json'),JSON.stringify({id:'gpt',clips:{emote01:clip}}));
  const clip={frames:['motion/01/1.png','motion/01/2.png'],ms:[120,90]};
  await write(clip);
  await fs.writeFile(path.join(dir,clip.frames[0]),'frame');
  assert.deepEqual(await get(),{frames:['1','2'],ms:clip.ms});
  assert.equal((await get({frame:'1'})).toString(),'frame');
  for(const params of [{id:'..'},{id:'constructor'},{frame:'0'},{frame:'../1'},{clip:'10'},{frame:'2'}]){
    assert.equal(await get(params),undefined);
  }
  for(const invalid of [{ms:[0,0]},{ms:[100]},{frames:['motion/01/1.png','../2.png']}]){
    await write({...clip,...invalid});
    assert.equal(await get(),undefined);
  }
});

test('each companion has a distinct desk and equipment in the shared atlas',()=>{
  assert.deepEqual(Object.keys(workstations).sort(),Object.keys(members).sort());
  const tiles=new Set(),equipment=new Set();
  for(const {tile:[x,y],gear,name} of Object.values(workstations)){
    assert.ok(name&&gear&&[0,512,1024].includes(x)&&[0,264,524,768].includes(y));
    tiles.add(x+','+y);
    equipment.add(gear);
  }
  assert.equal(tiles.size,Object.keys(members).length);
  assert.equal(equipment.size,tiles.size);
});

test('every companion has lore and a model guide, with a separate explanation for the intern',()=>{
  assert.deepEqual(Object.keys(profiles).sort(),Object.keys(members).sort());
  for(const [id,p] of Object.entries(profiles)){
    for(const field of ['title','greeting','story','habit','maker','model','example']){
      assert.ok(p[field]?.trim(),id+' missing '+field);
    }
    assert.ok(p.traits.length>0);
    if(id==='intern')assert.equal(p.url,undefined);
    else assert.equal(new URL(p.url).protocol,'https:');
  }
});

const base=+new Date(2026,5,1,10);
const start=(key,model=key)=>({kind:'start',key,model});
const end=key=>({kind:'done',key});
test('map model families without confusing tool names or missing price coverage',()=>{
  assert.deepEqual(['openai/o3','gpt-6','anthropic/claude-opus','gemini-4','grok-3','qwen3','kimi-k2','GLM-5','abab6','seed-2','DeepSeek-v4','step-5'].map(n=>family(n)),
    ['gpt','gpt','claude','gemini','grok','qwen','kimi','glm','minimax','doubao','deepseek','intern']);
  const {mapping}=preferences({mapping:{'Lab-01':'gpt'}});
  assert.equal(family('lab-01',mapping),'gpt');
  for(const change of [{enabled:'false'},{area:'delete'},{idlePetCount:9},{mapping:{x:'constructor'}},{__bogus:4}])
    assert.throws(()=>preferences(change));
});
test('desktop names default to visible and can be hidden independently of dialogue',()=>{
  assert.equal(new Office().settings.showNames,true);
  const config=new Office(preferences({showNames:false})).settings;
  assert.equal(config.showNames,false);
  assert.equal(config.dialogue,true);
  assert.throws(()=>preferences({showNames:'false'}));
});
test('Codex counts one task across responses, ignores late accounting after completion',()=>{
  const o=new Office(),state={};
  const send=(type,payload,offset)=>{
    const event=decode({type,payload},'Codex',state);
    if(event)o.event({...event,key:'thread'},base+offset);
  };
  send('event_msg',{type:'task_started',turn_id:'task'},0);
  send('turn_context',{model:'gpt-6.3'},10);
  for(let i=1;i<=5;i++)send('token_usage_record',{model:'gpt-6.3'},1000*i);
  const [pet]=o.snapshot(base+6000).pets;
  assert.equal(pet.count,1);assert.equal(pet.id,'gpt');assert.equal(pet.status,'work');
  send('event_msg',{type:'task_complete',turn_id:'task'},7000);
  send('event_msg',{type:'token_count'},7500);
  assert.equal(o.snapshot(base+8000).pets[0].action,'done');
  assert.equal(o.tasks.size,0);
});
test('Claude tool results continue the task and only an end turn closes it',()=>{
  const o=new Office(),state={};
  const events=[{type:'user',message:{content:'do not forward this'}},
    {type:'assistant',message:{model:'claude-opus',stop_reason:'tool_use'}},
    {type:'user',message:{content:[{type:'tool_result'}]}},
    {type:'assistant',message:{model:'claude-opus',stop_reason:'end_turn'}}];
  events.forEach((msg,i)=>{
    o.event({...decode(msg,'Claude Code',state),key:'private-session'},base+i*100);
    assert.equal(o.tasks.size,i===3?0:1);
  });
  const result=o.snapshot(base+500);
  assert.equal(result.pets[0].id,'claude');
  assert.equal(result.pets[0].action,'done');
  assert.doesNotMatch(JSON.stringify(result),/forward|private-session/);
});
test('no phantom concurrency for serial work, and delayed end does not close newer turn',()=>{
  const o=new Office();
  o.event(start('one','gpt'),base);
  o.event(end('one'),base+1000);
  o.event({...start('two','gpt'),turn:'b'},base+1200);
  o.event({...end('two'),turn:'a'},base+1300);
  assert.equal(o.count('gpt'),1);
  o.event(start('three','o3'),base+2000);
  assert.equal(o.snapshot(base+2500).pets[0].count,2);
  o.event(end('three'),base+3000);
  assert.equal(o.count('gpt'),1);
  assert.notEqual(o.snapshot(base+3100).pets[0].action,'busy');
});
test('wait and timeout never celebrate or count offline time',()=>{
  const o=new Office();
  o.event(start('gpt'),base);
  assert.equal(o.snapshot(base+15000).pets[0].status,'wait');
  assert.equal(o.snapshot(base+40000).pets[0].status,'idle');
  assert.equal(o.finish,null);
  assert.equal(o.stats[dayKey(base)].gpt,15000);
  o.event(start('gpt'),base+50000);
  assert.equal(o.snapshot(base+600000).pets[0].status,'idle');
  assert.equal(o.stats[dayKey(base)].gpt,15000);
});
test('merged active intervals split at local midnight',()=>{
  const o=new Office(), midnight=+new Date(2026,6,1);
  o.event(start('gpt'),midnight-4000);
  o.event(start('another','gpt'),midnight-1000);
  o.event(end('gpt'),midnight+1000);
  o.event(end('another'),midnight+5000);
  assert.deepEqual(o.stats,{'2026-06-30':{gpt:4000},'2026-07-01':{gpt:5000}});
});
test('handoff only starts for sequential work, from left to right, with cooldown',()=>{
  const o=new Office();
  o.event(start('gpt'),base);o.event(end('gpt'),base+100);
  o.event(start('claude'),base+1000);
  assert.deepEqual(o.snapshot(base+1001).pets.map(p=>p.action),['handoff','receive']);
  o.event(end('claude'),base+2000);
  o.event(start('gpt'),base+3000);o.event(end('gpt'),base+4000);
  o.event(start('claude'),base+5000);
  assert.ok(!o.snapshot(base+5000).pets.some(p=>p.action==='receive'));
  const pair=new Office();
  pair.event(start('gpt'),base);pair.event(start('claude'),base+200);
  pair.event(start('gpt'),base+300);
  assert.deepEqual(pair.snapshot(base+400).pets.map(p=>p.id),['gpt','claude']);
  pair.event(end('gpt'),base+500);pair.event(end('claude'),base+600);
  assert.deepEqual(pair.snapshot(base+601).pets.map(p=>p.action),['highfive','highfive']);
});
test('all scenarios run independently of actual mapping, user stats and crown',()=>{
  const o=new Office({mapping:{gpt:'kimi'}});
  o.event(start('gpt'),base);
  for(const scene of scenarios){
    const demo=preview('gpt','claude',scene,base,o.settings);
    assert.equal(demo.demo,scene);
    assert.equal(demo.pets[0].id,'gpt');
    assert.equal(demo.pets[0].action,scene==='join'?'start':scene);
  }
  assert.equal(o.snapshot(base).pets[0].id,'kimi');
  assert.deepEqual(o.stats,{});
  assert.throws(()=>preview('gpt','gpt','join',base,{}));
});
test('unknown models cannot win, ties retain the crown and empty days reset it',()=>{
  const rows=['gpt-6','claude','unknown'].map((model,i)=>({model,at:base+i,input:i===2?4:1,output:1,read:2,write:0,requests:1}));
  assert.equal(leaderboard(rows,{},base,base+3).crown,'gpt');
  assert.equal(leaderboard(rows,{},base,base+3,'claude').crown,'claude');
  assert.equal(leaderboard(rows,{},base+3,Infinity,'claude').crown,'');
});
test('watch nested JSONL, ignore history and assemble split writes',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'desk-watch-'));
  const file=path.join(root,'nested','run.jsonl');
  await fs.mkdir(path.dirname(file));
  const line=at=>JSON.stringify({type:'turn_context',payload:{model:'gpt-6.3'},timestamp:new Date(at).toISOString()})+'\n';
  await fs.writeFile(file,line(Date.now()-60000));
  const events=[];
  const stop=watchActivity(event=>events.push(event),[[root,'Codex']]);
  t.after(async()=>{stop();await fs.rm(root,{force:true,recursive:true});});
  await delay(150);
  const fresh=line(Date.now());
  await fs.appendFile(file,fresh.slice(0,15));
  await delay(80);assert.equal(events.length,0);
  await fs.appendFile(file,fresh.slice(15));
  for(let i=0;i<40&&!events.length;i++)await delay(50);
  assert.deepEqual(events.map(e=>e.model),['gpt-6.3']);
});

test('WorkBuddy follows the provider model during reasoning and tools, ignoring stale completion',()=>{
  const state={},o=new Office();
  const send=(e,at)=>{
    const event=decode(e,'WorkBuddy',state);
    if(event)o.event({...event,key:'WorkBuddy:'+state.session},base+at);
  };
  send({type:'message',role:'user',sessionId:'session',providerData:{conversationRequestId:'turn'}},0);
  send({type:'reasoning',providerData:{conversationRequestId:'turn',model:'deepseek-v4.1-flash',requestModelId:'balanced-model'}},34000);
  assert.equal(o.count('intern'),0);
  assert.equal(o.snapshot(base+80000).pets[0].status,'work');
  send({type:'function_call'},81000);
  send({type:'function_call_result'},82000);
  send({type:'acp-terminal-state',rootRequestId:'old',stopReason:'end_turn'},83000);
  assert.equal(o.count('deepseek'),1);
  send({type:'acp-terminal-state',rootRequestId:'turn',stopReason:'end_turn'},84000);
  send({type:'message',role:'assistant',providerData:{conversationRequestId:'turn',rawUsage:{}}},85000);
  assert.equal(o.tasks.size,0);
  assert.equal(o.snapshot(base+85000).pets[0].action,'done');
});

test('WorkBuddy reads numeric timestamps and closes a session even when the terminal line lacks a session ID',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'starmates-wb-'));
  const file=path.join(dir,'run.jsonl'),events=[];
  const append=e=>fs.appendFile(file,JSON.stringify({timestamp:Date.now(),...e})+'\n');
  await append({timestamp:Date.now()-5000,type:'reasoning',sessionId:'session',providerData:{model:'hy4'}});
  await append({timestamp:Date.now()-4000,type:'acp-terminal-state',stopReason:'end_turn'});
  const stop=watchActivity(e=>events.push(e),[[dir,'WorkBuddy']]);
  t.after(async()=>{stop();await fs.rm(dir,{force:true,recursive:true});});
  await delay(180);
  assert.equal(events.length,0);
  await append({type:'message',role:'user',sessionId:'session',providerData:{conversationRequestId:'new'}});
  await append({type:'reasoning',providerData:{model:'gemini-4-neon',conversationRequestId:'new'}});
  await append({type:'acp-terminal-state',requestId:'new',stopReason:'cancelled'});
  for(let i=0;i<50&&events.length<3;i++)await delay(50);
  assert.deepEqual(events.map(e=>e.kind),['start','activity','stop']);
  assert.equal(events[1].model,'gemini-4-neon');
  assert.ok(events.every(e=>e.key==='WorkBuddy:session'));
});

test('a quiet WorkBuddy tail retains the turn key past the two-minute watcher cleanup',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'starmates-quiet-'));
  const file=path.join(root,'active.jsonl'),events=[];
  await fs.writeFile(file,'');
  t.mock.timers.enable({apis:['Date','setInterval'],now:Date.now()+1000});
  const append=e=>fs.appendFile(file,JSON.stringify({timestamp:Date.now(),...e})+'\n');
  const stop=watchActivity(e=>events.push(e),[[root,'WorkBuddy']]);
  t.after(async()=>{stop();await fs.rm(root,{force:true,recursive:true});});
  await append({type:'reasoning',sessionId:'s',providerData:{conversationRequestId:'t',model:'deepseek'}});
  // The terminal alone cannot recover the session from the last 256 KiB.
  await append({type:'file-history-snapshot',padding:'x'.repeat(270000)});
  for(let i=0;i<50&&!events.length;i++)await delay(50);
  assert.equal(events[0]?.key,'WorkBuddy:s');
  await delay(100);
  t.mock.timers.tick(254000);
  await delay(100);
  await append({type:'acp-terminal-state',requestId:'t',stopReason:'end_turn'});
  for(let i=0;i<50&&events.length<2;i++)await delay(50);
  assert.deepEqual(events.map(e=>[e.key,e.kind,e.turn]),[
    ['WorkBuddy:s','activity','t'],['WorkBuddy:s','done','t']
  ]);
});

test('live Antigravity and WorkBuddy survive four-minute gaps but expire without progress',()=>{
  const o=new Office();
  for(const [source,model] of [['Antigravity','gemini-helium'],['WorkBuddy','hy4']])
    o.event({key:source,source,model,kind:'activity',running:true},base);
  for(let s=10;s<600;s+=10){
    const {pets}=o.snapshot(base+s*1000);
    assert.deepEqual(pets.map(p=>p.status),['work','work']);
    assert.deepEqual(pets.map(p=>p.sources[0]),['Antigravity','WorkBuddy']);
  }
  assert.deepEqual(o.snapshot(base+600000).pets.map(p=>p.status),['wait','wait']);
  assert.equal(o.snapshot(base+625000).pets[0].status,'idle');
  assert.equal(o.tasks.size,0);
  assert.equal(o.finish,null);
});

test('Codex, Claude and WorkBuddy stay at the same desk while thinking, even after weak updates',()=>{
  const cases=[
    ['Codex','gpt',
      {type:'turn_context',payload:{model:'gpt',turn_id:'t'}},
      {type:'response_item',payload:{type:'reasoning'}},
      {type:'event_msg',payload:{type:'token_count'}},
      {type:'event_msg',payload:{type:'task_complete',turn_id:'t'}}],
    ['Claude Code','claude',
      {type:'user',message:{content:'hello'}},
      {type:'assistant',message:{model:'claude',content:[{type:'thinking'}]}},
      {type:'assistant',message:{model:'claude',content:[{type:'text'}]}},
      {type:'assistant',message:{stop_reason:'end_turn'}}],
    ['WorkBuddy','deepseek',
      {type:'message',role:'user',providerData:{conversationRequestId:'t'}},
      {type:'reasoning',providerData:{model:'deepseek-v4'}},
      {type:'message',role:'assistant',status:'completed'},
      {type:'acp-terminal-state',requestId:'t',stopReason:'end_turn'}]
  ];
  for(const [source,id,start,thinking,usage,end] of cases){
    const o=new Office({idleToWaitSec:5,waitToIdleSec:5}),state={};
    const send=(s,e)=>o.event({...decode(e,source,state),key:source},base+s*1000);
    send(0,start);
    for(let s=30;s<=360;s+=30)assert.equal(o.snapshot(base+s*1000).pets[0].status,'work',source);
    send(361,thinking);
    const round=o.snapshot(base+361000).pets[0].round;
    send(362,usage);
    assert.equal(o.tasks.get(source).waitAt,base+961000);
    for(let s=390;s<=660;s+=30){
      const [p]=o.snapshot(base+s*1000).pets;
      assert.deepEqual([p.id,p.status,p.count,p.active,p.round],[id,'work',1,1,round],source);
    }
    send(661,end);
    assert.equal(o.tasks.size,0);
    assert.equal(o.snapshot(base+661001).pets[0].action,'done');
  }
});

test('explicit waits, cancellations, errors and fresh turns override thinking; historical hints stay short',()=>{
  const o=new Office(),state={};
  const send=(s,type,payload)=>o.event({...decode({type,payload},'Codex',state),key:'s'},base+s*1000);
  send(0,'turn_context',{model:'gpt',turn_id:'a'});
  send(1,'event_msg',{type:'agent_reasoning_delta'});
  send(2,'response_item',{type:'function_call',name:'wait_agent'});
  send(3,'event_msg',{type:'token_count'});
  assert.equal(o.snapshot(base+3000).pets[0].status,'wait');
  send(4,'response_item',{type:'function_call_output'});
  assert.equal(o.snapshot(base+45000).pets[0].status,'work');
  send(46,'event_msg',{type:'turn_aborted',turn_id:'a'});
  assert.equal(o.tasks.size,0);
  send(47,'turn_context',{model:'gpt',turn_id:'b'});
  assert.equal(decode({type:'event_msg',payload:{type:'agent_reasoning',turn_id:'a'}},'Codex',state),undefined);
  send(48,'event_msg',{type:'error',turn_id:'b'});
  assert.equal(o.tasks.size,0);
  o.event({kind:'start',key:'s',turn:'c',model:'gpt',running:true},base+49000);
  o.event({kind:'start',key:'s',turn:'d',model:'gpt'},base+50000);
  assert.equal(o.tasks.get('s').waitAt,base+65000);
  o.event({kind:'activity',key:'r',model:'gemini',running:true,restored:true},base+50000);
  assert.equal(o.tasks.get('r').waitAt,base+170000);
});

test('idle companions can be fixed independently and never mask real work',()=>{
  const o=new Office(preferences({idleFirst:'claude',idleSecond:'gemini',idlePetCount:2}));
  assert.deepEqual(o.snapshot(base).pets.map(p=>p.id),['claude','gemini']);
  o.event(start('live','gpt-4o'),base+100);
  assert.deepEqual(o.snapshot(base+1000).pets.map(p=>p.id),['gpt']);
  o.event(end('live'),base+1500);
  assert.deepEqual(o.snapshot(base+50000).pets.map(p=>p.id),['claude','gemini']);
  o.settings.idleFirst='';o.settings.idleSecond=o.shift[0];
  const ids=o.snapshot(base+51000).pets.map(p=>p.id);
  assert.equal(ids[1],o.shift[0]);assert.notEqual(ids[0],ids[1]);
  o.settings.idleFirst='intern';o.settings.idlePetCount=1;
  assert.equal(o.snapshot(base+170000).pets[0].id,'intern');
  assert.throws(()=>preferences({idleFirst:'constructor'}));
  assert.throws(()=>preferences({idleSecond:['claude']}));
});

test('paging keeps the current position, clamps on shrink and resets after filtering',async()=>{
  const {paginate,changePage}=await import('../public/paging.js');
  const items=Array.from({length:21},(_,i)=>i);
  assert.equal(paginate('test',items,['a']).rows.length,10);
  changePage('test',3);
  assert.deepEqual(paginate('test',items,['a']).rows,[20]);
  assert.equal(paginate('test',items.slice(0,17),['a']).offset,10);
  assert.equal(paginate('test',items,['b']).offset,0);
  assert.equal(paginate('test',[],['c']).controls,'');
});
