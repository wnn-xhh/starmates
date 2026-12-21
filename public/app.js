import {icon} from './icons.js';
import {short, sum, trend, donut, paintChip, palette, escapeText as esc} from './charts.js';
import {officialPrice,referenceFX,convert,ecbPage,verifiedOn,setDownloadedPrices,catalogNames} from './pricing.js';
const $ = s=>document.querySelector(s);
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i));
let data, active, bins=[], mode='tokens', detail='models', tab='rate', sort='tokens', search='', loading=false;
const nf=n=>n.toLocaleString('en-US');
let currency=localStorage.getItem('tokenscope.currency')==='USD'?'USD':'CNY';
const fx=()=>data?.fx||referenceFX;
function money(value,from='CNY',unitPrice=false){
  const n=convert(value,from,currency,fx().cnyPerUsd);
  return (currency==='USD'?'$':'¥')+n.toLocaleString('en-US',{minimumFractionDigits:unitPrice?0:2,maximumFractionDigits:unitPrice?6:Math.abs(n)<1?4:2});
}
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const time=n=>new Date(n).toLocaleTimeString('zh-CN',{hour12:false});
const clean=()=>({input:0,read:0,write:0,output:0,requests:0});
const fields=['input','read','write','output','requests'];
function add(target,r){for(const k of fields)target[k]+=r[k];}
function rate(r){const input=r.input+r.read+r.write;return input?r.read/input*100:null;}
const pct=n=>n==null?'—':n.toFixed(1)+'%';
const route=()=>['models','sources','ledger','pricing'].includes(location.hash.slice(1))?location.hash.slice(1):'overview';
const currentRecords=()=>data?.records||[];
const ledgerNav=document.createElement('a');
ledgerNav.href='#ledger';ledgerNav.dataset.nav='ledger';ledgerNav.innerHTML=icon('cost')+'费用明细';
document.querySelector('nav').append(ledgerNav);
const pricingNav=document.createElement('a');
pricingNav.href='#pricing';pricingNav.dataset.nav='pricing';pricingNav.innerHTML=icon('sliders')+'模型定价';
document.querySelector('nav').append(pricingNav);
const currencyControl=document.createElement('div');
currencyControl.className='seg currency-switch';currencyControl.setAttribute('role','group');currencyControl.setAttribute('aria-label','显示货币');
currencyControl.innerHTML='<button data-currency="USD" aria-label="以美元查看">$ USD</button><button data-currency="CNY" aria-label="以人民币查看">¥ CNY</button>';
$('.controls').prepend(currencyControl);
const selectedDay=$('#custom-day');
let today=dateKey(new Date());
selectedDay.value=today;
$('#range').value='today';
const agentFilter=document.createElement('select');
agentFilter.className='agent-filter';agentFilter.setAttribute('aria-label','筛选 Agent 工具');
$('.controls').prepend(agentFilter);
$('#range').add(new Option('全部历史','all'),$('#range option[value=custom]'));
function chargesText(charges={}){
  const parts=[];
  if('CNY' in charges||'USD' in charges)parts.push(money((charges.CNY||0)+convert(charges.USD||0,'USD','CNY',fx().cnyPerUsd)));
  for(const [unit,v] of Object.entries(charges))if(unit!=='USD'&&unit!=='CNY')parts.push(nf(v)+' '+unit);
  return parts.join(' / ');
}
function addCharges(target,charges){
  for(const [unit,amount] of Object.entries(charges||{}))target[unit]=(target[unit]||0)+amount;
}
function matchesAgent(r,name){return !name||r.source===name||r.via===name;}

