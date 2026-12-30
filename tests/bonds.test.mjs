import test from 'node:test';
import assert from 'node:assert/strict';
import {Office,preview} from '../src/state-engine.mjs';
import {pairs,pairing} from '../public/pairs.js';
import {dayKey} from '../public/members.js';
import {Bonds,gifts} from '../src/bonds.mjs';
import {episodes} from '../src/episodes.mjs';

const base=+new Date(2026,9,1,10);
const minute=60000,day=24*60*minute;
const event=(o,ms,key,model,kind='start',extra={})=>o.event({key,model,kind,running:true,...extra},base+ms);
const pair=pairing('claude','gpt');
const record=o=>o.bonds.rows[pair.id];

test('recording boundaries freeze points and receipts, but not work, visits or unlocked stories',()=>{
  const o=new Office();
  event(o,0,'a','gpt');event(o,200,'b','claude');
  const m=o.snapshot(base+1200).meeting;
  o.bonds.offered(m);
  o.setRecording(false,base+2200);
  assert.equal(record(o).ms,2000);
  assert.equal(o.meeting,m);
  o.setRecording(true,base+3500);
  assert.equal(o.bonds.complete(m.start,m.end+1),false);
  o.tick(base+5500);
  assert.equal(record(o).ms,4000);
  assert.equal(o.stats[dayKey(base)].gpt,5500);
  const stored=new Bonds();
  for(let i=0;i<4;i++)stored.earn(pair,base+i*day,60*minute,0);
  const paused=new Office({recordBonds:false},{},Math.random,stored.rows);
  const before=structuredClone(paused.bonds.summary());
  event(paused,0,'a','gpt');event(paused,100,'b','claude');
  assert.ok(paused.snapshot(base+200).meeting);
  event(paused,500,'a','gpt','done');event(paused,700,'b','claude','done');
  assert.deepEqual(paused.bonds.summary(),before);
  assert.ok(paused.bonds.story(pair.id));
  assert.equal(paused.bonds.dirty,false);
});
test('a handoff crossing a disabled recording interval cannot create a relationship',()=>{
  const o=new Office({recordBonds:false});
  event(o,0,'a','gpt');event(o,500,'a','gpt','done');
  o.setRecording(true,base+900);
  event(o,1000,'b','claude');
  assert.equal(record(o),undefined);
  assert.equal(o.meeting.kind,'handoff');
});

