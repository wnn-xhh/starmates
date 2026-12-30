import {referenceFX} from '../public/pricing.js';

let snapshot=referenceFX, nextAttempt=0, pending;
export function parseECB(xml){
  const date=xml.match(/<Cube\s+time=["'](\d{4}-\d\d-\d\d)["']/)?.[1];
  function rate(code){
    const quote=xml.match(new RegExp("<Cube\\s+currency=['\"]"+code+"['\"]\\s+rate=['\"]([0-9.]+)['\"]"))?.[1];
    return Number(quote);
  }
  const cnyPerUsd=rate('CNY')/rate('USD');
  if(!date||!Number.isFinite(cnyPerUsd)||cnyPerUsd<=0)throw Error('Invalid ECB reference rates');
  return {date,cnyPerUsd};
}
export async function exchangeRate(){
  if(Date.now()<nextAttempt)return snapshot;
  pending??=(async()=>{
    try{
      const response=await fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml',{signal:AbortSignal.timeout(3500)});
      if(!response.ok)throw Error('ECB unavailable');
      const quote=parseECB(await response.text());
      if(quote.date>=snapshot.date)snapshot=quote;
      nextAttempt=Date.now()+6*3600000;
    }catch{nextAttempt=Date.now()+15*60000;}
    finally{pending=null;}
    return snapshot;
  })();
  return pending;
}
