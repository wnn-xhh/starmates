import fs from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import {Office,preview,preferences} from './state-engine.mjs';
import {dayKey,leaderboard,members,workstations} from './public/members.js';
import {reactions} from './public/reactions.js';
import {watchActivity,watchAntigravity} from './watcher.mjs';
import {importCharacterPackZip,inspectInstalledPacks,PackImportError} from './character-packs.mjs';

async function load(file,fallback){
  try{return JSON.parse(await fs.readFile(file,'utf8'));}catch{return fallback;}
}
async function save(file,data){
  await fs.mkdir(path.dirname(file),{recursive:true});
  const tmp=file+'.'+process.pid+'.tmp';
  await fs.writeFile(tmp,JSON.stringify(data));
  await fs.rename(tmp,file);
}
// Only publish the five numbered frames and their timing, never paths from a pack.
export async function motionAsset(packs,params){
  const id=params.get('id'),clip=params.get('clip'),frame=params.get('frame');
  if(!Object.hasOwn(members,id)||!/^0[1-9]$/.test(clip))return;
  if(frame!==null&&!/^[1-5]$/.test(frame))return;
  const dir=path.join(packs,id);
  const file=frame?path.join(dir,'motion',clip,frame+'.png'):path.join(dir,'manifest.json');
  try{
    const root=await fs.realpath(dir);
    if(path.dirname(root)!==await fs.realpath(packs))return;
    const target=await fs.realpath(file);
    if(!target.startsWith(root+path.sep))return;
    const info=await fs.stat(target);
    if(!info.isFile()||info.size>1048576)return;
    if(frame)return await fs.readFile(target);
    const manifest=await load(target,null);
    const data=manifest?.clips?.['emote'+clip];
    if(manifest?.id!==id||!Array.isArray(data?.frames)||!Array.isArray(data.ms))return;
    const {frames,ms}=data;
    if(!frames.length||frames.length>32||frames.length!==ms.length)return;
    if(ms.some(t=>!Number.isInteger(t)||t<30||t>1500)||ms.reduce((s,t)=>s+t,0)>8000)return;
    const numbers=frames.map(name=>/^motion\/0[1-9]\/([1-5])\.png$/.exec(name)?.[1]);
    if(numbers.some((n,i)=>!n||frames[i]!=='motion/'+clip+'/'+n+'.png'))return;
    return {frames:numbers,ms};
  }catch{return;}
}
export async function officeService(dir,rescan,desktop){
  const configFile=path.join(dir,'starmates.json'), statsFile=path.join(dir,'activity-stats.json');
  const packs=(desktop&&process.env.STARMATES_PREVIEW_PACKS)||path.join(desktop?path.dirname(dir):dir,'characters');
  if(!desktop){
    try{await fs.copyFile(path.join(dir,'deskmates.json'),configFile,fs.constants.COPYFILE_EXCL);}
    catch(e){if(!['EEXIST','ENOENT'].includes(e.code))throw e;}
  }
  let config={};
  try{config=preferences(await load(configFile,{}));}catch{}
  const office=new Office(config,await load(statsFile,{}));
  const streams=new Set();
  let desktopVisible=true;
  let packsVersion=1;
  // Keep the native player's emote01…09 lines in the same order as the gallery.
  const tapLines=Object.fromEntries(Object.entries(reactions).map(([id,items])=>[id,items.map(([,line])=>line)]));
  let board={list:[],crown:''},day='',last='',demo,records=[],lastCrown=0,activeSince=0,lastScan=0;
  let configQueue=Promise.resolve(),statsQueue=Promise.resolve(),packQueue=Promise.resolve(),timer;
  function rank(now,live=false){
    const start=new Date(now);start.setHours(0,0,0,0);
    const today=dayKey(now),previous=day===today?board.crown:'';
    day=today;
    board=leaderboard(records,office.settings.mapping,+start,now+1,previous);
    if(live&&previous&&board.crown&&previous!==board.crown&&now-lastCrown>30000){
      lastCrown=now;
      office.effect(board.crown,'crown',now);
    }
  }
  function publish(force=false){
    const now=Date.now();
    if(dayKey(now)!==day)rank(now);
    if(demo?.expires<=now)demo=null;
    const current=office.snapshot(now);
    if(!streams.size)return;
    const {mapping,...settings}=office.settings;
    const view=demo||current;
    const json=JSON.stringify({...view,desktop,desktopVisible,packsVersion,settings,scanned:lastScan,
      crown:settings.crowns?(demo?demo.crown:board.crown):'',
      pets:view.pets.map(p=>({...p,line:settings.dialogue&&settings.mode!=='quiet'?p.line:'',name:members[p.id][0],color:members[p.id][1],
        tapLines:desktop?tapLines[p.id]:undefined,
        desk:desktop?workstations[p.id].tile:undefined,
        tokens:board.list.find(r=>r.id===p.id)?.tokens||0,
        minutes:Math.floor((office.stats[day]?.[p.id]||0)/60000)})),
      today:board.list.map(({id,tokens,requests})=>({id,tokens,requests}))});
    if(force||json!==last){
      last=json;
      for(const client of streams)client.write('data: '+json+'\n\n');
    }
  }
  function schedule(){
    timer??=setTimeout(()=>{timer=null;rescan();},Math.max(1500,lastScan+10000-Date.now()));
  }
  function onActivity(event){
    office.event(event);
    activeSince=Date.now();
    publish();
    if(event.kind!=='start')schedule();
  }
  const stop=watchActivity(onActivity);
  const stopAntigravity=watchAntigravity(onActivity);
  function persist(){
    if(office.dirty){
      office.dirty=false;
      statsQueue=statsQueue.then(()=>save(statsFile,office.stats)).catch(()=>{office.dirty=true;});
    }
    return statsQueue;
  }
  const tick=setInterval(publish,500);
  const heartbeat=setInterval(()=>{
    for(const s of streams)s.write(': alive\n\n');
    persist();
  },15000);
  const periodic=setInterval(()=>{if(Date.now()-lastScan>=55000)rescan();},60000);
  return {
    update(snapshot,recent){
      const now=Date.now();
      for(const event of recent)office.event(event,now);
      records=snapshot.records;
      lastScan=snapshot.updated;
      rank(now,now-activeSince<30000||recent.length>0);
      publish();
    },
    async close(){
      stop();stopAntigravity();
      clearInterval(tick);clearInterval(periodic);clearInterval(heartbeat);clearTimeout(timer);
      for(const client of streams)client.end();
      office.tick(Date.now());await Promise.all([configQueue,packQueue,persist()]);
    },
    async route(req,res,url,send){
      const json=obj=>send(200,'application/json',JSON.stringify(obj));
      if(url.pathname==='/api/live'&&req.method==='GET'){
        res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
        streams.add(res);res.on('close',()=>streams.delete(res));publish(true);return;
      }
      if(req.method==='GET'&&url.pathname==='/api/pet/settings'){
        const installed=await inspectInstalledPacks(packs);
        return json({settings:office.settings,stats:office.stats,desktop,installed,packsVersion});
      }
      if(req.method==='POST'&&url.pathname==='/api/pet/packs/import'){
        const ct=(req.headers['content-type']||'').split(';')[0].trim().toLowerCase();
        if(req.headers.origin!==url.origin||!['application/zip','application/x-zip-compressed','application/octet-stream'].includes(ct))
          return send(403,'text/plain','仅支持本机页面上传 ZIP 角色包');
        const maxUpload=300*1024*1024;
        await fs.mkdir(path.dirname(packs),{recursive:true});
        const tmpZip=path.join(path.dirname(packs),`.pack-upload-${process.pid}-${crypto.randomBytes(4).toString('hex')}.zip`);
        try{
          await new Promise((resolve,reject)=>{
            let received=0,tooBig=false;
            const out=createWriteStream(tmpZip);
            out.on('error',reject);
            out.on('finish',()=>tooBig?reject(new PackImportError('压缩包体积超过 300 MB 上限。',413)):resolve());
            req.on('data',chunk=>{
              received+=chunk.length;
              if(received>maxUpload){tooBig=true;req.destroy();out.end();return;}
              if(!out.write(chunk)){req.pause();out.once('drain',()=>req.resume());}
            });
            req.on('end',()=>out.end());
            req.on('error',err=>{out.destroy();reject(err);});
          });
          const task=packQueue.then(()=>importCharacterPackZip(tmpZip,packs));
          packQueue=task.catch(()=>{});
          const result=await task;
          packsVersion++;
          publish(true);
          return json({ok:true,...result,packsVersion});
        }catch(e){
          if(e instanceof PackImportError)return send(e.status,'application/json',JSON.stringify({error:e.message}));
          return send(500,'application/json',JSON.stringify({error:'导入失败，请检查压缩包是否完整或磁盘空间是否充足。'}));
        }finally{
          await fs.rm(tmpZip,{force:true}).catch(()=>{});
        }
      }
      if(req.method==='GET'&&url.pathname==='/api/pet/motion'){
        const asset=await motionAsset(packs,url.searchParams);
        if(!asset)return send(404,'text/plain','未找到此动作');
        return Buffer.isBuffer(asset)?send(200,'image/png',asset):json(asset);
      }
      if(req.method==='GET'&&url.pathname==='/api/pet/portrait'){
        const id=url.searchParams.get('id');
        if(Object.hasOwn(members,id)){
          const pose=url.searchParams.get('pose');
          if(pose!==null && !/^(?:0[1-4]|1[56])$/.test(pose))return send(404,'text/plain','没有这个姿势');
          const file=pose?path.join(packs,id,'chibi',pose+'.png'):
            path.join(packs,id,url.searchParams.has('small')?'avatar.png':'portrait.png');
          try{
            if((await fs.stat(file)).size<=8388608 && (await fs.realpath(file)).startsWith(await fs.realpath(packs)+path.sep))
              return send(200,'image/png',await fs.readFile(file));
          }catch{}
        }
        return send(404,'text/plain','没有本地立绘');
      }
      if(req.method!=='POST'||req.headers.origin!==url.origin||req.headers['content-type']!=='application/json')
        return send(403,'text/plain','仅支持本机页面操作');
      let raw='';
      req.setEncoding('utf8');
      for await(const chunk of req){raw+=chunk;if(raw.length>32768)return send(413,'text/plain','数据过大');}
      try{
        const value=JSON.parse(raw);
        if(desktop&&url.pathname==='/api/pet/visibility'&&typeof value.visible==='boolean'){
          if(desktopVisible!==value.visible){desktopVisible=value.visible;publish();}
          return json({ok:true});
        }
        if(url.pathname==='/api/pet/preview'){
          demo=value.scene==='reset'?null:preview(value.id,value.peer,value.scene,Date.now(),office.settings);
          publish();return json({ok:true});
        }
        if(url.pathname==='/api/pet/settings'){
          const edit=preferences(value);
          const change=configQueue.then(async()=>{
            const next={...office.settings,...edit};
            if(next.idleFirst&&next.idleFirst===next.idleSecond)throw Error('duplicate');
            await save(configFile,next);
            office.settings=next;
            // A deliberate change of idle companions takes effect without waiting
            // for the post-task stay, but never displaces ongoing work.
            if(!office.tasks.size&&['idleFirst','idleSecond','idlePetCount'].some(k=>k in edit)){
              office.residents.clear();
              office.desks.clear();
              office.effects.clear();
              office.finish=null;
              office.nextBreak=Date.now()+12000;
            }
            if(edit.mapping){
              office.remap();
              rank(Date.now());
            }
            publish();
          });
          configQueue=change.catch(()=>{});
          await change;return json(office.settings);
        }
      }catch{return send(400,'text/plain','设置无效或无法保存');}
      send(404,'text/plain','没有此操作');
    }
  };
}