test('merged spans count overlapping families once, even in quiet and hidden mode',()=>{
  const o=new Office({paused:true,visits:'off',enabled:false});
  o.suspended=true;
  event(o,0,'one','gpt');event(o,1000,'two','gpt');event(o,2000,'three','claude');
  event(o,3000,'four','kimi');
  event(o,4000,'one','gpt','done');
  event(o,62000,'two','gpt','start',{waiting:true});
  o.tick(base+63000);o.tick(base+63000);
  assert.equal(record(o).ms,60000);
  assert.equal(record(o).points,1);
  assert.equal(o.bonds.rows['gpt-kimi'].ms,59000);
  assert.equal(o.bonds.rows['claude-kimi'].ms,60000);
  assert.equal(record(o).count,0);
  o.tick(base+500000);
  assert.equal(record(o).ms,60000);
  assert.equal(o.tasks.size,0);
});
test('waiting, stale sessions, recent bills, unrecognised models and an idle cast cannot create relationships',()=>{
  const o=new Office({idlePetCount:2,idleFirst:'gpt',idleSecond:'claude'});
  o.snapshot(base);o.nextVisit=base+10;o.snapshot(base+10);
  event(o,200,'g','gpt');event(o,300,'c','claude','recent');
  event(o,400,'w','kimi','start',{waiting:true});
  event(o,500,'a','unknown');event(o,600,'r','gemini','start',{restored:true});
  o.tick(base+2000);
  assert.deepEqual(o.bonds.rows,{});
  event(o,2100,'a','claude','update');o.tick(base+3300);
  assert.equal(record(o).ms,1200);
  assert.equal(o.bonds.rows['gpt-intern'],undefined);
  event(o,3400,'i','intern');o.tick(base+3600);
  assert.equal(o.bonds.rows['gpt-intern'].ms,200);
});
test('only real sequential work within the configured window earns handoff, with cooldown',()=>{
  const o=new Office({visits:'off'});
  event(o,0,'a','gpt');event(o,1000,'a','gpt','done');
  event(o,2000,'b','claude');event(o,2000,'b','claude');
  assert.equal(record(o).points,2);assert.equal(record(o).ms,0);
  event(o,3000,'b','claude','done');
  event(o,4000,'a','gpt');event(o,5000,'a','gpt','done');
  event(o,6000,'b','claude');
  assert.equal(record(o).points,4);
  assert.equal(record(o).first,dayKey(base));
  const other=new Office({handoffWindowSec:0});
  event(other,0,'a','gpt');event(other,1000,'a','gpt','done');
  event(other,2000,'b','claude');
  assert.equal(record(other),undefined);
});
test('completion credits once without automatic visits and never for aborted work',()=>{
  const o=new Office({visits:'off'});
  event(o,0,'a','gpt');event(o,200,'b','claude');
  event(o,1000,'a','gpt','done');event(o,2100,'b','claude','done');
  event(o,2200,'b','claude','done');
  assert.equal(record(o).points,3);assert.equal(record(o).ms,800);
  assert.equal(record(o).count,0);
});
test('only a finished, acknowledged desktop performance can be counted, once',()=>{
  const o=new Office();
  event(o,0,'a','gpt');event(o,200,'b','claude');
  const m=o.snapshot(base+1200).meeting;
  o.bonds.offered(m);o.bonds.offered(m);
  assert.equal(o.bonds.complete(m.start,m.end-1),false);
  o.snapshot(m.end);
  assert.equal(o.bonds.complete(m.start,m.end+15),true);
  assert.equal(o.bonds.complete(m.start,m.end+60),false);
  o.invite('chat','gpt','claude',m.end+70);
  const cancelled=o.meeting;
  o.bonds.offered(cancelled);o.cancelVisit();
  assert.equal(o.bonds.complete(cancelled.start,cancelled.end),false);
  preview('gpt','claude','celebrate',base,{});
  assert.equal(record(o).count,1);
});
test('day boundaries, bonus caps, light and heavy schedules, restart and read-only replays',()=>{
  const slow=new Bonds(),fast=new Bonds(),midnight=+new Date(2026,9,2);
  slow.work(new Map([['gpt',midnight+minute],['claude',midnight+minute]]),midnight-minute);
  assert.equal(slow.rows[pair.id].points,2);
  assert.equal(slow.rows[pair.id].today,1);
  assert.equal(slow.rows[pair.id].first,dayKey(midnight-1));
  for(let i=0;i<20;i++)slow.milestone('gpt','claude',midnight+minute+i,'handoff');
  assert.equal(slow.rows[pair.id].bonus,10);
  const light=new Bonds();
  for(let i=0;i<14;i++){
    light.earn(pair,base+i*day,15*minute,0);
    if(i<4)fast.earn(pair,base+i*day,4*60*minute,0);
    assert.equal(!!light.story(pair.id),i===13);
    assert.equal(!!fast.story(pair.id),i>=3);
  }
  const restored=new Bonds(JSON.parse(JSON.stringify(fast.rows)));
  assert.deepEqual(restored.rows,fast.rows);
  const old=JSON.stringify(restored.rows);
  assert.equal(restored.story(pair.id).badge,'金杯与红茶');
  assert.equal(restored.story('constructor'),undefined);
  assert.equal(restored.story('gpt-intern'),undefined);
  assert.equal(JSON.stringify(restored.rows),old);
  restored.earn(pair,base+30*day,minute,0);
  assert.equal(restored.rows[pair.id].unlocked,fast.rows[pair.id].unlocked);
});
test('all 55 pairs have unique stories, badges and working gifts, team and celebration variants',()=>{
  const all=Object.values(episodes);
  assert.equal(all.length,55);
  assert.equal(new Set(all.map(e=>e.badge)).size,55);
  assert.equal(new Set(all.flatMap(e=>e.lines)).size,165);
  for(const p of pairs){
    const o=new Office();
    assert.equal(o.bonds.story(p.id),undefined);
    for(let i=0;i<4;i++)o.bonds.earn(p,base+i*day,60*minute,0);
    assert.equal(o.bonds.story(p.id).title,p.story);
    assert.equal(o.bonds.level(p.b,p.a),5);
    for(const [from,to] of [[p.a,p.b],[p.b,p.a]]){
      for(const kind of ['snack','help','highfive']){
        o.invite(kind,from,to,base);
        const m=o.meeting;
        assert.ok(m.lines.length===2&&m.lines.every(Boolean));
        if(kind==='snack')assert.equal(m.gift,gifts[from][0]);
        else assert.ok(m.beats.every(b=>b.feature&&b.enter<b.hold&&b.hold<b.exit));
        o.cancelVisit();
      }
    }
  }
});
