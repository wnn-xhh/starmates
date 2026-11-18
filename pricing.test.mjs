import test from 'node:test';
import assert from 'node:assert/strict';
import {officialAmount,convert} from './public/pricing.js';
import {parseECB} from './exchange.mjs';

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
});
test('converts currencies using a dated EUR cross rate',()=>{
  const q=parseECB("<Cube time='2026-11-17'><Cube currency='USD' rate='1.1'/><Cube currency='CNY' rate='7.7'/></Cube>");
  assert.equal(q.date,'2026-11-17');
  assert.equal(convert(3,'USD','CNY',q.cnyPerUsd),21);
  assert.equal(convert(21,'CNY','USD',q.cnyPerUsd),3);
  assert.equal(convert(1,'积分','USD',q.cnyPerUsd),null);
  assert.throws(()=>parseECB('<html/>'));
});
