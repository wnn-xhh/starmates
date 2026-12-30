import fs from 'node:fs/promises';
import path from 'node:path';
import {sources} from './price-sources.mjs';
import {setDownloadedPrices} from '../public/pricing.js';

const hour=3600000;
const maxBytes=8*1024*1024;
async function download(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!response.ok)throw Error('network');
  const chunks=[];
  let size=0;
  for await(const chunk of response.body){
    size+=chunk.length;
    if(size>maxBytes)throw Error('size');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function isRate(value){
  return Number.isFinite(value)&&value>=0&&value<100000;
}
function validEntry(entry){
  if(!entry||typeof entry.name!=='string'||!/^[a-z][\w.-]{1,99}$/i.test(entry.name))return false;
  if(entry.limit!==undefined&&(!Number.isSafeInteger(entry.limit)||entry.limit<=0))return false;
  if(entry.priceChange!==undefined&&!Number.isSafeInteger(entry.priceChange))return false;
  const count=(entry.ttl?2:1)*(entry.limit||entry.peak||entry.priceChange?2:1);
  return Array.isArray(entry.tiers)&&entry.tiers.length===count&&entry.tiers.every(t=>
    t&&typeof t.label==='string'&&isRate(t.input)&&t.input>0&&isRate(t.output)&&t.output>0&&
    (t.read===null||isRate(t.read))&&(t.write===null&&!entry.ttl||isRate(t.write)));
}
function cleanEntries(entries){
  const unique=new Map();
  for(const entry of entries){
    if(!validEntry(entry))continue;
    const key=entry.name.toLowerCase();
    if(unique.has(key))throw Error('duplicate');
    unique.set(key,entry);
  }
  if(!unique.size||unique.size>1000)throw Error('format');
  return [...unique.values()];
}

// Cache only validated rates. URLs and currencies always come from the bundled source list.
export async function createPriceSync(file,{read=download,providers=sources,now=Date.now}={}){
  let saved={};
  try{
    const cache=JSON.parse(await fs.readFile(file,'utf8'));
    if(cache.version===1)saved=cache.sources;
  }catch{/* A missing or damaged cache is rebuilt on the first check. */}
  const states=providers.map(source=>{
    const previous=saved?.[source.provider];
    if(previous?.updated>0&&previous.updated<=now()){
      try{
        const entries=cleanEntries(previous.entries);
        return {source,updated:previous.updated,entries};
      }catch{/* Ignore just this provider. */}
    }
    return {source,updated:0,entries:[]};
  });
  let pending,saveFailed=false,entries=[];
  function apply(){
    entries=states.flatMap(({source,entries})=>entries.map(entry=>({
      ...entry,provider:source.provider,url:source.url,currency:source.currency
    })));
    setDownloadedPrices(entries);
  }
  apply();
  function status(){
    return {entries,updating:!!pending,saveFailed,sources:states.map(state=>({
      provider:state.source.provider,url:state.source.url,updated:state.updated,
      count:state.entries.length,failed:!!state.failed,checking:!!state.checking
    }))};
  }
  async function update(state){
    const {source}=state;
    try{
      const page=await read(source.endpoint);
      const valid=cleanEntries(source.parse(page));
      const refreshed=now();
      const rates=new Map(state.entries.map(entry=>[entry.name.toLowerCase(),entry]));
      for(const entry of valid)rates.set(entry.name.toLowerCase(),{...entry,refreshed});
      state.entries=[...rates.values()];
      state.updated=refreshed;
      state.failed=0;
    }catch{
      state.failed=now();
    }finally{
      state.checking=false;
    }
  }
  async function run(due){
    await Promise.all(due.map(update));
    apply();
    if(due.every(state=>state.failed))return;
    const cache={version:1,sources:{}};
    for(const {source,updated,entries} of states)cache.sources[source.provider]={updated,entries};
    const temp=file+'.'+process.pid+'.tmp';
    try{
      await fs.mkdir(path.dirname(file),{recursive:true});
      await fs.writeFile(temp,JSON.stringify(cache));
      await fs.rename(temp,file);
      saveFailed=false;
    }catch{
      saveFailed=true;
      await fs.unlink(temp).catch(()=>{});
    }
  }
  function refresh(force=false){
    if(pending)return pending;
    const due=states.filter(s=>force||(s.failed?now()-s.failed>=hour:!s.updated||now()-s.updated>=24*hour));
    if(!due.length)return Promise.resolve();
    for(const state of due)state.checking=true;
    pending=run(due).finally(()=>{pending=null;});
    return pending;
  }
  return {refresh,status};
}
