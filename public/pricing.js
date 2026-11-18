// Versioned public list prices per million tokens. Always keep native currency.
export const verifiedOn='2026-11-18';
export const ecbPage='https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html';
export const referenceFX={date:'2026-11-17',cnyPerUsd:7.3254/1.0989};
export function convert(value,from,to,fx){
  if(from===to)return value;
  if(!['USD','CNY'].includes(from)||!['USD','CNY'].includes(to)||!(fx>0))return null;
  return from==='USD'?value*fx:value/fx;
}
const openai='https://developers.openai.com/api/docs/models/';
const anthropic='https://platform.claude.com/docs/en/about-claude/pricing';
const deepseek='https://api-docs.deepseek.com/zh-cn/quick_start/pricing/';
const minimax='https://platform.minimax.io/docs/pricing/overview';
const zhipu='https://docs.z.ai/guides/overview/pricing';
const tencent='https://cloud.tencent.com/document/product/1823/130055/';
const catalog=new Map();
const key=name=>name.toLowerCase().trim().replace(/\s+/g,'-');
const tier=(label,input,read,write,output)=>({label,input,read,write,output});
function put(names,provider,currency,url,tiers,options={}){
  const entry={provider,currency,url,tiers,...options};
  for(const name of names)catalog.set(key(name),entry);
}
// Standard global text API. Apply the context threshold to each request.
for(const [name,input,read,write,output,note] of [
  ['gpt-6.2-astra',8,.4,10,40],['gpt-6.2-sol',2,.1,2.5,10],
  ['gpt-6-astra',10,1,12.5,50],['gpt-6.1-sol',2,.1,2.5,10],
  ['gpt-6.1-terra',1,.05,1.25,5],['gpt-6-sol',2,.2,2.5,10],
  ['gpt-5.6-sol',4,.4,5,20,'官网促销价至 2026-11-30。'],
  ['gpt-5.6-luna',.2,.02,.25,1.2],['gpt-5.5',5,.5,null,30]
]){
  put([name],'OpenAI','USD',openai+name,[
    tier('≤ 272K',input,read,write,output),
    tier('> 272K',input*2,read*2,write===null?null:write*2,output*1.5)
  ],{limit:272000,note:(note||'')+'标准 API 价；缓存写入按默认短时长估算。'});
}
for(const [name,input,read,write,output] of [
  ['claude-opus-5-5',4,.2,5,20],['claude-opus-4-8',5,.5,6.25,25],['claude-haiku-4-5',1,.1,1.25,5]
]){
  put([name],'Anthropic','USD',anthropic,[
    tier('5 分钟写入',input,read,write,output),tier('1 小时写入',input,read,input*2,output)
  ],{ttl:true,note:'日志未区分写入时长时采用 5 分钟费率。'});
}
put(['MiniMax-M2.7'],'MiniMax','USD','https://platform.minimax.io/subscribe/token-plan?tab=api-enterprise',[tier('标准',.3,.06,.375,1.2)]);
put(['MiniMax-M3'],'MiniMax','USD',minimax,[tier('≤ 512K',.3,.06,null,1.2),tier('> 512K',.6,.12,null,2.4)],{limit:512000});
put(['deepseek-flash','deepseek-v4.1-flash'],'DeepSeek','CNY',deepseek,[
  tier('空闲',1,.02,1,4),tier('高峰',2,.04,2,8)
],{peak:true,note:'中国区标准 API。北京时间工作日 09–12、14–18 点为高峰，周末和法定节假日全天空闲。'});
put(['glm-5.3'],'智谱 Z.AI','USD',zhipu,[tier('国际站',1.4,.26,1.4,4.4)],{note:'首次写入按输入价，缓存存储限时免费。'});
put(['glm-5.3-flash'],'智谱 Z.AI','USD',zhipu,[tier('国际站',.15,.03,.15,.5)],{note:'首次写入按输入价，缓存存储限时免费。'});
put(['hy4'],'腾讯云','CNY','https://cloud.tencent.com/tokenhub/hy4',[tier('限时五折',3,.15,3,9)],{note:'2026-12-31 前 TokenHub 在线推理折扣价。'});
put(['hy4-preview'],'腾讯云','CNY',tencent,[tier('在线推理',6,.3,6,18)]);
put(['GPT-Image-2'],'OpenAI','USD','https://community.openai.com/t/introducing-gpt-image-2-available-today-in-the-api-and-codex/1379479',[
  tier('图像',8,2,null,30),tier('文本输入',5,1.25,null,null)
],{conditional:true,note:'日志缺少图像与文本输入拆分，保留来源费用。缓存价取决于 API 入口。'});
put(['grok-4.5-build-free'],'xAI','USD','https://docs.x.ai/developers/models/grok-4.5',[
  tier('API · < 200K',2,.3,null,6),tier('API · ≥ 200K',4,.6,null,12)
],{conditional:true,note:'表中为 Grok 4.5 API 参考价。Build 限免渠道不套用该价格。'});
put(['codex-auto-review'],'OpenAI','USD','https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan',[],{conditional:true,note:'使用 ChatGPT 账户登录时审核免费，日志未确认登录方式。'});
put(['hy4-free'],'WorkBuddy','CNY','https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Task-Bar',[],{conditional:true,note:'工具内免费渠道标识，尚无对应公开 API 单价。'});
export const officialPrice=name=>catalog.get(key(name));

// 2026 State Council holiday schedule. Weekends are always off-peak.
const holidays2026=[['01-01','01-03'],['02-15','02-23'],['04-04','04-06'],['05-01','05-05'],['06-19','06-21'],['09-25','09-27'],['10-01','10-07']];
function peakTier(at){
  const local=new Date(at+8*3600000),weekday=local.getUTCDay(),hour=local.getUTCHours();
  if(weekday===0||weekday===6||!((hour>=9&&hour<12)||(hour>=14&&hour<18)))return 0;
  if(local.getUTCFullYear()!==2026)return null;
  const day=local.toISOString().slice(5,10);
  return holidays2026.some(([first,last])=>day>=first&&day<=last)?0:1;
}
export function officialAmount(row,{daily=false}={}){
  const p=officialPrice(row.model);
  if(!p||p.conditional)return null;
  let i=0;
  const input=row.input+row.read+row.write;
  if(p.limit&&input>p.limit){
    if((row.requests??1)>1)return null;
    i=1;
  }
  if(p.peak){
    if(daily)return null;
    i=peakTier(row.at);
    if(i===null)return null;
  }
  const t=p.tiers[i];
  let value=0;
  for(const f of ['input','read','write','output']){
    if(row[f]&&t[f]==null)return null;
    value+=row[f]*(t[f]??0);
  }
  if(p.ttl&&row.write1h)value+=Math.min(row.write,row.write1h)*(p.tiers[1].write-t.write);
  return value/1e6;
}
