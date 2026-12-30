import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pairs} from '../public/pairs.js';
import {number,storyTake,paintStory} from '../public/story-player.js';
import {episodes} from '../src/episodes.mjs';

test('55 story sheets and keepsakes use their own RGBA resources and keep the daily takes intact',()=>{
  const assets=new Set();
  for(const p of pairs){
    const id=number(p.number);
    assert.ok(episodes[p.id].badge);
    for(const [prefix,w,h] of [['story-pair',1664,720],['keepsake',256,256]]){
      const data=readFileSync(new URL('../public/'+prefix+'-'+id+'.png',import.meta.url));
      assert.deepEqual([data.toString('ascii',1,4),data.readUInt32BE(16),data.readUInt32BE(20),data[25]],['PNG',w,h,6]);
      assets.add(data.subarray(Math.floor(data.length/2),Math.floor(data.length/2)+48).toString('hex'));
      if(prefix==='story-pair')assert.ok(!data.equals(readFileSync(new URL('../public/duet-pair-'+id+'.png',import.meta.url))));
    }
  }
  assert.equal(assets.size,110);
});
test('all storyboards reach twelve distinct cells in order of performance, three lines and a stable ending',()=>{
  for(const p of pairs){
    const take=storyTake(p.number),visited=[];
    assert.equal(take.lines.length,3);
    assert.equal(take.times.length,12);
    assert.ok(take.motif);
    assert.equal(take.times[0],0);
    const ctx={clearRect(){},drawImage(_,x,y){visited.push(x/416+4*y/240);}};
    for(const [i,t] of take.times.entries()){
      if(i)assert.ok(t-take.times[i-1]>70);
      paintStory(ctx,null,take,t,p.number,true);
    }
    assert.deepEqual([...visited].sort((a,b)=>a-b),Array.from({length:12},(_,i)=>i));
    assert.ok(take.lines[1]>1600&&take.lines[2]-take.lines[1]>1450&&take.duration-take.lines[2]>1900);
    paintStory(ctx,null,take,take.duration,p.number,true);
    assert.equal(visited.pop(),visited.at(-1));
  }
});