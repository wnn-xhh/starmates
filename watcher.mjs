import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {antigravityActivity} from './antigravity.mjs';
import {LIVE_SILENCE_MS} from './state-engine.mjs';

// Trust protocol metadata only. A slow response, a tool failure, or words
// inside a user's prompt are not evidence of a dropped connection.
function connectionEvent(e,data){
  const type=e.type==='event_msg'?data.type:e.type;
  if(['reconnecting','connection_lost','network_retry','stream_error'].includes(type)&&data.willRetry!==false&&e.willRetry!==false)return 'reconnect';
  if(['reconnected','connection_restored'].includes(type))return 'work';
  if(!['error','retry','api_retry','api_error','warning','system'].includes(type))return;
  const reason=data.error?.message||data.message||e.error?.message||e.message;
  if(typeof reason==='string'&&/^(?:reconnecting\b|stream disconnected before completion.*retrying|正在重新连接)/i.test(reason.trim()))return 'reconnect';
  const code=data.error?.code||data.code||e.error?.code||e.code;
  if(!/^(ECONNRESET|ECONNREFUSED|ENETUNREACH|ENETDOWN|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|network_error|connection_error)$/i.test(code))return;
  if(type==='retry'||type==='api_retry'||e.retryInMs!=null||data.willRetry||e.willRetry)return 'reconnect';
}

function workBuddyEvent(e,state){
  const data=e.providerData||{};
  const request=data.conversationRequestId;
  const terminal=e.type==='acp-terminal-state';
  const start=e.type==='message'&&e.role==='user';
  const activity=['reasoning','thinking','function_call','function_call_result'].includes(e.type)||
    (e.type==='message'&&e.role==='assistant');
  if(!terminal&&!start&&!activity&&e.type!=='error')return;
  if(e.sessionId)state.session=e.sessionId;
  if(terminal||e.type==='error'){
    const turn=e.rootRequestId||e.requestId;
    if(state.turn&&turn&&state.turn!==turn&&state.turn!==e.requestId)return;
    state.closed=true;
    const reason=e.stopReason||data.finishReason||'';
    const kind=e.type==='error'||/error|fail/i.test(reason)?'error':/cancel|abort|interrupt|stop_turn/i.test(reason)?'stop':'done';
    return {kind,model:state.model,turn:state.turn,source:'WorkBuddy'};
  }
  if(!start&&state.closed&&(!request||request===state.turn))return;
  if(start||!state.turn||state.closed)state.turn=request;
  state.closed=false;
  // Auto / balanced are routing policies. Prefer the underlying provider model.
  const requested=data.requestModelId;
  const model=data.model||e.model||(!/^(auto|balanced|fast|smart)(-model)?$/i.test(requested)?requested:undefined);
  if(typeof model==='string'&&model.trim())state.model=model.trim();
  return {kind:start?'start':'activity',turn:state.turn,model:state.model,source:'WorkBuddy',
    running:start||e.type!=='message'||e.status==='incomplete'};
}

// Decode only activity metadata. File paths and session keys stay inside this module.
function parseEvent(e,source,state){
  if(source==='WorkBuddy')return workBuddyEvent(e,state);
  const p=e.payload||{}, msg=e.message||{};
  let kind,turn,running=false;
  if(source==='Codex'){
    if(e.type==='session_meta')state.session=p.id||p.session_id;
    if(e.type==='turn_context'||e.type==='token_usage_record')state.model=p.model||state.model;
    const type=e.type==='event_msg'?p.type:e.type;
    if(['task_started','turn_started','user_message','turn_context'].includes(type)){
      kind='start';state.closed=false;
    }else if(['task_complete','turn_completed'].includes(type))kind='done';
    else if(['turn_aborted','task_cancelled'].includes(type))kind='stop';
    else if(type==='error'||type==='stream_error')kind='error';
    else if(!state.closed){
      running=['exec_command_begin','exec_command_end','agent_reasoning','agent_reasoning_delta',
        'agent_reasoning_raw_content','agent_reasoning_raw_content_delta'].includes(type)||
        (type==='response_item'&&/^(custom_tool_call|function_call|reasoning)/.test(p.type))||
        (type==='item_completed'&&p.item?.type==='reasoning');
      if(running||['token_usage_record','token_count','item_completed','agent_message'].includes(type)||
        (type==='response_item'&&p.type==='message'&&p.role==='assistant'))kind='activity';
    }
    turn=p.turn_id||e.turn_id;
  }else{
    if(e.sessionId)state.session=e.sessionId;
    if(msg.model && msg.model!=='<synthetic>')state.model=msg.model;
    if(e.isApiErrorMessage||e.type==='error')kind='error';
    else if(e.type==='user'){
      const tool=Array.isArray(msg.content)&&msg.content.some(c=>c?.type==='tool_result');
      kind=tool?'activity':'start';
    }else if(e.type==='assistant'){
      if(['end_turn','stop_sequence'].includes(msg.stop_reason))kind='done';
      else if(msg.stop_reason==='max_tokens')kind='stop';
      else{
        kind='activity';
        running=msg.stop_reason==='tool_use'||(Array.isArray(msg.content)&&
          msg.content.some(c=>['thinking','redacted_thinking','tool_use'].includes(c?.type)));
      }
    }
    if(e.type==='user')running=true;
  }
  if(!kind)return;
  state.closed=['done','stop','error'].includes(kind);
  return {kind,turn,model:state.model,source,running:running||kind==='start'};
}

