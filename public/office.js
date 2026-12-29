import {createAlbum} from './album.js';
import {paginate} from './paging.js';
import {moments,pairing,encounter} from './pairs.js';
import {cast,handheld} from './duets.js';
import {members,profiles,workstations,family,dayKey,leaderboard,journalTotals} from './members.js';
import {short,escapeText as esc} from './charts.js';
import {icon} from './icons.js';
import {reactionPlayer,playPartner,spriteFrame} from './reactions.js';
import {showcaseData,createShowcaseStage,renderPropThumb,renderFinishThumb,workClipInfo} from './showcase.js';
const $=s=>document.querySelector(s);
const ids=Object.keys(members);
const options=(items,selected)=>Object.entries(items).map(([v,k])=>`<option value="${v}" ${v===selected?'selected':''}>${k}</option>`).join('');
const memberOptions=id=>options(Object.fromEntries(ids.map(k=>[k,members[k][0]])),id);
const actions={start:'开工',busy:'多任务',join:'并肩工作',handoff:'交接文件',tea:'一起喝茶',snack:'分享点心',print:'核对打印稿',highfive:'击掌庆祝',wait:'等待',done:'收工',stop:'中断',error:'遇到错误',crown:'夺冠',sleep:'打盹'};
Object.assign(actions,{thinking:'思考中',reconnect:'重新连线'});
const roles={work:'工作中',idle:'休息中',wait:'等待中',sleep:'打盹中'};
const pauses={tea:'喝茶',read:'阅读',snack:'吃点心',stretch:'伸懒腰',recent:'新增用量',receive:'接手'};
const metrics={tokens:'总用量',requests:'调用次数',thinking:'思考时长（估算）',errors:'报错次数',cost:'费用估算',duration:'工作时长（估算）'};
const rankTips={
  requests:'每次模型请求算一次帮忙，一条对话可能有多次调用。',
  thinking:'按收到请求、工具返回和推理信号到开始回答或执行工具的时间估算。同一伙伴重叠时段只算一次，等待和重连不计入。',
  errors:'只记录开启检测后收到的任务失败。取消、重连和预演不计入。报错榜不颁发皇冠。',
  duration:'从启用检测后开始估算，同角色重叠时段只计一次。',
  cost:'只计算有单价的部分，实际费用请查看账单。'
};
const periods={today:'今天',yesterday:'昨天',recent:'近 7 天',week:'本周',month:'本月',all:'全部历史',custom:'自定义'};
function interval(range,start,end){
  const a=new Date();a.setHours(0,0,0,0);
  const b=new Date(a);b.setDate(b.getDate()+1);
  if(range==='custom'){
    const last=new Date(end+'T00:00:00');last.setDate(last.getDate()+1);
    return [+new Date(start+'T00:00:00'),+last];
  }
  if(range==='all')return [0,+b];
  if(range==='yesterday'){b.setDate(b.getDate()-1);a.setDate(a.getDate()-1);}
  if(range==='recent')a.setDate(a.getDate()-6);
  if(range==='week')a.setDate(a.getDate()-(a.getDay()+6)%7);
  if(range==='month')a.setDate(1);
  return [+a,+b];
}
function localArt(id,small=true){
  const accessory={
    gpt:'<path d="M59 23Q54 2 76 9q8 2 3 8" fill="none"/>',
    claude:'<path d="M21 37q-7-12 8-18 8-15 35-14t39 15q11 13 2 18Q66 18 21 37Z" fill="var(--hue)"/><path d="M60 5l4-4"/>',
    gemini:'<path d="M18 51l1-42 33 15m24 0 33-15 1 42" fill="var(--hue)"/>',
    deepseek:'<path d="M63 25q-23-2-25-20 14-2 25 10Q74 3 90 5 83 24 63 25Z" fill="var(--hue)"/>',
    kimi:'<path d="M33 35A17 17 0 0 1 35 2Q23 20 49 24Z" fill="#ffe589"/>',
    glm:'<circle cx="30" cy="25" r="16" fill="var(--hue)"/><circle cx="98" cy="25" r="16" fill="var(--hue)"/>',
    doubao:'<path d="M50 24C26-2 72-4 59 14 71-3 93 9 78 24Z" fill="var(--hue)"/>',
    qwen:'<path d="M75 25l23-22 14 12-10 23Z" fill="#a6f0df"/>',
    minimax:'<path d="M26 43Q31 5 65 6q24 0 33 23L63 34Z" fill="#fff3e1"/>',
    grok:'<path d="M19 42L24 8l32 16 20-15 11 14 18-5 3 24" fill="var(--hue)"/>'
  };
  return `<svg class="mate" viewBox="0 0 128 ${small?135:230}" aria-hidden="true" style="--hue:${members[id][1]}">
  <g stroke="#343455" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
    ${small?`<path d="M42 107v17q8 7 16 0v-14m12 0v14q8 7 16 0v-17" fill="#484663"/>
    <rect x="34" y="78" width="60" height="39" rx="15" fill="var(--hue)"/>
    <path d="M48 85l16 13 16-13" fill="none"/><rect x="56" y="96" width="16" height="13" rx="3" fill="#fff4cd"/>
    <path d="M36 95q-13 0-9 12 5 9 14-2m51-10q13 0 9 12-5 9-14-2" fill="#fff3e1"/>`:`
    <path d="M36 152l7 62h16l5-42 5 42h16l7-62Z" fill="#4d5072"/>
    <path d="M43 209q-15 6-9 15h25v-15Zm43 0q15 6 9 15H69v-15Z" fill="#fcf7ee"/>
    <path d="M45 80Q26 82 21 100l-8 45 19 5 6-27-5 35q29 9 62 0l-4-32 6 24 18-5-8-45Q103 82 83 80Z" fill="var(--hue)"/>
    <path d="M42 86l18 17-6 56h22l-8-56 19-17M15 146q-1 19 13 10l2-8m82-2q1 19-13 10l-2-8" fill="#fff3e1"/>
    <path d="M43 87l20 33 21-33" fill="none"/><rect x="54" y="118" width="20" height="23" rx="3" fill="#ffdf89"/>
    <path d="M59 126h10m-10 6h5"/>`}
    ${accessory[id]||''}
    <path fill="var(--hue)" d="M17 65C8 3 114 2 111 62q-1 33-47 31T17 65Z"/>
    <path d="M25 63Q26 42 53 42l-5 10 16-10 14 9-2-8q27-1 27 22c1 34-79 33-78-2Z" fill="#fff3e1"/>
    <path d="M12 56q6-4 12 0v20q-6 4-12 0Zm92 0q6-4 12 0v20q-6 4-12 0Z" fill="var(--hue)"/>
    <path d="M38 34q7-6 19-7" stroke="#fff" opacity=".65" stroke-width="5"/>
    <g fill="#302f52"><ellipse cx="45" cy="65" rx="4" ry="6"/><ellipse cx="82" cy="65" rx="4" ry="6"/></g>
    <path d="M59 73q5 6 10 0" fill="none"/>
    <path d="M35 75h6m45 0h6" stroke="#f5aa92" stroke-width="5"/>
    <rect x="88" y="34" width="19" height="12" rx="5" fill="#ffcf6b" transform="rotate(21 95 38)"/>
  </g></svg>`;
}
async function post(path,value){
  const res=await fetch('/api/pet/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
  if(!res.ok)throw Error();
  return res.json();
}
function duration(ms){
  if(ms>0&&ms<1000)return '不到 1 秒';
  const sec=Math.floor((ms||0)/1000);
  return sec<60?sec+' 秒':sec<3600?Math.floor(sec/60)+' 分钟':Math.floor(sec/3600)+' 小时 '+Math.floor(sec%3600/60)+' 分';
}
const PACK_DOWNLOADS=[
  {id:'a',label:'角色包 A',size:'约 78 MiB',roleIds:['deepseek','gpt','claude','gemini','qwen'],roles:'DeepSeek、GPT、Claude、Gemini、Qwen'},
  {id:'b',label:'角色包 B',size:'约 87 MiB',roleIds:['grok','kimi','glm','minimax','doubao','intern'],roles:'Grok、Kimi、GLM、MiniMax、豆包、实习生'}
];
function mb(bytes){return (bytes/1048576).toFixed(1)+' MB';}
function mountOffice({render,route,estimate,money,records,reload,toast=()=>{}}){
  let state,config,lastHome,desktop,installed={},stats={},insights={},online=false,packsVersion=1;
  let timingDefaults,settingsRead=0,settingsVersion=0,saveQueue=Promise.resolve(),saveNote='调整后自动保存';
  const pending=new Map();
  function preferencesView(){
    const view={...config};
    for(const [key,edit] of pending)view[key]=edit[key];
    return view;
  }
  function reportSave(message,failed=false){
    saveNote=message;
    for(const node of document.querySelectorAll('#editor-status,[data-save-note]')){
      node.textContent=message;
      node.classList.toggle('save-error',failed);
    }
    if(failed)toast(message);
  }
  function savePreferences(patch){
    for(const key of Object.keys(patch))pending.set(key,patch);
    reportSave('正在保存…');
    update();
    // Keep quick changes in order, even when a stream update arrives between two saves.
    saveQueue=saveQueue.then(async()=>{
      let failed=false;
      try{
        const saved=await post('settings',patch);
        settingsVersion++;
        for(const key of Object.keys(patch))config[key]=saved[key];
      }catch{failed=true;}
      for(const key of Object.keys(patch))if(pending.get(key)===patch)pending.delete(key);
      if(failed)reportSave('本次修改未保存，请重试',true);
      else if(!pending.size)reportSave('已保存');
      update();
    });
    return saveQueue;
  }
  let packBusy=false,packMessage='',packError=false,packJob=null,lastJobKey='';
  let metric='tokens',period='today',start=dayKey(Date.now()),end=start,first='deepseek',second='claude';
  let previewEnd=0,previewTimer;
  let showcaseId='gpt',showcaseLevel=4,showcaseItem=0,showcaseMode='work',showcaseLine='';
  const showcaseStage=createShowcaseStage();
  let small=(localStorage.getItem('starmates.art')??localStorage.getItem('deskmates.art'))==='chibi';
  function art(id,q=small){
    const list=installed[id]||[];
    const avatar=q&&list.includes('avatar.png');
    if(avatar||(!q&&list.includes('portrait.png')))return `<img class="mate" data-role="${id}" alt="" src="/api/pet/portrait?id=${id}${avatar?'&small':''}&v=${packsVersion}">`;
    return localArt(id,q);
  }
  document.addEventListener('error',e=>{
    if(e.target.matches?.('img[data-role]'))e.target.outerHTML=localArt(e.target.dataset.role,e.target.src.includes('&small'));
  },true);
  function toggle(){
    return `<div class="seg art-switch" aria-label="形象"><button data-art="portrait" aria-pressed="${!small}">立绘</button><button data-art="chibi" aria-pressed="${small}">Q 版</button></div>`;
  }
  function memberButton(id,content,cls='',label=''){
    return `<button type="button" data-member="${id}" class="member ${cls}" style="--role:${members[id][1]}" aria-haspopup="dialog" aria-label="${esc(label)}查看 ${members[id][0]} 的档案">${content}</button>`;
  }
  function modelButton(model,source){
    const id=family(model,config?.mapping);
    return memberButton(id,`<span class="face">${art(id,true)}</span><span><strong>${esc(model)}</strong><small>${esc(source)}</small></span>`,'model-id',model+' · '+source+'，');
  }
  function packPanel(compact=false){
    const ready=ids.filter(id=>(installed[id]||[]).length>0);
    const full=ready.length===ids.length;
    const job=packJob;
    const active=!!job?.active;
    const busy=packBusy||active;
    if(compact&&full&&!active)return '';
    const statusText=packBusy?packMessage:(!active&&(job?.message||packMessage))||'';
    const statusKind=packBusy?'ok':(job?.stage==='error'||packError)?'err':job?.stage==='cancelled'?'muted':'ok';
    const pct=active?(job.stage==='installing'?100:job.percent||0):0;
    const stepText=active&&job.totalSteps>1?`第 ${job.step}/${job.totalSteps} 个 · `:'';
    const sizeInfo=active&&job.stage==='downloading'?(job.total>0?`${pct}% · ${mb(job.received)} / ${mb(job.total)}`:job.received>0?mb(job.received):'连接中…'):active?'解压安装中…':'';
    return `<section class="panel pack-panel ${compact?'pack-compact':''}" data-pack-drop data-pack-compact="${compact?'1':'0'}">
      <div class="pack-head">
        <div>
          <h2>${icon('magic')}角色素材包 <small class="muted-tag">${full?'已全部安装 11 / 11':`已安装 ${ready.length} / ${ids.length} 位`}</small></h2>
          <p>点击即可在程序内<strong>自动下载并安装</strong>（优先国内高速源，失败自动切备用源），装完立绘和桌宠立即生效。</p>
        </div>
        <div class="pack-actions">
          ${active
            ?`<button type="button" data-pack-cancel>取消下载</button>`
            :`<button type="button" class="${full?'':'primary'}" data-pack-install="all" ${busy?'disabled':''}>${full?'重新安装全部':'一键下载并安装全部'}</button>`}
        </div>
      </div>
      ${active?`<div class="pack-progress" role="status" aria-live="polite">
        <div class="pack-progress-meta"><strong>${esc(job.message)}</strong><span>${stepText}${sizeInfo}</span></div>
        <div class="pack-bar ${job.stage==='installing'||!job.total?'indeterminate':''}"><i style="width:${pct}%"></i></div>
      </div>`:''}
      ${statusText&&!active?`<p class="pack-status ${statusKind}" role="status">${esc(statusText)}</p>`:''}
      <div class="pack-links">${PACK_DOWNLOADS.map(p=>{
        const doneCount=p.roleIds.filter(id=>(installed[id]||[]).length>0).length;
        const done=doneCount===p.roleIds.length;
        const current=active&&job.currentId===p.id;
        return `<div class="pack-dl ${done?'installed':''}">
          <div class="pack-dl-info">
            <strong>${p.label} <span>${p.size}</span>${done?'<em class="pack-badge">已安装</em>':doneCount?`<em class="pack-badge part">${doneCount}/${p.roleIds.length}</em>`:''}</strong>
            <small>${p.roles}</small>
          </div>
          <button type="button" class="${done?'':'primary'}" data-pack-install="${p.id}" ${busy?'disabled':''}>${current?'安装中…':done?'重新安装':'下载并安装'}</button>
        </div>`;
      }).join('')}</div>
      <div class="pack-roster">${order.map(id=>{
        const ok=(installed[id]||[]).length>0;
        return `<span class="pack-chip ${ok?'on':''}" style="--role:${members[id][1]}"><i></i>${members[id][0]}</span>`;
      }).join('')}</div>
      <details class="pack-local">
        <summary>已有本地 ZIP 文件或自定义角色包？点这里手动导入（也支持直接拖进卡片）</summary>
        <input type="file" accept=".zip,application/zip" multiple hidden data-pack-input>
        <div class="pack-dropzone ${packBusy?'busy':''}" data-pack-pick role="button" tabindex="0" aria-label="点击选择本地角色包 ZIP 或将 ZIP 拖到这里">
          <strong>${packBusy?(esc(packMessage)||'正在解压并导入角色素材…'):'把本地角色包 ZIP 拖到这里，或点击选择文件（可多选）'}</strong>
          <small>不用解压，自动跳过演示视频，不会覆盖你的用量与设置。</small>
        </div>
      </details>
    </section>`;
  }
  function refreshPackPanel(){
    const el=document.querySelector('.pack-panel');
    if(!el)return;
    const open=el.querySelector('.pack-local')?.open;
    const compact=el.dataset.packCompact==='1';
    const html=packPanel(compact);
    if(!html){el.remove();return;}
    const wrap=document.createElement('div');
    wrap.innerHTML=html;
    const next=wrap.firstElementChild;
    if(open&&next.querySelector('.pack-local'))next.querySelector('.pack-local').open=true;
    el.replaceWith(next);
  }
  async function startPackInstall(pack){
    if(packBusy||packJob?.active)return;
    packMessage='';packError=false;
    try{
      const data=await post('packs/install',{pack});
      if(data.job){packJob=data.job;refreshPackPanel();}
    }catch{
      packError=true;
      packMessage='无法启动下载任务，请稍后重试。';
      refreshPackPanel();
    }
  }
  async function cancelPackInstall(){
    try{await post('packs/cancel',{});}catch{}
  }
  async function importPackFiles(fileList){
    const files=[...(fileList||[])].filter(Boolean);
    if(!files.length||packBusy)return;
    const zips=files.filter(f=>/\.zip$/i.test(f.name)||f.type==='application/zip'||f.type==='application/x-zip-compressed');
    if(!zips.length){
      packError=true;
      packMessage='请选择 .zip 格式的角色包压缩文件（下载后不用解压）。';
      render();
      return;
    }
    packBusy=true;packError=false;
    const importedAll=new Set();
    let failed='';
    try{
      for(let i=0;i<zips.length;i++){
        const file=zips[i];
        packMessage=`正在导入 ${file.name}（${i+1}/${zips.length}）…`;
        render();
        const res=await fetch('/api/pet/packs/import',{
          method:'POST',
          headers:{'Content-Type':'application/zip','X-File-Name':encodeURIComponent(file.name)},
          body:file
        });
        const data=await res.json().catch(()=>({}));
        if(!res.ok){
          failed=data.error||`导入 ${file.name} 失败`;
          break;
        }
        for(const id of data.imported||[])importedAll.add(id);
        if(data.installed)installed=data.installed;
        if(data.packsVersion)packsVersion=data.packsVersion;
      }
      if(failed){
        packError=true;
        packMessage=importedAll.size?`已导入 ${importedAll.size} 位，但后续文件失败：${failed}`:failed;
        toast(failed);
      }else{
        const names=[...importedAll].map(id=>members[id]?.[0]||id).join('、');
        packError=false;
        packMessage=`导入成功！已更新 ${importedAll.size} 位伙伴（${names}），立绘和桌宠已自动生效。`;
        toast(`已导入 ${importedAll.size} 位角色素材，立绘和桌宠已自动更新！`);
      }
    }catch{
      packError=true;
      packMessage='导入过程发生网络或读写错误，请重试。';
      toast('角色包导入失败，请重试');
    }finally{
      packBusy=false;
      lastDecor='';lastHome='';lastStage='';
      render();
    }
  }
  const album=createAlbum({art,render,route,toast,recording:()=>config?.recordBonds!==false});
  function crew(){
    if(album.opened)return '<div class="crew-head"><strong>伙伴关系簿</strong><button data-crew-back>‹ 返回成员图鉴</button></div>'+album.display();
    const page=paginate('crew',order,[],12);
    const totals=leaderboard(records(),config?.mapping,0,Infinity).list;
    return `<div class="crew-head"><strong>${ids.length-1} 位 AI 伙伴 <span>和 1 位实习生</span></strong><div class="ab-row"><button class="primary" data-bonds>♡ 伙伴关系簿</button>${toggle()}</div></div>
      ${packPanel(true)}
      <div class="roster ${small?'chibi':''}">${page.rows.map(id=>{
        const tokens=totals.find(r=>r.id===id)?.tokens||0;
        const usage=tokens?`累计陪伴 ${short(tokens)}`:'暂未出场';
        return memberButton(id,`
        <span class="poster"><span class="shine" aria-hidden="true">✦</span>${art(id)}</span>
        <span class="caption"><strong>${members[id][0]}</strong><span>${profiles[id].title}</span>
          <small${tokens?` title="累计 ${tokens.toLocaleString('en-US')} Token"`:''}>${usage}</small><span class="go-arrow" aria-hidden="true">${icon('arrow')}</span></span>`,'card');
      }).join('')}</div>${page.controls}${mapForm()}`;
  }
  const dialog=$('#profile');
  const player=reactionPlayer(dialog);
  let selected,opener,originalArt;
  function showProfile(id){
    if(!Object.hasOwn(profiles,id))return;
    selected=id;
    const [name,color,quote]=members[id],p=profiles[id];
    const station=workstations[id],[x,y]=station.tile;
    const models=[...new Set(records().filter(r=>family(r.model,config?.mapping)===id).map(r=>r.model))].sort();
    dialog.style.setProperty('--role',color);
    dialog.querySelector('.profile-sheet').innerHTML=`
      <div class="portrait">
        <span class="shine" aria-hidden="true">✦</span>
        <button class="reaction" type="button" data-react aria-label="让 ${name} 再表演一次">
          <span class="speech" role="status" aria-live="polite"></span>
          ${art(id)}
          <canvas role="img"></canvas>
        </button>
        <div class="portrait-tools">${toggle()}<button type="button" data-react>${icon('refresh')}换个动作</button><button type="button" class="invite-btn" data-invite="${id}">${icon('paw')}请她上桌</button></div>
      </div>
      <div class="bio" tabindex="0">
        <div class="profile-title"><h2 id="profile-name">${name}</h2><strong>${p.title}</strong></div>
        <div class="traits">${p.traits.map(t=>`<span>${t}</span>`).join('')}</div>
        <q>${quote}</q>
        <h3>${icon('team')}角色设定</h3>
        <p>${p.story}</p><p>${p.habit}</p>
        <button data-bonds="${id}">♡ 查看她的 10 位搭档</button>
        <div class="workstation">
          <span aria-hidden="true" style="background-position:${100*x/1024}% ${100*y/768}%"></span>
          <div><b>${station.name}</b><p>${station.gear}</p></div>
        </div>
        ${(()=>{
          const sc=showcaseData[id];
          return `<div class="profile-extras">
            <div class="pe-row"><span><b>专属小助手</b>${sc.helper}</span><span><b>四级场景</b>${sc.lv4Scene}</span></div>
            <div class="pe-items">${sc.items.map((item,idx)=>`<span class="pe-prop"><canvas data-prop-thumb="${id}:${idx}" width="64" height="64" aria-hidden="true"></canvas><small>${item}</small></span>`).join('')}</div>
            <div class="pe-foot"><span><b>收工动画 · ${sc.finish.title}</b>${sc.finish.desc}</span><button type="button" class="pe-go" data-open-showcase="${id}">${icon('magic')}去工位与演出查看</button></div>
          </div>`;
        })()}
        <h3>${icon('layers')}模型介绍 <span>${p.maker}</span></h3>
        <p>${p.model}</p>
        <div class="example"><b>${p.url?'可以这样问':'认领记录'}</b>${p.example}</div>
        ${p.url?`<p class="source-link"><a target="_blank" rel="noopener noreferrer" href="${p.url}">官方介绍 ↗</a>可用功能随版本和工具而异</p>`:''}
        <details class="local-models"><summary>这台电脑上用过的型号（${models.length}）</summary>
          ${models.length?models.map(m=>`<span>${esc(m)}</span>`).join(''):'还没读到相关记录。'}</details>
      </div>`;
    dialog.querySelector('.profile-nav span').textContent=`${name}　${order.indexOf(id)+1} / ${order.length}`;
    dialog.querySelector('.profile-sheet').scrollTop=0;
    if(!dialog.open){
      originalArt=small;
      dialog.showModal();
    }
    dialog.querySelectorAll('[data-prop-thumb]').forEach(c=>{
      const [rid,idx]=c.dataset.propThumb.split(':');
      renderPropThumb(c,rid,Number(idx));
    });
    player.play(id);
  }
  function turn(step){
    showProfile(order[(order.indexOf(selected)+step+order.length)%order.length]);
  }
  dialog.addEventListener('click',e=>{
    if(e.target===dialog||e.target.closest('.profile-close'))dialog.close();
    if(e.target.closest('[data-react]'))player.play(selected);
    const step=e.target.closest('[data-step]');
    if(step)turn(Number(step.dataset.step));
  });
  dialog.addEventListener('keydown',e=>{
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      e.preventDefault();
      turn(e.key==='ArrowRight'?1:-1);
    }
  });
  dialog.addEventListener('close',()=>{
    if(originalArt!==small)render();
    if(opener&&!opener.isConnected)document.querySelector(`[data-member="${opener.dataset.member}"]`)?.focus({preventScroll:true});
    opener=null;
  });
  function mapForm(){
    const models=[...new Set(records().map(r=>r.model))].sort();
    const customCount=Object.keys(config?.mapping||{}).length;
    return `<section class="panel dm-settings"><h2>模型归属修正${customCount?` <small class="muted-tag">已自定义 ${customCount} 项</small>`:''}</h2>
      <p>${models.length?'如果某条模型记录认错了伙伴，可以在这里帮她重新归位；选「自动识别」就能恢复默认。':'用 AI 完成一次任务后，就能在这里调整模型归属给哪位伙伴。'}</p>
      ${models.length?`<form id="mapping"><select aria-label="选择本机模型" name="model">${models.map(m=>`<option value="${esc(m)}">${esc(m)} · ${members[family(m,config?.mapping)][0]}</option>`).join('')}</select>
      <select name="role" aria-label="归属给"><option value="">自动识别</option>${memberOptions('')}</select>
      <button class="save-map">保存归属</button></form>`:''}</section>`;
  }
  function value(row){
    if(metric==='cost')return row.cost==null?'待定价':money(row.cost)+(row.partial?' · 部分':'');
    if(metric==='duration'||metric==='thinking')return duration(row[metric]);
    return row[metric].toLocaleString('zh-CN')+(['requests','errors'].includes(metric)?' 次':'');
  }
  function ranking(){
    const [from,until]=interval(period,start,end);
    const list=leaderboard(records(),config?.mapping,from,until,period==='today'?state?.today?.find(r=>r.id!=='intern')?.id:'',estimate).list;
    const rows=new Map(list.map(row=>[row.id,row]));
    const journal=metric==='thinking'||metric==='errors';
    if(journal)for(const entry of journalTotals(insights,from,until)){
      rows.set(entry.id,{tokens:0,requests:0,...rows.get(entry.id),...entry});
    }
    for(const [date,totals] of Object.entries(stats)){
      const at=+new Date(date+'T00:00:00');
      if(at<from||at>=until)continue;
      for(const [id,ms] of Object.entries(totals)){
        if(!Object.hasOwn(members,id))continue;
        if(!rows.has(id)&&metric==='duration')rows.set(id,{id,tokens:0,requests:0});
        const row=rows.get(id);
        if(row)row.duration=(row.duration||0)+ms;
      }
    }
    const sorted=[...rows.values()].filter(r=>!(journal||metric==='duration')||r[metric]>0).sort((a,b)=>(b[metric]??-1)-(a[metric]??-1));
    const page=paginate('ranking',sorted,[metric,period,start,end],8);
    const winners=sorted.filter(r=>r[metric]!=null&&r[metric]>0).slice(0,3);
    const note=rankTips[metric]||'今天用量最高的 AI 伙伴会戴上皇冠，实习生不参与。';
    return `<article class="panel awards"><div class="award-controls">
      <select id="rank-metric" aria-label="榜单指标">${options(metrics,metric)}</select>
      <select id="rank-period" aria-label="榜单日期">${options(periods,period)}</select>
      ${period==='custom'?`<input type="date" aria-label="起始日期" id="rank-from" value="${start}"><input type="date" aria-label="结束日期" id="rank-until" value="${end}">`:''}
      ${toggle()}</div>
      ${from>=until?'<p class="empty">结束日期不能早于开始日期。</p>':winners.length?podium(winners,value,false):'<p class="empty">所选时段暂无可排名的记录。</p>'}
      <div class="table-scroll"><table><thead><tr><th>排名 / 成员</th><th>${metrics[metric]}</th>${metric!=='requests'?'<th>调用次数</th>':''}${metric!=='tokens'?'<th>总用量</th>':''}</tr></thead><tbody>
      ${page.rows.map((r,i)=>`<tr><td>${memberButton(r.id,`<span class="rank-dot">${r[metric]>0?page.offset+i+1:'—'}</span>${members[r.id][0]}`)}</td><td class="strong">${value(r)}</td>${metric!=='requests'?`<td>${r.requests.toLocaleString()}</td>`:''}${metric!=='tokens'?`<td>${r.tokens.toLocaleString()}</td>`:''}</tr>`).join('')}</tbody></table></div>
      ${page.controls}<p class="rank-note">${note}</p></article>`;
  }
  function workload(p){
    return [p.active?(p.signalClip?actions[p.action]:'工作')+' '+p.active:'',p.waiting?'等待 '+p.waiting:''].filter(Boolean).join(' · ')||roles[p.status];
  }
  function live(){
    if(!online)return '正在查看伙伴状态…';
    const current=state.pets.filter(p=>p.count);
    if(state.demo){
      const left=Math.max(0,Math.ceil((previewEnd-Date.now())/1000));
      return `场景预演中${left?` · 剩余 ${left}s`:''} · 不计入统计`;
    }
    return current.length?current.map(p=>p.name+' '+workload(p)).join('　'):'暂时没有活跃任务';
  }
const homePlayer=reactionPlayer($('#welcome'));
  const order=['deepseek',...ids.filter(id=>id!=='deepseek')];
  let featured='',lastDecor='',lastStage='';
  const lead=()=>featured||state?.pets.find(p=>p.count)?.id||'deepseek';
  const more=(key,label)=>`<a class="more" href="#${key}">${label}${icon('right')}</a>`;
  function home(){
    const id=lead(),date=new Date(),name=members[id][0];
    const day=date.toLocaleDateString('zh-CN',{month:'long',day:'numeric'});
    return `<section class="scene reaction" id="office-home">
      <div class="intro">
        <div class="date">${icon('sunshine')}${day}<i></i>${date.toLocaleDateString('zh-CN',{weekday:'long'})}</div>
        <h1>今天也一起<span>加油吧！<svg viewBox="0 0 138 14" aria-hidden="true"><path d="M4 10Q69 1 134 7" fill="none" stroke="#ffce61" stroke-width="7" stroke-linecap="round"/></svg></span></h1>
        <p class="greeting">我是 <b>${name}</b>，${profiles[id].greeting}</p><p class="speech" role="status"></p>
        <div class="buttons"><button class="primary" data-hello>${icon('heart')}和她互动</button><button class="shuffle" data-swap>${icon('refresh')}换个伙伴</button></div>
      </div>
      <button class="star ${small?'mini':''}" data-hello aria-label="与 ${name} 互动">${art(id)}<canvas role="img"></canvas></button>
      <span class="gleam" aria-hidden="true">✦</span>
      ${memberButton(id,`<span></span>${name}${icon('right')}`,'tag')}
    </section>`;
  }
  function diary(start,end){
    const minutes=new Set(),counts=new Map();
    for(const r of records()){
      if(!r.requests||r.at<start||r.at>=end)continue;
      const id=family(r.model,config?.mapping);
      counts.set(id,(counts.get(id)||0)+r.requests);
      minutes.add(Math.floor(r.at/60000));
    }
    const lead=[...counts].sort((a,b)=>b[1]-a[1])[0];
    const entries=journalTotals(insights,+start,+end);
    const thinkingText=duration(entries.reduce((sum,r)=>sum+r.thinking,0)).replace(/小时|分钟|秒|分/g,unit=>`<em>${unit}</em>`);
    const errors=entries.reduce((sum,r)=>sum+r.errors,0);
    return {minutes:minutes.size,count:counts.size,leader:lead?members[lead[0]][0]:'',thinkingText,errors};
  }
  const editor=$('#pet-editor');
  let lastCast='';
  function petsOnDesk(){
    return online&&config?.enabled&&state?.desktopVisible!==false?state.pets:[];
  }
  function petStatus(){
    if(!config||!online)return '正在连接';
    if(!config.enabled)return '桌宠已关闭';
    if(state.desktopVisible===false)return '桌宠暂时隐藏';
    if(state.demo)return '场景预演中';
    return desktop?'桌宠已开启':'网页预览';
  }
  function refreshEditor(){
    if(!editor.open)return;
    const pets=petsOnDesk();
    const cast=pets.length?pets.map(p=>`<div>${art(p.id,true)}<strong>${members[p.id][0]}</strong>
      <small>${pauses[p.action]||actions[p.action]||roles[p.status]}</small></div>`).join(''):
      `<p>${petStatus()}${config.enabled&&state?.desktopVisible===false?'，可按 Ctrl + Alt + H 恢复或退出全屏。':''}</p>`;
    if(cast!==lastCast){editor.querySelector('.cast').innerHTML=cast;lastCast=cast;}
  }
  const chooseIdle=(key,label)=>`<label ${key==='idleSecond'?'data-second':''}>${label}
    <select data-pref="${key}"><option value="">随机轮换</option>${memberOptions(config[key])}</select></label>`;
  function openEditor(){
    if(!config)return;
    const toggle=(key,text)=>`<label class="switchline">${text}<input type="checkbox" data-pref="${key}"></label>`;
    lastCast='';
    editor.innerHTML=`<div class="line"><h2>${icon('paw')}桌面上的伙伴</h2>
      <button class="icon-button" data-close-editor aria-label="关闭桌宠编辑">${icon('close')}</button></div>
      <div class="cast" aria-live="polite"></div>
      <div class="edit-toggles">${toggle('enabled','显示桌宠')}${toggle('showNames','显示桌宠名称')}${toggle('dialogue','台词气泡')}${toggle('paused','暂停动画')}</div>
      <section class="dm-settings">
        <label>空闲时显示<select data-pref="idlePetCount"><option value="1">1 位</option><option value="2">2 位</option></select></label>
        ${chooseIdle('idleFirst','第一位伙伴')}${chooseIdle('idleSecond','第二位伙伴')}
        <p>开工时自动切换到正在工作的伙伴，休息时按这里的安排出场。</p>
        <label>活动范围<select data-pref="area">${options({taskbar:'任务栏',fixed:'固定位置',free:'桌面活动'},config.area)}</select></label>
        <label>角色大小<input type="range" min="50" max="150" step="5" data-pref="size"><output></output></label>
        <label>不透明度<input type="range" min="40" max="100" step="5" data-pref="opacity"><output></output></label>
      </section>
      <div class="line"><span role="status" id="editor-status">调整后自动保存，对所有桌宠生效</span><a class="more" href="#settings">全部设置 ${icon('right')}</a></div>`;
    editor.showModal();
    update();
  }
  editor.addEventListener('click',e=>{
    if(e.target===editor||e.target.closest('[data-close-editor],a'))editor.close();
  });
  function shell(){
    const enabled=!!config?.enabled;
    const pets=petsOnDesk(),names=pets.map(p=>members[p.id][0]).join('、');
    const decor=`<button class="sidePet" data-editor title="${names||petStatus()} · 编辑桌宠" aria-label="编辑桌宠 ${names}" ${config?'':'disabled'}>
      <span class="mini-cast" data-count="${pets.length}">${pets.length?pets.map(p=>art(p.id,true)).join(''):icon('paw')}</span>
      <span class="pet-caption">${pets.length===1?names:pets.length?pets.length+' 位伙伴':'编辑桌宠'} ${icon('sliders')}</span>
    </button>
    <label class="switchline"><span>${petStatus()}</span><input type="checkbox" aria-label="显示桌宠" data-pref="enabled" ${enabled?'checked':''} ${config?'':'disabled'}></label>`;
    if(lastDecor!==decor){$('#decor').innerHTML=decor;lastDecor=decor;}
    refreshEditor();
    const next=route()==='overview'?home():'';
    if(lastHome!==next){
      homePlayer.stop();
      $('#welcome').innerHTML=next;lastHome=next;
    }
  }
  function podium(rows,format,compact){
    return `<div class="podium ${!compact&&!small?'tall':''}">${rows.map((r,i)=>{
      const id=r.id;
      return memberButton(id,`<span class="doll">${!i&&id!=='intern'&&(compact||metric!=='errors')&&config?.crowns!==false?icon('crown'):''}${art(id,compact||small)}</span>
        <span class="step"><i>${i+1}</i><strong>${members[id][0]}</strong><small>${format(r)}</small></span>`,`win w${i+1}`);
    }).join('')}</div>`;
  }
  function highlights(from,until,range){
    const rows=leaderboard(records(),config?.mapping,+from,+until,range==='today'?state?.today?.[0]?.id:'').list.filter(r=>r.tokens>0).slice(0,3);
    return `<article class="panel winners"><div class="line"><h2>${icon('trophy')}${range==='today'?'今日':'近 7 天'}排行</h2>
      <a class="more" data-board="${range}" href="#ranking">完整榜单 ${icon('right')}</a></div>
      ${rows.length?podium(rows,r=>short(r.tokens),true):`<div class="no-rank">${memberButton('intern',art('intern',true))}<p>有了用量记录，伙伴就会上榜。</p></div>`}</article>`;
  }
  function working(){
    const all=online?state.pets:[],active=all.filter(p=>p.count);
    const count=active.length+(state?.hiddenCount||0);
    const label=!online?'正在连接':state.demo?'场景预演':active.some(p=>p.active)?'正在工作':active.length?'等待中':'休息中';
    return `<section class="panel now" id="working"><div class="line"><h2><i class="pulse"></i>${label}${count&&online?`<em>${count}</em>`:''}</h2>${more('crew','全部伙伴')}</div>
      <div class="jobs">${(active.length?active:all).map(p=>memberButton(p.id,`
        <span class="face">${art(p.id,true)}</span><span><strong>${members[p.id][0]}</strong>
        <small>${p.sources?.length?esc(p.sources.join('、'))+' · ':''}${esc(p.model||pauses[p.action]||actions[p.action]||roles[p.status]||'休息中')}${p.count?' · '+workload(p):p.signalClip&&p.model?' · '+actions[p.action]:''}</small></span>
        ${p.active?'<i class="beats"><i></i><i></i><i></i><i></i></i>':''}<time>${p.count?(p.minutes?'今日 '+p.minutes+' 分钟':roles[p.status]):'随时待命'}</time>`,'job')).join('')}
        ${online&&state.hiddenCount?`<a class="more" href="#settings">另有 ${state.hiddenCount} 位未显示，调整人数 ${icon('right')}</a>`:''}</div></section>`;
  }
  function showcase(){
    const id=showcaseId, sc=showcaseData[id], [name,color]=members[id], st=workstations[id];
    const hasPack=(installed[id]||[]).length>0;
    const activeTier=sc.tiers[showcaseLevel-1];
    const currentLine=showcaseLine||(showcaseMode==='finish'?sc.finish.line:activeTier.line);
    const clips=[1,2,3,4].map(lv=>({lv,...workClipInfo(id,lv)}));
    const roleOptions=order.map(rid=>`<option value="${rid}" ${rid===id?'selected':''}>${members[rid][0]} · ${workstations[rid].name}</option>`).join('');
    return `<div class="sc-wrap" style="--role:${color}">
      <div class="sc-main">
        <section class="panel sc-stage-card">
          <div class="sc-stage-head">
            <div class="sc-stage-id">
              <div class="sc-switcher" aria-label="切换伙伴">
                <button type="button" class="sc-step" data-sc-step="-1" title="上一位伙伴" aria-label="上一位伙伴">${icon('right')}</button>
                <label class="sc-select-wrap"><i></i><select id="sc-role-select" aria-label="选择伙伴">${roleOptions}</select>${icon('chevron')}</label>
                <button type="button" class="sc-step" data-sc-step="1" title="下一位伙伴" aria-label="下一位伙伴">${icon('right')}</button>
              </div>
              <small>${showcaseMode==='finish'?`收工动画：${sc.finish.title}`:`${activeTier.title} · 生活用品：${sc.items[showcaseItem]}`}</small>
            </div>
            <button type="button" class="sc-profile-link" data-member="${id}">${icon('book')}角色档案</button>
          </div>
          <div class="sc-canvas-box">
            <q class="sc-bubble" role="status">${esc(currentLine)}</q>
            <canvas id="sc-stage" width="360" height="432" role="img" aria-label="${name} 的工位与动画预览"></canvas>
            <div class="sc-badges">
              <span><b>小助手</b>${sc.helper}</span>
              <span><b>Lv.4 场景</b>${sc.lv4Scene}</span>
            </div>
          </div>
          <div class="sc-controls">
            <div class="seg" role="group" aria-label="工位等级">${[1,2,3,4].map(lv=>`
              <button type="button" data-sc-level="${lv}" aria-pressed="${showcaseMode==='work'&&showcaseLevel===lv}">Lv.${lv}</button>`).join('')}
            </div>
            <button type="button" class="sc-finish-btn ${showcaseMode==='finish'?'on':''}" data-sc-finish>${icon('magic')}${showcaseMode==='finish'?'回到工作':'播放收工动画'}</button>
          </div>
        </section>
        <div class="sc-details">
          <section class="panel sc-block">
            <div class="sc-block-head"><h3>${icon('layers')}四级工位与专属设备</h3><small>点击切换实时预览</small></div>
            <div class="sc-tiers">${sc.tiers.map(t=>`
              <button type="button" class="sc-tier ${showcaseMode==='work'&&showcaseLevel===t.level?'on':''}" data-sc-level="${t.level}">
                <span class="sc-lv">Lv.${t.level}</span>
                <strong>${t.title.replace(/^Lv\.\d\s*/,'')}</strong>
                <p>${t.desc}</p>
              </button>`).join('')}
            </div>
          </section>
          <section class="panel sc-block">
            <div class="sc-block-head"><h3>${icon('sunshine')}专属生活用品 <em>3 件</em></h3><small>每轮开工随机摆出一件，点击换上桌</small></div>
            <div class="sc-props">${sc.items.map((label,idx)=>`
              <button type="button" class="sc-prop ${showcaseItem===idx?'on':''}" data-sc-item="${idx}">
                <canvas data-prop-thumb="${id}:${idx}" width="64" height="64" aria-hidden="true"></canvas>
                <span>${label}</span>
              </button>`).join('')}
            </div>
          </section>
          <section class="panel sc-block">
            <div class="sc-block-head"><h3>${icon('heart')}工作表情与动作 <em>Lv.1–4</em></h3><small>${hasPack?'点击在舞台播放对应表情动作':'装入角色包后可播放动态表情'}</small></div>
            <div class="sc-emotes">${clips.map(c=>`
              <button type="button" class="sc-emote ${showcaseMode==='work'&&showcaseLevel===c.lv?'on':''}" data-sc-emote="${c.lv}">
                <span class="sc-lv">Lv.${c.lv}</span>
                <div><strong>${c.title}</strong><small>「${c.line}」</small></div>
              </button>`).join('')}
            </div>
          </section>
          <section class="panel sc-block sc-finish-block">
            <div class="sc-block-head"><h3>${icon('magic')}专属收工动画</h3><small>完成最后一项任务后触发并留桌休息</small></div>
            <div class="sc-finish-row">
              <canvas class="sc-finish-thumb" data-finish-thumb="${id}" width="112" height="112" aria-hidden="true"></canvas>
              <div class="sc-finish-info">
                <strong>${sc.finish.title}</strong>
                <p>${sc.finish.desc}</p>
                <q>「${sc.finish.line}」</q>
              </div>
              <button type="button" class="primary" data-sc-finish>${showcaseMode==='finish'?'重播收工':'立即预览'}</button>
            </div>
          </section>
        </div>
      </div>
    </div>`;
  }
  function afterRender(page){
    if(page==='settings'&&config)refreshPreferences();
    if(page==='office')playSignal();
    if(page!=='showcase'){
      showcaseStage.stop();
      return;
    }
    const canvas=$('#sc-stage');
    if(canvas){
      const clipNum=showcaseMode==='work'?workClipInfo(showcaseId,showcaseLevel).clipNum:0;
      showcaseStage.mount(canvas,{
        id:showcaseId,
        level:showcaseLevel,
        item:showcaseItem,
        mode:showcaseMode,
        finishStart:performance.now(),
        clipNum,
        packsVersion
      });
    }
    document.querySelectorAll('#content [data-prop-thumb]').forEach(c=>{
      const [rid,idx]=c.dataset.propThumb.split(':');
      renderPropThumb(c,rid,Number(idx));
    });
    document.querySelectorAll('#content [data-finish-thumb]').forEach(c=>{
      renderFinishThumb(c,c.dataset.finishThumb);
    });
  }
  function previewStage(){
    if(state?.demo)return stage();
    return `<div class="reaction preview-pet"><q class="speech" role="status"></q><q class="greeting">${members[first][2]}</q>
      <button data-perform aria-label="与 ${members[first][0]} 互动">${art(first,true)}<canvas role="img"></canvas></button></div>`;
  }
  const stagePlayer=reactionPlayer($('#content'));
  function playSignal(){
    const p=state?.demo&&state.pets[0];
    if(!p?.signalClip||!$('#stage .signal-pose'))return;
    stagePlayer.play(p.id,config?.dialogue!==false,!config?.paused,{
      clip:String(p.signalClip).padStart(2,'0'),title:actions[p.action],line:p.line,scout:p.scout
    });
  }
  // The same clock drives both characters. Keep the existing stage available if
  // an atlas fails to load, and never restart the sequence on a live refresh.
  document.addEventListener('load',async event=>{
    let sheet=event.target;
    if(sheet.matches?.('.visit .partner img[data-role]'))return playPartner(sheet,state?.meeting);
    if(!sheet.matches?.('.duet-sheet img'))return;
    const host=sheet.closest('[data-visit]'),m=state?.meeting;
    if(!m?.duet||host?.dataset.visit!==String(m.start))return;
    const {times,reverse,until=5720}=m.duet;
    const rows=Math.ceil(times.length/4);
    if(sheet.naturalWidth!==1664||sheet.naturalHeight!==240*rows)return;
    const cleaned=await spriteFrame(sheet,sheet.getAttribute('src').slice(0,-4));
    if(!sheet.isConnected)return;
    if(cleaned!==sheet){
      sheet.replaceWith(cleaned);
      sheet=cleaned;
    }
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    let last=-1;
    function tick(){
      if(!host.isConnected)return;
      const age=Date.now()-m.start;
      const active=age>=times[0]&&age<until;
      host.classList.toggle('contact',active);
      if(active){
        const at=reduced?3650:reverse?7600-age:age;
        const n=times.findLastIndex(t=>t<=at);
        if(n!==last){
          sheet.style.transform='translate('+(-25*(n%4))+'%,'+(-100*Math.floor(n/4)/rows)+'%)';
          last=n;
        }
      }
      if(age<until)setTimeout(tick,active?32:Math.max(1,times[0]-age));
    }
    tick();
  },true);
  function switches(){
    return `<section class="panel options" id="office-form">${[
      ['enabled','桌面显示伙伴','让正在工作的伙伴出现在桌面上'],
      ['showNames','显示桌宠名称','在伙伴脚下显示模型名称'],
      ['dialogue','台词气泡','点击桌宠时显示她想说的话'],
      ['crowns','今日皇冠','给用量第一的伙伴戴上小皇冠'],
      ['paused','暂停动画','让桌宠暂时停下动作']
    ].map(([key,t,s])=>`<label class="switchline"><span><strong>${t}</strong><small>${s}</small></span><input type="checkbox" data-pref="${key}" ${config[key]?'checked':''}></label>`).join('')}
    ${route()==='office'?more('settings','更多桌宠设置'):''}</section>`;
  }
  function stage(){
    const {meeting:m,settings:s}=state;
    if(m){
      const index=['tea','handoff','snack','join','print','highfive'].indexOf(m.kind);
      const fixed=s.area==='fixed';
      const illustrated=m.duet&&!fixed;
      const key=m.duet?.pair?"pair-"+String(m.duet.pair).padStart(2,"0"):m.kind;
      const sheet=illustrated
        ?`<div class="duet-sheet ${m.from===m.duet.left?'':'flipped'}" aria-hidden="true"><img src="duet-${key}.png" alt=""></div>`:'';
      const item=handheld(m.kind,m.from);
      const prop=m.personal||fixed?'':s.facilities&&(index===3||index===5)
        ?`<i class="shared-prop" style="background-position:${index%3*50}% ${index<3?0:100}%"></i>`
        :item<0?'<i class="pocket-prop">✨</i>'
        :`<i class="handheld" aria-hidden="true" style="background-position:${item%4*100/3}% ${Math.floor(item/4)*100/3}%"></i>`;
      const actors=[...state.pets].sort((a,b)=>Number(b.id===m.from)-Number(a.id===m.from)).map(p=>{
        const who=p.id===m.from?0:1;
        const line=s.dialogue&&s.mode!=='quiet'?m.lines[who]:'';
        return `<figure class="actor partner"><q>${esc(line)}</q>${memberButton(p.id,art(p.id,true))}<figcaption>${p.name}</figcaption></figure>`;
      });
      return `<div class="stage-note"><span>场景预演中 · 不计入统计</span><span>${m.pairId?esc(pairing(m.from,m.to).name)+" · "+moments[m.scene]:actions[m.kind]}</span></div>
        <div class="actors visit ${fixed?'in-place':''}" data-kind="${m.kind}" data-visit="${m.start}">${actors.join('')}${sheet}${illustrated?'':prop}</div>`;
    }
    const p=state.pets[0];
    if(p?.signalClip)return `<div class="stage-note"><span>${live()}</span><span>${actions[p.action]}</span></div>
      <div class="actors"><figure class="actor reaction signal-pose ${p.action}${p.scout?' captain':''}${s.paused?' paused':''}">
        <q class="speech" role="status"></q>
        ${memberButton(p.id,art(p.id,true)+'<canvas role="img"></canvas>')}
        ${p.scout?'<span class="hatchling" aria-hidden="true"></span>':''}
        <span class="signal-mark" aria-hidden="true">${p.action==='thinking'?'<i></i><i></i><i></i>':icon(p.action==='error'?'warning':'wifi')}</span>
        <figcaption>${p.name} · ${actions[p.action]}</figcaption></figure></div>`;
    return `<div class="stage-note"><span>${live()}</span><span>${desktop?'桌面版':'浏览器预览'}</span></div><div class="actors">
      ${(state?.pets||[]).map(p=>`<figure class="actor ${p.status} ${p.action}">${p.line?`<q>${esc(p.line)}</q>`:''}
      ${p.id===state.crown?'<b class="award-star">♛</b>':''}${memberButton(p.id,art(p.id,true))}
      <figcaption>${p.name} · ${actions[p.action]||pauses[p.action]||roles[p.status]}${p.count?' · '+workload(p):''}</figcaption></figure>`).join('')}</div>`;
  }
  function partnerScene(){
    const p=pairing(first,second);
    if(!p)return '';
    const button=(key,label)=>`<button type="button" data-demo="${key}" aria-pressed="${!!state?.meeting&&state.meeting.from===first&&state.meeting.to===second&&state.demo===key}">${label}</button>`;
    const bookOpen=$('.duo-book')?.open;
    const script=Object.entries(moments).map(([scene,label])=>{
      const {lines}=encounter(scene,first,second);
      return '<div><strong>'+label+'</strong><p><b>'+members[first][0]+'</b>'+esc(lines[0])+'</p>'+
        '<p><b>'+members[second][0]+'</b>'+esc(lines[1])+'</p></div>';
    }).join('');
    return `<section class="duo-script" aria-label="搭档互动">
      <div class="duo-heading"><div><span>双人小剧场</span><h3>${esc(p.name)}</h3></div>
      <button data-swap-pair type="button" aria-label="交换主角和搭档">⇄ 换她先说</button></div>
      <div class="duo-order"><b>${members[first][0]}</b> 先开口 · <b>${members[second][0]}</b> 接话</div>
      <div class="duo-acts">${Object.entries(moments).map(([key,label])=>button(key,label)).join('')}</div>
      <details class="duo-book" ${bookOpen?'open':''}><summary>翻看台词 · ${esc(p.name)}</summary>${script}</details>
    </section>`;
  }
  function settings(){
    const s=config;
    if(!s)return '<p class="loading">读取工位设置中…</p>';
    const select=(key,label,values)=>`<label>${label}<select data-pref="${key}">${options(values,String(s[key]))}</select></label>`;
    const range=(key,label,min,max,step)=>`<label>${label}<input type="range" data-pref="${key}" min="${min}" max="${max}" step="${step}" value="${s[key]}"><output>${s[key]}%</output></label>`;
    if(route()==='office'){
      lastStage=previewStage();
      return `<div class="workgrid"><section class="panel lab"><div id="stage">${lastStage}</div>
        <div class="row"><select id="first" aria-label="主角">${memberOptions(first)}</select>
        ${state?.demo?'<button data-demo="reset">结束预演</button>':`<button class="primary" data-perform>${icon('magic')}随机互动</button>`}</div>
        </section>${switches()}</div>
        <section class="panel scenario"><div class="sim-title"><h2>桌面场景预演</h2><button data-demo="reset">恢复实时</button></div>
        <div class="duet-picks">${Object.entries(cast).map(([kind,[a,b]])=>`<button data-duet="${kind}"><strong>${actions[kind]}</strong><span>${members[a][0]} × ${members[b][0]}</span></button>`).join('')}</div>
        <div class="pair">搭档<select id="second" aria-label="搭档">${memberOptions(second)}</select></div>
        ${partnerScene()}
        <div class="scenes">${Object.entries(actions).filter(([k])=>!Object.hasOwn(moments,k)).map(([key,text])=>`<button data-demo="${key}">${text}</button>`).join('')}</div>
        <p>每次预演 9 秒，不影响统计。拖动伙伴可单独调整工位，固定位置或空间不足时会原地互动。</p></section>`;
    }
    const toggle=(key,label,help='')=>`<label class="switchline"><span>${label}${help?`<small>${help}</small>`:''}</span>
      <input type="checkbox" data-pref="${key}" ${s[key]?'checked':''}></label>`;
    return `<div id="office-form" class="pref-grid">
      <div class="pref-stack">
        <section class="panel pref-preview">
          <div class="pref-sky">
            <span>${icon('sunshine')}休息时的模样</span><div class="pref-cast"></div>
          </div>
          <div class="pref-body">
            <div class="line"><h2>${icon('paw')}桌面伙伴</h2><small role="status" data-save-note>${saveNote}</small></div>
            ${toggle('enabled','显示桌宠')}
            ${toggle('showNames','显示桌宠名称','关闭后隐藏脚下的名称，保留多任务和等待提示')}
            ${range('size','角色大小',50,150,5)}${range('opacity','不透明度',40,100,5)}
            ${select('area','活动范围',{taskbar:'沿任务栏走动',fixed:'固定位置',free:'自由走动'})}
            ${select('maxVisiblePets','最多同时显示',{2:'2 位',3:'3 位',4:'4 位',5:'5 位',6:'6 位'})}
            <p data-desk-state></p>
          </div>
        </section>
        <section class="panel pref-body">
          <h2>${icon('team')}空闲时谁陪我</h2>
          ${select('idlePetCount','出场人数',{1:'1 位',2:'2 位'})}
          ${chooseIdle('idleFirst','第一位伙伴')}${chooseIdle('idleSecond','第二位伙伴')}
          <p>有任务时，正在工作的伙伴会自动上桌。</p>
        </section>
      </div>
      <div class="pref-stack">
        <section class="panel pref-body">
          <div class="line"><h2>${icon('heart')}伙伴互动</h2>${more('office','去小剧场试试')}</div>
          ${select('mode','性格表现',{normal:'标准',playful:'活泼',quiet:'安静'})}
          ${select('visits','自动串门',{playful:'活泼 · 1～3 分钟',normal:'自然 · 5～10 分钟',quiet:'原地 · 15～30 分钟',off:'关闭自动互动'})}
          <p data-visit-note></p>
          ${toggle('facilities','互动时摆出公共设施','茶桌、打印机等只在互动时出现')}
          ${toggle('dialogue','台词气泡')}
          ${toggle('crowns','给今日第一名戴上皇冠')}
          ${toggle('recordBonds','记录伙伴关系','关闭后暂停累计好感和互动，保留已解锁的故事与纪念章')}
        </section>
        <section class="panel pref-body">
          <h2>${icon('monitor')}工作时少打扰</h2>
          ${toggle('fullScreen','全屏时隐藏')}
          ${toggle('pass','鼠标穿透','点击直接落在下方窗口，桌宠无法点击或拖动')}
          ${toggle('paused','暂停动画','伙伴留在原地，工作记录照常更新')}
          ${toggle('powerSave','省电模式','减少画面刷新次数，不改变动作时长和串门频率')}
        </section>
      </div>
    </div>
    <details class="panel pref-timing">
      <summary>${icon('clock')}等待与交接时间 ${icon('chevron')}</summary>
      <div>${[['idleToWaitSec','停下多久开始等待',5,120],['waitToIdleSec','等待多久开始休息',5,300],['handoffWindowSec','多久内算交接',0,60],['minStaySec','出场至少停留',0,60],['doneToLeaveSec','收工后停留',0,120]].map(([key,label,min,max])=>`<label>${label}<input required type="number" min="${min}" max="${max}" data-pref="${key}" value="${s[key]}">秒</label>`).join('')}
      <button type="button" data-reset-time>${icon('refresh')}恢复默认时间</button></div>
    </details>${packPanel(false)}`;
  }
  function refreshPreferences(){
    const s=preferencesView();
    const notice=$('[data-bond-notice]');
    if(notice)notice.hidden=s.recordBonds;
    for(const el of document.querySelectorAll('[data-pref]')){
      const key=el.dataset.pref;
      if(el===document.activeElement&&el.dataset.editing)continue;
      if(el.type==='checkbox')el.checked=s[key];
      else if(String(s[key])!==el.value)el.value=s[key];
      if(el.type==='range')el.nextElementSibling.textContent=s[key]+'%';
      if(key==='idleFirst'||key==='idleSecond'){
        const other=s[key==='idleFirst'?'idleSecond':'idleFirst'];
        for(const o of el.options)o.disabled=s.idlePetCount===2&&!!other&&other===o.value;
      }
    }
    for(const row of document.querySelectorAll('[data-second]'))row.hidden=s.idlePetCount<2;
    const scene=$('.pref-cast');
    if(!scene)return;
    const fixed=[s.idleFirst,s.idleSecond].slice(0,s.idlePetCount);
    const pool=[...new Set([...(state?.pets||[]).filter(p=>!p.count).map(p=>p.id),...order])].filter(id=>!fixed.includes(id));
    const cast=fixed.map(id=>id||pool.shift());
    const key=cast.join('/')+':'+packsVersion;
    if(scene.dataset.cast!==key){
      scene.innerHTML=cast.map(id=>`<figure>${art(id,true)}<figcaption>${members[id][0]}</figcaption></figure>`).join('');
      scene.dataset.cast=key;
    }
    for(const label of scene.querySelectorAll('figcaption'))label.hidden=!s.showNames;
    scene.style.setProperty('--pet-size',s.size/100);
    scene.style.opacity=s.opacity/100;
    $('[data-desk-state]').textContent=!desktop?'网页仅预览，桌宠在 Windows 桌面版显示。':
      petStatus()+' · '+(s.enabled?'按 Ctrl + Alt + H 临时隐藏或显示':'打开「显示桌宠」让伙伴回到桌面');
    const quiet=s.mode==='quiet',fixedSeats=s.area==='fixed'||s.visits==='quiet';
    const note=$('[data-visit-note]');
    note.textContent=quiet?'安静模式会暂停自动互动和台词，切回标准或活泼即可恢复。':
      s.visits==='off'?'自动互动已关闭，仍可在小剧场预演。':
      fixedSeats?'伙伴会留在原位互动，不摆出公共设施。':'串门时会自动靠拢，空间不足时留在原位。';
    for(const key of ['visits','facilities','dialogue']){
      const el=$('#office-form [data-pref="'+key+'"]');
      el.disabled=quiet||key==='facilities'&&(s.visits==='off'||fixedSeats);
    }
  }
  function update(){
    shell();
    if($('#working'))$('#working').outerHTML=working();
    if($('#stage')){
      const next=previewStage();
      if(next!==lastStage){
        stagePlayer.stop();
        if(!!state?.demo===!!$('#stage .preview-pet'))render();
        else {$('#stage').innerHTML=next;lastStage=next;playSignal();}
      }
    }
    if(!config)return;
    refreshPreferences();
    for(const el of document.querySelectorAll('[data-demo]'))el.setAttribute('aria-pressed',String(el.dataset.demo===state?.demo));
    for(const el of document.querySelectorAll('.duo-acts [data-demo]'))el.setAttribute('aria-pressed',String(state?.demo===el.dataset.demo&&state?.meeting?.from===first&&state?.meeting?.to===second));
    for(const el of document.querySelectorAll('[data-duet]'))el.setAttribute('aria-pressed',String(!!state?.meeting?.duet&&el.dataset.duet===state.demo));
  }
  async function sync(){
    const read=++settingsRead,version=settingsVersion;
    try{
      const res=await fetch('/api/pet/settings');
      if(!res.ok)throw Error();
      const data=await res.json();
      if(read!==settingsRead)return;
      // Preserve newer tray and editor changes when a slower metadata read finishes.
      if(config&&version!==settingsVersion)data.settings={...data.settings,...config};
      ({settings:config,timingDefaults,stats,insights={},desktop,installed}=data);
      if(data.packsVersion)packsVersion=data.packsVersion;
      if('packJob' in data)packJob=data.packJob;
      render();
    }catch{$('#status').textContent='读取桌宠设置失败，请刷新重试。';}
  }
  const stream=new EventSource('/api/live');
  stream.onmessage=e=>{
    const data=JSON.parse(e.data);
    const changed=JSON.stringify(state?.today)!==JSON.stringify(data.today);
    const journalChanged=state&&data.journalRevision!==state.journalRevision;
    const packChanged=data.packsVersion&&data.packsVersion!==packsVersion;
    const prevJob=packJob;
    if('packJob' in data)packJob=data.packJob;
    const jobKey=JSON.stringify(packJob);
    state=data;online=true;desktop=data.desktop;
    if(config){
      if(Object.keys(data.settings).some(k=>config[k]!==data.settings[k]))settingsVersion++;
      Object.assign(config,data.settings);
    }
    if(packChanged){packsVersion=data.packsVersion;lastDecor='';lastHome='';lastStage='';sync();}
    if(jobKey!==lastJobKey){
      lastJobKey=jobKey;
      if(prevJob?.active&&packJob&&!packJob.active){
        if(packJob.stage==='done')toast(`角色包安装完成，立绘和桌宠已自动更新！`);
        else if(packJob.stage==='error')toast(packJob.message||'角色包下载失败');
      }
      refreshPackPanel();
    }
    update();
    if(changed&&route()==='ranking'&&!document.hidden)reload();
    if(journalChanged&&!document.hidden&&(route()==='overview'||route()==='ranking'&&['thinking','errors'].includes(metric)))sync();
  };
  stream.onerror=()=>{online=false;update();};
  document.addEventListener('input',e=>{
    const el=e.target;
    if(el.matches('[data-pref]:is([type=number],[type=range])'))el.dataset.editing='1';
    if(!el.matches('[data-pref][type=range]'))return;
    el.nextElementSibling.textContent=el.value+'%';
    const scene=$('.pref-cast');
    if(scene)scene.style.setProperty(el.dataset.pref==='size'?'--pet-size':'opacity',el.value/100);
  });
  document.addEventListener('change',async e=>{
    const el=e.target;
    if(el.matches('[data-pack-input]')){
      const files=el.files;
      el.value='';
      importPackFiles(files);
      return;
    }
    if(el.dataset.pref){
      delete el.dataset.editing;
      const key=el.dataset.pref;
      if(el.type==='number'&&!el.validity.valid){
        reportSave(`请输入 ${el.min}～${el.max} 之间的整数秒`,true);
        el.value=preferencesView()[key];
        return;
      }
      const value=el.type==='checkbox'?el.checked:typeof config[key]==='number'?Number(el.value):el.value;
      const patch={[key]:value};
      if(key==='idlePetCount'&&value===1)patch.idleSecond='';
      await savePreferences(patch);
      return;
    }
    if(el.id==='sc-role-select'){
      showcaseId=el.value;
      showcaseMode='work';showcaseItem=0;showcaseLine='';
      render();
      return;
    }
    if(el.id==='first')first=el.value;
    else if(el.id==='second')second=el.value;
    else if(el.id==='rank-metric')metric=el.value;
    else if(el.id==='rank-period')period=el.value;
    else if(el.id==='rank-from'&&el.value)start=el.value;
    else if(el.id==='rank-until'&&el.value)end=el.value;
    else return;
    if(first===second){
      const other=ids.find(k=>k!==first);
      if(el.id==='first')second=other;else first=other;
    }
    render();
  });
  document.addEventListener('dragover',e=>{
    const zone=e.target.closest?.('[data-pack-drop]');
    if(!zone)return;
    e.preventDefault();
    zone.classList.add('dragover');
  });
  document.addEventListener('dragleave',e=>{
    const zone=e.target.closest?.('[data-pack-drop]');
    if(zone&&!zone.contains(e.relatedTarget))zone.classList.remove('dragover');
  });
  document.addEventListener('drop',e=>{
    const zone=e.target.closest?.('[data-pack-drop]');
    if(!zone)return;
    e.preventDefault();
    zone.classList.remove('dragover');
    importPackFiles(e.dataTransfer?.files);
  });
  document.addEventListener('keydown',e=>{
    if((e.key==='Enter'||e.key===' ')&&e.target.matches?.('.pack-dropzone')){
      e.preventDefault();
      e.target.closest('[data-pack-drop]')?.querySelector('[data-pack-input]')?.click();
    }
  });
  document.addEventListener('click',async e=>{
    const installBtn=e.target.closest('[data-pack-install]');
    if(installBtn){startPackInstall(installBtn.dataset.packInstall);return;}
    if(e.target.closest('[data-pack-cancel]')){cancelPackInstall();return;}
    const pick=e.target.closest('[data-pack-pick]');
    if(pick&&!packBusy&&!packJob?.active){
      pick.closest('[data-pack-drop]')?.querySelector('[data-pack-input]')?.click();
      return;
    }
    if(e.target.closest('[data-board]')){
      period=e.target.closest('[data-board]').dataset.board==='7'?'recent':'today';
      metric=e.target.closest('[data-board]').dataset.metric||'tokens';
    }
    const btn=e.target.closest('button');
    if(!btn)return;
    if(btn.hasAttribute('data-reset-time')&&timingDefaults)return savePreferences(timingDefaults);
    if(btn.hasAttribute('data-editor'))return openEditor();
    if(btn.hasAttribute('data-hello'))return homePlayer.play(lead(),config?.dialogue!==false,!config?.paused);
    if(btn.hasAttribute('data-perform'))return stagePlayer.play(first,config?.dialogue!==false,!config?.paused);
    if(btn.hasAttribute('data-swap')){
      featured=order[(order.indexOf(lead())+1)%order.length];shell();return;
    }
    if(btn.dataset.openShowcase){
      showcaseId=btn.dataset.openShowcase;
      showcaseLevel=4;showcaseMode='work';showcaseLine='';
      dialog.close();
      location.hash='showcase';
      render();
      return;
    }
    if(btn.dataset.scStep){
      const idx=order.indexOf(showcaseId);
      showcaseId=order[(idx+Number(btn.dataset.scStep)+order.length)%order.length];
      showcaseMode='work';showcaseItem=0;showcaseLine='';
      render();
      return;
    }
    if(btn.dataset.scRole){
      showcaseId=btn.dataset.scRole;
      showcaseMode='work';showcaseItem=0;showcaseLine='';
      render();
      return;
    }
    if(btn.dataset.scLevel){
      showcaseLevel=Number(btn.dataset.scLevel);
      showcaseMode='work';
      showcaseLine=showcaseData[showcaseId].tiers[showcaseLevel-1].line;
      render();
      return;
    }
    if(btn.dataset.scItem!==undefined){
      showcaseItem=Number(btn.dataset.scItem);
      showcaseLine=`摆上了「${showcaseData[showcaseId].items[showcaseItem]}」`;
      render();
      return;
    }
    if(btn.dataset.scEmote){
      showcaseLevel=Number(btn.dataset.scEmote);
      showcaseMode='work';
      const info=workClipInfo(showcaseId,showcaseLevel);
      showcaseLine=info.line;
      render();
      return;
    }
    if(btn.hasAttribute('data-sc-finish')){
      if(showcaseMode==='finish'&&btn.classList.contains('sc-finish-btn')){
        showcaseMode='work';
        showcaseLine=showcaseData[showcaseId].tiers[showcaseLevel-1].line;
      }else{
        showcaseMode='finish';
        showcaseLine=showcaseData[showcaseId].finish.line;
      }
      render();
      return;
    }
    if(btn.dataset.member){opener=btn;showProfile(btn.dataset.member);}
    if(btn.dataset.art){
      small=btn.dataset.art==='chibi';
      localStorage.setItem('starmates.art',btn.dataset.art);
      if(dialog.open){
        player.stop();
        dialog.querySelector('.portrait .mate').outerHTML=art(selected);
        dialog.querySelector('.art-switch').outerHTML=toggle();
        dialog.querySelector('[data-art="'+btn.dataset.art+'"]').focus({preventScroll:true});
      }else render();
    }
    if(btn.dataset.invite){
      const id=btn.dataset.invite;
      const patch={enabled:true,idleFirst:id};
      if(config?.idleSecond===id)patch.idleSecond='';
      try{
        config=await post('settings',patch);
        update();
        toast(`已请 ${members[id][0]} 上桌陪伴！`);
      }catch{toast('设置没能保存，请重试');}
      return;
    }
    let scene=btn.dataset.duet||btn.dataset.demo;
    if(btn.hasAttribute('data-swap-pair')){
      if(state?.meeting?.from===first&&state.meeting.to===second&&Object.hasOwn(moments,state.demo))scene=state.demo;
      [first,second]=[second,first];render();
    }
    if(scene)try{
      if(btn.dataset.duet){
        [first,second]=cast[scene];
        $('#first').value=first;
        $('#second').value=second;
      }
      await post('preview',{scene,id:first,peer:second});
      clearInterval(previewTimer);
      if(scene==='reset'){
        previewEnd=0;
        toast('已恢复实时伴工状态');
      }else{
        previewEnd=Date.now()+9000;
        toast(`正在预演：${moments[scene]||actions[scene]||scene}（9 秒后自动恢复）`);
        previewTimer=setInterval(()=>{
          if(!state?.demo||Date.now()>=previewEnd){clearInterval(previewTimer);return;}
          const note=$('#stage .stage-note span:first-child');
          if(note)note.textContent=live();
        },1000);
      }
    }catch{$('#status').textContent='预演失败，请刷新后重试。';}
  });
  document.addEventListener('submit',async e=>{
    if(e.target.id!=='mapping')return;
    e.preventDefault();
    const form=new FormData(e.target),map={...config.mapping},model=form.get('model'),key=model.toLowerCase(),role=form.get('role');
    if(role)map[key]=role;else delete map[key];
    try{
      config=await post('settings',{mapping:map});
      render();
      toast(role?`已将 ${model} 归属给 ${members[role][0]}`:`已恢复 ${model} 自动识别`);
    }
    catch{$('#status').textContent='归属没有保存，请重试。';}
  });
  window.addEventListener('hashchange',()=>{stagePlayer.stop();dialog.close();editor.close();if(['overview','crew','ranking','office','settings'].includes(route()))sync();});
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&['overview','ranking'].includes(route()))sync();
  });
  setInterval(()=>{if(!document.hidden&&route()==='ranking'&&metric==='duration')sync();},15000);
  sync();
  return {
    sync,modelButton,
    shell,working,highlights,diary,afterRender,
    page:name=>['office','settings'].includes(name)?settings():name==='crew'?crew():name==='showcase'?showcase():ranking()
  };
}
export {mountOffice};
