// Antigravity stores protobuf metadata inside each conversation's SQLite database.
// Read only the requested fields. Skip length-delimited data (including prompts)
// without decoding it or holding references to the original database blobs.
function fields(bytes, wanted) {
  if (!(bytes instanceof Uint8Array)) return {};
  let pos = 0;
  function varint() {
    let value = 0;
    for (let shift = 0; shift < 70 && pos < bytes.length; shift += 7) {
      const byte = bytes[pos++];
      value += (byte & 127) * 2 ** shift;
      if (byte < 128) return value;
    }
    throw new Error('Invalid Antigravity varint');
  }
  const result = {};
  while (pos < bytes.length) {
    const tag = varint(), number = tag >>> 3, type = tag & 7;
    if (!number || tag > 0xffffffff) throw new Error('Invalid Antigravity tag');
    if (type === 0) {
      const value = varint();
      if (wanted.includes(number) && Number.isSafeInteger(value)) result[number] = value;
    } else {
      const size = type === 2 ? varint() : type === 1 ? 8 : type === 5 ? 4 : -1;
      if (size < 0 || size > bytes.length - pos) throw new Error('Invalid Antigravity field');
      if (type === 2 && wanted.includes(number)) result[number] = bytes.subarray(pos, pos + size);
      pos += size;
    }
  }
  return result;
}

function messageId(usage) {
  const id = usage[7] || usage[11] || usage[12];
  if (id?.length && id.length <= 256) return Buffer.from(id).toString('hex');
}

function modelName(bytes) {
  if (!bytes?.length || bytes.length > 128) return;
  const name = Buffer.from(bytes).toString('utf8').toLowerCase();
  if (!/^[a-z0-9][a-z0-9._:/-]*$/.test(name)) return;
  // Response names can include an effort setting or an internal product alias.
  if (name === 'gemini-4-neon-h') return 'gemini-4-neon';
  if (name === 'gemini-4-helium') return 'gemini-helium';
  return name.replace(/^(gemini-4-hydrogen)-tiered-(low|medium|high|xhigh)$/, '$1')
    .replace(/^(claude-(?:opus|sonnet|haiku)-[\d-]+)-(low|medium|high|xhigh|max)$/, '$1');
}

export function antigravity(db, session, record) {
  const byMessage = new Map(), byModel = new Map(), rows = [];
  // CortexStepGeneratorMetadata.chat_model has the response model name. The
  // numeric model enum can vary by release, so resolve it within this file.
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='gen_metadata'").get()) {
    for (const {data} of db.prepare('SELECT data FROM gen_metadata').iterate()) {
      try {
        const chat = fields(fields(data, [1])[1], [4, 19]);
        const name = modelName(chat[19]);
        if (!name) continue;
        const usage = fields(chat[4], [1, 7, 11, 12]);
        const id = messageId(usage), model = usage[1];
        if (id) byMessage.set(id, name);
        if (model) byModel.set(model, !byModel.has(model) || byModel.get(model) === name ? name : null);
      } catch { /* A damaged model label need not discard the step's usage. */ }
    }
  }
  // Count CortexStepMetadata.model_usage only. Generator and retry metadata
  // often repeat the same usage, and some steps have no generator row at all.
  for (const {idx, metadata} of db.prepare('SELECT idx, metadata FROM steps WHERE metadata IS NOT NULL').iterate()) {
    try {
      const step = fields(metadata, [1, 9]);
      if (!step[9]) continue;
      const time = fields(step[1], [1, 2]);
      if (!Number.isSafeInteger(time[1]) || time[1] <= 0 || time[1] > 253402300799) continue;
      const at = time[1] * 1000 + Math.floor((time[2] || 0) / 1e6);
      const usage = fields(step[9], [1, 2, 3, 4, 5, 7, 9, 10, 11, 12]);
      const id = messageId(usage);
      const model = byMessage.get(id) || byModel.get(usage[1]) ||
        (Number.isSafeInteger(usage[1]) ? 'Antigravity #' + usage[1] : undefined);
      // Input excludes cache reads/writes. Output already includes thinking.
      const output = usage[3] ?? ((usage[9] || 0) + (usage[10] || 0));
      rows.push(record(id || session + ':' + idx, at, model, usage[2], usage[5], usage[4], output));
    } catch { rows.push({invalid:true}); }
  }
  return rows;
}

// The newest step is visible before model_usage is written. Never fetch step_payload.
export function antigravityActivity(db){
  const columns=db.prepare('PRAGMA table_info(steps)').all().map(c=>c.name);
  if(!columns.includes('metadata'))return;
  const status=columns.includes('status')?'status':'NULL AS status';
  const type=columns.includes('step_type')?'step_type':'NULL AS step_type';
  const rows=db.prepare(`SELECT idx,${status},${type},metadata FROM steps ORDER BY idx DESC LIMIT 12`).all();
  if(!rows.length)return;
  const head=rows[0],step=fields(head.metadata,[1,6,7,8,9,11,32]);
  let at=0;
  for(const key of [1,6,7,8,32]){
    const time=fields(step[key],[1,2]);
    if(Number.isSafeInteger(time[1])&&time[1]>0&&time[1]<=253402300799)
      at=Math.max(at,time[1]*1000+Math.floor((time[2]||0)/1e6));
  }
  if(!at)return;
  let code=step[11]??fields(step[9],[1])[1];
  for(const row of rows.slice(1)){
    if(code)break;
    try{
      const previous=fields(row.metadata,[9,11]);
      code=previous[11]??fields(previous[9],[1])[1];
    }catch{}
  }
  const has=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?");
  let selected,selectedCode,finished=false;
  if(has.get('executor_metadata')){
    const latest=db.prepare('SELECT data FROM executor_metadata ORDER BY idx DESC LIMIT 1').get();
    const executor=fields(latest?.data,[1,3,10]);
    const config=fields(fields(executor[10],[1])[1],[1,28]);
    selectedCode=config[1];selected=modelName(config[28]);
    finished=executor[1]===4&&executor[3]===head.idx&&head.status===3;
  }
  let model;
  if(has.get('gen_metadata')){
    const order=db.prepare('PRAGMA table_info(gen_metadata)').all().some(c=>c.name==='idx')?'idx':'rowid';
    for(const row of db.prepare(`SELECT data FROM gen_metadata ORDER BY ${order} DESC LIMIT 12`).iterate()){
      try{
        const chat=fields(fields(row.data,[1])[1],[4,19]);
        const id=fields(chat[4],[1])[1];
        if(code&&id&&code!==id)continue;
        model=modelName(chat[19]);
        if(model)break;
      }catch{}
    }
  }
  if(!model&&(!code||code===selectedCode))model=selected;
  const running=head.status===8||head.status===2||head.step_type===14;
  const kind=finished?'done':head.status===6?'stop':head.status===7?'error':'activity';
  return {at,model,code,kind,running,idx:head.idx,status:head.status};
}