// A request/trace is normally a single model call, not a task. Only use an explicit
// execution identifier to correlate two clients observing the same underlying run.
const stable=v=>typeof v==='string'&&v.length<=256&&v.trim()?v:undefined;
export function decode(e,source,state){
  const data=e.providerData||e.payload||{};
  const agent=source==='Claude Code'&&e.isSidechain?stable(e.agentId):undefined;
  const child=agent||stable(data.subtask_id)||stable(data.subtaskId)||stable(e.subtaskId);
  if(e.sessionId&&!child)state.session=e.sessionId;
  if(child){
    state.children??=new Map();
    if(!state.children.has(child))state.children.set(child,{session:state.session});
    if(state.children.size>256)state.children.delete(state.children.keys().next().value);
  }
  const channel=child?state.children.get(child):state;
  const previous=channel.turn;
  // Late usage and terminals must not change the active turn's identity.
  const incoming=data.turn_id||e.turn_id;
  if(source==='Codex'&&previous&&incoming&&incoming!==previous&&
      !['task_started','turn_started','user_message','turn_context'].includes(data.type||e.type))return;
  const network=connectionEvent(e,data);
  if(network&&channel.closed)return;
  const event=network?{kind:'activity',source,model:channel.model||data.model||e.model,
    turn:incoming||channel.turn,focus:network,running:true}:parseEvent(e,source,channel);
  if(!event)return;
  const {kind,turn}=event;
  if(kind==='start'&&(!turn||turn!==previous))channel.delegated=false;
  if(turn)channel.turn=turn;
  else if(source==='Codex'&&channel.turn)event.turn=channel.turn;
  if(!channel.session&&e.sessionId)channel.session=e.sessionId;
  const tool=data.name||e.name;
  const waitingTool=(data.type==='function_call'||e.type==='function_call')&&
    ['wait_agent','wait_for_agent','wait_for_agents','request_user_input'].includes(tool);
  const content=e.message?.content;
  const waitingClaude=source==='Claude Code'&&Array.isArray(content)&&
    content.some(c=>c?.type==='tool_use'&&['Task','Agent','AskUserQuestion'].includes(c.name)&&!c.input?.run_in_background);
  const type=data.type||e.type;
  if(waitingTool||waitingClaude||data.waitingForChildren===true||e.waitingForChildren===true)channel.delegated=true;
  else if(!['token_usage_record','token_count','item_completed'].includes(type))channel.delegated=false;
  if(channel.delegated)event.waiting=true;
  // Keep accounting-only records neutral. A new tool call or visible answer
  // ends the measured interval even when the overall task continues.
  if(!network&&(kind==='start'||kind==='activity')){
    if(kind==='start')event.focus='thinking';
    else if(source==='Claude Code'){
      if(Array.isArray(content)&&content.some(c=>['thinking','redacted_thinking'].includes(c?.type)))event.focus='thinking';
      else if(e.type==='user')event.focus='thinking';
      else if(e.message?.stop_reason==='tool_use'||typeof content==='string'||Array.isArray(content)&&content.some(c=>c?.type==='text'||c?.type==='tool_use'))event.focus='work';
    }else if(source==='WorkBuddy'){
      event.focus=['reasoning','thinking','function_call_result'].includes(e.type)?'thinking':'work';
    }else if(source==='Codex'){
      if(['reasoning','agent_reasoning','agent_reasoning_delta','agent_reasoning_raw_content','agent_reasoning_raw_content_delta',
        'function_call_output','custom_tool_call_output','exec_command_end'].includes(type))event.focus='thinking';
      else if(event.running||['message','agent_message'].includes(type))event.focus='work';
    }
  }
  const execution=stable(e.executionId)||stable(data.executionId)||stable(data.execution_id);
  if(execution)event.execution=execution;
  if(child){
    event.branch=child;
    event.session=channel.session||state.session;
  }
  return event;
}

