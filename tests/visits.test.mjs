import test from 'node:test';
import assert from 'node:assert/strict';
import {Office,preferences,preview} from '../src/state-engine.mjs';
import {members} from '../public/members.js';
import {cast,duetFor,handheld} from '../public/duets.js';
import {readFileSync} from 'node:fs';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {officeService} from '../src/office-service.mjs';

const base=1800000000000;
test('power saving is optional and keeps interaction timing intact',()=>{
  assert.equal(new Office({}).settings.powerSave,false);
  assert.deepEqual(preferences({powerSave:true}),{powerSave:true});
  assert.throws(()=>preferences({powerSave:1}));
  const run=powerSave=>preview('gpt','deepseek','handoff',base,{powerSave}).meeting;
  const a=run(false),b=run(true);
  assert.deepEqual([a.start,a.end,a.duet.times],[b.start,b.end,b.duet.times]);
});
test('old desktop preferences load, power saving survives a restart and keeps the other settings',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'starmates-preferences-'));
  const url=new URL('http://127.0.0.1:4317/api/pet/settings');
  let service;
  async function settings(edit){
    const req=Readable.from(edit?[JSON.stringify(edit)]:[]);
    req.method=edit?'POST':'GET';
    req.headers={origin:url.origin,'content-type':'application/json'};
    let result;
    await service.route(req,{},url,(status,type,body)=>{
      assert.equal(status,200);
      result=JSON.parse(body);
    });
    return edit?result:result.settings;
  }
  try{
    await writeFile(join(dir,'starmates.json'),JSON.stringify({size:125,visits:'quiet',dialogue:false}));
    service=await officeService(dir,()=>{},false);
    const initial=await settings();
    assert.equal(initial.powerSave,false);
    assert.equal(initial.size,125);
    const saved=await settings({powerSave:true});
    assert.deepEqual(saved,{...initial,powerSave:true});
    await service.close();
    service=await officeService(dir,()=>{},false);
    assert.deepEqual(await settings(),saved);
  }finally{
    await service?.close();
    await rm(dir,{recursive:true,force:true});
  }
});
test('illustrated pairs match their own atlas, timing, and direction only',()=>{
  for(const [kind,[a,b]] of Object.entries(cast)){
    const s=preview(a,b,kind,base,{});
    const d=s.meeting.duet;
    assert.equal(d.left,a);
    assert.equal(d.reverse,false);
    assert.equal(d.times[0],1880);
    assert.ok(d.times.every((ms,i)=>ms<5720&&(!i||ms>d.times[i-1])));
    const png=readFileSync(new URL('../public/duet-'+kind+'.png',import.meta.url));
    assert.equal(png.readUInt32BE(16),416*4);
    assert.equal(png.readUInt32BE(20),240*Math.ceil(d.times.length/4));
    const back=preview(b,a,kind,base,{}).meeting.duet;
    assert.equal(back.left,a);
    assert.equal(back.reverse,kind==='handoff');
    for(const id of Object.keys(members))if(id!==b)assert.equal(duetFor(kind,a,id),undefined);
  }
});
test('live handoff and high five use the same cels as the manual stage',()=>{
  const o=new Office();
  send(o,'deepseek','start');
  send(o,'deepseek','done',100);
  send(o,'gpt','start',200);
  assert.deepEqual(o.snapshot(base+300).meeting.duet,duetFor('handoff','deepseek','gpt'));
  const pair=new Office();
  send(pair,'minimax','start');
  send(pair,'gpt','start',50);
  send(pair,'minimax','done',100);
  send(pair,'gpt','done',200);
  assert.deepEqual(pair.snapshot(base+300).meeting.duet,duetFor('highfive','minimax','gpt'));
});
function send(o,model,kind,offset=0,extra={}){
  o.event({model,key:model,kind,...extra},base+offset);
}
test('a visit is shared by two desks, other workers and extra tasks keep working',()=>{
  const o=new Office();
  send(o,'gpt','start');
  send(o,'claude','start',100);
  const visit=o.snapshot(base+200).meeting;
  assert.equal(visit.kind,'join');
  send(o,'gemini','start',500);
  send(o,'claude','start',600,{key:'second'});
  const view=o.snapshot(base+4500);
  assert.deepEqual(view.meeting,visit);
  assert.deepEqual(view.pets.map(p=>p.active),[1,2,1]);
  assert.equal(o.snapshot(base+7700).meeting,undefined);
  assert.equal(o.tasks.size,4);
});
test('sequential handoff, parallel celebration and interruptions are distinct',()=>{
  const o=new Office();
  send(o,'gpt','start');
  send(o,'gpt','done',500);
  send(o,'claude','start',1200);
  assert.equal(o.snapshot(base+1400).meeting.kind,'handoff');
  send(o,'gpt','start',2000);
  assert.equal(o.snapshot(base+2000).meeting,undefined);
  send(o,'claude','done',3000);
  send(o,'gpt','done',3400);
  assert.equal(o.snapshot(base+3500).meeting.kind,'highfive');
  send(o,'claude','start',3700);
  assert.ok(!o.snapshot(base+3700).meeting);
  for(const kind of ['error','stop']){
    const job=new Office();
    send(job,'gpt','start');send(job,'kimi','start',10);send(job,'gpt',kind,20);
    assert.ok(!job.snapshot(base+30).meeting);
  }
});
test('one timer for the whole screen rotates partners without touching activity stats',()=>{
  const o=new Office({visits:'playful'}, {},()=>0);
  for(const [i,id] of ['gpt','claude','gemini'].entries())send(o,id,'start',i*100,{running:true});
  o.snapshot(base+10000);
  const m=o.snapshot(base+60100).meeting;
  assert.equal(m.kind,'tea');
  assert.ok([m.from,m.to].includes('gemini'));
  assert.equal(o.snapshot(base+60200).meeting.start,m.start);
  const idle=new Office({idlePetCount:2,visits:'playful'}, {},()=>0);
  idle.snapshot(base);idle.snapshot(base+12000);
  assert.ok(idle.snapshot(base+60000).meeting);
  assert.deepEqual(idle.stats,{});
});
test('hidden, removed or waiting actors do not leave an orphaned interaction',()=>{
  const o=new Office({maxVisiblePets:2});
  send(o,'gpt','start');send(o,'claude','start',100);
  send(o,'gemini','start',200);
  assert.ok(!o.snapshot(base+210).meeting);
  const busy=new Office();
  send(busy,'gpt','start');send(busy,'claude','start',100);
  send(busy,'claude','start',200,{waiting:true});
  assert.ok(!busy.snapshot(base+201).meeting);
});
test('visit preferences are validated, off and quiet suppress automatic interactions',()=>{
  assert.deepEqual(preferences({facilities:false,visits:'quiet'}),{facilities:false,visits:'quiet'});
  assert.throws(()=>preferences({visits:'always'}));
  assert.throws(()=>preferences({facilities:1}));
  for(const config of [{visits:'off'},{paused:true},{mode:'quiet'},{enabled:false}]){
    const o=new Office(config);
    send(o,'gpt','start');send(o,'claude','start',100);
    assert.ok(!o.snapshot(base+200).meeting);
    send(o,'claude','done',300);send(o,'gpt','done',400);
    assert.ok(!o.snapshot(base+500).meeting);
  }
});
test('six manual scenes work in both directions for every pair even when automation is off',()=>{
  const ids=Object.keys(members);
  for(const id of ids)for(const peer of ids)if(id!==peer){
    for(const kind of ['join','tea','snack','print','highfive','handoff']){
      const s=preview(id,peer,kind,base,{visits:'off',mode:'quiet',facilities:false});
      assert.deepEqual(s.pets.map(p=>p.id),[id,peer]);
      assert.equal(s.meeting.kind,kind);
      assert.equal(s.meeting.from,id);
      assert.equal(s.meeting.to,peer);
      assert.equal(s.meeting.lines.length,2);
      assert.ok(s.expires>s.meeting.end);
    }
  }
});
test('a real handoff preserves the solo farewell without extending the stay',()=>{
  const o=new Office({doneToLeaveSec:24,minStaySec:0});
  send(o,'gpt','start');send(o,'gpt','done',500);
  const deadline=o.snapshot(base+500).pets[0].leave;
  send(o,'claude','start',1100);
  const s=o.snapshot(base+1200),actor=s.pets[0];
  assert.equal(actor.phase,'visiting');
  assert.equal(actor.finished,s.meeting.end);
  assert.equal(actor.leave,deadline);
  assert.equal(o.snapshot(s.meeting.end).pets[0].phase,'finishing');
  assert.equal(o.snapshot(s.meeting.end+4500).pets[0].phase,'rest');
  const short=new Office({doneToLeaveSec:2,minStaySec:0});
  send(short,'gpt','start');send(short,'gpt','done',500);
  send(short,'claude','start',1100);
  assert.ok(!short.snapshot(base+2600).meeting);
  assert.deepEqual(short.snapshot(base+2600).pets.map(p=>p.id),['claude']);
});

