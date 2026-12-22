import {parentPort,workerData} from 'node:worker_threads';
import {setDownloadedPrices} from './public/pricing.js';
import {collect} from './collector.mjs';

let seen=new Set();
parentPort.on('message', async entries=>{
  try{
    setDownloadedPrices(entries);
    const now=Date.now(),next=new Set(),recent=new Map();
    const snapshot=await collect({onAgent(id,row){
      if(row.at<Math.max(workerData.started,now-60000)||row.at>now+10000||!row.requests)return;
      next.add(id);
      if(seen.has(id))return;
      const key=row.source+':'+(row.session||row.model);
      const kind=row.session&&row.at>=now-10000?'activity':'recent';
      if(!recent.has(key)||recent.get(key).at<row.at)
        recent.set(key,{key,kind,source:row.source,model:row.model,at:row.at});
    }});
    seen=next;
    parentPort.postMessage({snapshot,recent:[...recent.values()]});
  }catch{parentPort.postMessage({failed:true});}
});