export function activityKey(event,source,session){
  return source+':'+(event.branch?JSON.stringify([session,event.branch]):session);
}

export function watchActivity(emit, roots=[
  [path.join(process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),'sessions'),'Codex'],
  [path.join(process.env.CLAUDE_CONFIG_DIR||path.join(os.homedir(),'.claude'),'projects'),'Claude Code'],
  ...['.workbuddy','.workbuddy-ai'].map(name=>[path.join(os.homedir(),name,'projects'),'WorkBuddy'])
]){
  const start=Date.now(), tails=new Map(), watchers=new Map();
  let stopped=false;
  async function read(file,source){
    if(stopped||!file.endsWith('.jsonl'))return;
    let t=tails.get(file);
    if(t?.reading){t.again=true;return;}
    if(!t){
      t={state:{},last:Date.now()};
      tails.set(file,t);
    }
    t.reading=true;
    try{
      const stat=await fs.promises.stat(file);
      if(stat.ino!==t.ino || stat.size<t.offset){
        t.state={};t.ino=stat.ino;
        t.offset=stat.birthtimeMs>=start?0:Math.max(0,stat.size-256*1024);
        t.skip=t.offset>0;
        t.pending='';
      }
      if(t.offset===stat.size)return;
      t.last=Date.now();
      const stream=fs.createReadStream(file,{start:t.offset,end:stat.size-1,encoding:'utf8'});
      let line=t.pending,resume;
      for await(const block of stream){
        let pos=0;
        for(let end=block.indexOf('\n');end!==-1;end=block.indexOf('\n',pos)){
          if(!t.skip){
            let e;
            try{e=JSON.parse(line+block.slice(pos,end));}catch{}
            if(e){
              const at=typeof e.timestamp==='number'?(e.timestamp<1e11?e.timestamp*1000:e.timestamp):Date.parse(e.timestamp);
              // Some Claude versions omit agentId in the sidechain but keep a dedicated agent file.
              if(source==='Claude Code'&&e.isSidechain&&!e.agentId&&path.basename(path.dirname(file))==='subagents')
                e.agentId=path.basename(file,'.jsonl');
              const event=decode(e,source,t.state);
              if(!stopped&&event){
                const session=event.session||t.state.session||file;
                const key=activityKey(event,source,session);
                if(at>=start&&Math.abs(Date.now()-at)<30000){
                  resume=null;
                  // The eventual terminal may omit the session ID and model.
                  // Retain the decoder through the same silence as the desk.
                  if(event.running&&!event.waiting)t.keepUntil=Date.now()+LIVE_SILENCE_MS;
                  emit({...event,key});
                }else if(source==='WorkBuddy'&&!t.initialized){
                  // Restore only the last unfinished event, never replay a closed turn.
                  resume=event.running&&at>=start-60000&&at<start?{...event,key,restored:true}:null;
                }
              }
            }
          }
          line='';t.skip=false;pos=end+1;
        }
        if(!t.skip)line+=block.slice(pos);
        if(line.length>1024*1024){t.skip=true;line='';}
      }
      t.pending=line;t.offset=stat.size;t.initialized=true;
      if(resume&&!stopped)emit(resume);
    }catch{tails.delete(file);}
    finally{
      t.reading=false;
      if(t.again){t.again=false;void read(file,source);}
    }
  }
  async function discover(dir,source){
    const entries=await fs.promises.readdir(dir,{withFileTypes:true}).catch(()=>[]);
    for(const entry of entries){
      if(stopped)return;
      const file=path.join(dir,entry.name);
      if(entry.isDirectory())await discover(file,source);
      else if(entry.isFile()&&file.endsWith('.jsonl')){
        const info=await fs.promises.stat(file).catch(()=>null);
        if(info&&info.mtimeMs>Date.now()-120000)await read(file,source);
      }
    }
  }
  function connect(){
    for(const [root,source] of roots){
      if(watchers.has(root))continue;
      try{
        const w=fs.watch(root,{recursive:true},(_,name)=>{
          if(name)void read(path.join(root,name),source);
        });
        watchers.set(root,w);
        w.on('error',()=>{w.close();watchers.delete(root);});
        void discover(root,source);
      }catch{/* Not installed yet. Retry later. */}
    }
  }
  connect();
  const retry=setInterval(connect,15000);
  const poll=setInterval(()=>{
    for(const [file,t] of tails){
      if(Date.now()-t.last>120000&&!(t.keepUntil>Date.now())){tails.delete(file);continue;}
      const source=roots.find(([root])=>file.startsWith(root+path.sep))?.[1];
      if(source)void read(file,source);
    }
  },1500);
  return ()=>{stopped=true;clearInterval(retry);clearInterval(poll);for(const w of watchers.values())w.close();};
}

