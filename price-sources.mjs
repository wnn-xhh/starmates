// Only public, fixed documentation URLs are requested. Never evaluate page scripts.
export const sources=[
  ['OpenAI','USD','https://developers.openai.com/api/docs/pricing',openAI,'.md'],
  ['Anthropic','USD','https://platform.claude.com/docs/en/about-claude/pricing',claude,'.md'],
  ['DeepSeek','CNY','https://api-docs.deepseek.com/zh-cn/quick_start/pricing/',deepSeek],
  ['Google','USD','https://aistudio.google.com/docs/pricing',gemini,'.md'],
  ['xAI','USD','https://docs.grok.com/developers/models',grok,'.md'],
  ['MiniMax','USD','https://platform.minimax.io/docs/pricing/overview',miniMax],
  ['智谱 Z.AI','USD','https://docs.z.ai/guides/overview/pricing',glm],
  ['阶跃星辰','CNY','https://platform.stepfun.com/docs/zh/guides/pricing/details',step],
  ['Kimi','CNY','https://platform.kimi.com/docs/pricing/chat',kimi],
  ['腾讯云','CNY','https://cloud.tencent.com/document/product/1823/130055/',tencent],
  ['阿里云百炼','CNY','https://help.aliyun.com/zh/model-studio/model-pricing',qwen]
].map(([provider,currency,url,parse,suffix=''])=>({provider,currency,url,parse,endpoint:url+suffix}));