test('every role gets its own greeting and reply, clip numbers and a shared contact window',()=>{
  const ids=Object.keys(members);
  for(const kind of Object.keys(cast)){
    const voices=[new Set(),new Set()];
    for(const a of ids)for(const b of ids)if(a!==b){
      const {meeting:m}=preview(a,b,kind,base,{});
      assert.deepEqual([m.from,m.to],[a,b]);
      for(const [side,beat] of m.beats.entries()){
        assert.ok(beat.enter>=1880&&beat.enter<beat.hold&&beat.hold<3300);
        assert.ok(beat.exit>4400&&beat.exit<5200);
        assert.ok(beat.delay>=0&&beat.delay<300&&beat.stride>0);
        assert.ok(beat.cue>=1&&beat.cue<=9&&beat.response>=1&&beat.response<=9);
        assert.ok(m.lines[side]?.length>1);
        voices[side].add(m.lines[side]);
      }
    }
    for(const v of voices)assert.ok(v.size>=ids.length);
  }
});

test('painted handoffs use unique stationery and separate food, drink and print crops',()=>{
  const sheet=readFileSync(new URL('../public/office-handheld.png',import.meta.url));
  assert.equal(sheet.readUInt32BE(16),1254);
  assert.equal(sheet.readUInt32BE(20),1254);
  const cells=Object.keys(members).map(id=>handheld('handoff',id));
  assert.deepEqual(cells.sort((a,b)=>a-b),Array.from({length:11},(_,i)=>i));
  assert.equal(handheld('print','glm'),11);
  assert.equal(handheld('tea','claude'),12);
  assert.equal(handheld('tea','kimi'),13);
  assert.equal(handheld('snack','deepseek'),14);
  assert.equal(handheld('snack','doubao'),15);
  assert.equal(handheld('highfive','gpt'),-1);
});

