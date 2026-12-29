import {paginate,changePage} from './paging.js';
import {icon} from './icons.js';
import {toolIcon} from './tool-icons.js';
import {mountOffice} from './office.js';
import {short, sum, trend, donut, palette, escapeText as esc} from './charts.js';
import {officialPrice,referenceFX,convert,ecbPage,verifiedOn,setDownloadedPrices,catalogNames} from './pricing.js';
const $ = s=>document.querySelector(s);
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i));
let data, active, bins=[], mode='tokens', detail='models', tab='rate', sort='tokens', search='', loading=false;
let toolCatalog=[], toolsLoading=false, toolState='all', toolCat='all', toolQuery='', launchingTool='';
const nf=n=>n.toLocaleString('en-US');
let homePeriod='today';
let currency=(localStorage.getItem('starmates.currency')??localStorage.getItem('tokenscope.currency'))==='USD'?'USD':'CNY';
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
const route=()=>['models','sources','ledger','pricing','ranking','office','crew','showcase','settings'].includes(location.hash.slice(1))?location.hash.slice(1):'overview';
const currentRecords=()=>data?.records||[];
let toastTimer;
function toast(msg){
  const el=$('#toast');
  if(!el)return;
  el.textContent=msg;
  el.hidden=false;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{el.classList.remove('show');el.hidden=true;},2400);
}
const office=mountOffice({render,route,estimate,money,records:currentRecords,reload,toast});
const currencyControl=document.createElement('div');
currencyControl.className='seg currency-switch';currencyControl.setAttribute('role','group');currencyControl.setAttribute('aria-label','显示货币');
currencyControl.innerHTML='<button data-currency="USD" aria-label="以美元查看">$ USD</button><button data-currency="CNY" aria-label="以人民币查看">¥ CNY</button>';
$('.controls').prepend(currencyControl);
const selectedDay=$('#custom-day');
let today=dateKey(new Date());
selectedDay.value=today;
$('#range').value='today';
const agentFilter=document.createElement('select');
agentFilter.className='agent-filter';agentFilter.setAttribute('aria-label','筛选工具');
$('.controls').prepend(agentFilter);
$('#range').add(new Option('全部时间','all'),$('#range option[value=custom]'));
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

