import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createPriceSync} from '../src/price-sync.mjs';
import {sources} from '../src/price-sources.mjs';
import {officialAmount,officialPrice,setDownloadedPrices} from '../public/pricing.js';

const openAI=sources.find(s=>s.provider==='OpenAI');
const claude=sources.find(s=>s.provider==='Anthropic');
const openPage=cost=>[
  'Prices per 1M tokens.',
  '### Standard pricing data',
  '| Model | Input | Output | Cached input |',
  '| --- | --- | --- | --- |',
  '| gpt-88-test | $'+cost+' | $10 | $0.20 |',
  '### Fast pricing data',
  '| gpt-88-test | $80 | $400 | $12 |'
].join('\n');
const claudePage=[
  '## Model pricing',
  '| Model | Base input tokens | 5m cache writes | 1h cache writes | Cache hits and refreshes | Output tokens |',
  '| Claude Sample 7.1 (for prompts up to 100,000 tokens) | $1 / MTok | $1.25 / MTok | $2 / MTok | $0.1 / MTok | $5 / MTok |',
  '| Claude Sample 7.1 (for prompts over 100,000 tokens) | $2 / MTok | $2.5 / MTok | $4 / MTok | $0.2 / MTok | $10 / MTok |'
].join('\n');

test('parses new CNY table rows but refuses a reordered cache column',()=>{
  const step=sources.find(s=>s.provider==='阶跃星辰');
  const page='<table><tr><th>Model ID</th><th>输入价格（缓存未命中）</th>'+
    '<th>输入价格（缓存命中）</th><th>输出价格</th></tr>'+
    '<tr><td><strong>step-99</strong></td><td>8</td><td>0.6</td><td>21</td></tr></table>';
  assert.deepEqual(step.parse(page)[0].tiers,[{label:'标准',input:8,read:.6,write:8,output:21}]);
  assert.deepEqual(step.parse(page.replace('缓存未命中','缓存命中')),[]);
});

test('discovers new models, refreshes prices and retains each last usable tariff offline',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'starmates-rates-'));
  const file=path.join(dir,'prices.json');
  t.after(async()=>{setDownloadedPrices([]);await fs.rm(dir,{recursive:true,force:true});});
  let clock=Date.now(),requests=0,open=openPage(2),anthropic=claudePage;
  const options={providers:[openAI,claude],now:()=>clock,read:async url=>{
    requests++;
    const response=url===openAI.endpoint?open:anthropic;
    if(!response)throw Error('offline');
    return response;
  }};
  const sync=await createPriceSync(file,options);
  const row={model:'openai/gpt-88-test',input:1000000,read:0,write:0,output:0};
  assert.equal(officialAmount(row),null);
  await Promise.all([sync.refresh(),sync.refresh(true)]);
  assert.equal(requests,2);
  assert.equal(officialAmount(row),2);
  assert.equal(officialAmount({...row,model:'claude-sample-7-1',write:1000,write1h:1000}),2.004);
  await sync.refresh();
  assert.equal(requests,2);
  clock+=24*3600000;
  open=openPage(3);
  anthropic=claudePage.split('\n').slice(0,3).join('\n');
  await sync.refresh();
  assert.equal(officialAmount(row),3);
  assert.equal(sync.status().sources[1].failed,true);
  assert.equal(officialPrice('claude-sample-7-1').tiers.length,4);
  clock+=3600000;
  anthropic=claudePage;
  await sync.refresh();
  assert.equal(requests,5);
  setDownloadedPrices([]);
  const restarted=await createPriceSync(file,options);
  assert.equal(officialAmount(row),3);
  open=openPage('oops');
  anthropic=null;
  await restarted.refresh(true);
  assert.ok(restarted.status().sources.every(s=>s.failed));
  assert.equal(officialAmount(row),3);
  assert.equal(officialPrice('claude-sample-7-1').tiers.length,4);
  assert.ok(officialPrice('gpt-6.3-astra'));
  await fs.writeFile(file,'broken');
  const recovered=await createPriceSync(file,options);
  assert.equal(recovered.status().entries.length,0);
  assert.ok(officialPrice('gpt-6.3-astra'));
});
