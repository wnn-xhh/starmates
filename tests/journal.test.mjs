import test from 'node:test';
import assert from 'node:assert/strict';
import {Office,preview,defaults} from '../src/state-engine.mjs';
import {decode} from '../src/watcher.mjs';
import {journalTotals,leaderboard,dayKey,members} from '../public/members.js';
import {reactions} from '../public/reactions.js';

const base=+new Date(2026,2,15,10);
const think={kind:'activity',model:'gpt',running:true,focus:'thinking'};

test('thinking spans merge per companion, split at midnight and exclude waiting and offline time',()=>{
  const o=new Office(),midnight=+new Date(2026,2,16);
  o.event({...think,key:'one'},midnight-8000);
  o.event({...think,key:'two'},midnight-3000);
  o.event({...think,key:'other',model:'claude'},midnight-1000);
  o.network(false,midnight+1000);
  const offline=o.snapshot(midnight+2000);
  assert.ok(offline.pets.every(p=>p.action==='reconnect'&&p.active));
  o.network(true,midnight+6000);
  assert.equal(o.snapshot(midnight+6000).pets[0].action,'thinking');
  o.event({key:'one',kind:'done'},midnight+7000);
  o.event({...think,key:'two',waiting:true},midnight+8000);
  o.event({key:'other',kind:'stop'},midnight+10000);
  o.tick(midnight+20000);
  assert.deepEqual(o.insights[dayKey(base)],{gpt:{thinking:8000,errors:0},claude:{thinking:1000,errors:0}});
  assert.deepEqual(journalTotals(o.insights,midnight,midnight+86400000),[
    {id:'gpt',thinking:3000,errors:0},{id:'claude',thinking:5000,errors:0}
  ]);
  assert.equal(journalTotals(o.insights,midnight-86400000,midnight+86400000)[0].thinking,11000);
});

test('Codex retries do not finish a turn, increment errors, leak text, or keep the thought clock running',()=>{
  const state={},o=new Office();
  const send=(s,type,fields={})=>{
    const e=decode({type:'event_msg',payload:{type,turn_id:'t',...fields}},'Codex',state);
    if(e)o.event({...e,key:'one'},base+s*1000);
    return o.snapshot(base+s*1000).pets[0];
  };
  o.event({...decode({type:'turn_context',payload:{turn_id:'t',model:'gpt'}},'Codex',state),key:'one'},base);
  const round=send(1,'agent_reasoning').round;
  assert.equal(send(2,'token_count').action,'thinking');
  assert.equal(send(5,'error',{message:'Reconnecting... 1/5'}).action,'reconnect');
  assert.equal(send(6,'stream_error').round,round);
  assert.equal(send(12,'agent_reasoning_delta').action,'thinking');
  send(14,'exec_command_begin');
  assert.equal(send(18,'error',{message:'private failure'}).action,'error');
  send(19,'error');
  assert.deepEqual(o.insights[dayKey(base)].gpt,{thinking:7000,errors:1});
  assert.equal(o.tasks.size,0);
  assert.doesNotMatch(JSON.stringify([o.insights,o.snapshot(base+20000)]),/private failure/);
});

test('assistant failures are counted once and do not terminate a parallel task',()=>{
  for(const [source,start,fail] of [
    ['WorkBuddy',{type:'reasoning',providerData:{model:'deepseek'}},{type:'acp-terminal-state',stopReason:'failed'}],
    ['Claude Code',{type:'assistant',message:{model:'claude',content:[{type:'thinking'}]}},{type:'assistant',isApiErrorMessage:true}],
  ]){
    const o=new Office(),s={};
    const event=decode(start,source,s);
    o.event({...event,key:'a'},base);
    o.event({...event,key:'b'},base);
    const end=decode(fail,source,s);
    o.event({...end,key:'a'},base+4500);
    o.event({...end,key:'a'},base+4600);
    const [pet]=o.snapshot(base+5000).pets;
    assert.deepEqual([pet.action,pet.active],['error',1]);
    assert.equal(o.snapshot(base+7500).pets[0].action,'thinking');
    assert.deepEqual(o.insights[dayKey(base)][pet.id],{thinking:7500,errors:1});
  }
});

test('the request board uses source request counts, not the number of log events or minute buckets',()=>{
  const row={input:1,output:0,read:0,write:0,at:base};
  const records=[{...row,model:'gpt',requests:6},{...row,model:'o3',requests:2},
    {...row,model:'claude',requests:5},{...row,model:'claude',at:base+500,requests:42}];
  const {list}=leaderboard(records,{},base,base+500);
  assert.deepEqual(list.map(r=>[r.id,r.requests]),[['gpt',8],['claude',5]]);
});

test('all 33 status previews select a matching character clip and a unique line',()=>{
  const lines=new Set();
  for(const id of Object.keys(members))for(const action of ['thinking','reconnect','error']){
    const [pet]=preview(id,id==='claude'?'gpt':'claude',action,base,defaults).pets;
    assert.equal(pet.action,action);
    assert.ok(reactions[id][pet.signalClip-1]);
    assert.ok(pet.line);
    lines.add(pet.line);
  }
  assert.equal(lines.size,33);
});

test('only the white dragon sends her scout, and recovery immediately ends the six-second patrol',()=>{
  const o=new Office();
  o.event({...think,key:'lead'},base);
  o.event({...think,key:'peer',model:'gemini'},base);
  o.network(false,base+1000);
  const {pets}=o.snapshot(base+1250);
  const captain=pets.find(p=>p.id==='gpt');
  assert.equal(captain.signalClip,1);
  assert.match(captain.line,/小龙/);
  assert.equal(captain.scout.reduce((total,[ms])=>total+ms,0),6000);
  assert.deepEqual([...new Set(captain.scout.map(([,clip])=>clip))],[1,3]);
  assert.ok(captain.scout.every(([ms,,cel])=>ms>0&&cel>=1&&cel<=5));
  assert.equal(pets.find(p=>p.id==='gemini').scout,undefined);
  const guard=o.snapshot(base+5000).pets.find(p=>p.id==='gpt');
  assert.equal(guard.line,'');
  assert.equal(guard.signalAt,captain.signalAt);
  o.network(true,base+5100);
  const back=o.snapshot(base+5200).pets.find(p=>p.id==='gpt');
  assert.equal(back.action,'thinking');
  assert.equal(back.scout,undefined);
});