// Watch both the database and its write-ahead log. A full billing scan may take
// longer than a turn, so this path reads only the tip of changed conversations.
export function watchAntigravity(emit,roots=['antigravity','antigravity-ide'].map(name=>
  path.join(os.homedir(),'.gemini',name,'conversations'))){
  const started=Date.now(),seen=new Map(),watchers=new Map(),pending=new Map(),models=new Map();
  let stopped=false;
  function inspect(file,retry=0){
    if(stopped)return;
    let db,event;
    try{
      db=new DatabaseSync(file,{readOnly:true});
      db.exec('PRAGMA query_only=ON; BEGIN');
      event=antigravityActivity(db);
    }catch{
      // WAL commits, file rotation and initial schema creation can race a notification.
      if(retry<3)queue(file,retry+1);
    }finally{db?.close();}
    if(!event)return;
    const {code,at,kind,idx,status,running}=event;
    // Enums are release-specific. Learn unambiguous names from this installation.
    if(code&&event.model){
      const current=models.get(code);
      if(current===undefined)models.set(code,event.model);
      else if(current!==event.model)models.set(code,null);
    }
    const model=event.model||models.get(code);
    const fingerprint=[idx,status,at,kind,code,model].join(':');
    const last=seen.get(file);
    if(last?.fingerprint===fingerprint)return;
    const terminal=kind!=='activity';
    // A step's time can still be its start time when the executor closes it.
    // Only accept an old terminal for the exact live step already emitted.
    const sameLive=last?.idx===idx&&last.live;
    const closingLive=terminal&&sameLive;
    // The status and executor can be committed separately in the WAL.
    const current={fingerprint,idx,live:!!sameLive};
    seen.set(file,current);
    const now=Date.now();
    if(at>now+10000||(!closingLive&&now-at>(running?120000:30000)))return;
    const key='Antigravity:'+path.basename(file);
    if(at<started&&!closingLive&&(!running||terminal))return;
    current.live=!terminal;
    if(terminal&&(!last||last.idx!==idx)){
      // A short request can start and finish between two notifications.
      emit({key,model,source:'Antigravity',kind:'activity'});
    }
    emit({key,model,kind,running,source:'Antigravity',restored:at<started,
      focus:running&&kind==='activity'?'thinking':'work'});
  }
  function queue(file,retry=0){
    if(stopped||pending.has(file))return;
    pending.set(file,setTimeout(()=>{
      pending.delete(file);
      inspect(file,retry);
    },retry?250*retry:100));
  }
  const stamps=new Map();
  let scanning=false;
  async function discover(){
    if(scanning||stopped)return;
    scanning=true;
    try{
      for(const root of roots){
        if(stopped)return;
        if(!watchers.has(root)){
          try{
            const watcher=fs.watch(root,(_,name)=>{
              if(name&&/\.db(?:-wal)?$/i.test(name))queue(path.join(root,name.replace(/-wal$/i,'')));
            });
            watchers.set(root,watcher);
            watcher.on('error',()=>{watcher.close();watchers.delete(root);});
          }catch{}
        }
        const entries=await fs.promises.readdir(root).catch(()=>[]);
        const files=[];
        for(const name of entries){
          if(stopped)return;
          if(!/\.db(?:-wal)?$/i.test(name))continue;
          const full=path.join(root,name);
          const stat=await fs.promises.stat(full).catch(()=>null);
          if(!stat)continue;
          const stamp=stat.mtimeMs+':'+stat.size;
          if(stamps.get(full)===stamp)continue;
          stamps.set(full,stamp);
          files.push({file:full.replace(/-wal$/i,''),mtime:stat.mtimeMs});
        }
        // A small initial sample resolves numeric model IDs before the first response.
        const recent=files.sort((a,b)=>b.mtime-a.mtime);
        for(let i=recent.length-1;i>=0;i--){
          const {file,mtime}=recent[i];
          if(mtime>=Date.now()-120000||(i<10&&!seen.has(file)))queue(file);
        }
      }
    }finally{scanning=false;}
  }
  void discover();
  const timer=setInterval(discover,4000);
  return ()=>{
    stopped=true;clearInterval(timer);
    for(const timeout of pending.values())clearTimeout(timeout);
    for(const watcher of watchers.values())watcher.close();
  };
}