function price(value){
  if(value==='-'||value==='—'||value===null)return null;
  const match=value?.match(/^(?:[$¥￥])?(\d+(?:\.\d+)?)(?:\s*(?:元|\/ MTok))?(?:<sup>\d+<\/sup>)?$/);
  return match?Number(match[1]):NaN;
}
function tier(label,input,read,write,output){
  return {label,input:price(input),read:price(read),write:price(write),output:price(output)};
}
function single(name,input,read,output,write=null,note){
  return {name,tiers:[tier('标准',input,read,write,output)],note};
}
function cachePair(input,read,short,long,output,prefix=''){
  return [tier(prefix+'5 分钟写入',input,read,short,output),tier(prefix+'1 小时写入',input,read,long,output)];
}
function markdown(text){
  return text.split(/\r?\n/).filter(line=>line.startsWith('|')&&line.endsWith('|'))
    .map(line=>line.slice(1,-1).split('|').map(cell=>cell.trim()));
}
function* tables(html){
  for(const table of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)){
    const rows=[];
    for(const row of table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
      const cells=Array.from(row[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi),match=>
        match[1].replace(/<\/?[a-z][^>]*>/gi,' ').replace(/&(?:nbsp|#160);/g,' ').replace(/\s+/g,' ').trim());
      rows.push(cells);
    }
    if(rows.length)yield rows;
  }
}
function firstTable(html){
  return tables(html).next().value??[];
}

function openAI(text){
  const section=text.split('### Standard pricing data')[1]?.split(/^### /m)[0];
  if(!section||!text.includes('per 1M tokens'))return [];
  const boundary=text.match(/up to ([\d,]+) input tokens, including cached input/);
  const limit=Number(boundary?.[1].replaceAll(',',''));
  let format;
  const entries=[];
  for(const row of markdown(section)){
    if(row[0]==='Model'){
      format=row.join('|').toLowerCase();
      continue;
    }
    const name=row[0].replace(/ \(<\d+K context length\)$/,'');
    if(!/^gpt-\d[\w.-]*$/i.test(name))continue;
    if(format==='model|input|output|cached input'&&row.length===4){
      entries.push(single(name,row[1],row[3],row[2]));
    }
    if(format==='model|short context input|short context output|short context cached input|short context 30m write|short context 12h write|long context input|long context output|long context cached input|long context 30m write|long context 12h write'&&row.length===11&&limit>0){
      entries.push({name,limit,tiers:[
        tier('≤ '+limit/1000+'K',row[1],row[3],row[4],row[2]),
        tier('> '+limit/1000+'K',row[6],row[8],row[9],row[7])
      ],note:'按单次请求的全部输入分档，缓存写入采用短时费率。'});
    }
  }
  return entries;
}
function claude(text){
  const rows=markdown(text.split('## Model pricing')[1]?.split(/^## /m)[0]??'');
  if(rows[0]?.join('|')!=='Model|Base input tokens|5m cache writes|1h cache writes|Cache hits and refreshes|Output tokens')return [];
  const entries=[];
  for(const [title,input,short,long,read,output] of rows){
    if(title==='Model'&&entries.length)break;
    const match=title.match(/^Claude ([a-z]+) (\d+(?:\.\d+)?)(?: \(for prompts (up to|over) ([\d,]+) tokens\)| \(\[limited availability\].+\))?$/i);
    if(!match)continue;
    const name='claude-'+match[1].toLowerCase()+'-'+match[2].replace('.','-');
    const limit=Number(match[4]?.replaceAll(',',''));
    const prefix=match[3]?(match[3]==='over'?'> ':'≤ ')+limit/1000+'K · ':'';
    const tiers=cachePair(input,read,short,long,output,prefix);
    if(match[3]==='over'){
      const previous=entries.at(-1);
      if(previous?.name===name&&previous.limit===limit)previous.tiers.push(...tiers);
    }else entries.push({name,tiers,ttl:true,...(match[3]?{limit}:{})});
  }
  return entries;
}
function grok(text){
  const [header,,...rows]=markdown(text.split('### Text API Pricing')[1]?.split(/^### /m)[0]??'');
  if(header?.join('|')!=='Model|Context|Input / 1M tokens|Cached input / 1M tokens|Output / 1M tokens')return [];
  const entries=[];
  for(const [title,,input,read,output] of rows){
    const match=title.match(/^(grok-[\w.-]+) \((<|≥) (\d+)k prompt tokens\)$/i);
    if(!match)continue;
    const [,name,sign,k]=match;
    const band=tier(sign+' '+k+'K',input,read,null,output);
    const limit=Number(k)*1000-1;
    if(sign==='<')entries.push({name,limit,tiers:[band]});
    else if(entries.at(-1)?.name===name&&entries.at(-1).limit===limit)entries.at(-1).tiers.push(band);
  }
  return entries;
}
function deepSeek(text){
  const [models,...rows]=firstTable(text);
  const versions=rows.find(r=>r[0]==='模型版本');
  const prices=rows.filter(r=>r.includes('空闲时段')||r.includes('高峰时段'));
  if(models?.[0]!=='模型'||prices.length!==6||!prices[0].some(c=>c.includes('缓存命中'))||
     !prices[2].some(c=>c.includes('缓存未命中'))||!prices[4].some(c=>c.includes('输出'))||
     !text.includes('9:00 - 12:00')||!text.includes('14:00 - 18:00'))return [];
  const entries=[];
  for(let i=1;i<models.length;i++){
    const name=models[i].split(' ')[0];
    if(!/^deepseek-[\w.-]+$/i.test(name))continue;
    const values=prices.map((r,index)=>{
      const pos=r.indexOf(index%2?'高峰时段':'空闲时段');
      return pos<0||r.length-pos!==models.length?undefined:r[pos+i];
    });
    const tiers=['空闲','高峰'].map((label,j)=>tier(label,values[2+j],values[j],values[2+j],values[4+j]));
    const aliases=[name,versions?.[i]];
    if(name==='deepseek-flash')aliases.push('deepseek-v4.1-flash','deepseek-v4-flash','deepseek-v4-flash-vision-exp');
    for(const id of aliases)if(/^deepseek-[\w.-]+$/i.test(id))entries.push({name:id.toLowerCase(),peak:true,tiers,note:'北京时间工作日 09–12、14–18 点按高峰计费。'});
  }
  return entries;
}
function gemini(text){
  const entries=[];
  for(const section of text.split(/^## /m)){
    const name=section.match(/^Gemini .+?\{#(gemini-[\w.-]+)\}/)?.[1];
    if(!name||/live|image|audio|transcribe|tts|robot|omni/.test(name))continue;
    const [header,input,output,read]=firstTable(section.split(/\nStandard\s*\n/)[1]??'');
    if(!header?.[2]?.includes('per 1M tokens in USD')||!input?.[0]?.startsWith('Input price')||
       !output?.[0]?.startsWith('Output price')||read?.[0]!=='Context caching price')continue;
    const rates=[input[2],read[2],output[2]];
    const bands=rates.map(v=>v?.match(/^(\$[\d.]+), prompts <= (\d+)k tokens (\$[\d.]+), prompts > \2k\b/));
    if(bands.every(m=>m&&m[2]===bands[0][2])){
      const k=bands[0][2];
      entries.push({name,limit:Number(k)*1000,tiers:[
        tier('≤ '+k+'K',bands[0][1],bands[1][1],null,bands[2][1]),
        tier('> '+k+'K',bands[0][3],bands[1][3],null,bands[2][3])
      ]});
      continue;
    }
    const textPrice=v=>v?.match(/^(\$[\d.]+) \(text \/ image \/ video\)/)?.[1];
    if(textPrice(input[2])&&textPrice(read[2])){
      entries.push(single(name,textPrice(input[2]),textPrice(read[2]),output[2],null,'按文本、图片及视频输入估算，音频另计。'));
      continue;
    }
    const promo=rates.map(value=>value?.match(/^(\$[\d.]+) through December 31, 2026\. (\$[\d.]+) starting January 1, 2027\./));
    if(promo.every(Boolean)){
      entries.push({name,priceChange:Date.UTC(2027,0,1),tiers:[
        tier('至 2026 年底',promo[0][1],promo[1][1],null,promo[2][1]),
        tier('2027 年起',promo[0][2],promo[1][2],null,promo[2][2])
      ],note:'按 UTC 日期切换，不含缓存存储费。'});
    }else{
      const cached=read[2]?.split(/ Implicit caching| \$[\d.]+ \/ 1,000,000 tokens per hour/)[0];
      const base=input[2]?.replace(' (text / image / video / audio)','');
      if([base,cached,output[2]].every(v=>/^\$[\d.]+$/.test(v)))entries.push(single(name,base,cached,output[2]));
    }
  }
  return entries;
}
function miniMax(text){
  const [header,...rows]=firstTable(text);
  if(header?.join('|')!=='Model|Input $ / M tokens|Output $ / M tokens|Prompt caching Read $ / M tokens')return [];
  return rows.filter(([id])=>/^MiniMax-M[\w.-]+$/i.test(id)).map(([name,input,output,read])=>single(name,input,read,output));
}
function glm(text){
  const entries=[];
  for(const [header,...rows] of tables(text)){
    if(header.join('|')!=='Model|Input|Cached Input|Cached Input Storage|Output')continue;
    for(const [name,input,read,storage,output] of rows){
      if(/^glm-[\d.]+(?:-flashx?(?:-legal)?)?$/i.test(name)&&storage==='Limited-time Free')
        entries.push(single(name,input,read,output,input,'国际站标准价，首次写入按输入价估算。'));
    }
  }
  return entries;
}
function step(text){
  const [header,...rows]=firstTable(text);
  if(header?.join('|')!=='Model ID|输入价格（缓存未命中）|输入价格（缓存命中）|输出价格')return [];
  return rows.filter(([id])=>/^step-[\w.-]+$/i.test(id)).map(([name,input,read,output])=>single(name,input,read,output,input));
}
function kimi(text){
  // The documentation encodes the same table as literal JSX data. Read strings only.
  const entries=[];
  for(const block of text.split('columns:[').slice(1)){
    const [header,rows]=block.split('],rows:[',2);
    if(!rows||!/输入.*输出.*缓存命中.*缓存写入（5min）.*缓存写入（1h）/.test(header))continue;
    const pattern=/children:\x60(kimi-k[\w.-]+)\x60\}\),((?:\x60¥[\d.]+ \/ MTok\x60,?){5})\]/g;
    for(const match of rows.split(']}')[0].matchAll(pattern)){
      const [input,output,read,short,long]=match[2].replaceAll('\x60','').split(',');
      entries.push({name:match[1],ttl:true,tiers:cachePair(input,read,short,long,output)});
    }
  }
  return entries;
}
function tencent(text){
  const [header,...rows]=firstTable(text);
  if(!header?.[4]?.includes('推理输入')||!header[5]?.includes('推理输出')||!header[6]?.includes('缓存命中'))return [];
  const entries=[];
  for(const [,name,condition,peak,input,output,read,short,long] of rows){
    if(!/^hy\d+(?:-flash|-preview)?$/i.test(name)||condition!=='-'||peak!=='-'||short!=='-'||long!=='-')continue;
    if(name==='hy4'){
      const base=tier('目录价',input,read,input,output);
      entries.push({name,priceChange:Date.parse('2027-01-01T00:00:00+08:00'),tiers:[
        {label:'限时五折',input:base.input/2,read:base.read/2,write:base.write/2,output:base.output/2},base
      ],note:'北京时间 2027 年 1 月 1 日起按目录价计算。'});
    }else entries.push(single(name,input,read,output,input));
  }
  return entries;
}
function qwen(text){
  const beijing=text.split('华北2-北京-h4')[1];
  if(!beijing)return [];
  const [header,...rows]=firstTable(beijing);
  if(!header?.[3]?.includes('输入单价')||!header[4]?.includes('输出单价'))return [];
  const entries=[];
  for(const [title,,range,input,output] of rows){
    const name=title.split(' ')[0];
    if(!/^qwen[\d.]+-max(?:-\d[\d-]*)?$/.test(name)||range!=='0&lt;Token≤1M')continue;
    const base=price(input);
    const entry=single(name,input,null,output,null,'北京地域，缓存读取需核对控制台费率。');
    if(name==='qwen4-max'){
      entry.ttl=true;
      entry.tiers=cachePair(input,null,String(base*1.25),String(base*2),output);
    }
    entries.push(entry);
  }
  return entries;
}
