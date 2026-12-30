import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {watchAntigravity} from '../src/watcher.mjs';
import {antigravityActivity} from '../src/antigravity.mjs';
import {scanAgents} from '../src/agents.mjs';
import {officialAmount} from '../public/pricing.js';

// Synthetic protobuf fields. No real Antigravity conversation is needed.
function varint(n){
  const bytes=[];
  while(n>=128){bytes.push((n%128)+128);n=Math.floor(n/128);}
  return Buffer.from([...bytes,n]);
}
function message(fields){
  return Buffer.concat(Object.entries(fields).flatMap(([field,value])=>{
    if(typeof value==='number')return [varint(field*8),varint(value)];
    const b=Buffer.from(value);
    return [varint(field*8+2),varint(b.length),b];
  }));
}
test('Antigravity uses step time and exclusive input, deduplicates copies and resolves response aliases',async t=>{
  const home=await fs.mkdtemp(path.join(os.tmpdir(),'starmates-antigravity-'));
  t.after(()=>fs.rm(home,{recursive:true,force:true}));
  const scan=()=>scanAgents({home,roaming:home,local:home,apps:[],commands:new Set()});
  const file=path.join(home,'.gemini/antigravity/conversations/session.db');
  await fs.mkdir(path.dirname(file),{recursive:true});
  const db=new DatabaseSync(file);
  const time=message({1:1790000000,2:321000000});
  try{
    db.exec('CREATE TABLE steps(idx INTEGER PRIMARY KEY, metadata BLOB); CREATE TABLE gen_metadata(data BLOB)');
    const step=db.prepare('INSERT INTO steps(metadata) VALUES(?)');
    const gen=db.prepare('INSERT INTO gen_metadata VALUES(?)');
    for(const [i,name] of ['gemini-4-neon-h','gemini-4-helium','gemini-4-hydrogen-tiered-high','claude-opus-5-5-medium'].entries()){
      const usage=message({1:100+i,2:22,3:9,4:3,5:30000,7:'id'+i,9:5,10:4});
      gen.run(message({1:message({4:usage,17:message({2:usage}),19:name})}));
      step.run(message({1:time,9:usage}));
    }
    step.run(message({1:time,9:message({1:100,2:8,7:'extra',9:4,10:1})}));
    step.run(message({1:time}));
    step.run(Buffer.from([0x4a,0x80]));
    step.run(message({9:message({2:500})}));
  }finally{db.close();}
  const copy=path.join(home,'.gemini/antigravity-ide/conversations/copy.db');
  await fs.mkdir(path.dirname(copy),{recursive:true});
  await fs.copyFile(file,copy);
  const {events,sources}=await scan();
  const rows=[...events.values()];
  assert.equal(rows.length,5);
  assert.deepEqual(rows.map(r=>r.model),['gemini-4-neon','gemini-helium','gemini-4-hydrogen','claude-opus-5-5','gemini-4-neon']);
  assert.ok(rows.every(r=>r.source==='Antigravity'&&r.at===1790000000321&&r.requests===1));
  assert.deepEqual(rows.map(r=>r.output),[9,9,9,9,5]);
  assert.equal(rows[0].input,22);
  assert.equal(rows[0].read,30000);
  assert.equal(rows[0].write,3);
  assert.ok(rows.every(r=>officialAmount({...r,write:0})>0));
  assert.equal(sources.find(s=>s.name==='Antigravity').invalid,2);
  assert.equal((await scan()).events.size,5);
});

