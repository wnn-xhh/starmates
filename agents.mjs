import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import {DatabaseSync} from 'node:sqlite';
import {zstdDecompressSync} from 'node:zlib';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {antigravity} from './antigravity.mjs';

const run=promisify(execFile);
const n=v=>Number.isFinite(v)&&v>=0?v:0;
const timestamp=v=>typeof v==='number'?(v<1e11?v*1000:v):Date.parse(v);
const memo=new Map();
let registry=[], registryAt=0;
async function windowsApps(){
  if(process.platform!=='win32')return [];
  if(Date.now()-registryAt<300000)return registry;
  const script="$ErrorActionPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' | Where-Object DisplayName | Select-Object DisplayName,InstallLocation,DisplayIcon | ConvertTo-Json -Compress";
  try{const {stdout}=await run('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:10000,maxBuffer:2e6});registry=JSON.parse(stdout.replace(/^\uFEFF/,''));}catch{registry=[];}
  registryAt=Date.now();return registry;
}
function record(id,at,model,input,read,write,output,requests=1,charges={}){
  return {id,at:timestamp(at),model:model||'未知模型',input:n(input),read:n(read),write:n(write),output:n(output),requests:n(requests),charges};
}
function inclusive(id,at,model,input,read,write,output,requests,charges){
  read=Math.min(n(input),n(read));write=Math.min(n(input)-read,n(write));
  return record(id,at,model,n(input)-read-write,read,write,output,requests,charges);
}
const amount=(currency,value)=>typeof value==='number'&&Number.isFinite(value)&&value>=0?{[currency]:value}:{};
function workbuddy(e){
  const p=e.providerData, u=p?.rawUsage, fallback=p?.usage;
  if(!u&&!fallback)return [];
  const id=p.messageId||e.id,model=p.model||p.requestModelId;
  if(!id)return [];
  if(u?.prompt_tokens!=null||fallback?.inputTokens!=null){
    return [inclusive(id,e.timestamp,model,u?.prompt_tokens??fallback.inputTokens,
      u?.prompt_tokens_details?.cached_tokens??u?.prompt_cache_hit_tokens??fallback?.inputTokensDetails?.[0]?.cached_tokens,
      u?.prompt_cache_write_tokens??u?.cache_creation_input_tokens,u?.completion_tokens??fallback?.outputTokens,1,amount('积分',u?.credit))];
  }
  return [record(id,e.timestamp,model,u?.input_tokens,u?.cache_read_input_tokens,u?.cache_creation_input_tokens,u?.output_tokens,1,amount('积分',u?.credit))];
}
function grok(e){
  const v=e.params?.update;if(v?.sessionUpdate!=='turn_completed')return [];
  return Object.entries(v.usage?.modelUsage||{}).map(([model,u])=>inclusive((v.prompt_id||e.timestamp)+':'+model,e.timestamp,model,u.inputTokens,u.cachedReadTokens,0,u.outputTokens,u.modelCalls));
}
function deepseek(file){
  let buf=fs.readFileSync(file),rows=[],session=file;
  // The session is a sequence of independently compressed JSONL frames.
  while(buf.length){
    const {engine,buffer}=zstdDecompressSync(buf,{info:true,maxOutputLength:128*1024*1024});
    if(!engine.bytesWritten)throw new Error('Incomplete frame');
    buf=buf.subarray(engine.bytesWritten);
    for(const line of buffer.toString('utf8').split('\n')){
      if(!line.trim())continue;
      const e=JSON.parse(line);if(e.type==='session')session=e.id||session;
      const d=e.data,u=d?.usage;
      if(e.type!=='assistant/message'||!u)continue;
      rows.push(record(d.message?.id||session+':'+e.seq,e.time,d.message?.source?.model,u.inputTokens,u.cacheReadTokens,u.cacheWriteTokens,u.outputTokens));
    }
  }return rows;
}
function deepseekCharges(file){
  const data=JSON.parse(fs.readFileSync(file,'utf8')),book=data.accounting?.books?.[data.accounting.active];
  if(!book?.currency)return [];
  return (data.events||[]).filter(e=>e.cost!=null).map((e,i)=>record('charge:'+e.ts+':'+i,e.ts,e.model,0,0,0,0,0,amount(book.currency,e.cost)));
}
function sqlite(file,read){
  const db=new DatabaseSync(file,{readOnly:true});
  try{return read(db);}finally{db.close();}
}
function openCode(file){
  return sqlite(file,db=>db.prepare("SELECT id,time_created,json_extract(data,'$.modelID') model,json_extract(data,'$.tokens') tokens,json_extract(data,'$.cost') cost FROM message WHERE json_valid(data) AND json_extract(data,'$.role')='assistant' AND json_type(data,'$.tokens')='object'").all().map(r=>{
    const t=JSON.parse(r.tokens),out=n(t.output),reason=n(t.reasoning),base=n(t.input)+n(t.cache?.read)+n(t.cache?.write);
    return {...record(r.id,r.time_created,r.model,t.input,t.cache?.read,t.cache?.write,t.total!=null&&t.total>=base+out?t.total-base:out+reason,1,amount('USD',r.cost)),engineKey:r.id};
  }));
}
function miniMax(file){
  return sqlite(file,db=>db.prepare('SELECT id,turn_id,framework_type,ts,model,input_tokens,cache_read_tokens,cache_write_tokens,output_tokens,reasoning_tokens,cost_usd,raw FROM token_usage').all().map(r=>{
    let raw;try{raw=JSON.parse(r.raw);}catch{}
    const base=n(r.input_tokens)+n(r.cache_read_tokens)+n(r.cache_write_tokens);
    const output=raw?.total>=base+n(r.output_tokens)?raw.total-base:n(r.output_tokens)+n(r.reasoning_tokens);
    return {...record(r.id,r.ts,r.model?.replace(/^minimax\//i,''),r.input_tokens,r.cache_read_tokens,r.cache_write_tokens,output,1,amount('USD',r.cost_usd)),engineKey:r.framework_type==='opencode'?r.turn_id:null};
  }));
}
function cherry(file){
  return sqlite(file,db=>db.prepare("SELECT id,created_at,model_id,model_name,input_tokens,output_tokens,cache_read_tokens,cache_write_tokens,request_count,cost,cost_currency FROM ai_usage_record WHERE record_kind='invocation'").all().map(r=>inclusive(r.id,r.created_at,r.model_name||r.model_id,r.input_tokens,r.cache_read_tokens,r.cache_write_tokens,r.output_tokens,r.request_count??1,amount(r.cost_currency,r.cost))));
}
function zcode(file){
  return sqlite(file,db=>db.prepare('SELECT id,started_at,model_id,input_tokens,cache_read_input_tokens,cache_creation_input_tokens,output_tokens,computed_total_tokens,status FROM model_usage').all().map(r=>{
    if(!r.computed_total_tokens&&r.status==='error')return {activity:'未返回用量的失败请求',id:r.id};
    const base=n(r.cache_read_input_tokens)+n(r.cache_creation_input_tokens);
    return record(r.id,r.started_at,r.model_id,Math.max(0,n(r.computed_total_tokens)-base-n(r.output_tokens)),r.cache_read_input_tokens,r.cache_creation_input_tokens,r.output_tokens);
  }));
}
function cursor(file){
  return sqlite(file,db=>{
    if(!db.prepare("SELECT 1 FROM sqlite_master WHERE name='cursorDiskKV'").get())return [];
    const rows=db.prepare("SELECT key,json_extract(value,'$.createdAt') created,json_extract(value,'$.usage') usage,json_extract(value,'$.modelInfo.modelName') model FROM cursorDiskKV WHERE key LIKE 'bubbleId:%' AND json_valid(value) AND json_type(value,'$.usage')='object'").all().flatMap(r=>{
      const u=JSON.parse(r.usage);
      if(!r.created||u.promptTokens==null||u.completionTokens==null)return [];
      return [inclusive(r.key,r.created,r.model,u.promptTokens,u.cachedTokens,0,u.completionTokens)];
    });
    return rows.concat(db.prepare("SELECT key FROM cursorDiskKV WHERE key LIKE 'composerData:%'").all().map(r=>({activity:'本地会话',id:r.key})));
  });
}
function gemini(file){
  const s=JSON.parse(fs.readFileSync(file,'utf8'));
  return (s.messages||[]).filter(m=>m.type==='gemini'&&m.tokens).map(m=>inclusive(m.id,m.timestamp,m.model,m.tokens.input,m.tokens.cached,0,n(m.tokens.output)+n(m.tokens.thoughts)));
}
async function lines(file,parse,filter){
  const rows=[];
  for await(const line of readline.createInterface({input:fs.createReadStream(file),crlfDelay:Infinity})){
    if(!line.trim()||(filter&&!line.includes(filter)))continue;
    let item;try{item=JSON.parse(line);}catch{continue;}
    rows.push(...parse(item));
  }return rows;
}
async function list(dir,pattern){
  const found=[];
  async function walk(d){
    for(const e of await fs.promises.readdir(d,{withFileTypes:true})){
      const file=path.join(d,e.name);
      if(e.isDirectory())await walk(file);
      else if(e.isFile()&&pattern.test(e.name))found.push(file);
    }
  }
  if(fs.existsSync(dir))await walk(dir);
  return found;
}
const loose=(dir,pattern,parse)=>({dir,pattern,parse});
const exact=(file,parse)=>({file,parse});
const commands={
  WorkBuddy:['workbuddy'],OpenCode:['opencode'],'MiniMax Agent':['mavis'],'Grok Agent':['grok'],
  'DeepSeek Harness':['dsh'],ZCode:['zcode'],Cursor:['cursor','cursor-agent'],TRAE:['trae','trae-cn'],
  Qoder:['qoder','qodercli'],'Gemini CLI':['gemini'],'Qwen Agent':['qwen'],'JetBrains Junie':['junie'],
  CodeBuddy:['codebuddy'],'Kimi Work':['kimi'],Windsurf:['windsurf'],'GitHub Copilot':['copilot'],
  Cline:['cline'],'Kilo Code':['kilo','kilocode'],Continue:['cn'],Kiro:['kiro','kiro-cli'],
  Antigravity:['antigravity','agy'],OpenClaw:['openclaw'],Aider:['aider'],Goose:['goose'],
  'Factory Droid':['droid'],Amp:['amp'],'Hermes Agent':['hermes']
};
const extensionIds={'GitHub Copilot':['github.copilot','github.copilot-chat'],Cline:['saoudrizwan.claude-dev'],'Roo Code':['rooveterinaryinc.roo-cline'],'Kilo Code':['kilocode.kilo-code'],Continue:['continue.continue'],CodeBuddy:['tencent-cloud.coding-copilot']};
function installedCommands(){
  const wanted=new Set(Object.values(commands).flat());
  const found=new Set();
  for(const dir of new Set((process.env.PATH||'').split(path.delimiter).filter(Boolean))){
    try{for(const item of fs.readdirSync(dir,{withFileTypes:true})){
      if(!item.isFile()&&!item.isSymbolicLink())continue;
      const name=item.name.toLowerCase().replace(/\.(cmd|exe|ps1|bat)$/,'');
      if(wanted.has(name))found.add(name);
    }}catch{}
  }return found;
}
async function catalog(home,roaming,local,apps){
  const h=name=>path.join(home,name),a=name=>path.join(roaming,name),l=name=>path.join(local,name);
  const qoderApp=apps.find(a=>/^Qoder CN/i.test(a.DisplayName));
  const programs=qoderApp?.DisplayIcon?.replace(/^"|"$/g,'').replace(/,\d+$/,'');
  const qoderRoots=[a('com.qodercn.app.stable')];
  if(programs)qoderRoots.push(path.join(path.dirname(programs),'com.qodercn.app.stable'));
  // Probe only application-owned metadata and known accounting stores.
  const result=[
    ['WorkBuddy',[h('.workbuddy'),h('.workbuddy-ai')],['.workbuddy*/projects'],['.workbuddy','.workbuddy-ai'].map(d=>loose(h(d+'/projects'),/\.jsonl$/,f=>lines(f,workbuddy,'"providerData"')))],
    ['OpenCode',[h('.local/share/opencode'),h('.config/opencode')],['opencode.db'],[exact(path.join(process.env.XDG_DATA_HOME||h('.local/share'),'opencode/opencode.db'),openCode)]],
    ['MiniMax Agent',[h('.minimax'),h('.mavis'),a('MiniMax')],['sqlite.db · token_usage'],[exact(h('.minimax/sqlite.db'),miniMax),exact(h('.mavis/sqlite.db'),miniMax)]],
    ['Grok Agent',[h('.grok')],['.grok/sessions · updates.jsonl'],[loose(h('.grok/sessions'),/^updates\.jsonl$/,f=>lines(f,grok,'"turn_completed"'))]],
    ['DeepSeek Harness',[h('.dsh'),a('@deepseek-ai/dsh-desktop')],['.dsh/sessions · 压缩会话与用量账本'],[loose(h('.dsh/sessions'),/^session\.v4\.jsonl\.zstd$/,deepseek),exact(h('.dsh/.dshw-usage.json'),deepseekCharges)]],
    ['Cherry Studio',[a('CherryStudio'),h('.cherrystudio')],['cherrystudio.sqlite · ai_usage_record'],[exact(a('CherryStudio/Data/cherrystudio.sqlite'),cherry)]],
    ['ZCode',[h('.zcode'),a('ZCode')],['db.sqlite · model_usage'],[exact(h('.zcode/cli/db/db.sqlite'),zcode)]],
    ['Cursor',[h('.cursor'),a('Cursor')],['globalStorage · cursorDiskKV'],[exact(a('Cursor/User/globalStorage/state.vscdb'),cursor)]],
    ['TRAE',[h('.trae-cn'),h('.trae'),a('Trae CN'),a('Trae')],['memory/projects · 会话摘要'],['.trae-cn','.trae'].map(d=>loose(h(d+'/memory/projects'),/^session_memory_.*\.jsonl$/,f=>lines(f,e=>e.message_id?[{activity:'会话摘要',id:e.message_id}]:[])))],
    ['Qoder',[h('.qoder-cn'),h('.qoder'),...qoderRoots],['会话阶段日志与 chat_sessions'],[
      ...qoderRoots.map(d=>exact(path.join(d,'main.sqlite'),f=>sqlite(f,db=>db.prepare('SELECT session_id FROM chat_sessions').all().map(r=>({activity:'本地会话',id:r.session_id}))))),
      loose(h('.qoder-cn/logs/sessions'),/\.jsonl$/,async f=>[{activity:'留有启动日志的会话',id:path.dirname(path.dirname(f))}])]],
    ['Gemini CLI',[h('.gemini')],['.gemini/tmp · chats/session-*.json'],[loose(h('.gemini/tmp'),/^session-.*\.json$/,gemini)]],
    ['Gemini 桌面版',[a('gemini'),l('Google/Gemini')]],['Claude 桌面版',[a('Claude')]],
    ['Qwen Agent',[h('.qwen-agent'),h('.qwen')]],['JetBrains Junie',[h('.junie')]],
    ['CodeBuddy',[h('.codebuddy'),l('CodeBuddyExtension')]],['Kimi Work',[h('.kimi-work')]],
    ['Accio',[h('.accio'),a('Accio')]],['豆包',[h('.doubao'),a('Doubao')]],
    ['Chatbox',[a('xyz.chatboxapp.app')]],['Windsurf',[a('Windsurf'),h('.windsurf')]],
    ['GitHub Copilot',[h('.copilot'),a('Code/User/globalStorage/github.copilot-chat')]],
    ['Cline',[h('.cline'),a('Code/User/globalStorage/saoudrizwan.claude-dev')]],
    ['Roo Code',[a('Code/User/globalStorage/rooveterinaryinc.roo-cline')]],
    ['Kilo Code',[h('.kilocode'),a('Code/User/globalStorage/kilocode.kilo-code')]],
    ['Continue',[h('.continue')]],['Kiro',[h('.kiro'),a('Kiro')]],
    ['Antigravity',[a('Antigravity'),h('.gemini/antigravity'),h('.gemini/antigravity-ide')],['.gemini/antigravity*/conversations · steps'],
      ['antigravity','antigravity-ide'].map(dir=>loose(h('.gemini/'+dir+'/conversations'),/\.db$/i,
        file=>sqlite(file,db=>antigravity(db,path.basename(file),record).map(row=>({...row,session:path.basename(file)})))))],
    ['OpenClaw',[h('.openclaw')]],['Aider',[h('.aider.conf.yml'),h('.aider')]],['Goose',[h('.config/goose')]],
    ['Factory Droid',[h('.factory')]],['Amp',[h('.config/amp')]],['Hermes Agent',[h('.hermes')]],
    ['Docker Agent (cagent)',[h('.config/cagent')]]
  ];
  return result;
}
export async function scanAgents(options={}){
  const home=options.home||os.homedir(), roaming=options.roaming||process.env.APPDATA||path.join(home,'.config'),local=options.local||process.env.LOCALAPPDATA||home;
  const apps=options.apps||await windowsApps(),specs=await catalog(home,roaming,local,apps),sources=[],events=new Map(),live=new Set();
  const bins=options.commands??installedCommands(),extensions=new Set();
  for(const d of ['.vscode','.cursor','.windsurf','.trae-cn']){
    try{for(const entry of fs.readdirSync(path.join(home,d,'extensions')))extensions.add(entry.toLowerCase().replace(/-\d+\..*$/,''));}catch{}
  }
  for(const [name,probes,locations=[],readers=[]] of specs){
    const detected=probes.filter(p=>fs.existsSync(p));
    const registered=apps.some(a=>a.DisplayName?.toLowerCase().startsWith(name.toLowerCase()));
    const hasCli=commands[name]?.some(cmd=>bins.has(cmd)), hasExtension=extensionIds[name]?.some(id=>extensions.has(id));
    if(!detected.length&&!registered&&!hasCli&&!hasExtension&&!readers.some(r=>r.file&&fs.existsSync(r.file)))continue;
    const evidence=[registered?'安装登记':'',hasCli?'命令行工具':'',hasExtension?'编辑器扩展':'',detected.length?'应用数据目录':''].filter(Boolean);
    const source={name,detected:true,files:0,errors:0,last:0,location:locations.join('、')||evidence.join('、'),activities:{},shared:0};
    const seen=new Set(),activityIds=new Set();
    for(const r of readers){
      let paths;try{paths=r.file?(fs.existsSync(r.file)?[r.file]:[]):await list(r.dir,r.pattern);}catch{source.errors++;continue;}
      for(const f of paths){
        try{
          const canonical=await fs.promises.realpath(f);
          if(seen.has(canonical))continue;seen.add(canonical);source.files++;
          const stat=await fs.promises.stat(f);
          const wal=await fs.promises.stat(f+'-wal').catch(()=>null);
          const stamp=[stat.size,stat.mtimeMs,wal?.size,wal?.mtimeMs].join(':');
          const key=name+':'+canonical;live.add(key);
          let cached=memo.get(key);
          if(cached?.stamp!==stamp){cached={stamp,rows:await r.parse(f)};memo.set(key,cached);}
          for(const row of cached.rows){
            if(row.invalid){source.invalid=(source.invalid||0)+1;continue;}
            if(row.activity){
              const id=row.activity+':'+row.id;
              if(!activityIds.has(id)){activityIds.add(id);source.activities[row.activity]=(source.activities[row.activity]||0)+1;}
            }else if(Number.isFinite(row.at)&&(row.input+row.output+row.read+row.write>0||Object.values(row.charges||{}).some(v=>v>0))){
              const id=row.engineKey?'engine:opencode:'+row.engineKey:name+':'+row.id;
              const previous=events.get(id);
              const engine=previous?.source==='OpenCode'&&name==='MiniMax Agent'?'OpenCode':previous?.via;
              if(engine==='OpenCode'&&previous?.source==='OpenCode')sources.find(s=>s.name==='OpenCode').shared++;
              events.set(id,{...row,source:name,via:engine});source.last=Math.max(source.last,row.at);
            }
          }
        }catch{source.errors++;}
      }
    }
    sources.push(source);
  }
  for(const k of memo.keys())if(!live.has(k))memo.delete(k);
  if(options.onAgent)for(const [id,event] of events)options.onAgent(id,event);
  return {sources,events};
}
