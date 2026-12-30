import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {importPreviousData} from '../src/migration.mjs';

test('StarMates imports earlier Windows profiles once and preserves user changes',async t=>{
  const base=await fs.mkdtemp(path.join(os.tmpdir(),'starmates-'));
  t.after(()=>fs.rm(base,{recursive:true,force:true}));
  async function seed(file,value){
    const target=path.join(base,file);
    await fs.mkdir(path.dirname(target),{recursive:true});
    await fs.writeFile(target,value);
  }
  const read=file=>fs.readFile(path.join(base,file),'utf8');
  await seed('TokenScope/data/billing.json','old');
  await seed('TokenScope/data/official-prices.json','fallback');
  await seed('DeskMates/data/billing.json','preview');
  await seed('DeskMates/data/deskmates.json','prefs');
  await seed('DeskMates/position.txt','20,30');
  await seed('DeskMates/data/activity-stats.json','history');
  await seed('DeskMates/characters/gpt/avatar.png','avatar');
  await seed('StarMates/data/activity-stats.json','new');
  await importPreviousData(base);
  assert.equal(await read('StarMates/data/billing.json'),'preview');
  assert.equal(await read('StarMates/data/official-prices.json'),'fallback');
  assert.equal(await read('StarMates/data/starmates.json'),'prefs');
  assert.equal(await read('StarMates/data/activity-stats.json'),'new');
  assert.equal(await read('StarMates/position.txt'),'20,30');
  assert.equal(await read('StarMates/characters/gpt/avatar.png'),'avatar');
  await fs.unlink(path.join(base,'StarMates/data/billing.json'));
  await importPreviousData(base);
  await assert.rejects(read('StarMates/data/billing.json'),{code:'ENOENT'});
  assert.equal(await read('DeskMates/data/billing.json'),'preview');
  assert.equal(await read('TokenScope/data/billing.json'),'old');
});

test('first run also works without older installations',async t=>{
  const base=await fs.mkdtemp(path.join(os.tmpdir(),'starmates-'));
  t.after(()=>fs.rm(base,{recursive:true,force:true}));
  await importPreviousData(base);
  assert.deepEqual(await fs.readdir(path.join(base,'StarMates/data')),['.imported']);
});