test('cancelling a visit releases the deferred finish immediately, preserving departure',()=>{
  for(const reason of ['disabled','hidden','partner','waiting','paused']){
    const o=new Office({doneToLeaveSec:30,minStaySec:0});
    send(o,'gpt','start');send(o,'gpt','done',100);send(o,'claude','start',200);
    const first=o.snapshot(base+500).pets[0];
    assert.equal(first.phase,'visiting');
    if(reason==='partner')send(o,'claude','stop',600);
    if(reason==='waiting')send(o,'claude','start',600,{waiting:true});
    if(reason==='disabled')o.settings.visits='off';
    if(reason==='hidden')o.suspended=true;
    if(reason==='paused')o.settings.paused=true;
    const view=o.snapshot(base+800);
    assert.ok(!view.meeting,reason);
    const home=view.pets.find(p=>p.id==='gpt');
    assert.equal(home.phase,'finishing',reason);
    assert.equal(home.leave,first.leave);
    assert.ok(home.finished<=base+800);
  }
});
test('no missed invitation when returning from a hidden or preview desktop',()=>{
  const o=new Office();o.suspended=true;
  send(o,'gpt','start');send(o,'claude','start',30);
  assert.equal(o.snapshot(base+40).meeting,undefined);
  o.suspended=false;
  assert.equal(o.snapshot(base+50).meeting,undefined);
});
