// Accelerated desktop clock, including day changes, backgrounding and long gaps.
import assert from 'node:assert/strict';
import {Office} from '../../src/state-engine.mjs';
import {members} from '../../public/members.js';
let seed=129376;
const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const roles=Object.keys(members);
const o=new Office({maxVisiblePets:6,idlePetCount:2,visits:'playful'}, {},rnd);
let last,visits=0;
const seen=new Set();
let now=1800000000000;
const hours=Number(process.argv[2]||72);
assert.ok(Number.isInteger(hours)&&hours>=72);
let frozen,changes=0;
for(let n=0;n<hours*3600;n++,now+=1000){
  if(n%2509===2508)now+=75000;
  if(n%4096===0){
    o.setRecording(!o.settings.recordBonds,now);
    changes++;
    frozen=o.settings.recordBonds?null:structuredClone(o.bonds.rows);
  }
  if(n%977===0){
    o.settings.maxVisiblePets=2+Math.floor(rnd()*5);
    o.settings.powerSave=!o.settings.powerSave;
    o.settings.facilities=!o.settings.facilities;
  }
  if(n%1103===0)o.settings.visits=['normal','playful','quiet','off'][Math.floor(rnd()*4)];
  o.settings.paused=n%3107<8;
  o.settings.enabled=n%1423>4;
  if(n%3===0){
    const id=roles[Math.floor(rnd()*roles.length)];
    const key=id+'-'+Math.floor(rnd()*2);
    const kind=o.tasks.has(key)?(rnd()<.9?'done':'stop'):'start';
    o.event({model:id,key,kind},now);
  }
  const {pets,meeting:m}=o.snapshot(now);
  const ids=new Set(pets.map(p=>p.id));
  assert.equal(ids.size,pets.length);
  assert.ok(pets.length<=o.settings.maxVisiblePets&&o.tasks.size<=22&&o.pairHistory.size<=55);
  if(frozen&&n%61===0)assert.deepEqual(o.bonds.rows,frozen);
  if(m){
    assert.ok(o.social()&&ids.has(m.from)&&ids.has(m.to)&&m.from!==m.to);
    assert.ok(now>=m.start&&now<m.end);
    if(last===m.start)continue;
    last=m.start;visits++;
    seen.add([m.from,m.to].sort().join('/'));
  }
}
assert.equal(seen.size,55);
console.log(hours,'simulated hours,',hours*3600,'snapshots,',visits,'visits,',seen.size,'pairings,',changes,'recording toggles');