test('shared MiniMax and OpenCode requests count once, with both app views available',async t=>{
  const home=await fs.mkdtemp(path.join(os.tmpdir(),'starmates-agents-'));
  t.after(()=>fs.rm(home,{recursive:true,force:true}));
  const time=Date.now(),tokens={input:60,output:5,reasoning:0,cache:{read:40,write:0},total:105};
  async function database(file,setup){
    const location=path.join(home,file);
    await fs.mkdir(path.dirname(location),{recursive:true});
    const db=new DatabaseSync(location);
    try{setup(db);}finally{db.close();}
  }
  await database('.local/share/opencode/opencode.db',db=>{
    db.exec('CREATE TABLE message(id,time_created,data)');
    db.prepare('INSERT INTO message VALUES(?,?,?)').run('call',time,JSON.stringify({role:'assistant',modelID:'M',tokens,cost:0.01}));
  });
  await database('.minimax/sqlite.db',db=>{
    db.exec('CREATE TABLE token_usage(id,turn_id,framework_type,ts,model,input_tokens,cache_read_tokens,cache_write_tokens,output_tokens,reasoning_tokens,cost_usd,raw)');
    db.prepare('INSERT INTO token_usage VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(1,'call','opencode',time,'M',60,40,0,5,0,0.01,JSON.stringify(tokens));
  });
  const result=await scanAgents({home,roaming:home,local:home,apps:[],commands:new Set()});
  assert.equal(result.events.size,1);
  const [event]=result.events.values();
  assert.deepEqual([event.source,event.via,event.input,event.read,event.output,event.charges.USD],['MiniMax Agent','OpenCode',60,40,5,0.01]);
  assert.equal(result.sources.find(s=>s.name==='OpenCode').shared,1);
});

test('Antigravity sees a live Gemini step in WAL before token usage and closes on executor completion',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'starmates-live-'));
  const db=new DatabaseSync(path.join(dir,'one.db'));
  db.exec('PRAGMA journal_mode=WAL;CREATE TABLE steps(idx INTEGER PRIMARY KEY,status INTEGER,metadata BLOB);CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY,data BLOB);CREATE TABLE executor_metadata(idx INTEGER PRIMARY KEY,data BLOB)');
  const events=[];
  const stop=watchAntigravity(e=>events.push(e),[dir]);
  t.after(async()=>{stop();db.close();await fs.rm(dir,{force:true,recursive:true});});
  const write=(idx,status,at)=>db.prepare('INSERT OR REPLACE INTO steps VALUES(?,?,?)').run(idx,status,message({
    1:message({1:Math.floor(at/1000),2:at%1000*1e6}),11:1557
  }));
  const wait=async kind=>{
    for(let i=0;i<110&&!events.some(e=>e.kind===kind);i++)await delay(50);
    assert.equal(events.at(-1)?.kind,kind);
  };
  write(1,3,Date.now()-900000);
  db.prepare('INSERT INTO gen_metadata VALUES(1,?)').run(message({1:message({4:message({1:1557}),19:'gemini-4-helium'})}));
  await delay(200);
  assert.equal(events.length,0);
  write(2,8,Date.now());
  await wait('activity');
  assert.equal(events[0].running,true);
  assert.equal(events[0].model,'gemini-helium');
  db.exec('BEGIN; UPDATE steps SET status=3 WHERE idx=2');
  db.prepare('INSERT INTO executor_metadata VALUES(1,?)').run(message({1:4,3:2}));
  db.exec('COMMIT');
  await wait('done');
  assert.equal(events[0].key,events.at(-1).key);
  await delay(250);
  assert.deepEqual(events.map(e=>e.kind),['activity','done']);
});

test('Antigravity can use the selected model without generator or billing metadata',()=>{
  const db=new DatabaseSync(':memory:');
  try{
    db.exec('CREATE TABLE steps(idx INTEGER PRIMARY KEY,metadata BLOB);CREATE TABLE executor_metadata(idx INTEGER PRIMARY KEY,data BLOB)');
    db.prepare('INSERT INTO steps VALUES (1,?)').run(message({1:message({1:1790000000}),8:message({1:1790000065}),11:123}));
    db.prepare('INSERT INTO executor_metadata VALUES (1,?)').run(message({10:message({1:message({1:123,28:'gemini-4-neon-high'})})}));
    const latest=antigravityActivity(db);
    assert.equal(latest.model,'gemini-4-neon-high');
    assert.equal(latest.at,1790000065000);
  }finally{db.close();}
});

test('Antigravity closes a long generation when step and executor finish in separate commits',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'starmates-thinking-'));
  const db=new DatabaseSync(path.join(dir,'thinking.db'));
  db.exec('PRAGMA journal_mode=WAL;CREATE TABLE steps(idx INTEGER PRIMARY KEY,status INTEGER,metadata BLOB);CREATE TABLE executor_metadata(idx INTEGER PRIMARY KEY,data BLOB)');
  const events=[];
  const stop=watchAntigravity(e=>events.push(e),[dir]);
  t.after(async()=>{stop();db.close();await fs.rm(dir,{force:true,recursive:true});});
  // A restored live step still has its original start timestamp at completion.
  const at=Date.now()-75000;
  db.prepare('INSERT INTO steps VALUES(1,8,?)').run(message({1:message({1:Math.floor(at/1000)}),11:1557}));
  for(let i=0;i<110&&!events.length;i++)await delay(50);
  assert.equal(events[0]?.running,true);
  db.exec('UPDATE steps SET status=3 WHERE idx=1');
  await delay(350);
  db.prepare('INSERT INTO executor_metadata VALUES(1,?)').run(message({1:4,3:1}));
  for(let i=0;i<110&&events.length===1;i++)await delay(50);
  assert.deepEqual(events.map(e=>e.kind),['activity','done']);
  assert.equal(events[0].key,events[1].key);
});
