// Versioned public list prices per million tokens. Always keep native currency.
export const verifiedOn='2026-12-21';
export const ecbPage='https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html';
export const referenceFX={date:'2026-12-18',cnyPerUsd:7.1757/1.0704};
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
export function catalogNames(){
  return [...new Set([...catalog.keys(),...downloaded.keys()])];
}
function key(name){
  return name.toLowerCase().trim()
    .replace(/^(?:openai|anthropic|google|models|deepseek|minimax|zai|xai|stepfun|moonshotai|moonshot|qwen)\//,'')
    .replace(/\s+/g,'-')
    .replace(/^(claude-[a-z]+-\d+)\.(\d+)/,'$1-$2')
    .replace(/^(gpt-.+)-20\d\d-\d\d-\d\d$/,'$1')
    .replace(/^(claude-.+)-20\d{6}$/,'$1')
    .replace(/^claude-(.+)\[1m\]$/,'claude-$1');
}
const tier=(label,input,read,write,output)=>({label,input,read,write,output});
function put(names,provider,currency,url,tiers,options={}){
  const entry={provider,currency,url,tiers,...options};
  for(const name of names)catalog.set(key(name),entry);
}
// Standard global text API. Apply the context threshold to each request.
for(const [name,input,read,write,output] of [
  ['gpt-6.3-astra',8,.4,10,40],['gpt-6-luna',.1,.01,.125,.5],
  ['gpt-6.2-astra',8,.4,10,40],['gpt-6.2-sol',2,.1,2.5,10],
  ['gpt-6-astra',10,1,12.5,50],['gpt-6.1-sol',2,.1,2.5,10],
  ['gpt-6.1-terra',1,.05,1.25,5],['gpt-6-sol',2,.2,2.5,10],
  ['gpt-5.6-sol',5,.5,6.25,30],
  ['gpt-5.6-luna',.2,.02,.25,1.2],['gpt-5.5',5,.5,null,30],
  ['gpt-5.4',2.5,.25,null,15]
]){
  put([name],'OpenAI','USD',openai+name,[
    tier('≤ 272K',input,read,write,output),
    tier('> 272K',input*2,read*2,write===null?null:write*2,output*1.5)
  ],{limit:272000,note:'标准 API 价，按单次请求的全部输入判断分档。'});
}
for(const [name,input,read,output] of [
  ['gpt-5.4-mini',.75,.075,4.5],['gpt-5.4-nano',.2,.02,1.25],['gpt-5.3-codex',1.75,.175,14]
]){
  put([name],'OpenAI','USD',openai+name,[tier('标准',input,read,null,output)]);
}
function cacheTiers(input,read,output,label='',write=input*1.25){
  return [
    tier(label+'5 分钟写入',input,read,write,output),
    tier(label+'1 小时写入',input,read,input*2,output)
  ];
}
const cacheNote='日志未区分写入时长时采用 5 分钟费率。';
for(const [names,input,read,output] of [
  [['claude-fable-5-2','claude-mythos-5-2'],8,.2,40],
  [['claude-fable-5-1','claude-mythos-5-1'],10,.25,50],
  [['claude-fable-5','claude-mythos-5'],10,1,50],
  [['claude-opus-5-5'],4,.2,20],
  [['claude-sonnet-5-5'],2,.1,10],
  [['claude-sonnet-5'],2,.2,10],
  [['claude-opus-5','claude-opus-4-8','claude-opus-4-7','claude-opus-4-6','claude-opus-4-5'],5,.5,25],
  [['claude-sonnet-4-6','claude-sonnet-4-5'],3,.3,15],
  [['claude-haiku-4-5'],1,.1,5]
]){
  put(names,'Anthropic','USD',anthropic,cacheTiers(input,read,output),{ttl:true,note:cacheNote});
}
put(['claude-haiku-5-5'],'Anthropic','USD',anthropic,[
  ...cacheTiers(.1,.01,.5,'≤ 100K · '),...cacheTiers(.5,.05,2.5,'> 100K · ')
],{ttl:true,limit:100000,note:cacheNote});
const kimi='https://platform.kimi.com/docs/pricing/chat';
for(const [name,input,read,output] of [
  ['kimi-k3.1-pro',13,1.3,68],['kimi-k3.1-pro-highspeed',26,1.3,136],['kimi-k3',20,2,100]
]){
  put([name],'Kimi','CNY',kimi,cacheTiers(input,read,output,'',input),{ttl:true,note:cacheNote});
}
put(['qwen4-max'],'阿里云百炼','CNY','https://help.aliyun.com/zh/model-studio/model-pricing',
  cacheTiers(10,null,30),{ttl:true,note:'北京地域。含缓存命中的请求需核对控制台读取价，可填写自定义费率。'});
const stepfun='https://platform.stepfun.com/docs/zh/guides/pricing/details';
put(['step-5'],'阶跃星辰','CNY',stepfun,[tier('标准',7,.7,7,20)]);
put(['step-5-preview'],'阶跃星辰','CNY',stepfun,[tier('标准',7,.7,7,20)],{
  note:'部分早期账户享受缓存读取优惠，可按账户费率调整。'
});
put(['step-3.7-flash'],'阶跃星辰','CNY',stepfun,[tier('标准',1.35,.27,1.35,8.1)]);
for(const [name,input,read,output] of [
  ['MiniMax-M4',.8,.05,3.1],['MiniMax-M4-Highspeed',1.6,.1,6.2],['MiniMax-M3.1-Flash',.15,.015,.6]
]){
  put([name],'MiniMax','USD',minimax,[tier('标准',input,read,null,output)]);
}
put(['MiniMax-M2.7'],'MiniMax','USD','https://platform.minimax.io/subscribe/token-plan?tab=api-enterprise',[tier('标准',.3,.06,.375,1.2)]);
put(['MiniMax-M3'],'MiniMax','USD',minimax,[tier('≤ 512K',.3,.06,null,1.2),tier('> 512K',.6,.12,null,2.4)],{limit:512000});
const peakOptions={peak:true,note:'中国区标准 API。北京时间工作日 09–12、14–18 点为高峰，周末和法定节假日全天空闲。'};
put(['deepseek-flash','deepseek-v4.1-flash','deepseek-v4.1-flash-1214','deepseek-v4-flash','deepseek-v4-flash-vision-exp'],'DeepSeek','CNY',deepseek,[
  tier('空闲',1,.02,1,4),tier('高峰',2,.04,2,8)
],peakOptions);
put(['deepseek-v4-pro','deepseek-v4-pro-0813'],'DeepSeek','CNY',deepseek,[
  tier('空闲',4.5,.15,4.5,13.5),tier('高峰',9,.3,9,27)
],peakOptions);
put(['glm-5.4','glm-5.3','glm-5.2','glm-5.1'],'智谱 Z.AI','USD',zhipu,[tier('国际站',1.4,.26,1.4,4.4)],{note:'首次写入按输入价，缓存存储限时免费。'});
put(['glm-5.3-flashx','glm-5.3-flashx-legal'],'智谱 Z.AI','USD',zhipu,[tier('国际站',.37,.075,.37,1.25)]);
put(['glm-5.3-flash'],'智谱 Z.AI','USD',zhipu,[tier('国际站',.15,.03,.15,.5)],{note:'首次写入按输入价，缓存存储限时免费。'});
put(['hy4'],'腾讯云','CNY',tencent,[
  tier('限时五折',3,.15,3,9),tier('目录价',6,.3,6,18)
],{priceChange:Date.parse('2027-01-01T00:00:00+08:00'),note:'北京时间 2027 年 1 月 1 日起按目录价计算。'});
put(['hy4-flash'],'腾讯云','CNY',tencent,[tier('在线推理',.5,.02,.5,2)]);
put(['hy4-preview'],'腾讯云','CNY',tencent,[tier('在线推理',6,.3,6,18)]);
for(const [name,input,read,output] of [
  ['gemini-4-carbon',4,.2,20],['gemini-4-neon',3,.15,15],['gemini-helium',1.5,.075,7.5],
  ['gemini-4-hydrogen',1.5,.075,7.5],['gemini-3.5-flash-lite',.3,.03,2.5]
]){
  put([name],'Google','USD','https://aistudio.google.com/docs/pricing#'+name,[
    tier('标准',input,read,null,output)
  ],{note:'按付费标准档估算，输出包含思考 Token。'});
}
for(const [name,read] of [['grok-4.7',.5],['grok-4.5',.3]]){
  put([name,name+'-latest'],'xAI','USD','https://docs.grok.com/developers/models/'+name,[
    tier('< 200K',2,read,null,6),tier('≥ 200K',4,read*2,null,12)
  ],{limit:199999});
}
put(['GPT-Image-2'],'OpenAI','USD','https://community.openai.com/t/introducing-gpt-image-2-available-today-in-the-api-and-codex/1379479',[
  tier('图像',8,2,null,30),tier('文本输入',5,1.25,null,null)
],{conditional:true,note:'日志缺少图像与文本输入拆分，保留来源费用。缓存价取决于 API 入口。'});
put(['grok-4.5-build-free'],'xAI','USD','https://docs.x.ai/developers/models/grok-4.5',[
  tier('API · < 200K',2,.3,null,6),tier('API · ≥ 200K',4,.6,null,12)
],{conditional:true,note:'表中为 Grok 4.5 API 参考价。Build 限免渠道不套用该价格。'});
put(['codex-auto-review'],'OpenAI','USD','https://help.openai.com/en/articles/11369540-using-codex-with-your-chatgpt-plan',[],{conditional:true,note:'使用 ChatGPT 账户登录时审核免费，日志未确认登录方式。'});
put(['hy4-free'],'WorkBuddy','CNY','https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Task-Bar',[],{conditional:true,note:'工具内免费渠道标识，尚无对应公开 API 单价。'});
// Keep the built-in prices intact so a failed download never erases a rate.
let downloaded=new Map();
export function setDownloadedPrices(entries){
  downloaded=new Map(entries.map(entry=>[key(entry.name),entry]));
}
export function officialPrice(name){
  const id=key(name);
  const bundled=catalog.get(id);
  if(bundled?.conditional)return bundled;
  if(id.startsWith('grok-')&&id.endsWith('-latest'))return downloaded.get(id.slice(0,-7))??bundled;
  return downloaded.get(id)??bundled;
}

// Published State Council holiday schedules. Weekends are always off-peak.
const holidays={
  2026:[['01-01','01-03'],['02-15','02-23'],['04-04','04-06'],['05-01','05-05'],['06-19','06-21'],['09-25','09-27'],['10-01','10-07']],
  2027:[['01-01','01-03'],['02-05','02-13'],['04-03','04-05'],['05-01','05-05'],['06-09','06-09'],['09-15','09-15'],['10-01','10-07']]
};
function peakTier(at){
  if(!Number.isFinite(at))return null;
  const local=new Date(at+8*3600000),weekday=local.getUTCDay(),hour=local.getUTCHours();
  if(weekday===0||weekday===6||!((hour>=9&&hour<12)||(hour>=14&&hour<18)))return 0;
  const schedule=holidays[local.getUTCFullYear()];
  if(!schedule)return null;
  const day=local.toISOString().slice(5,10);
  return schedule.some(([first,last])=>day>=first&&day<=last)?0:1;
}
export function officialAmount(row,{daily=false}={}){
  const p=officialPrice(row.model);
  if(!p||p.conditional)return null;
  let i=0;
  const input=row.input+row.read+row.write;
  if(p.limit&&input>p.limit){
    if((row.requests??1)>1)return null;
    i=p.ttl?2:1;
  }
  if(p.priceChange&&row.at>=p.priceChange)i=1;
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
  if(p.ttl&&row.write1h)value+=Math.min(row.write,row.write1h)*(p.tiers[i+1].write-t.write);
  return value/1e6;
}
