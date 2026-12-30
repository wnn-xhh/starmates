import test from 'node:test';
import assert from 'node:assert/strict';
import {Office} from '../src/state-engine.mjs';
import {decode,activityKey} from '../src/watcher.mjs';

const base=Date.UTC(2026,0,1,9);
function setup(config={}){
  const office=new Office(config,{},()=>0.3);
  const event=(ms,key,kind='start',extra={})=>office.event({key,kind,source:'Codex',...(!['stop','error','done'].includes(kind)&&{model:'gpt'}),...extra},base+ms);
  const pet=(ms,id='gpt')=>office.snapshot(base+ms).pets.find(p=>p.id===id);
  return {office,event,pet};
}
test('twenty calls count once, four simultaneous tasks reach level four and the counter is unbounded',()=>{
  const {event,pet}=setup();
  for(let i=0;i<20;i++)event(i,'a','activity',{turn:'turn'});
  assert.deepEqual([pet(21).count,pet(21).level],[1,1]);
  for(const key of ['b','c','d'])event(25,key);
  const a=pet(26);assert.deepEqual([a.active,a.level],[4,4]);
  event(30,'e');assert.equal(pet(31).active,5);assert.equal(pet(32).level,4);
  assert.equal(pet(32).item,a.item);
});
test('different clients need explicit shared execution evidence to coalesce',()=>{
  const {event,pet,office}=setup();
  event(0,'a','start',{execution:'shared',turn:'codex'});
  event(1,'b','activity',{execution:'shared',source:'WorkBuddy',turn:'wb'});
  const p=pet(2);assert.equal(p.count,1);assert.equal(p.sources.length,2);
  assert.ok(!JSON.stringify(p).includes('shared'));
  event(3,'c','activity',{source:'WorkBuddy'});assert.equal(pet(3).count,2);
  event(4,'b','done',{execution:'shared',source:'WorkBuddy',turn:'wb'});
  event(5,'a','activity',{execution:'shared'});
  assert.equal(office.tasks.size,1);
});
test('waiting parent, two independent branches, and a separately active parent',()=>{
  const {office,pet}=setup(),state={};
  function send(t,e){
    const d=decode(e,'Codex',state);
    if(d)office.event({...d,key:activityKey(d,'Codex',state.session)},base+t);
  }
  send(0,{type:'session_meta',payload:{id:'s'}});
  send(1,{type:'turn_context',payload:{model:'gpt',turn_id:'root'}});
  send(2,{type:'response_item',payload:{type:'function_call',name:'wait_agent'}});
  for(const subtask_id of ['one','two','two'])send(3,{type:'turn_context',payload:{subtask_id,model:'gpt',turn_id:subtask_id}});
  send(4,{type:'event_msg',payload:{type:'token_count'}});
  assert.deepEqual([pet(5).active,pet(5).waiting,pet(5).level],[2,1,2]);
  send(6,{type:'response_item',payload:{type:'function_call_output'}});
  assert.equal(pet(7).active,3);
  send(8,{type:'event_msg',payload:{type:'task_complete',subtask_id:'one',turn_id:'one'}});
  assert.equal(pet(9).active,2);
  assert.equal(office.finish,null);
});
test('Claude sidechain model and terminal never leak into the parent session',()=>{
  const {office,pet}=setup(),s={};
  for(const [index,e] of [
    {type:'assistant',sessionId:'s',message:{model:'claude',content:[{type:'tool_use',name:'Agent'}]}},
    {type:'assistant',sessionId:'s',agentId:'a',isSidechain:true,message:{model:'gpt'}},
    {type:'assistant',sessionId:'s',agentId:'a',isSidechain:true,message:{model:'gpt',stop_reason:'end_turn'}},
    {type:'user',sessionId:'s',message:{content:[{type:'tool_result'}]}}
  ].entries()){
    const d=decode(e,'Claude Code',s);office.event({...d,key:activityKey(d,'Claude Code',s.session)},base+index);
    if(index===1){assert.equal(pet(1).active,1);assert.equal(pet(1,'claude').waiting,1);}
  }
  assert.equal(pet(4,'claude').active,1);assert.equal(office.tasks.size,1);
});
test('equipment drops after 15s without extending the deadline, all-wait holds tier',()=>{
  const {event,pet}=setup({idleToWaitSec:90});
  for(let i=0;i<4;i++)event(0,''+i);
  event(100,'0','done');event(500,'1','error');
  assert.equal(pet(501).active,2);assert.equal(pet(501).action,'error');
  assert.equal(pet(15099).level,4);assert.equal(pet(15100).level,2);
  event(15200,'2','activity',{waiting:true});event(15300,'3','activity',{waiting:true});
  const p=pet(32000);assert.deepEqual([p.active,p.waiting,p.level,p.status],[0,2,2,'wait']);
  event(32001,'2','activity');assert.equal(pet(32002).level,1);
});
test('waiting, finish, rest, resume and exit retain the right item and cancel stale timers',()=>{
  const {event,pet}=setup({doneToLeaveSec:45});
  event(1,'a');const first=pet(10);
  event(100,'a','done');assert.equal(pet(103).phase,'finishing');
  event(200,'b');assert.equal(pet(202).round,first.round);assert.equal(pet(202).action,'');
  event(300,'b','done');assert.equal(pet(4700).phase,'rest');
  event(6000,'a');assert.equal(pet(6001).item,first.item);assert.equal(pet(6001).leave,0);
  event(7000,'a','done');let leave=pet(7001).leave-base;
  assert.equal(pet(leave).level,0);event(leave+1,'b');
  assert.notEqual(pet(leave+2).round,first.round);assert.notEqual(pet(leave+2).item,first.item);
});
test('late model correction, historical records and remapping cannot forge arrival, handoff or work',()=>{
  const {office,event,pet}=setup();
  event(0,'x','start',{model:'claude'});event(1,'x','done');
  event(2,'y','start',{model:''});event(100,'y','activity');
  assert.equal(office.tasks.get('y').start,base+2);
  assert.equal(pet(100).action,'');assert.equal(pet(100,'intern'),undefined);
  event(101,'historic','recent',{model:'gemini'});
  assert.equal(pet(101,'gemini'),undefined);
  office.settings.mapping={gpt:'qwen'};office.remap(base+15101);
  assert.equal(pet(15101,'qwen').status,'wait');
  assert.equal(office.tasks.get('y').waitAt,base+15100);
});
test('timeouts, interruptions and delayed terminal duplicates never start a second finish',()=>{
  const {event,pet,office}=setup({minStaySec:0,doneToLeaveSec:1});
  event(0,'a','start',{turn:'a'});event(1,'a','stop',{turn:'a'});
  assert.equal(pet(2).level,0);
  event(3,'a','start',{turn:'b'});event(4,'a','done',{turn:'b'});
  event(5,'a','activity',{turn:'b'});assert.equal(office.tasks.size,0);
  assert.equal(pet(7).leave,base+1004);
  assert.equal(pet(1004)?.level||0,0);
  event(2000,'a','start',{turn:'c'});pet(18000);pet(43000);
  assert.equal(office.desks.size,0);assert.equal(office.tasks.size,0);
});

test('late Codex terminal does not silence the new turn or turn a usage refresh into a start',()=>{
  const state={};
  const msg=(type,turn_id)=>decode({type:'event_msg',payload:{type,turn_id}},'Codex',state);
  msg('task_started','old');msg('task_started','new');
  assert.equal(msg('task_complete','old'),undefined);
  assert.equal(msg('token_count').turn,'new');
  assert.equal(msg('task_complete','new').kind,'done');
  assert.equal(msg('token_count'),undefined);
});
