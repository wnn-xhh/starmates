import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {members} from '../public/members.js';
import {reactions} from '../public/reactions.js';
import {pairs,pairing,encounter,moments} from '../public/pairs.js';
import {Office,preview} from '../src/state-engine.mjs';

const now=1800000000000;
const ids=Object.keys(members);
test('the roster contains all 55 canonical pairs with 110 openings and 55 fully scripted pairs',()=>{
  assert.equal(pairs.length,55);
  assert.equal(pairs.filter(p=>p.tier==='full').length,55);
  assert.equal(new Set(pairs.map(p=>p.moves.join(''))).size,55);
  assert.equal(new Set(pairs.map(p=>p.name)).size,55);
  for(const id of ids){
    assert.equal(pairing(id,id),undefined);
    assert.equal(pairs.filter(p=>p.a===id||p.b===id).length,10);
  }
  for(const p of pairs){
    assert.equal(p.id,[p.a,p.b].sort().join('-'));
    assert.ok(p.a!==p.b&&members[p.a]&&members[p.b]);
    assert.equal(pairing(p.b,p.a),p);
    assert.ok(['tea','board','cart','party','printer','snacks'].includes(p.facility));
    for(const key of ['nick','open','moves'])assert.ok(p[key].length===2&&p[key].every(Boolean));
    assert.ok(p.action&&p.prop);
    assert.equal(p.tier,'full');
    assert.ok(p.story);
    for(const scene of Object.keys(moments)){
      const parts=p.scripts[scene];
      assert.ok(parts.length===2&&parts.every(d=>d.length===2&&d.every(Boolean)));
    }
  }
});
test('660 scene directions also work without facilities and use the actual speaker clips',()=>{
  for(const {a,b,id} of pairs)for(const scene of Object.keys(moments)){
    const fwd=encounter(scene,a,b),rev=encounter(scene,b,a);
    assert.notDeepEqual(fwd.lines,rev.lines);
    for(const [from,to] of [[a,b],[b,a]]){
      for(const facilities of [true,false]){
        const s=preview(from,to,scene,now,{facilities,visits:'off'});
        const m=s.meeting;
        assert.equal(m.pairId,id);
        assert.deepEqual([m.from,m.to,m.scene],[from,to,scene]);
        assert.deepEqual(s.pets.map(p=>p.id),[from,to]);
        assert.equal(m.lines.length,2);
        assert.ok(m.lines.every(line=>line&&!/undefined|[{}]/.test(line)));
        for(const [i,beat] of m.beats.entries()){
          if(m.personal)assert.ok(beat.cue&&beat.feature);
          assert.ok(beat.enter<beat.hold&&beat.hold<beat.exit&&beat.exit<5720);
          for(const n of m.personal?[beat.cue,beat.feature,beat.response].filter(Boolean):[beat.cue,beat.response])
            assert.ok(reactions[i?to:from][n-1]);
        }
        if(scene==='help')assert.equal(s.pets[1].active,3);
      }
    }
  }
});
const send=(o,model,t,kind='start',key=model)=>o.event({model,key,kind,running:true},now+t);
test('new arrival speaks first, a quieter desk offers help, farewell yields to simultaneous completion',()=>{
  const o=new Office();
  send(o,'gpt',0);send(o,'claude',200);
  const join=o.snapshot(now+201).meeting;
  assert.deepEqual([join.scene,join.from,join.to],['join','claude','gpt']);
  send(o,'claude',8100,'start','second');send(o,'claude',8300,'start','third');
  const help=o.snapshot(now+8400).meeting;
  assert.deepEqual([help.scene,help.from,help.to],['help','gpt','claude']);
  send(o,'claude',16100,'done','third');send(o,'claude',16150,'done','second');
  send(o,'claude',16200,'done');
  const bye=o.snapshot(now+16300).meeting;
  assert.deepEqual([bye.scene,bye.from,bye.to],['farewell','claude','gpt']);
  send(o,'gpt',16400,'done');
  const end=o.snapshot(now+16500).meeting;
  assert.equal(end.scene,'celebrate');
  assert.equal(end.pairId,bye.pairId);
  assert.ok(!o.snapshot(now+24500).meeting);
});
test('idle chat creates no work and does not affect a real office during previews',()=>{
  const o=new Office({idlePetCount:2,idleFirst:'grok',idleSecond:'doubao',visits:'playful'},{},()=>.8);
  o.snapshot(now);
  o.nextVisit=now+500;
  const idle=o.snapshot(now+500).meeting;
  assert.equal(idle.scene,'chat');
  assert.equal(idle.pairId,'doubao-grok');
  preview('gpt','claude','chat',now+750,{});
  assert.equal(o.meeting,idle);
  assert.equal(o.tasks.size,0);
  assert.deepEqual(o.stats,{});
});