function period(choice,agent){
  const now=new Date(), single=['today','custom'].includes(choice);
  const end=choice==='custom'&&selectedDay.value?new Date(selectedDay.value+'T00:00:00'):new Date(now);
  end.setHours(0,0,0,0);end.setDate(end.getDate()+1);
  const start=new Date(end);start.setDate(start.getDate()-(single||choice==='all'?1:Number(choice)));
  if(choice==='all'&&data){
    const first=currentRecords().find(r=>matchesAgent(r,agent));
    if(first){start.setTime(first.at);start.setHours(0,0,0,0);}
    if(!agent)for(const key of Object.keys(data.billing.bills)){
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
function summarize(home=false){
  const agent=home?'':agentFilter.value;
  const p=period(home?homePeriod:$('#range').value,agent),total=clean(),byModel=new Map(),days=[],buckets=[],charges={};
  for(let d=new Date(p.start);d<p.end;d.setDate(d.getDate()+1))days.push({...clean(),day:dateKey(d),cost:0,unknown:false});
  if(days.length===1)p.single=true;
  if(p.single){
    for(let i=0;i<24;i++)buckets.push({...clean(),label:String(i).padStart(2,'0')+':00'});
  }else if(days.length>90){
    for(const month of new Set(days.map(d=>d.day.slice(0,7))))buckets.push({...clean(),month,label:month.slice(2).replace('-','/')});
  }else days.forEach(d=>buckets.push({...clean(),label:d.day.slice(5).replace('-','/')}));
  const dayIndex=new Map(days.map((d,i)=>[d.day,i]));
  for(const r of currentRecords()){
    if(r.at<p.start||r.at>=p.end||!matchesAgent(r,agent))continue;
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
  buckets.forEach(b=>{b.inputTotal=b.input+b.read+b.write;b.total=sum(b);});
  return {...p,total,models,days,buckets,cost,charges,missing:models.filter(m=>m.missing).length,paid:!agent&&bills.length?bills.reduce((a,b)=>a+b,0):null};
}
function tableScope(){
  return [route(),$('#range').value,selectedDay.value,agentFilter.value];
}
function overview(s){
  const days=homePeriod==='today'?'今天':'近 7 天';
  const fee=s.cost==null?chargesText(s.charges)||'待定价':money(s.cost);
  const partial=s.missing&&s.cost!=null;
  const note=(key,ic,label,value,caption,tip='',metric='')=>`<a class="note" href="#${key}" data-summary="${key}"${metric?` data-board="${homePeriod}" data-metric="${metric}"`:''}${tip?` title="${esc(tip)}"`:''}>
    <span>${icon(ic)}${label}</span><b>${value}</b><small>${caption}</small></a>`;
  const log=office.diary(s.start,s.end);
  const hours=Math.floor(log.minutes/60),mins=log.minutes%60;
  const elapsed=hours?`${hours}<em> 小时 </em>${mins}<em> 分</em>`:`${mins}<em> 分钟</em>`;
  const peak=[...s.buckets].sort((a,b)=>b.requests-a.requests)[0];
  const busy=peak?.requests?`${peak.label}${s.single?' 这小时':' 这天'}最忙`:'等你开启第一次对话';
  return `<section class="journal">
    <div class="line"><h2>${icon('book')}${days}的小记</h2><div class="journal-tools"><div class="seg">
      <button data-period="today" aria-pressed="${homePeriod==='today'}">今天</button>
      <button data-period="7" aria-pressed="${homePeriod==='7'}">近 7 天</button>
    </div><div class="seg" role="group" aria-label="切换币种">
      <button data-currency="CNY" aria-pressed="${currency==='CNY'}" title="切换为人民币">¥</button>
      <button data-currency="USD" aria-pressed="${currency==='USD'}" title="切换为美元">$</button>
    </div><button class="icon-pill" data-home-refresh aria-label="刷新本机记录" title="刷新本机记录">${icon('refresh')}</button></div></div>
    <div class="notes">
      ${note('ranking','magic','帮了几次忙',nf(s.total.requests)+'<em> 次</em>',busy,'查看模型调用次数排行','requests')}
      ${note('ranking','idea','动脑筋多久',log.thinkingText,'按伙伴累计估算','估算思考时长，同一伙伴同时思考只计一次','thinking')}
      ${note('ranking','rain','碰了几次壁',nf(log.errors)+'<em> 次</em>',log.errors?'没关系，歇口气再试':'一路顺风，没遇到报错','查看报错次数排行，重连和取消不算报错','errors')}
      ${note('crew','team','一起开工',log.count+'<em> 位伙伴</em>',log.leader?esc(log.leader)+' 帮忙最多':'伙伴们都准备好了')}
      ${note('ledger','cost',s.cost==null&&chargesText(s.charges)?'工具记录费用':'预计花费',esc(fee),partial?'仅含已知单价的部分':'实际付款看费用账本')}
      ${note('models','clock','忙了多久（约）',elapsed,'同一分钟只算一次')}
    </div>
  </section>
  <div class="duo"><article class="panel compare">
    <div class="line"><h2>${icon('chart')}忙碌足迹</h2>
    <a href="#models" data-summary="models" class="more">共 ${short(sum(s.total),2)} Token ${icon('right')}</a></div>
    <div class="chart-body">${trend(s.buckets,'overview')}</div>
  </article>${office.highlights(s.start,s.end,homePeriod)}</div>
  ${office.working()}`;
}
function cardLabel(name,ic){return '<div class="metric-label">'+icon(ic)+name+'</div>';}
function kpis(s){
  const v=sum(s.total),hit=rate(s.total),speed=v/s.minutes;
  const reported=chargesText(s.charges);
  const useReported=!!reported&&s.cost==null;
  const fee=useReported?reported:s.cost==null?'待定价':money(s.cost);
  return '<section class="metrics"><article class="hero metric"><div class="hero-text">'+cardLabel('总用量 · Token','layers')+'<div class="big hero-value" title="'+nf(v)+'">'+short(v,2)+'</div><div class="hero-foot"><span class="glow-dot"></span>'+nf(s.total.requests)+' 次使用</div></div></article>'+
    '<article class="metric expense">'+cardLabel(useReported?'工具记录的费用':s.missing&&s.cost!=null?'预估费用（部分）':'预估费用','cost')+'<div class="big '+(s.cost==null?'unknown':'')+(useReported?' reported':'')+'">'+esc(fee)+'</div><button class="metric-foot link" data-action="billing">'+(s.paid!=null?'已登记实付 '+money(s.paid):useReported?'仅统计有费用的记录':s.missing?s.missing+' 个模型待定价':'费用设置')+icon('arrow')+'</button></article>'+
    '<article class="metric">'+cardLabel('平均每分钟','speed')+'<div class="big">'+short(speed,1)+'</div><div class="metric-foot">Token / 分钟</div><div class="sparkbars" aria-hidden="true">'+s.buckets.map(b=>'<b style="height:'+Math.max(5,sum(b)/Math.max(1,...s.buckets.map(sum))*100)+'%"></b>').join('')+'</div></article>'+
    '<article class="metric">'+cardLabel('缓存命中率','target')+'<div class="big">'+(hit==null?'—':hit.toFixed(1)+'<small>%</small>')+'</div><div class="metric-foot">复用缓存 '+short(s.total.read)+' Token</div><div class="mini-track" aria-hidden="true"><b style="width:'+(hit||0)+'%"></b></div></article></section>';
}
function panelTitle(ic,title){return '<h2>'+icon(ic)+title+'</h2>';}
function expenseSummary(s){
  const items=[
    ['按单价估算',s.cost==null?'待定价':money(s.cost),s.missing?s.missing+' 个模型尚有待定价用量':'按官网或自定义单价','cost'],
    ['工具记录费用',chargesText(s.charges)||'—','仅含工具提供金额或积分的记录','terminal'],
    ['已登记实付',s.paid==null?'—':money(s.paid),agentFilter.value?'切换至全部工具查看全机账单':'按账单日期汇总','calendar']
  ];
  return '<section class="expense-summary">'+items.map(([label,value,note,ic])=>'<article class="metric">'+cardLabel(label,ic)+'<div class="big">'+esc(value)+'</div><div class="metric-foot">'+esc(note)+'</div></article>').join('')+'</section>';
}
function graphs(s){
  const t=sum(s.total);
  return '<section class="graphs"><article class="panel trend-panel"><div class="panel-heading">'+panelTitle('pulse','用量变化')+
    '<div class="seg"><button data-mode="tokens" aria-pressed="'+(mode==='tokens')+'">Token</button><button data-mode="requests" aria-pressed="'+(mode==='requests')+'">使用次数</button></div></div><div class="chart-body">'+trend(s.buckets,mode)+'</div></article>'+
    '<article class="panel distribution"><div class="panel-heading">'+panelTitle('layers','模型占比')+'<span class="muted">按 Token</span></div><div class="distribution-body">'+donut(s.models)+
    '<div class="model-legend">'+(s.models.length?s.models.map((m,i)=>'<div title="'+esc(m.model)+'"><b style="--color:'+palette[i%palette.length]+'"></b><span>'+esc(m.model)+'</span><strong>'+pct(sum(m)/t*100)+'</strong></div>').join(''):'<small>暂无用量</small>')+'</div></div></article></section>';
}
function modelTable(s,full){
  let rows=s.models.filter(m=>m.model.toLowerCase().includes(full?search.toLowerCase():''));
  if(full)rows.sort((a,b)=>sort==='tokens'?sum(b)-sum(a):sort==='requests'?b.requests-a.requests:(b.cost??-1)-(a.cost??-1));
  const page=paginate('models',rows,[...tableScope(),search,sort]);
  return '<div class="table-scroll"><table><thead><tr><th>模型名称</th><th>总用量</th><th>'+(full?'新输入':'输入 Token')+'</th>'+(full?'<th>读取缓存</th><th>写入缓存</th>':'')+'<th>输出 Token</th>'+(full?'<th>Token / 分钟</th>':'')+'<th>缓存命中率</th><th>使用次数</th><th>按单价估算</th><th>工具记录的费用</th></tr></thead><tbody>'+
    (rows.length?page.rows.map(m=>'<tr><td>'+office.modelButton(m.model,[...m.sources].join(' / '))+'</td><td class="strong" title="'+nf(sum(m))+'">'+short(sum(m),2)+'</td><td>'+short(full?m.input:m.input+m.read+m.write,2)+'</td>'+(full?'<td>'+short(m.read,2)+'</td><td>'+short(m.write,2)+'</td>':'')+'<td>'+short(m.output,2)+'</td>'+(full?'<td>'+short(sum(m)/s.minutes,2)+'</td>':'')+'<td><span class="hit">'+pct(rate(m))+'</span></td><td>'+nf(m.requests)+'</td><td>'+(m.cost==null?'<button class="plain-link" data-price="'+esc(m.model)+'">待定价</button>':money(m.cost)+(m.missing?'（部分）':''))+'</td><td>'+esc(chargesText(m.charges)||'—')+'</td></tr>').join(''):'<tr><td colspan="11" class="empty">'+(search&&full?'没有匹配的模型':'此时段还没有用量记录')+'</td></tr>')+'</tbody></table></div>'+page.controls;
}
function dayTable(s){
  const page=paginate('days',[...s.days].reverse(),tableScope());
  return '<div class="table-scroll"><table><thead><tr><th>日期</th><th>总用量</th><th>使用次数</th><th>缓存命中率</th><th>预估费用</th><th>工具记录的费用</th><th>全机登记实付</th></tr></thead><tbody>'+page.rows.map(d=>'<tr><td><button class="plain-link" data-day="'+d.day+'">'+d.day+'</button></td><td class="strong">'+nf(sum(d))+'</td><td>'+nf(d.requests)+'</td><td>'+pct(rate(d))+'</td><td>'+(d.unknown?(d.priced?money(d.cost)+'（部分）':'待定价'):money(d.cost))+'</td><td>'+esc(chargesText(d.charges)||'—')+'</td><td>'+(Object.hasOwn(data.billing.bills,d.day)?money(data.billing.bills[d.day]):'—')+'</td></tr>').join('')+'</tbody></table></div>'+page.controls;
}
function details(s,full){
  const isDay=detail==='days';
  return '<article class="panel detail-panel"><div class="panel-heading">'+panelTitle('list',isDay?'每日明细':'模型用量明细')+'<div class="table-tools"><div class="seg"><button data-detail="models" aria-pressed="'+!isDay+'">按模型</button><button data-detail="days" aria-pressed="'+isDay+'">按天</button></div>'+(full?'':'<a class="view-all" href="#models" aria-label="查看全部明细">'+icon('arrow')+'</a>')+'</div></div>'+
    (full&&!isDay?'<div class="filters"><label class="search-box">'+icon('search')+'<input id="search" placeholder="搜索模型（按 / 聚焦）" aria-label="搜索模型" value="'+esc(search)+'">'+(search?'<button type="button" class="clear-search" data-clear-search="search" aria-label="清空搜索">×</button>':'')+'</label><select id="sort" aria-label="排序"><option value="tokens">按用量排序</option><option value="requests">按使用次数排序</option><option value="cost">按预估费用排序</option></select></div>':'')+
    '<div id="table-area">'+(isDay?dayTable(s):modelTable(s,full))+'</div></article>';
}
async function loadTools(refresh=false){
  if(toolsLoading)return;
  toolsLoading=true;
  if(route()==='sources')render();
  try{
    const res=await fetch('/api/tools'+(refresh?'?refresh=1':''));
    if(!res.ok)throw Error();
    const json=await res.json();
    toolCatalog=Array.isArray(json.tools)?json.tools:[];
    if(refresh)toast('已完成本机工具重新检测');
  }catch{
    if(refresh)toast('检测本机工具失败，请重试');
  }finally{
    toolsLoading=false;
    if(route()==='sources')render();
  }
}
async function openTool(name){
  if(!name||launchingTool)return;
  launchingTool=name;
  render();
  try{
    const res=await fetch('/api/tools/launch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});
    const json=await res.json().catch(()=>({}));
    if(!res.ok)throw new Error(json.error||('无法打开 '+name));
    toast(json.message||('正在打开 '+name));
  }catch(e){
    toast(e.message||('无法打开 '+name));
  }finally{
    launchingTool='';
    if(route()==='sources')render();
  }
}
function mergedTools(){
  const bySource=new Map((data?.sources||[]).map(s=>[s.name,s]));
  const totalsByName=new Map();
  for(const r of data?.records||[]){
    for(const key of r.via?[r.source,r.via]:[r.source]){
      let entry=totalsByName.get(key);
      if(!entry){entry={total:clean(),charges:{}};totalsByName.set(key,entry);}
      add(entry.total,r);
      addCharges(entry.charges,r.charges);
    }
  }
  const seen=new Set();
  const list=toolCatalog.map((meta,index)=>{
    seen.add(meta.name);
    const src=bySource.get(meta.name)||{};
    const rec=totalsByName.get(meta.name)||{total:clean(),charges:{}};
    const tokens=sum(rec.total);
    return {
      ...meta,
      index,
      files:src.files||0,
      errors:src.errors||0,
      invalid:src.invalid||0,
      activities:src.activities||{},
      shared:src.shared||0,
      location:src.location||'',
      total:rec.total,
      tokens,
      charges:rec.charges,
      measured:tokens>0
    };
  });
  for(const src of data?.sources||[]){
    if(seen.has(src.name))continue;
    const rec=totalsByName.get(src.name)||{total:clean(),charges:{}};
    const tokens=sum(rec.total);
    list.push({
      name:src.name,vendor:'',category:'cli',categoryLabel:'本机工具',summary:'在本机发现的 AI 工具',downloadUrl:'',
      installed:true,hasData:true,canLaunch:false,launchKind:'',launchLabel:'',evidence:[src.location||'应用数据目录'],
      index:list.length,files:src.files||0,errors:src.errors||0,invalid:src.invalid||0,activities:src.activities||{},
      shared:src.shared||0,location:src.location||'',total:rec.total,tokens,charges:rec.charges,measured:tokens>0
    });
  }
  const rank=t=>t.installed&&t.measured?0:t.installed?1:t.measured||t.hasData?2:3;
  return list.sort((a,b)=>rank(a)-rank(b)||(b.tokens-a.tokens)||a.index-b.index);
}
function toolCardsMarkup(all){
  const q=toolQuery.trim().toLowerCase();
  const filtered=all.filter(t=>{
    if(toolState==='installed'&&!t.installed)return false;
    if(toolState==='measured'&&!t.measured)return false;
    if(toolState==='missing'&&t.installed)return false;
    if(toolCat!=='all'&&t.category!==toolCat)return false;
    if(!q)return true;
    return [t.name,t.vendor,t.summary,t.categoryLabel,...(t.evidence||[])].some(v=>String(v||'').toLowerCase().includes(q));
  });
  if(!filtered.length){
    return '<div class="tools-empty"><strong>没有找到匹配的工具</strong><p>试试切换筛选状态或清空搜索关键词。</p></div>';
  }
  return '<div class="tool-grid">'+filtered.map(t=>{
    const issues=t.errors||t.invalid;
    const activity=Object.entries(t.activities||{}).map(([k,v])=>nf(v)+' 条'+k).join(' · ');
    const badgeCls=issues?'warn':t.installed&&t.measured?'measured':t.installed?'installed':t.measured||t.hasData?'data':'missing';
    const badgeText=issues?'部分不可读':t.installed&&t.measured?'已安装 · 有用量':t.installed?'已安装':t.measured?'已有记录':t.hasData?'仅留数据':'未安装';
    const charge=chargesText(t.charges);
    const metaParts=[];
    if(t.measured)metaParts.push('<span>Token <b>'+short(t.tokens,2)+'</b></span>');
    if(t.files)metaParts.push('<span>记录 <b>'+nf(t.files)+'</b> 份</span>');
    if(charge)metaParts.push('<span>费用 <b>'+esc(charge)+'</b></span>');
    if(!metaParts.length&&activity)metaParts.push('<span>'+esc(activity)+'</span>');
    if(!metaParts.length&&t.evidence?.length)metaParts.push('<span>'+esc(t.evidence.join(' · '))+'</span>');
    const busy=launchingTool===t.name;
    const openBtn=t.canLaunch
      ?`<button type="button" class="tool-btn primary" data-launch-tool="${esc(t.name)}" title="${esc(t.launchLabel)}" ${launchingTool?'disabled':''}>${icon('play')}${busy?'正在打开…':esc(t.launchLabel||'打开')}</button>`
      :'';
    const usageBtn=t.measured
      ?`<button type="button" class="tool-btn subtle" data-agent="${esc(t.name)}">查看用量 ${icon('arrow')}</button>`
      :'';
    const dlBtn=t.downloadUrl
      ?`<a class="tool-btn ${t.installed?'ghost':'primary'}" href="${esc(t.downloadUrl)}" target="_blank" rel="noopener noreferrer">${icon(t.installed?'launch':'download')}${t.installed?'官网':'官网下载'}</a>`
      :'';
    const extraNote=t.shared?`<p class="tool-note">${t.shared} 条记录与 MiniMax Agent 共享，总览已去重</p>`:'';
    return `<article class="tool-card ${t.installed?'is-installed':'is-missing'} ${t.measured?'has-usage':''}">
      <div class="tool-top">
        <span class="tool-icon-wrap">${toolIcon(t.name)}</span>
        <div class="tool-title">
          <h3>${esc(t.name)}</h3>
          <small>${esc([t.vendor,t.categoryLabel].filter(Boolean).join(' · '))}</small>
        </div>
        <span class="tool-pill ${badgeCls}">${badgeText}</span>
      </div>
      <p class="tool-desc">${esc(t.summary)}</p>
      ${metaParts.length?`<div class="tool-metrics">${metaParts.join('')}</div>`:''}
      ${extraNote}
      <div class="tool-foot">${openBtn}${usageBtn}${dlBtn}</div>
    </article>`;
  }).join('')+'</div>';
}
function sources(){
  if(!toolCatalog.length&&!toolsLoading)loadTools(false);
  const all=mergedTools();
  const installedCount=all.filter(t=>t.installed).length;
  const measuredCount=all.filter(t=>t.measured).length;
  const launchCount=all.filter(t=>t.canLaunch).length;
  const missingCount=all.length-installedCount;
  const cats=[['all','全部类型'],['ide','AI 编辑器'],['cli','命令行'],['desktop','桌面应用'],['extension','编辑器扩展']];
  return `<section class="panel tools-hero">
      <div class="tools-stats">
        <div class="tools-stat"><strong>${installedCount}<span> / ${all.length}</span></strong><small>本机已安装</small></div>
        <div class="tools-stat"><strong>${measuredCount}</strong><small>有用量记录</small></div>
        <div class="tools-stat"><strong>${launchCount}</strong><small>可一键打开</small></div>
      </div>
      <button type="button" id="rescan-tools" class="${toolsLoading?'spinning':''}" ${toolsLoading?'disabled':''}>${icon('refresh')}${toolsLoading?'检测中…':'重新检测本机工具'}</button>
    </section>
    <section class="panel tools-hub">
      <div class="tools-toolbar">
        <div class="seg" role="group" aria-label="按安装状态筛选">
          <button type="button" data-tool-state="all" aria-pressed="${toolState==='all'}">全部 <em>${all.length}</em></button>
          <button type="button" data-tool-state="installed" aria-pressed="${toolState==='installed'}">已安装 <em>${installedCount}</em></button>
          <button type="button" data-tool-state="measured" aria-pressed="${toolState==='measured'}">有用量 <em>${measuredCount}</em></button>
          <button type="button" data-tool-state="missing" aria-pressed="${toolState==='missing'}">未安装 <em>${missingCount}</em></button>
        </div>
        <div class="tools-right-filters">
          <select id="tool-cat" aria-label="按工具类型筛选">${cats.map(([v,l])=>`<option value="${v}" ${v===toolCat?'selected':''}>${l}</option>`).join('')}</select>
          <label class="search-box">${icon('search')}<input id="tool-search" type="search" placeholder="搜索工具名称或厂商（按 / 聚焦）" aria-label="搜索工具" value="${esc(toolQuery)}">${toolQuery?'<button type="button" class="clear-search" data-clear-search="tool-search" aria-label="清空搜索">×</button>':''}</label>
        </div>
      </div>
      <div id="tools-area">${toolCardsMarkup(all)}</div>
    </section>
    <article class="panel definitions"><div class="panel-heading">${panelTitle('sliders','怎么算的？')}<button data-action="billing">${icon('cost')}费用设置</button></div><dl><div><dt>安装检测与启动</dt><dd>自动检测 Windows 安装登记、常见安装目录、系统 PATH 命令与主流编辑器扩展。已安装工具可直接点击打开，命令行工具将在新终端窗口中启动。</dd></div><div><dt>输入复用比例</dt><dd>输入内容中，直接重复利用已有内容的比例。每分钟用量按所选时段已过去的分钟数计算。</dd></div><div><dt>费用来源</dt><dd>用官网价格或你填写的单价估算费用。切换币种只改变显示，登记的实付金额始终以人民币保存，积分另算。</dd></div><div><dt>重复记录</dt><dd>如果 MiniMax Agent 通过 OpenCode 完成一次任务，两个工具下都能看到这条记录。合计时只算一次。</dd></div></dl></article>`;
}
function modelNames(){
  return [...new Set(data.records.map(r=>r.model))].sort((a,b)=>a.localeCompare(b));
}
const priceColumns=[['input','普通输入'],['read','读取缓存'],['write','写入缓存'],['output','输出']];
function officialLink(p){
  return '<a class="official-link" href="'+esc(p.url)+'" target="_blank" rel="noopener noreferrer">'+esc(p.provider)+' 官网 ↗</a>';
}
function fxNote(){
  const quote=fx();
  return '<a class="official-link" href="'+ecbPage+'" target="_blank" rel="noopener noreferrer">参考汇率 ↗</a>　'+quote.date+'　$1 = ¥'+quote.cnyPerUsd.toFixed(4);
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
  const matches=names.filter(name=>{
    const provider=officialPrice(name)?.provider||'';
    if(priceFilter!=='all'&&priceFilter!=='local'&&provider!==priceFilter)return false;
    return name.toLowerCase().replace(/\s+/g,'-').includes(query)||provider.toLowerCase().includes(query);
  });
  const page=paginate('prices',matches,[priceFilter,query]);
  const rows=page.rows.map(name=>{
    const p=officialPrice(name),custom=Object.hasOwn(data.billing.rates,name);
    const tiers=p?.tiers.length?p.tiers:[{label:p?'渠道计费':'待核实'}];
    const source=data.prices.sources.find(s=>s.provider===p?.provider);
    const origin=p?.refreshed?((source?.failed||p.refreshed!==source?.updated?'缓存 ':'官网 ')+dateKey(new Date(p.refreshed))):'内置 '+verifiedOn;
    const action=local.includes(name)?'<button class="plain-link" data-price="'+esc(name)+'">'+(custom?'自定义生效':'设置单价')+'</button>':'—';
    return tiers.map((t,i)=>'<tr>'+(i?'':'<td rowspan="'+tiers.length+'"><strong>'+esc(name)+'</strong><small class="price-meta">'+(p?officialLink(p)+' · '+p.currency+'<br>'+origin:'无已核实的公开单价')+'</small></td>')+
      '<td>'+esc(t.label)+'</td>'+priceColumns.map(([k])=>'<td>'+(t[k]==null?'—':money(t[k],p.currency,true))+'</td>').join('')+
      (i?'':'<td rowspan="'+tiers.length+'" class="price-note">'+esc(p?.note||(p?'按实际用量收费。':'可补充自定义单价。'))+'</td><td rowspan="'+tiers.length+'">'+action+'</td>')+'</tr>').join('');
  }).join('');
  return '<div class="table-scroll"><table class="price-table"><thead><tr><th>模型 / 官方来源</th><th>计费条件</th>'+priceColumns.map(([,v])=>'<th>'+v+'</th>').join('')+'<th>适用说明</th><th></th></tr></thead><tbody>'+
    (rows||'<tr><td colspan="8">当前条件下没有匹配的模型。</td></tr>')+'</tbody></table></div>'+page.controls;
}
function pricingPage(){
  const filters=[['all','全部模型'],['local','本机模型'],...data.prices.sources.map(s=>[s.provider,s.provider==='Google'?'Google · Gemini':s.provider])];
  const options=filters.map(([value,label])=>'<option value="'+esc(value)+'" '+(value===priceFilter?'selected':'')+'>'+esc(label)+'</option>').join('');
  return priceSyncPanel()+'<article class="panel"><div class="panel-heading">'+panelTitle('sliders','官网单价')+'</div>'+
    '<div class="filters"><label class="search-box">'+icon('search')+'<input id="price-search" type="search" placeholder="搜索模型或厂商（按 / 聚焦）" aria-label="搜索模型或厂商" value="'+esc(priceQuery)+'">'+(priceQuery?'<button type="button" class="clear-search" data-clear-search="price-search" aria-label="清空搜索">×</button>':'')+'</label>'+
    '<select id="price-filter" aria-label="查看定价目录">'+options+'</select></div>'+
    '<p class="pricing-intro">每百万 Token · '+currency+'。历史用量按当前单价估算，自定义单价优先。</p>'+
    '<div id="price-area">'+priceRows()+'</div></article>';
}
const chartResize=new ResizeObserver(entries=>{
  for(const {target,contentRect} of entries){
    if(!target.isConnected||!contentRect.width)continue;
    target.innerHTML=trend(bins,route()==='overview'?'overview':mode,Math.round(contentRect.width)-22);
  }
});
function render(){
  const currentDay=dateKey(new Date());
  if(currentDay!==today){
    if($('#range').value!=='custom')selectedDay.value=currentDay;
    today=currentDay;
  }
  const page=route(),hideFilters=!['ledger','models'].includes(page);
  document.querySelectorAll('[data-nav]').forEach(n=>{if(n.dataset.nav===page)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});
  $('#page-title').textContent=document.querySelector('[data-nav][aria-current]').textContent;
  document.body.dataset.page=page;
  $('.heading').hidden=page==='overview';
  office.shell();
  $('#date-heading').textContent=({crew:'点开伙伴，看看她的故事和擅长的事',showcase:'浏览 11 位伙伴的四级专属设备、生活用品、工作表情与收工动画',office:'试试双人互动，调整桌宠的日常表现',ranking:'点开名字或形象，就能查看伙伴档案',settings:'调整伙伴在桌面上的表现',sources:'检测本机已安装的 AI 工具，支持一键打开、查看用量或前往官网下载',models:'按本机真实调用汇总，点模型名可查看对应伙伴',ledger:'按官网或自定义单价估算，实际支出可按日登记'})[page]||'';
  $('.date-select').hidden=hideFilters;selectedDay.hidden=hideFilters||$('#range').value!=='custom';
  agentFilter.hidden=hideFilters||!data;
  for(const b of currencyControl.children)b.setAttribute('aria-pressed',String(b.dataset.currency===currency));
  currencyControl.hidden=['office','crew','showcase','settings'].includes(page);
  if(['office','crew','showcase','ranking','settings'].includes(page)){
    chartResize.disconnect();
    $('#content').innerHTML=office.page(page);
    office.afterRender?.(page);
    $('#content').setAttribute('aria-busy','false');
    return;
  }
  office.afterRender?.(page);
  if(!data){
    $('#content').innerHTML='<div class="loading loading-stage"><div class="loading-orb" aria-hidden="true"><span>✦</span></div><div class="loading-text"><strong>正在整理本机用量记录<i class="loading-dots"><i></i><i></i><i></i></i></strong><small>伙伴们正在翻阅今天的小本本，仅在本机读取</small></div><div class="loading-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div></div>'+(page==='overview'?office.working():'');
    return;
  }
  const selected=agentFilter.value;
  agentFilter.replaceChildren(new Option('全部工具',''));
  const measured=new Set(currentRecords().flatMap(r=>r.via?[r.source,r.via]:[r.source]));
  for(const name of [...measured].sort())agentFilter.add(new Option(name,name));
  if(measured.has(selected))agentFilter.value=selected;
  active=summarize(page==='overview');bins=active.buckets;
  chartResize.disconnect();
  if(page==='ledger'){
    $('#content').innerHTML=expenseSummary(active)+details(active,true);
  }else $('#content').innerHTML=page==='pricing'?pricingPage():page==='sources'?sources():page==='models'?kpis(active)+graphs(active)+details(active,true):overview(active);
  if(page==='models'&&active.models.length){
    $('#date-heading').textContent=`共统计 ${measured.size} 个本机工具 · ${active.models.length} 个模型${active.missing?` · ${active.missing} 项待定价`:''}`;
  }
  if(['models','ledger'].includes(page)&&agentFilter.value){
    $('#content').insertAdjacentHTML('afterbegin','<div class="active-filter"><span>正在只看工具：<strong>'+esc(agentFilter.value)+'</strong></span><button type="button" data-clear-agent aria-label="取消工具筛选">查看全部 ×</button></div>');
  }
  if(page==='models'&&agentFilter.value&&!active.models.length){
    const last=currentRecords().findLast(r=>matchesAgent(r,agentFilter.value)&&sum(r)>0);
    if(last){
      const day=dateKey(new Date(last.at));
      $('#content').insertAdjacentHTML('afterbegin','<p class="ledger-note">'+esc(agentFilter.value)+' 在所选时段没有用量记录。<button class="plain-link" data-day="'+day+'">查看最近有用量的日期（'+day+'）</button></p>');
    }
  }
  if($('.chart-body'))chartResize.observe($('.chart-body'));
  $('#content').setAttribute('aria-busy','false');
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
    if(!['office','settings'].includes(route())||!$('#office-form')||manual)render();
    if(manual){office.sync();loadTools(true);toast('已刷新最新本机记录');}
    $('#sync-status').innerHTML=fxNote()+'　·　最近同步 '+time(data.updated);
    $('#status').textContent=data.sources.some(s=>s.errors||s.invalid)?'部分记录没能读到，可以去「我的工具」查看。':'';
  }
  catch{$('#status').innerHTML='暂时读不到本机用量。 <button id="retry">重新读取</button>';if(!data)document.querySelector('.loading')?.remove();}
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
    $('#form-fields').innerHTML='<p>如需覆盖官网定价，可填写每百万 Token 的人民币单价。保存后按自定义单价估算。</p><label>模型<select id="price-model">'+names.map(n=>'<option '+(n===selected?'selected':'')+'>'+esc(n)+'</option>').join('')+'</select></label><div class="price-grid">'+[['input','普通输入'],['read','读取缓存'],['write','写入缓存'],['output','输出']].map(([k,label])=>'<label>'+label+'<input type="number" min="0" max="1000000000000" step="any" required name="'+k+'" placeholder="¥ / 1M" value="'+(rates[k]??'')+'"></label>').join('')+'</div>';
    const p=selected&&officialPrice(selected);
    const info=document.createElement('section');
    info.className='rate-preview';
    info.innerHTML=p?officialLink(p)+' · 每百万 Token · '+currency+(p.tiers.length?unitTable(p.tiers,p.currency):'')+'<p>'+esc(p.note||'按实际用量收费。')+'</p>':'暂未核实官方单价。';
    $('#form-fields .price-grid').before(info);
    if(custom)info.insertAdjacentHTML('beforeend','<button type="button" class="plain-link" id="clear-rate">移除自定义单价</button>');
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
  try{const res=await fetch('/api/billing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(edit)});if(!res.ok)throw Error();data.billing=await res.json();$('#billing-dialog').close();render();toast(tab==='rate'?'自定义单价已保存':'当日实付已记好');}
  catch{$('#form-status').textContent='保存失败，请重试。';}finally{button.disabled=false;}
});
$('#billing-dialog').addEventListener('click',e=>{if(e.target===e.currentTarget)e.currentTarget.close();});
document.addEventListener('click',e=>{
  if(e.target.closest('[data-summary=models],[data-summary=ledger]')){
    agentFilter.value='';$('#range').value=homePeriod;detail='models';search='';
  }
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.list){
    const key=b.dataset.list;
    changePage(key,Number(b.dataset.jump));
    render();
    const pager=document.querySelector('[data-pager="'+key+'"]');
    const top=pager?.previousElementSibling;
    if(top)top.scrollIntoView({block:'start'});
    return;
  }
  if(b.dataset.period){homePeriod=b.dataset.period;render();}
  else if(b.hasAttribute('data-home-refresh')){reload(true);}
  else if(b.hasAttribute('data-clear-agent')){agentFilter.value='';render();toast('已恢复查看全部工具');}
  else if(b.dataset.clearSearch){
    const id=b.dataset.clearSearch;
    if(id==='search'){search='';render();$('#search')?.focus();}
    if(id==='price-search'){priceQuery='';render();$('#price-search')?.focus();}
    if(id==='tool-search'){toolQuery='';render();$('#tool-search')?.focus();}
  }
  else if(b.id==='rescan-tools'){loadTools(true);}
  else if(b.dataset.toolState){toolState=b.dataset.toolState;render();}
  else if(b.dataset.launchTool){openTool(b.dataset.launchTool);}
  else if(b.dataset.currency){
    currency=b.dataset.currency;localStorage.setItem('starmates.currency',currency);render();
  }else if(b.id==='clear-rate'){
    const name=$('#price-model').value;
    b.disabled=true;
    fetch('/api/billing',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'rate',model:name,value:null})})
      .then(async res=>{if(!res.ok)throw Error();data.billing=await res.json();formFields(name);render();toast('已恢复官网单价');})
      .catch(()=>{b.disabled=false;$('#form-status').textContent='移除失败，请重试。';});
  }else if(b.id==='close-dialog')$('#billing-dialog').close();
  else if(b.id==='refresh'||b.id==='retry')reload(true);
  else if(b.id==='sync-prices')refreshPrices();
  else if(b.dataset.mode){mode=b.dataset.mode;render();}
  else if(b.dataset.detail){detail=b.dataset.detail;render();}
  else if(b.dataset.action==='billing'||b.dataset.price)billing(b.dataset.price);
  else if(b.dataset.btab){tab=b.dataset.btab;formFields();}
  else if(b.dataset.agent){agentFilter.value=b.dataset.agent;$('#range').value='all';detail='models';location.hash='models';render();window.scrollTo(0,0);}
  else if(b.dataset.day){$('#range').value='custom';selectedDay.value=b.dataset.day;detail='models';if(route()!=='ledger')location.hash='models';render();window.scrollTo(0,0);}
});
document.addEventListener('toggle',e=>{
  if(e.target.id==='price-sources'&&e.target.isConnected)showSources=e.target.open;
},true);
document.addEventListener('change',e=>{
  if(e.target.id==='price-filter'){priceFilter=e.target.value;priceQuery='';render();}
  if(e.target.id==='tool-cat'){toolCat=e.target.value;render();}
  if(e.target.id==='range'||e.target===selectedDay||e.target===agentFilter)render();
  if(e.target.id==='price-model')formFields(e.target.value);
  if(e.target.id==='bill-date')$('#bill-value').value=data.billing.bills[e.target.value]??'';
  if(e.target.id==='sort'){sort=e.target.value;render();}
});
document.addEventListener('input',e=>{
  if(e.target.id==='price-search'){priceQuery=e.target.value;$('#price-area').innerHTML=priceRows();syncClearBtn(e.target);}
  if(e.target.id==='tool-search'){toolQuery=e.target.value;const area=$('#tools-area');if(area)area.innerHTML=toolCardsMarkup(mergedTools());syncClearBtn(e.target);}
  if(e.target.id==='search'){search=e.target.value;$('#table-area').innerHTML=modelTable(active,true);syncClearBtn(e.target);}});
function syncClearBtn(input){
  const box=input.closest('.search-box');if(!box)return;
  let btn=box.querySelector('.clear-search');
  if(input.value&&!btn){
    btn=document.createElement('button');btn.type='button';btn.className='clear-search';btn.dataset.clearSearch=input.id;btn.setAttribute('aria-label','清空搜索');btn.textContent='×';box.append(btn);
  }else if(!input.value&&btn)btn.remove();
}
function showTip(plot,i){
  const b=bins[i],tip=plot.querySelector('.tip');if(!b||!tip)return;
  plot.dataset.index=i;tip.hidden=false;
  tip.style.left=Math.min(72,Math.max(0,100*i/(bins.length-1)-10))+'%';
  tip.innerHTML='<strong>'+esc(b.label)+'</strong><br>输入 '+nf(b.inputTotal)+'<br>输出 '+nf(b.output)+'<br>请求 '+nf(b.requests);
}
document.addEventListener('pointerover',e=>{if(e.target.hasAttribute?.('data-bin'))showTip(e.target.closest('.plot'),Number(e.target.dataset.bin));});
document.addEventListener('pointerout',e=>{const plot=e.target.closest?.('.plot');if(plot&&!plot.contains(e.relatedTarget))plot.querySelector('.tip').hidden=true;});
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')&&!$('dialog[open]')){
    const input=$('#search')||$('#price-search')||$('#tool-search');
    if(input){e.preventDefault();input.focus();input.select();}
  }
  if(e.key==='Escape'&&e.target.matches?.('#search,#price-search,#tool-search')&&e.target.value){
    e.preventDefault();
    if(e.target.id==='search'){search='';$('#table-area').innerHTML=modelTable(active,true);}
    else if(e.target.id==='tool-search'){toolQuery='';const area=$('#tools-area');if(area)area.innerHTML=toolCardsMarkup(mergedTools());}
    else{priceQuery='';$('#price-area').innerHTML=priceRows();}
    e.target.value='';syncClearBtn(e.target);
  }
  if(e.target.matches('.plot')&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();showTip(e.target,Math.max(0,Math.min(bins.length-1,Number(e.target.dataset.index??-1)+(e.key==='ArrowLeft'?-1:1))));}
});
document.addEventListener('focusout',e=>{if(e.target.matches('.plot'))e.target.querySelector('.tip').hidden=true;});
window.addEventListener('hashchange',()=>{render();window.scrollTo(0,0);document.querySelector('aside').scrollTop=0;});
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden && today!==dateKey(new Date()))reload();
});
render();reload();loadTools(false);setInterval(()=>{if(!document.hidden&&!$('dialog[open]')&&!document.querySelector('#search:focus,#price-search:focus,#tool-search:focus'))reload();},60000);
