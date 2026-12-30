import test from 'node:test';
import assert from 'node:assert/strict';
import {officialAmount,officialPrice,convert} from '../public/pricing.js';
import {parseECB} from '../src/exchange.mjs';

test('prices each request before aggregating prompt-length tiers',()=>{
  const row={model:'GPT-6.1 Sol',input:160000,read:0,write:0,output:100};
  assert.equal(officialAmount(row),.321);
  assert.equal(officialAmount({...row,input:273000}),1.0935);
  assert.equal(officialAmount({...row,model:'GPT-Image-2'}),null);
  const cache={model:'claude-opus-5-5',input:0,read:0,output:0,write:1000000,write1h:200000};
  assert.equal(officialAmount(cache),5.6);
});
test('selects DeepSeek peak, weekend and holiday prices in Beijing time',()=>{
  const quote=date=>officialAmount({at:Date.parse(date),model:'deepseek-flash',input:1000000,read:0,write:0,output:0});
  assert.equal(quote('2026-11-18T01:00:00Z'),2);
  assert.equal(quote('2026-11-18T04:00:00Z'),1);
  assert.equal(quote('2026-11-15T01:15:00Z'),1);
  assert.equal(quote('2026-10-01T01:15:00Z'),1);
  assert.equal(quote('2027-01-04T01:15:00Z'),2);
  assert.equal(quote('2027-02-08T01:15:00Z'),1);
});
test('resolves agent model names without assigning prices to unknown variants',()=>{
  assert.equal(officialPrice('openai/GPT-6.3 Astra'),officialPrice('gpt-6.3-astra'));
  assert.equal(officialPrice('anthropic/Claude Sonnet 5.5'),officialPrice('claude-sonnet-5-5'));
  assert.equal(officialPrice('claude-haiku-4-5-20251001'),officialPrice('claude-haiku-4-5'));
  assert.equal(officialPrice('gpt-6.3-astra-free'),undefined);
  assert.equal(officialPrice('step-5').currency,'CNY');
  assert.equal(officialPrice('models/gemini-4-carbon').tiers[0].output,20);
});
test('selects context and cache-duration tiers at their exact boundaries',()=>{
  const row={model:'gpt-6.3-astra',input:260000,read:10000,write:2000,output:1000};
  assert.equal(officialAmount(row),2.144);
  assert.equal(officialAmount({...row,input:260001}),4.268016);
  const haiku={model:'claude-haiku-5-5',input:80000,read:10000,write:10000,write1h:5000,output:1000};
  assert.equal(officialAmount(haiku),.010225);
  assert.equal(officialAmount({...haiku,input:80001}),.0511255);
  const grok={model:'grok-4.7',input:199999,read:0,write:0,output:0};
  assert.equal(officialAmount(grok),.399998);
  assert.equal(officialAmount({...grok,input:200000}),.8);
  assert.equal(officialAmount({...grok,input:200000,requests:2}),null);
});
test('uses the requested model price and the logged time for temporary discounts',()=>{
  const row={model:'step-5',input:1000000,read:1000000,write:0,output:1000000};
  assert.equal(officialAmount(row),27.7);
  const hy4=at=>officialAmount({...row,model:'hy4',at:Date.parse(at)});
  assert.equal(hy4('2026-12-31T15:59:59Z'),12.15);
  assert.equal(hy4('2026-12-31T16:00:00Z'),24.3);
});
test('converts currencies using a dated EUR cross rate',()=>{
  const q=parseECB("<Cube time='2026-11-17'><Cube currency='USD' rate='1.1'/><Cube currency='CNY' rate='7.7'/></Cube>");
  assert.equal(q.date,'2026-11-17');
  assert.equal(convert(3,'USD','CNY',q.cnyPerUsd),21);
  assert.equal(convert(21,'CNY','USD',q.cnyPerUsd),3);
  assert.equal(convert(1,'积分','USD',q.cnyPerUsd),null);
  assert.throws(()=>parseECB('<html/>'));
});