test('a tea break and a snack use the right props, never the letter cart',()=>{
  assert.equal(encounter('help','claude','gpt').kind,'tea');
  assert.equal(encounter('help','deepseek','intern').kind,'snack');
  assert.equal(encounter('handoff','claude','gpt').kind,'handoff');
  assert.equal(encounter('farewell','claude','gpt').beats[0].feature,9);
});

test('every chat has a dedicated two-person sequence in both seat orders',()=>{
  let count=0;
  for(const p of pairs){
    const n=12;
    const png=readFileSync('public/duet-pair-'+String(p.number).padStart(2,'0')+'.png');
    assert.equal(png.readUInt32BE(16),416*4);
    assert.equal(png.readUInt32BE(20),240*n/4);
    count+=n;
    for(const [from,to] of [[p.a,p.b],[p.b,p.a]]){
      const {duet:d}=preview(from,to,'chat',now,{}).meeting;
      assert.equal(d.pair,p.number);
      assert.equal(d.left,p.a);
      assert.equal(d.reverse,false);
      assert.equal(d.times.length,n);
      assert.ok(d.times.every((t,i)=>t>(d.times[i-1]??0)&&t<d.until));
      assert.ok(d.times[0]>=1880&&d.until<=5720);
      assert.ok(d.times.every((t,i)=>(d.times[i+1]??d.until)-t>=160));
    }
  }
  assert.equal(count,660);
});

test('all 660 exchanges are independently authored, with valid reactions for both speakers',()=>{
  const exchanges=new Set(),stories=new Set(),lines=new Set();
  for(const p of pairs){
    stories.add(p.story);
    assert.deepEqual(p.open,p.scripts.chat.map(([line])=>line));
    for(const scene of Object.keys(moments)){
      for(const [k,[from,to]] of [[p.a,p.b],[p.b,p.a]].entries()){
        const m=encounter(scene,from,to);
        const familiar=encounter(scene,from,to,2);
        const daily={tea:'tea',board:'join',cart:'handoff',party:'highfive',printer:'print',snacks:'snack'};
        assert.equal(m.kind,({help:p.help[k],celebrate:'highfive',chat:daily[p.facility]})[scene]??scene);
        for(const line of m.lines)lines.add(line);
        assert.ok(m.lines.every(s=>s.trim()&&!s.includes('@')));
        assert.deepEqual(familiar.lines,p.scripts[scene][k].map((line,i)=>line.replaceAll('@',p.nick[k^i])));
        exchanges.add(m.lines.join('|'));
        if(scene==='chat')continue;
        assert.match(p.cues[scene][k],/^[1-9]{4}$/);
        assert.equal(m.beats.map(b=>String(b.cue)+b.response).join(''),p.cues[scene][k]);
        for(const [i,actor] of [from,to].entries()){
          const role=m.beats[i];
          for(const key of ['cue','response',...(m.personal?['feature']:[])])
            assert.ok(reactions[actor][role[key]-1],p.name+' '+scene+' '+actor+' '+key);
        }
        if(scene==='help')assert.ok(['print','tea','join','snack','handoff'].includes(m.kind));
      }
    }
  }
  assert.equal(lines.size,1320);
  assert.equal(exchanges.size,660);
  assert.equal(stories.size,55);
});
