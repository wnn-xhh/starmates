import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Decode only activity metadata. File paths and session keys stay inside this module.
export function decode(e,source,state){
  const p=e.payload||{}, msg=e.message||{};
  let kind,turn;
  if(source==='Codex'){
    if(e.type==='session_meta')state.session=p.id||p.session_id;
    if(e.type==='turn_context'||e.type==='token_usage_record')state.model=p.model||state.model;
    const type=e.type==='event_msg'?p.type:e.type;
    if(['task_started','turn_started','user_message','turn_context'].includes(type)){
      kind='start';state.closed=false;
    }else if(['task_complete','turn_completed'].includes(type))kind='done';
    else if(['turn_aborted','task_cancelled'].includes(type))kind='stop';
    else if(type==='error')kind='error';
    else if(!state.closed && (['token_usage_record','token_count','item_completed','exec_command_begin','exec_command_end'].includes(type)||
      (type==='response_item'&&/^(custom_tool_call|function_call|reasoning)/.test(p.type))))kind='activity';
    turn=p.turn_id;
  }else{
    if(e.sessionId)state.session=e.sessionId;
    if(msg.model && msg.model!=='<synthetic>')state.model=msg.model;
    if(e.isApiErrorMessage)kind='error';
    else if(e.type==='user'){
      const tool=Array.isArray(msg.content)&&msg.content.some(c=>c?.type==='tool_result');
      kind=tool?'activity':'start';
    }else if(e.type==='assistant'){
      if(['end_turn','stop_sequence'].includes(msg.stop_reason))kind='done';
      else if(msg.stop_reason==='max_tokens')kind='stop';
      else kind='activity';
    }
  }
  if(!kind)return;
  state.closed=['done','stop','error'].includes(kind);
  return {kind,turn,model:state.model,source};
}

export function watchActivity(emit, roots=[
  [path.join(process.env.CODEX_HOME||path.join(os.homedir(),'.codex'),'sessions'),'Codex'],
  [path.join(process.env.CLAUDE_CONFIG_DIR||path.join(os.homedir(),'.claude'),'projects'),'Claude Code']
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
      let line=t.pending;
      for await(const block of stream){
        let pos=0;
        for(let end=block.indexOf('\n');end!==-1;end=block.indexOf('\n',pos)){
          if(!t.skip){
            let e;
            try{e=JSON.parse(line+block.slice(pos,end));}catch{}
            if(e){
              const at=Date.parse(e.timestamp);
              const event=decode(e,source,t.state);
              if(!stopped&&event&&at>=start&&Math.abs(Date.now()-at)<30000)
                emit({...event,key:source+':'+(t.state.session||file)});
            }
          }
          line='';t.skip=false;pos=end+1;
        }
        if(!t.skip)line+=block.slice(pos);
        if(line.length>1024*1024){t.skip=true;line='';}
      }
      t.pending=line;t.offset=stat.size;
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
      if(Date.now()-t.last>120000){tails.delete(file);continue;}
      const source=roots.find(([root])=>file.startsWith(root+path.sep))?.[1];
      if(source)void read(file,source);
    }
  },1500);
  return ()=>{stopped=true;clearInterval(retry);clearInterval(poll);for(const w of watchers.values())w.close();};
}