function period(){
  const choice=$('#range').value, now=new Date(), single=['today','custom'].includes(choice);
  const end=choice==='custom'&&selectedDay.value?new Date(selectedDay.value+'T00:00:00'):new Date(now);
  end.setHours(0,0,0,0);end.setDate(end.getDate()+1);
  const start=new Date(end);start.setDate(start.getDate()-(single||choice==='all'?1:Number(choice)));
  if(choice==='all'&&data){
    const first=currentRecords().find(r=>matchesAgent(r,agentFilter.value));
    if(first){start.setTime(first.at);start.setHours(0,0,0,0);}
    if(!agentFilter.value)for(const key of Object.keys(data.billing.bills)){
      const billDate=new Date(key+'T00:00:00');if(billDate<start)start.setTime(+billDate);
    }
  }
  return {start,end,single,minutes:Math.max(1,(Math.min(+now,+end)-start)/60000)};
}
function estimate(r){
  const t=Object.hasOwn(data.billing.rates,r.model)?data.billing.rates[r.model]:null;
  if(t)return ['input','read','write','output'].reduce((a,k)=>a+r[k]*t[k]/1e6,0);
  if(!sum(r))return 0;
  const p=officialPrice(r.model);
  const value=r.official;
  return p&&value!=null?convert(value,p.currency,'CNY',fx().cnyPerUsd):null;
}
function summarize(){
  const p=period(),total=clean(),byModel=new Map(),days=[],buckets=[],charges={};
  for(let d=new Date(p.start);d<p.end;d.setDate(d.getDate()+1))days.push({...clean(),day:dateKey(d),cost:0,unknown:false});
  if(days.length===1)p.single=true;
  if(p.single){
    for(let i=0;i<24;i++)buckets.push({...clean(),label:String(i).padStart(2,'0')+':00'});
  }else if(days.length>90){
    for(const month of new Set(days.map(d=>d.day.slice(0,7))))buckets.push({...clean(),month,label:month.slice(2).replace('-','/')});
  }else days.forEach(d=>buckets.push({...clean(),label:d.day.slice(5).replace('-','/')}));
  const dayIndex=new Map(days.map((d,i)=>[d.day,i]));
  for(const r of currentRecords()){
    if(r.at<p.start||r.at>=p.end||!matchesAgent(r,agentFilter.value))continue;
    const date=new Date(r.at), i=dayIndex.get(dateKey(date)),day=days[i],bill=estimate(r);
    const model=byModel.get(r.model)||{...clean(),model:r.model,sources:new Set(),cost:null,charges:{},missing:false};
    addCharges(charges,r.charges);addCharges(model.charges,r.charges);day.charges??={};addCharges(day.charges,r.charges);
    model.sources.add(r.source);if(bill!=null&&sum(r))model.cost=(model.cost??0)+bill;
    const missing=bill==null||(r.unpriced&&!Object.hasOwn(data.billing.rates,r.model));
    if(missing){day.unknown=true;model.missing=true;}
    if(bill!=null&&sum(r)){day.cost+=bill;day.priced=true;}
    const bucket=days.length>90?buckets.find(b=>b.month===day.day.slice(0,7)):buckets[p.single?date.getHours():i];
    for(const item of [total,model,day,bucket])add(item,r);
    byModel.set(r.model,model);
  }
  const models=[...byModel.values()].sort((a,b)=>sum(b)-sum(a));
  const priced=models.filter(m=>m.cost!=null);
  const cost=(!models.length||priced.length)?priced.reduce((n,m)=>n+m.cost,0):null;
  const bills=days.flatMap(d=>Object.hasOwn(data.billing.bills,d.day)?[data.billing.bills[d.day]]:[]);
  buckets.forEach(b=>b.inputTotal=b.input+b.read+b.write);
  return {...p,total,models,days,buckets,cost,charges,missing:models.filter(m=>m.missing).length,paid:!agentFilter.value&&bills.length?bills.reduce((a,b)=>a+b,0):null};
}
function cardLabel(name,ic){return '<div class="metric-label">'+icon(ic)+name+'</div>';}
function kpis(s){
  const v=sum(s.total),hit=rate(s.total),speed=v/s.minutes;
  const reported=chargesText(s.charges);
  const useReported=!!reported&&s.cost==null;
  const fee=useReported?reported:s.cost==null?'待定价':money(s.cost);
  return '<section class="metrics"><article class="hero metric"><canvas id="chip-art" aria-hidden="true"></canvas><div class="hero-text">'+cardLabel('Token 总消耗','layers')+'<div class="big hero-value" title="'+nf(v)+'">'+short(v,2)+'</div><div class="hero-foot"><span class="glow-dot"></span>'+nf(s.total.requests)+' 次请求</div></div></article>'+
    '<article class="metric expense">'+cardLabel(useReported?'来源记录费用':s.missing&&s.cost!=null?'预估费用（已定价小计）':'预估费用','cost')+'<div class="big '+(s.cost==null?'unknown':'')+(useReported?' reported':'')+'">'+esc(fee)+'</div><button class="metric-foot link" data-action="billing">'+(s.paid!=null?'已登记实付 '+money(s.paid):useReported?'含计费记录的调用':s.missing?s.missing+' 个模型待定价':'费用设置')+icon('arrow')+'</button></article>'+
    '<article class="metric">'+cardLabel('平均消耗速率','speed')+'<div class="big">'+short(speed,1)+'</div><div class="metric-foot">Token / 分钟</div><div class="sparkbars" aria-hidden="true">'+s.buckets.map(b=>'<b style="height:'+Math.max(5,sum(b)/Math.max(1,...s.buckets.map(sum))*100)+'%"></b>').join('')+'</div></article>'+
    '<article class="metric">'+cardLabel('缓存命中率','target')+'<div class="big">'+(hit==null?'—':hit.toFixed(1)+'<small>%</small>')+'</div><div class="metric-foot">命中 '+short(s.total.read)+' Token</div><div class="mini-track" aria-hidden="true"><b style="width:'+(hit||0)+'%"></b></div></article></section>';
}
function panelTitle(ic,title){return '<h2>'+icon(ic)+title+'</h2>';}
function expenseSummary(s){
  const items=[
    ['模型费率估算',s.cost==null?'待定价':money(s.cost),s.missing?s.missing+' 个模型尚有未估算用量':'按官网或自定义单价','cost'],
    ['工具记录费用',chargesText(s.charges)||'—','仅含工具提供金额或积分的记录','terminal'],
    ['已登记实付',s.paid==null?'—':money(s.paid),agentFilter.value?'切换至全部工具查看全机账单':'按账单日期汇总','calendar']
  ];
  return '<section class="expense-summary">'+items.map(([label,value,note,ic])=>'<article class="metric">'+cardLabel(label,ic)+'<div class="big">'+esc(value)+'</div><div class="metric-foot">'+esc(note)+'</div></article>').join('')+'</section>';
}
function graphs(s){
  const t=sum(s.total);
  return '<section class="graphs"><article class="panel trend-panel"><div class="panel-heading">'+panelTitle('pulse','消耗趋势')+
    '<div class="seg"><button data-mode="tokens" aria-pressed="'+(mode==='tokens')+'">Token</button><button data-mode="requests" aria-pressed="'+(mode==='requests')+'">请求数</button></div></div><div class="chart-body">'+trend(s.buckets,mode)+'</div></article>'+
    '<article class="panel distribution"><div class="panel-heading">'+panelTitle('layers','模型占比')+'<span class="muted">按 Token</span></div><div class="distribution-body">'+donut(s.models)+
    '<div class="model-legend">'+(s.models.length?s.models.map((m,i)=>'<div title="'+esc(m.model)+'"><b style="--color:'+palette[i%palette.length]+'"></b><span>'+esc(m.model)+'</span><strong>'+pct(sum(m)/t*100)+'</strong></div>').join(''):'<small>暂无用量</small>')+'</div></div></article></section>';
}
function modelTable(s,full){
  let rows=s.models.filter(m=>m.model.toLowerCase().includes(full?search.toLowerCase():''));
  if(full)rows.sort((a,b)=>sort==='tokens'?sum(b)-sum(a):sort==='requests'?b.requests-a.requests:(b.cost??-1)-(a.cost??-1));
  return '<div class="table-scroll"><table><thead><tr><th>模型名称</th><th>总 Token</th><th>'+(full?'普通输入':'输入 Token')+'</th>'+(full?'<th>缓存读取</th><th>缓存写入</th>':'')+'<th>输出 Token</th>'+(full?'<th>Token / 分钟</th>':'')+'<th>命中率</th><th>请求数</th><th>模型费率估算</th><th>来源记录费用</th></tr></thead><tbody>'+
    (rows.length?rows.map(m=>'<tr><td><div class="model-id"><span class="model-icon '+(m.sources.has('Claude Code')?'claude':'')+'">'+icon(m.sources.has('Claude Code')?'pulse':'chip')+'</span><div><strong>'+esc(m.model)+'</strong><small>'+esc([...m.sources].join(' / '))+'</small></div></div></td><td class="strong" title="'+nf(sum(m))+'">'+short(sum(m),2)+'</td><td>'+short(full?m.input:m.input+m.read+m.write,2)+'</td>'+(full?'<td>'+short(m.read,2)+'</td><td>'+short(m.write,2)+'</td>':'')+'<td>'+short(m.output,2)+'</td>'+(full?'<td>'+short(sum(m)/s.minutes,2)+'</td>':'')+'<td><span class="hit">'+pct(rate(m))+'</span></td><td>'+nf(m.requests)+'</td><td>'+(m.cost==null?'<button class="plain-link" data-price="'+esc(m.model)+'">待定价</button>':money(m.cost)+(m.missing?'（部分）':''))+'</td><td>'+esc(chargesText(m.charges)||'—')+'</td></tr>').join(''):'<tr><td colspan="9" class="empty">'+(search&&full?'没有匹配的模型':'此时段没有用量记录')+'</td></tr>')+'</tbody></table></div>';
}
function dayTable(s){
  return '<div class="table-scroll"><table><thead><tr><th>日期</th><th>总 Token</th><th>请求数</th><th>缓存命中率</th><th>预估费用</th><th>来源记录费用</th><th>全机登记实付</th></tr></thead><tbody>'+[...s.days].reverse().map(d=>'<tr><td><button class="plain-link" data-day="'+d.day+'">'+d.day+'</button></td><td class="strong">'+nf(sum(d))+'</td><td>'+nf(d.requests)+'</td><td>'+pct(rate(d))+'</td><td>'+(d.unknown?(d.priced?money(d.cost)+'（部分）':'待定价'):money(d.cost))+'</td><td>'+esc(chargesText(d.charges)||'—')+'</td><td>'+(Object.hasOwn(data.billing.bills,d.day)?money(data.billing.bills[d.day]):'—')+'</td></tr>').join('')+'</tbody></table></div>';
}
function details(s,full){
  const isDay=detail==='days';
  return '<article class="panel detail-panel"><div class="panel-heading">'+panelTitle('list',isDay?'每日明细':'模型用量明细')+'<div class="table-tools"><div class="seg"><button data-detail="models" aria-pressed="'+!isDay+'">按模型</button><button data-detail="days" aria-pressed="'+isDay+'">按天</button></div>'+(full?'':'<a class="view-all" href="#models" aria-label="查看全部明细">'+icon('arrow')+'</a>')+'</div></div>'+
    (full&&!isDay?'<div class="filters"><label>'+icon('search')+'<input id="search" placeholder="搜索模型" aria-label="搜索模型" value="'+esc(search)+'"></label><select id="sort" aria-label="排序"><option value="tokens">按总消耗排序</option><option value="requests">按请求数排序</option><option value="cost">按预估费用排序</option></select></div>':'')+
    '<div id="table-area">'+(isDay?dayTable(s):modelTable(s,full))+'</div></article>';
}
function sources(){
  const agents=data.sources.map(source=>{
    const total=clean(),charges={};
    for(const r of data.records)if(matchesAgent(r,source.name)){add(total,r);addCharges(charges,r.charges);}
    return {...source,total,charges};
  }).sort((a,b)=>sum(b.total)-sum(a.total)||a.name.localeCompare(b.name));
  const counted=agents.filter(a=>sum(a.total)>0).length;
  const rows=agents.map(a=>{
    const measured=sum(a.total)>0, issues=a.errors||a.invalid;
    const activity=Object.entries(a.activities||{}).map(([k,v])=>nf(v)+' 条'+k).join('，');
    const status=issues?'部分记录不可读':measured?'已接入用量':activity?'仅活动记录':'已发现';
    const note=[activity,a.shared?a.shared+' 条与 MiniMax Agent 共享，总览已去重':'',!measured&&!activity?'尚无可解析的逐次用量':''].filter(Boolean).join(' · ');
    return '<tr><td><div class="model-id"><span class="model-icon">'+icon(measured?'terminal':'monitor')+'</span><div><strong>'+esc(a.name)+'</strong><small>'+esc(a.location||'用量日志')+'</small></div></div></td><td><span class="source-state '+(measured?'measured':'')+'">'+status+'</span></td><td>'+a.files+'</td><td class="strong">'+(measured?nf(sum(a.total)):'—')+'</td><td>'+esc(chargesText(a.charges)||'—')+'</td><td class="coverage">'+esc(note||'可按模型和日期查看')+'</td><td>'+(measured?'<button class="plain-link" data-agent="'+esc(a.name)+'">查看用量 '+icon('arrow')+'</button>':'—')+'</td></tr>';
  }).join('');
  return '<article class="panel detail-panel"><div class="panel-heading">'+panelTitle('database','本机工具')+'<span class="muted">发现 '+agents.length+' 个工具 · '+counted+' 个有 Token 记录 · 全部历史</span></div><div class="table-scroll"><table class="sources-table"><thead><tr><th>工具名称 / 检测位置</th><th>数据状态</th><th>数据文件</th><th>历史 Token</th><th>来源记录费用</th><th>统计说明</th><th></th></tr></thead><tbody>'+rows+'</tbody></table></div></article>'+
    '<article class="panel definitions"><div class="panel-heading">'+panelTitle('sliders','统计口径')+'<button data-action="billing">'+icon('cost')+'费用设置</button></div><dl><div><dt>本机扫描</dt><dd>检查已知的应用数据目录、Windows 安装登记、命令行与编辑器扩展。页面每分钟更新，刷新可重新检查数据文件。</dd></div><div><dt>缓存命中率</dt><dd>缓存读取 Token ÷ 全部输入 Token。平均速率为总消耗除以区间已过去的分钟数。</dd></div><div><dt>费用来源</dt><dd>货币金额按所选币种展示，积分单列。模型估算使用官网快照或自定义单价，登记实付保留原始人民币金额。</dd></div><div><dt>共享调用</dt><dd>MiniMax Agent 使用 OpenCode 执行的请求，在两个工具视图均可查看，全部工具合计按调用 ID 只计一次。</dd></div></dl></article>';
}
function modelNames(){
  return [...new Set(data.records.map(r=>r.model))].sort((a,b)=>a.localeCompare(b));
}
const priceColumns=[['input','普通输入'],['read','缓存读取'],['write','缓存写入'],['output','输出']];
function officialLink(p){
  return '<a class="official-link" href="'+esc(p.url)+'" target="_blank" rel="noopener noreferrer">'+esc(p.provider)+' 官网 ↗</a>';
}
function fxNote(){
  const quote=fx();
  return '<a class="official-link" href="'+ecbPage+'" target="_blank" rel="noopener noreferrer">ECB 汇率 ↗</a>　'+quote.date+'　$1 = ¥'+quote.cnyPerUsd.toFixed(4);
}
function unitTable(tiers,native){
  return '<div class="table-scroll"><table><thead><tr><th>计费条件</th>'+priceColumns.map(([,label])=>'<th>'+label+'</th>').join('')+'</tr></thead><tbody>'+
    tiers.map(t=>'<tr><td>'+esc(t.label)+'</td>'+priceColumns.map(([k])=>'<td>'+(t[k]==null?'—':money(t[k],native,true))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
let priceFilter='all',priceQuery='',checkingPrices=false,showSources=false,pricePoll;
function priceTime(at){
  return dateKey(new Date(at))+' '+time(at).slice(0,5);
}
function priceSyncPanel(){
  const {sources,entries,updating,saveFailed}=data.prices;
  const busy=updating||checkingPrices;
  const updated=Math.max(0,...sources.map(s=>s.updated));
  const failed=sources.filter(s=>s.failed).length;
  const summary=busy?'正在检查官网定价…':failed?failed+' 个来源更新失败，已沿用可用价格':
    updated?'最近更新 '+priceTime(updated):'正在使用内置价格';
  const rows=sources.map(s=>{
    const state=s.checking?'检查中':s.failed?(s.updated?'使用缓存':'使用内置价'):s.updated?'已同步':'待检查';
    return '<div>'+officialLink(s)+'<span class="'+(s.failed?'sync-warning':'')+'">'+state+'</span>'+
      '<span>'+s.count+' 个型号</span><time>'+(s.updated?priceTime(s.updated):'—')+'</time></div>';
  }).join('');
  return '<section class="panel price-sync"><div class="sync-top"><div><h2>官网自动更新</h2>'+
    '<p role="status">'+summary+' · 每 24 小时检查一次</p></div>'+
    '<button id="sync-prices" '+(busy?'disabled class="spinning"':'')+'>'+icon('refresh')+(busy?'更新中':'立即更新')+'</button></div>'+
    (saveFailed?'<p class="sync-warning">本次更新仅在当前运行期间生效，无法保存价格缓存。</p>':'')+
    '<details id="price-sources" '+(showSources?'open':'')+'><summary>'+sources.length+' 个官网来源 · '+entries.length+' 个型号及别名</summary>'+
    '<div class="sync-grid">'+rows+'</div></details></section>';
}
function priceRows(){
  const local=modelNames();
  const names=[...local];
  const seen=new Set(local.map(name=>name.toLowerCase()));
  if(priceFilter!=='local'){
    for(const name of catalogNames().sort())if(!seen.has(name.toLowerCase()))names.push(name);
  }
  const query=priceQuery.trim().toLowerCase().replace(/\s+/g,'-');
  const rows=names.map(name=>{
    const provider=officialPrice(name)?.provider||'';
    if(priceFilter!=='all'&&priceFilter!=='local'&&provider!==priceFilter)return '';
    if(!name.toLowerCase().replace(/\s+/g,'-').includes(query)&&!provider.toLowerCase().includes(query))return '';
    const p=officialPrice(name),custom=Object.hasOwn(data.billing.rates,name);
    const tiers=p?.tiers.length?p.tiers:[{label:p?'渠道计费':'待核实'}];
    const source=data.prices.sources.find(s=>s.provider===p?.provider);
    const origin=p?.refreshed?((source?.failed||p.refreshed!==source?.updated?'缓存 ':'官网 ')+dateKey(new Date(p.refreshed))):'内置 '+verifiedOn;
    const action=local.includes(name)?'<button class="plain-link" data-price="'+esc(name)+'">'+(custom?'自定义生效':'费率设置')+'</button>':'—';
    return tiers.map((t,i)=>'<tr>'+(i?'':'<td rowspan="'+tiers.length+'"><strong>'+esc(name)+'</strong><small class="price-meta">'+(p?officialLink(p)+' · '+p.currency+'<br>'+origin:'无已核实的公开单价')+'</small></td>')+
      '<td>'+esc(t.label)+'</td>'+priceColumns.map(([k])=>'<td>'+(t[k]==null?'—':money(t[k],p.currency,true))+'</td>').join('')+
      (i?'':'<td rowspan="'+tiers.length+'" class="price-note">'+esc(p?.note||(p?'标准按量 API 定价。':'可补充自定义费率。'))+'</td><td rowspan="'+tiers.length+'">'+action+'</td>')+'</tr>').join('');
  }).join('');
  return rows||'<tr><td colspan="8">当前条件下没有匹配的模型。</td></tr>';
}
function pricingPage(){
  const filters=[['all','全部模型'],['local','本机模型'],...data.prices.sources.map(s=>[s.provider,s.provider==='Google'?'Google · Gemini':s.provider])];
  const options=filters.map(([value,label])=>'<option value="'+esc(value)+'" '+(value===priceFilter?'selected':'')+'>'+esc(label)+'</option>').join('');
  return priceSyncPanel()+'<article class="panel"><div class="panel-heading">'+panelTitle('sliders','官网单价')+'</div>'+
    '<div class="filters"><label>'+icon('search')+'<input id="price-search" type="search" placeholder="搜索模型或厂商" aria-label="搜索模型或厂商" value="'+esc(priceQuery)+'"></label>'+
    '<select id="price-filter" aria-label="查看定价目录">'+options+'</select></div>'+
    '<p class="pricing-intro">每百万 Token · '+currency+'。历史用量按当前单价估算，自定义费率优先。</p>'+
    '<div class="table-scroll"><table class="price-table"><thead><tr><th>模型 / 官方来源</th><th>计费条件</th>'+priceColumns.map(([,v])=>'<th>'+v+'</th>').join('')+'<th>适用说明</th><th></th></tr></thead><tbody>'+
    priceRows()+'</tbody></table></div></article>';
}
const chartResize=new ResizeObserver(entries=>{
  for(const {target,contentRect} of entries){
    if(!target.isConnected||!contentRect.width)continue;
    target.innerHTML=trend(bins,mode,Math.round(contentRect.width)-22);
  }
});
function render(){
  const currentDay=dateKey(new Date());
  if(currentDay!==today){
    if($('#range').value!=='custom')selectedDay.value=currentDay;
    today=currentDay;
  }
  const page=route(),hideFilters=page==='sources'||page==='pricing',titles={overview:'用量总览',models:'模型明细',sources:'数据源',ledger:'费用明细',pricing:'模型定价'};
  document.querySelectorAll('[data-nav]').forEach(n=>{if(n.dataset.nav===page)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});
  $('#page-title').textContent=titles[page];
  $('#date-heading').innerHTML='<span class="status-dot"></span> 本机 AI 用量监测<span class="context-line"></span>'+new Date().toLocaleDateString('zh-CN',{month:'long',day:'numeric',weekday:'long'});
  $('.date-select').hidden=hideFilters;selectedDay.hidden=hideFilters||$('#range').value!=='custom';
  agentFilter.hidden=hideFilters||!data;
  for(const b of currencyControl.children)b.setAttribute('aria-pressed',String(b.dataset.currency===currency));
  if(!data)return;
  const selected=agentFilter.value;
  agentFilter.replaceChildren(new Option('全部工具',''));
  const measured=new Set(currentRecords().flatMap(r=>r.via?[r.source,r.via]:[r.source]));
  for(const name of [...measured].sort())agentFilter.add(new Option(name,name));
  if(measured.has(selected))agentFilter.value=selected;
  active=summarize();bins=active.buckets;
  chartResize.disconnect();
  if(page==='ledger'){
    const note='按本机工具原始用量与所选费率估算。来源费用取自工具自身的日志或数据库，实付金额按账单日登记。';
    $('#content').innerHTML='<p class="ledger-note">'+note+'</p>'+expenseSummary(active)+details(active,true);
  }else $('#content').innerHTML=page==='pricing'?pricingPage():page==='sources'?sources():page==='models'?details(active,true):kpis(active)+graphs(active)+details(active,false);
  if((page==='overview'||page==='models')&&agentFilter.value&&!active.models.length){
    const last=currentRecords().findLast(r=>matchesAgent(r,agentFilter.value)&&sum(r)>0);
    if(last){
      const day=dateKey(new Date(last.at));
      $('#content').insertAdjacentHTML('afterbegin','<p class="ledger-note">'+esc(agentFilter.value)+' 在所选时段没有用量记录。<button class="plain-link" data-day="'+day+'">查看最近有用量的日期（'+day+'）</button></p>');
    }
  }
  if($('.chart-body'))chartResize.observe($('.chart-body'));
  $('#content').setAttribute('aria-busy','false');paintChip($('#chip-art'));
  if($('#sort'))$('#sort').value=sort;
  $('#sync-status').innerHTML=fxNote()+'　·　最近同步 '+time(data.updated);
}
async function reload(manual=false){
  if(loading)return;loading=true;$('#refresh').disabled=true;$('#refresh').classList.add('spinning');
  try {
    const res=await fetch('/api/usage'+(manual?'?refresh=1':''));
    if(!res.ok)throw Error();
    data=await res.json();
    data.prices??={entries:[],sources:[]};
    setDownloadedPrices(data.prices.entries);
    clearTimeout(pricePoll);
    if(data.prices.updating)pricePoll=setTimeout(()=>reload(),3000);
    render();
    $('#status').textContent=data.sources.some(s=>s.errors||s.invalid)?'部分日志无法读取，可在数据源查看状态。':'';
  }
  catch{$('#status').textContent='无法读取本机用量，请确认本地服务正在运行，再点击刷新。';if(!data)$('#content').innerHTML='';}
  finally{loading=false;$('#refresh').disabled=false;$('#refresh').classList.remove('spinning');}
}
async function refreshPrices(){
  if(checkingPrices||data.prices.updating)return;
  checkingPrices=true;
  render();
  try{
    const result=await fetch('/api/prices/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    if(!result.ok)throw Error();
    checkingPrices=false;
    await reload();
  }catch{
    $('#status').textContent='无法连接本机定价服务，请稍后重试。';
  }finally{
    checkingPrices=false;
    if(route()==='pricing')render();
  }
}
function formFields(model){
  const names=modelNames(),selected=model||active?.models[0]?.model||names[0];
  document.querySelectorAll('[data-btab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.btab===tab)));
  $('#form-status').textContent='';
  if(tab==='rate'){
    const custom=Object.hasOwn(data.billing.rates,selected),rates=custom?data.billing.rates[selected]:{};
    $('#form-fields').innerHTML='<p>如需覆盖官网定价，可填写每百万 Token 的人民币单价。保存后按自定义费率估算。</p><label>模型<select id="price-model">'+names.map(n=>'<option '+(n===selected?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label><div class="price-grid">'+[['input','普通输入'],['read','缓存读取'],['write','缓存写入'],['output','输出']].map(([k,label])=>'<label>'+label+'<input type="number" min="0" max="1000000000000" step="any" required name="'+k+'" placeholder="¥ / 1M" value="'+(rates[k]??'')+'"></label>').join('')+'</div>';
    const p=selected&&officialPrice(selected);
    const info=document.createElement('section');
    info.className='rate-preview';
    info.innerHTML=p?officialLink(p)+' · 每百万 Token · '+currency+(p.tiers.length?unitTable(p.tiers,p.currency):'')+'<p>'+esc(p.note||'标准按量 API 定价。')+'</p>':'暂未核实官方单价。';
    $('#form-fields .price-grid').before(info);
    if(custom)info.insertAdjacentHTML('beforeend','<button type="button" class="plain-link" id="clear-rate">移除自定义费率</button>');
  }else{
    const day=selectedDay.value||dateKey(new Date());
    $('#form-fields').innerHTML='<p>按账单日期登记当日 AI 实付总额（人民币）。同一天再次保存会更新金额。</p><label>账单日期<input required type="date" id="bill-date" value="'+day+'"></label><label>当日实付金额<input type="number" min="0" max="1000000000000" step=".01" id="bill-value" placeholder="留空可移除该日金额" value="'+(data.billing.bills[day]??'')+'"></label>';
  }
  $('#billing-form [type=submit]').disabled=tab==='rate'&&!names.length;
}
function billing(model){
  tab='rate';formFields(model);$('#billing-dialog').showModal();
}
$('#billing-form').addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,button=form.querySelector('[type=submit]');button.disabled=true;
  const edit=tab==='rate'?{kind:'rate',model:$('#price-model').value,value:Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,Number(v)]))}:{kind:'bill',date:$('#bill-date').value,value:$('#bill-value').value===''?null:Number($('#bill-value').value)};
  try{const res=await fetch('/api/billing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(edit)});if(!res.ok)throw Error();data.billing=await res.json();$('#billing-dialog').close();render();}
  catch{$('#form-status').textContent='保存失败，请重试。';}finally{button.disabled=false;}
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.currency){
    currency=b.dataset.currency;localStorage.setItem('tokenscope.currency',currency);render();
  }else if(b.id==='clear-rate'){
    const name=$('#price-model').value;
    b.disabled=true;
    fetch('/api/billing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'rate',model:name,value:null})})
      .then(async res=>{if(!res.ok)throw Error();data.billing=await res.json();formFields(name);render();})
      .catch(()=>{b.disabled=false;$('#form-status').textContent='移除失败，请重试。';});
  }else if(b.id==='close-dialog')$('#billing-dialog').close();
  else if(b.id==='refresh')reload(true);
  else if(b.id==='sync-prices')refreshPrices();
  else if(b.dataset.mode){mode=b.dataset.mode;render();}
  else if(b.dataset.detail){detail=b.dataset.detail;render();}
  else if(b.dataset.action==='billing'||b.dataset.price)billing(b.dataset.price);
  else if(b.dataset.btab){tab=b.dataset.btab;formFields();}
  else if(b.dataset.agent){agentFilter.value=b.dataset.agent;$('#range').value='all';detail='models';location.hash='overview';render();window.scrollTo(0,0);}
  else if(b.dataset.day){$('#range').value='custom';selectedDay.value=b.dataset.day;detail='models';if(route()!=='ledger')location.hash='overview';render();window.scrollTo(0,0);}
});
document.addEventListener('toggle',e=>{
  if(e.target.id==='price-sources'&&e.target.isConnected)showSources=e.target.open;
},true);
document.addEventListener('change',e=>{
  if(e.target.id==='price-filter'){priceFilter=e.target.value;priceQuery='';render();}
  if(e.target.id==='range'||e.target===selectedDay||e.target===agentFilter)render();
  if(e.target.id==='price-model')formFields(e.target.value);
  if(e.target.id==='bill-date')$('#bill-value').value=data.billing.bills[e.target.value]??'';
  if(e.target.id==='sort'){sort=e.target.value;render();}
});
document.addEventListener('input',e=>{
  if(e.target.id==='price-search'){priceQuery=e.target.value;$('.price-table tbody').innerHTML=priceRows();}
  if(e.target.id==='search'){search=e.target.value;$('#table-area').innerHTML=modelTable(active,true);}});
function showTip(plot,i){
  const b=bins[i],tip=plot.querySelector('.tip');if(!b||!tip)return;
  plot.dataset.index=i;tip.hidden=false;
  tip.style.left=Math.min(72,Math.max(0,100*i/(bins.length-1)-10))+'%';
  tip.innerHTML='<strong>'+esc(b.label)+'</strong><br>输入 '+nf(b.inputTotal)+'<br>输出 '+nf(b.output)+'<br>请求 '+nf(b.requests);
}
document.addEventListener('pointerover',e=>{if(e.target.hasAttribute?.('data-bin'))showTip(e.target.closest('.plot'),Number(e.target.dataset.bin));});
document.addEventListener('pointerout',e=>{const plot=e.target.closest?.('.plot');if(plot&&!plot.contains(e.relatedTarget))plot.querySelector('.tip').hidden=true;});
document.addEventListener('keydown',e=>{if(e.target.matches('.plot')&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();showTip(e.target,Math.max(0,Math.min(bins.length-1,Number(e.target.dataset.index??-1)+(e.key==='ArrowLeft'?-1:1))));}});
document.addEventListener('focusout',e=>{if(e.target.matches('.plot'))e.target.querySelector('.tip').hidden=true;});
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden && $('#range').value==='today' && today!==dateKey(new Date()))reload();
});
render();reload();setInterval(()=>{if(!document.hidden&&!$('#billing-dialog').open&&!document.querySelector('#search:focus,#price-search:focus'))reload();},60000);
