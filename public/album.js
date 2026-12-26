import {number,storyTake,paintStory} from './story-player.js';
import {pairs} from './pairs.js';
import {members} from './members.js';
import {paginate} from './paging.js';
import {escapeText as esc} from './charts.js';

export function createAlbum({art,render,route,toast,recording=()=>true}){
  let opened=false,filter='',pair='',cache,loading=false,failed=false;
  const faces=p=>`<span class="ab-faces">${art(p.a,true)}${art(p.b,true)}</span>`;
  const label=p=>`${members[p.a][0]} × ${members[p.b][0]}`;
  const medal=(p,title)=>`<button type="button" class="ab-medal" data-medal="${p.id}" aria-label="放大查看纪念章 · ${esc(title)}"><img src="/keepsake-${number(p.number)}.png" alt=""><span>${esc(title)}<small>查看纪念章</small></span></button>`;
  const jewel=document.createElement('dialog');
  jewel.className='ab-jewel';
  jewel.setAttribute('aria-label','纪念章收藏');
  document.body.append(jewel);
  jewel.onclick=e=>{if(e.target===jewel||e.target.closest('button'))jewel.close();};
  function inspect(p){
    const record=cache?.records[p.id];
    if(!record?.unlocked)return;
    jewel.innerHTML=`<article><div class="ab-row"><small>纪念章 · ${number(p.number)} / 55</small><button aria-label="关闭纪念章">×</button></div>
      <img src="/keepsake-${number(p.number)}.png" alt="${esc(record.badge)}">
      <h2>${esc(record.badge)}</h2><p>${label(p)} · 《${esc(p.story)}》</p>
      <small>${new Date(record.unlocked).toLocaleDateString()} 收藏</small></article>`;
    jewel.showModal();
  }
  const duration=ms=>ms>=3600000?`${Math.floor(ms/3600000)} 小时 ${Math.floor(ms/60000)%60} 分`:ms>=60000?`${Math.floor(ms/60000)} 分钟`:`${Math.floor(ms/1000)} 秒`;
  const root=()=>document.querySelector('#bond-album');
  const replay=document.createElement('dialog');
  replay.className='ab-replay';
  replay.setAttribute('aria-label','搭档故事回看');
  document.body.append(replay);
  let animation=0,request=0;
  replay.addEventListener('close',()=>{
    cancelAnimationFrame(animation);
    replay.replaceChildren();
  });
  replay.onclick=e=>{if(e.target===replay||e.target.closest('[data-close-story]'))replay.close();};
  async function read(p){
    const ticket=++request;
    try{
      const res=await fetch('/api/pet/bonds?pair='+p.id);
      if(!res.ok)throw Error();
      const {title,lines,setting,badge}=await res.json();
      if(!root()||ticket!==request)return;
      replay.innerHTML=`<article><div class="ab-row"><small>✦ 最佳拍档　/　${label(p)}</small><button data-close-story aria-label="关闭故事">×</button></div>
        <h2>${esc(title)}</h2><p>${esc(setting)}</p>
        <canvas width="416" height="240" aria-label="${esc(title)} · ${esc(setting)}"></canvas>
        <div class="ab-dialogue">${lines.map((line,i)=>`<p><b>${members[i===1?p.b:p.a][0]}</b>${esc(line)}</p>`).join('')}</div>
        <div class="ab-row">${medal(p,badge)}<button class="primary" data-replay>再看一遍</button></div></article>`;
      replay.showModal();
      const canvas=replay.querySelector('canvas'),ctx=canvas.getContext('2d');
      const take=storyTake(p.number);
      const rows=replay.querySelectorAll('.ab-dialogue p');
      const sheet=new Image();
      function start(){
        cancelAnimationFrame(animation);
        let begin,active=-1,painted=-1;
        function play(now){
          if(!replay.open||!canvas.isConnected)return;
          begin??=now;
          const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
          const t=still?take.duration:Math.min(take.duration,now-begin);
          const line=take.lines.findLastIndex(v=>v<=t);
          if(t-painted>=32||painted<0||t===take.duration){
            paintStory(ctx,sheet,take,t,p.number,still);
            painted=t;
          }
          if(active!==line){
            rows.forEach((el,i)=>el.classList.toggle('talking',!still&&i===line));
            active=line;
          }
          if(t<take.duration)animation=requestAnimationFrame(play);
        }
        animation=requestAnimationFrame(play);
      }
      const again=replay.querySelector('[data-replay]');
      again.disabled=true;
      sheet.onload=()=>{if(canvas.isConnected){again.disabled=false;start();}};
      sheet.onerror=()=>{canvas.hidden=true;again.textContent='动画暂不可用';};
      sheet.src='/story-pair-'+number(p.number)+'.png';
      again.onclick=start;
    }catch{toast('暂时无法读取这段故事，请重新打开关系簿。');}
  }
  function display(){
    if(!cache)return `<section class="panel" id="bond-album">${failed?'<button data-bonds>重新读取关系簿</button>':'正在翻开关系簿…'}</section>`;
    const {levels,gates,records,dayLimit}=cache;
    const list=pairs.filter(p=>!filter||p.a===filter||p.b===filter)
      .sort((a,b)=>(records[b.id]?.points??-1)-(records[a.id]?.points??-1));
    const page=paginate('bonds',list,[filter],6);
    const p=page.rows.find(q=>q.id===pair)||page.rows[0];
    pair=p.id;
    const r=records[p.id],lv=r?.level||1,points=r?.points||0;
    const target=gates[lv]??gates.at(-1);
    const count=list.filter(x=>records[x.id]).length,full=list.filter(x=>records[x.id]?.unlocked).length;
    const options=Object.keys(members).map(id=>`<option value="${id}" ${id===filter?'selected':''}>${members[id][0]}</option>`).join('');
    return `<section id="bond-album">
      <p data-bond-notice ${recording()?'hidden':''}>已暂停记录伙伴关系。已收藏的故事和纪念章仍可查看。<a href="#settings">前往偏好设置</a></p>
      <div class="ab-row ab-summary"><div><b>一起走过的日子</b><small>已相遇 ${count} / ${list.length} 组　·　收藏 ${full} 枚纪念章</small></div>
      <select aria-label="筛选搭档成员" id="album-filter"><option value="">全部成员</option>${options}</select></div>
      <div class="ab-layout"><div><div class="ab-grid">${page.rows.map(q=>{
        const a=records[q.id];
        return `<button data-pair="${q.id}" aria-pressed="${p===q}">${faces(q)}
        <span><b>${esc(q.name)}</b><small>${label(q)}</small></span>
        <span class="ab-caption"><em>${a?`Lv.${a.level} ${levels[a.level-1]}`:'未相遇'}</em>${a?duration(a.ms):'等待开工'}</span></button>`;
      }).join('')}</div>${page.controls}</div>
      <article class="ab-detail">
        <div class="ab-cover">${faces(p)}<h2>${esc(p.name)}</h2><small>${label(p)}</small></div>
        <div class="ab-body">
        <div class="ab-row"><b>♥ Lv.${lv} ${levels[lv-1]}</b><small>${points} / ${target}</small></div>
        <progress aria-label="好感度" value="${points}" max="${target}"></progress>
        <small>${lv<5?`再攒 ${target-points} 点，解锁${['','专属称呼','分享小物','默契协作','隐藏故事'][lv]}`:'已经是最佳拍档啦！'}</small>
        <div class="ab-facts"><span>初遇<b>${r?r.first:'还没一起开过工'}</b></span><span>共同工作<b>${duration(r?.ms||0)}</b></span><span>完整互动<b>${r?.count||0} 次</b></span></div>
        ${lv>=2?`<div class="ab-nick">${members[p.a][0]} 叫她「${esc(p.nick[0])}」<br>${members[p.b][0]} 叫她「${esc(p.nick[1])}」</div>`:''}
        <div class="ab-secret">${r?.unlocked?`<div class="ab-row">${medal(p,r.badge)}<small>${new Date(r.unlocked).toLocaleDateString()} 收藏</small></div>
          <button class="primary" data-story="${p.id}">回看《${esc(p.story)}》</button>`:
          `<b>✧ 隐藏故事</b><p>线索 · ${esc(p.action)}</p><small>成为最佳拍档后，解锁故事和纪念章。</small>`}</div>
        </div>
      </article></div>
      <details class="ab-help"><summary>好感度怎么算？</summary><p>共同工作每满 1 分钟加 1 点。真实接力加 2 点，同时收工加 3 点。奖励每天最多 10 点，每组每天合计最多 ${dayLimit} 点。关闭自动互动也能积攒好感，休息不会掉分。</p>
      <p>每组搭档共用一份本机记录。只有完整播放的桌面互动计次，待机、预演和回看都不计入。升级前的历史用量不会补算。</p></details>
      </section>`;
  }
  async function load(){
    if(loading||!opened||route()!=='crew')return;
    loading=true;
    try{
      const res=await fetch('/api/pet/bonds');
      if(!res.ok)throw Error();
      const data=await res.json();
      const changed=JSON.stringify(data)!==JSON.stringify(cache);
      cache=data;
      failed=false;
      if(changed&&root()&&!replay.open){
        const expanded=root().querySelector('details')?.open;
        root().outerHTML=display();
        if(expanded)root().querySelector('details').open=true;
      }
    }catch{failed=true;if(!cache&&root())root().outerHTML=display();}
    finally{loading=false;}
  }
  document.addEventListener('change',e=>{
    if(e.target.id==='album-filter'){filter=e.target.value;pair='';render();}
  });
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.hasAttribute('data-bonds')){
      document.querySelector('#profile')?.close();
      opened=true;filter=b.dataset.bonds;pair='';
      if(route()!=='crew')location.hash='crew';
      render();load();
    }
    if(b.hasAttribute('data-crew-back')){opened=false;render();}
    if(b.dataset.pair){pair=b.dataset.pair;render();}
    if(b.dataset.medal)inspect(pairs.find(p=>p.id===b.dataset.medal));
    if(b.dataset.story)read(pairs.find(p=>p.id===b.dataset.story));
  });
  setInterval(()=>{if(root()&&!document.hidden&&!replay.open)load();},15000);
  window.addEventListener('hashchange',()=>{
    if(route()!=='crew'){opened=false;request++;jewel.close();replay.close();}
    else if(opened)load();
  });
  return {get opened(){return opened;},display};
}
