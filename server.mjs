import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {Worker} from 'node:worker_threads';
import {officeService} from './src/office-service.mjs';
import {exchangeRate} from './src/exchange.mjs';
import {createPriceSync} from './src/price-sync.mjs';
import {detectTools,launchTool} from './src/tools.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 4317);
const desktop = process.env.STARMATES_DESKTOP === '1';
const dir=process.env.STARMATES_DATA || (desktop?path.join(process.env.LOCALAPPDATA,'StarMates','data'):path.join(root,'.local'));
if(desktop&&!process.env.STARMATES_DATA){
  const {importPreviousData}=await import('./src/migration.mjs');
  await importPreviousData(process.env.LOCALAPPDATA);
}
const settingsFile = path.join(dir,'billing.json');
const prices=await createPriceSync(path.join(path.dirname(settingsFile),'official-prices.json'));
const assets = new Map([['/','index.html'],['/index.html','index.html'],['/app.js','app.js'],['/style.css','style.css'],['/icons.js','icons.js'],['/charts.js','charts.js'],['/mark.svg','mark.svg']]);
const mime = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.webp':'image/webp','.jpg':'image/jpeg','.json':'application/json'};
assets.set('/pricing.js','pricing.js');
assets.set('/paging.js','paging.js');
assets.set('/tool-icons.js','tool-icons.js');
for(let i=1;i<=55;i++){
  const name='duet-pair-'+String(i).padStart(2,'0')+'.png';
  assets.set('/'+name,name);
  for(const prefix of ['keepsake-','story-pair-']){
    const file=prefix+String(i).padStart(2,'0')+'.png';
    assets.set('/'+file,file);
  }
}
for(const name of [
  'members.js','office.js','reactions.js','showcase.js','office.css','studio.css','album.js','album.css','story-player.js',
  'pairs.js','pair-scripts.js','duets.js','duet-cels.js','office-gestures-0.png','office-gestures-1.png','office-gestures-2.png','office-gestures-3.png','duet-handoff.png','duet-highfive.png','duet-tea.png','duet-snack.png','duet-join.png','duet-print.png',
  'sea.png','workstations.png','office-shared.png','office-handheld.png','desk-layout.json','sprite-mattes.json','desk-helpers.png','desk-equipment.png',
  'office-friends.png','office-devices.png','office-fantasy-v2.png','office-stories-v2.png','office-Grok-eclipse.png',
  'office-props-0.png','office-props-1.png','office-props-2.png','office-props-3.png',
  'office-pose-0.png','office-pose-1.png','office-pose-2.png',
  ...['gpt','deepseek','gemini','claude','grok','qwen','kimi','glm','minimax','doubao','intern'].map(id=>'office-keys-'+id+'.png'),
  'office-final-claude.png','office-final-doubao.png','office-final-grok.png'
])assets.set('/'+name,name);
let snapshot, pricedWith, scanning, saving = Promise.resolve();
const started=Date.now();
let worker;
const background=()=>scan().catch(()=>{});
const office=await officeService(dir,background,desktop);
function scan(){
  if(scanning)return scanning;
  worker??=new Worker(new URL('./src/scan-worker.mjs',import.meta.url),{workerData:{started}});
  const entries=prices.status().entries;
  const active=worker;
  scanning=new Promise((resolve,reject)=>{
    function cleanup(){
      active.off('error',failed);active.off('message',receive);
    }
    function failed(error){
      cleanup();worker=null;active.terminate();reject(error);
    }
    function receive(data){
      cleanup();
      if(data.failed)return reject(Error('scan'));
      snapshot=data.snapshot;pricedWith=entries;
      office.update(snapshot,data.recent);
      resolve();
    }
    active.once('message',receive);active.once('error',failed);active.postMessage(entries);
  }).finally(()=>scanning=null);
  return scanning;
}
async function settings() {
  try { return JSON.parse(await fs.readFile(settingsFile, 'utf8')); }
  catch (e) { if (e.code === 'ENOENT') return { rates:{}, bills:{} }; throw e; }
}
function isPrice(n) { return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1e12; }
function validate(edit) {
  if (edit.kind === 'rate') return typeof edit.model === 'string' && edit.model.length > 0 && edit.model.length < 200 && (edit.value===null||['input','read','write','output'].every(k => isPrice(edit.value?.[k])));
  return edit.kind === 'bill' && /^\d{4}-\d{2}-\d{2}$/.test(edit.date) && (edit.value === null || isPrice(edit.value));
}
async function updateSettings(edit) {
  const state = await settings();
  if (edit.kind === 'rate'&&edit.value===null) delete state.rates[edit.model];
  else if (edit.kind === 'rate') state.rates = {...state.rates, [edit.model]:edit.value};
  else if (edit.value === null) delete state.bills[edit.date];
  else state.bills[edit.date] = edit.value;
  await fs.mkdir(path.dirname(settingsFile), {recursive:true});
  await fs.writeFile(settingsFile + '.tmp', JSON.stringify(state, null, 2));
  await fs.rename(settingsFile + '.tmp', settingsFile);
  return state;
}
const server = http.createServer(async (req,res) => {
  const send = (code, type, data) => {
    res.writeHead(code, {'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'"}); res.end(data);
  };
  try {
    const boundPort = server.address().port;
    const hosts = ['127.0.0.1:'+boundPort,'localhost:'+boundPort];
    if (!hosts.includes(req.headers.host)) return send(403,'text/plain','本机访问专用');
    const url = new URL(req.url, 'http://' + req.headers.host);
    if(url.pathname==='/api/live'||url.pathname.startsWith('/api/pet/'))return await office.route(req,res,url,send);
    if(url.pathname==='/api/tools' && req.method==='GET'){
      const tools=await detectTools({refresh:url.searchParams.has('refresh')});
      return send(200,'application/json',JSON.stringify({tools,updated:Date.now()}));
    }
    if(url.pathname==='/api/tools/launch' && req.method==='POST'){
      if(req.headers.origin!==url.origin || req.headers['content-type']!=='application/json')return send(403,'text/plain','仅支持本机页面操作');
      let body='';
      for await(const chunk of req){body+=chunk;if(body.length>2048)return send(413,'text/plain','数据过大');}
      let payload;
      try{payload=JSON.parse(body);}catch{return send(400,'application/json',JSON.stringify({error:'请求格式错误'}));}
      try{
        const result=await launchTool(payload?.name);
        return send(200,'application/json',JSON.stringify(result));
      }catch(e){
        return send(e.status||500,'application/json',JSON.stringify({error:e.message||'启动工具失败'}));
      }
    }
    if(url.pathname==='/api/prices/refresh' && req.method==='POST'){
      if(req.headers.origin!==url.origin || req.headers['content-type']!=='application/json')return send(403,'text/plain','仅支持本机页面操作');
      await prices.refresh(true);
      return send(200,'application/json','{"ok":true}');
    }
    if (url.pathname === '/api/usage' && req.method === 'GET') {
      const stale=!snapshot || Date.now()-snapshot.updated>30000 || url.searchParams.has('refresh');
      const [billing,fx]=await Promise.all([settings(),exchangeRate(),stale?scan():scanning]);
      // Reprice raw requests before minute aggregation if an update finished during a scan.
      if(pricedWith!==prices.status().entries)await scan();
      return send(200,'application/json',JSON.stringify({...snapshot,billing,fx,prices:prices.status()}));
    }
    if (url.pathname === '/api/billing' && req.method === 'POST') {
      if (req.headers.origin !== url.origin || req.headers['content-type'] !== 'application/json') return send(403,'text/plain','仅支持本机页面操作');
      let body = '';
      for await (const chunk of req) { body += chunk; if (body.length > 8192) return send(413,'text/plain','数据过大'); }
      let edit;
      try { edit = JSON.parse(body); } catch { return send(400,'text/plain','数据格式错误'); }
      if (!edit || !validate(edit)) return send(400,'text/plain','请检查金额和日期');
      const operation = saving.then(() => updateSettings(edit));
      saving = operation.catch(() => {});
      return send(200,'application/json',JSON.stringify(await operation));
    }
    if (req.method === 'GET' && url.pathname.startsWith('/tool-icons/')) {
      const file = url.pathname.slice('/tool-icons/'.length);
      if (/^[a-z0-9-]+\.(svg|png|ico|webp|jpg)$/i.test(file)) {
        const ext = path.extname(file).toLowerCase();
        try {
          return send(200, mime[ext], await fs.readFile(path.join(root, 'public', 'tool-icons', file)));
        } catch {}
      }
      return send(404, 'text/plain', '图标不存在');
    }
    if (req.method !== 'GET' || !assets.has(url.pathname)) return send(404,'text/plain','页面不存在');
    const asset = assets.get(url.pathname);
    send(200,mime[path.extname(asset)],await fs.readFile(path.join(root,'public',asset)));
  } catch { send(500,'text/plain','读取本地数据失败，请检查日志或费用文件的访问权限。'); }
});
let triedAlternate = false;
server.on('error',e=>{
  if(desktop && e.code==='EADDRINUSE' && !triedAlternate){
    triedAlternate=true;
    server.listen(0,'127.0.0.1');
    return;
  }
  console.error(e.code==='EADDRINUSE'?'端口已被占用，请打开已有看板或设置 PORT 后重启。':e.message);
  process.exit(1);
});
server.once('listening',()=>{
  console.log('StarMates  http://127.0.0.1:'+server.address().port);
  background();
  prices.refresh();
  setInterval(()=>prices.refresh(),15*60000).unref();
});
async function shutdown(){
  server.close();
  await Promise.all([office.close(),saving,worker?.terminate()]);
  process.exit(0);
}
process.once('SIGINT',shutdown);
process.once('SIGTERM',shutdown);
if(desktop){
  // The launcher owns this pipe. Its closure also stops the collector after a crash.
  process.stdin.once('end',shutdown);
  process.stdin.resume();
}
server.listen(port,'127.0.0.1');
