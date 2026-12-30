import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('deduplicates response and context counters across a compaction and a repeated scan', async t => {
  const tmp=await fs.mkdtemp(path.join(os.tmpdir(),'starmates-collector-'));
  t.after(()=>fs.rm(tmp,{recursive:true,force:true}));
  const previous={CODEX_HOME:process.env.CODEX_HOME,CLAUDE_CONFIG_DIR:process.env.CLAUDE_CONFIG_DIR};
  t.after(()=>{ for(const [key,value] of Object.entries(previous)) {
    if(value===undefined)delete process.env[key];else process.env[key]=value;
  }});
  process.env.CODEX_HOME=tmp;
  process.env.CLAUDE_CONFIG_DIR=tmp;
  const dir=path.join(tmp,'sessions'), log=path.join(dir,'sample.jsonl');
  await fs.mkdir(dir);
  const {collect:read}=await import('../src/collector.mjs');
  const collect=()=>read({includeAgents:false});
  const at='2026-11-18T00:00:00Z';
  const usage={input_tokens:100,cached_input_tokens:60,output_tokens:20,total_tokens:120};
  const line=(type,payload)=>JSON.stringify({timestamp:at,type,payload})+'\n';
  const response=(id,total)=>line('token_usage_record',{thread_id:'thread',response_id:id,usage,thread_token_usage:{total_tokens:total}});
  const context=total=>line('event_msg',{type:'token_count',info:{total_token_usage:{total_tokens:total},last_token_usage:usage}});
  const largeResult=line('response_item',{text:'示例'.repeat(200000)});
  await fs.writeFile(log,line('session_meta',{id:'thread'})+largeResult+line('turn_context',{model:'sample'})+
    response('one',120)+context(120)+response('two',240)+context(132)+context(132));
  const third=response('three',360);
  await fs.appendFile(log,third.slice(0,45));
  assert.equal((await collect()).records[0].requests,2);
  assert.equal((await collect()).records[0].requests,2);
  await fs.appendFile(log,third.slice(45));
  const [row]=(await collect()).records;
  assert.deepEqual([row.requests,row.input,row.read,row.output],[3,120,180,60]);
  // Legacy-only sessions and repeated Claude message fragments count once each.
  await fs.writeFile(path.join(dir,'old.jsonl'),line('session_meta',{id:'old'})+context(120)+context(120));
  const claudeDir=path.join(tmp,'projects');
  await fs.mkdir(claudeDir);
  const msg=output=>JSON.stringify({type:'assistant',timestamp:at,message:{id:'same',model:'Claude',usage:{input_tokens:5,cache_read_input_tokens:3,cache_creation_input_tokens:2,output_tokens:output}}})+'\n';
  await fs.writeFile(path.join(claudeDir,'messages.jsonl'),msg(4)+msg(7));
  const result=await collect();
  const claude=result.records.find(r=>r.model==='Claude');
  assert.deepEqual([claude.requests,claude.input,claude.read,claude.write,claude.output],[1,5,3,2,7]);
  assert.equal(result.records.reduce((a,r)=>a+r.requests,0),5);
});
