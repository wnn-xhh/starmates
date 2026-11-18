import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {DatabaseSync} from 'node:sqlite';
import {scanAgents} from './agents.mjs';

test('shared MiniMax and OpenCode requests count once, with both app views available',async t=>{
  const home=await fs.mkdtemp(path.join(os.tmpdir(),'tokenscope-agents-'));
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
