import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {scanAgents} from './agents.mjs';
import {officialAmount} from '../public/pricing.js';

const codex = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
const claude = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
const sources = [
  { name: 'Codex', dirs: [path.join(codex, 'sessions'), path.join(codex, 'archived_sessions')] },
  { name: 'Claude Code', dirs: [path.join(claude, 'projects')] }
];
const files = new Map();
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;

async function discover(dir, list, errors) {
  let entries;
  try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); }
  catch (e) { if (e.code !== 'ENOENT') errors.add(dir); return; }
  for (const entry of entries) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) await discover(file, list, errors);
    else if (entry.isFile() && file.endsWith('.jsonl')) list.push(file);
  }
}

function ingest(state, event, source) {
  const at = Date.parse(event.timestamp);
  if (!Number.isFinite(at)) return;
  const p = event.payload || {};
  if (source === 'Claude Code') {
    const m = event.message;
    if (event.type !== 'assistant' || !m?.usage || m.model === '<synthetic>') return;
    const u = m.usage;
    const row = { at, model: m.model || '未知模型', input: count(u.input_tokens), read: count(u.cache_read_input_tokens),
      write: count(u.cache_creation_input_tokens), write1h:count(u.cache_creation?.ephemeral_1h_input_tokens), output: count(u.output_tokens), source };
    if (row.input + row.read + row.write + row.output) state.rows.set('cl:' + (m.id || event.uuid || at), row);
    return;
  }
  if (event.type === 'session_meta') {
    state.session = p.id || p.session_id || state.session;
    if (p.forked_from_id) state.forkStart = Date.parse(p.timestamp);
    return;
  }
  if (event.type === 'turn_context') {
    state.model = p.model || state.model;
    return;
  }
  const native = event.type === 'token_usage_record';
  if (!native && !(event.type === 'event_msg' && p.type === 'token_count')) return;
  if (at < state.forkStart) return;
  // New runtimes emit both per-response accounting and a UI context counter.
  // Compactions can reset only the latter, so their cumulative totals diverge.
  if (native && p.usage) state.hasResponseRecords = true;
  if (!native && state.hasResponseRecords) return;
  const sum = native ? p.thread_token_usage : p.info?.total_token_usage;
  const u = native ? p.usage : p.info?.last_token_usage;
  const marker = sum?.total_tokens;
  if (!u && marker == null) return;
  // Both log formats can describe the same request in the same session.
  const session = (native && p.thread_id) || state.session;
  const key = marker == null ? null : 'cx:' + session + ':' + marker;
  if (!native && key && state.markers.has(key)) return;
  let usage = u;
  if (!usage && sum) {
    usage = Object.fromEntries(Object.entries(sum).map(([k,v]) => [k, Math.max(0, v - (state.last?.[k] || 0))]));
  }
  if (sum) state.last = sum;
  const input = count(usage.input_tokens), read = Math.min(input, count(usage.cached_input_tokens));
  const write = Math.min(input - read, count(usage.cache_write_input_tokens));
  const row = { at, model: p.model || state.model || '未知模型', source, input: input-read-write, read, write, output: count(usage.output_tokens) };
  if (!(input + row.output)) return;
  const id = native && p.response_id ? 'res:' + p.response_id : (key || 'cx:' + session + ':' + at);
  if (key && (!native || !p.response_id)) {
    const previous = state.markers.get(key);
    if (previous && previous !== id) state.rows.delete(previous);
    state.markers.set(key, id);
  }
  state.rows.set(id, row);
}

async function scanFile(file, source) {
  const stat = await fs.promises.stat(file);
  let state = files.get(file);
  if (!state || stat.size < state.size || (stat.size === state.size && stat.mtimeMs !== state.modified) || stat.ino !== state.ino) {
    state = { offset: 0, rows: new Map(), markers: new Map(), session: file, ino: stat.ino, errors: 0 };
    files.set(file, state);
  }
  if (stat.size > state.offset) {
    const reader = fs.createReadStream(file, { start: state.offset, end: stat.size - 1, highWaterMark: 512 * 1024 });
    // A single tool result may span hundreds of chunks. Join its bytes only once.
    const parts = [];
    for await (const chunk of reader) {
      let start = 0;
      for (let end = chunk.indexOf(10); end !== -1; end = chunk.indexOf(10, start)) {
        const fragment = chunk.subarray(start, end);
        const line = parts.length ? Buffer.concat([...parts, fragment]) : fragment;
        parts.length = 0;
        start = end + 1;
        state.offset += line.length + 1;
        if (source === 'Codex') {
          const header = line.toString('utf8', 0, 256);
          const type = header.match(/"type"\s*:\s*"([^"]+)"/)?.[1];
          if (type && !['session_meta','turn_context','event_msg','token_usage_record'].includes(type)) continue;
          if (type === 'event_msg' && !line.includes('"token_count"')) continue;
        } else if (!line.includes('"usage"')) continue;
        try { ingest(state, JSON.parse(line.toString('utf8')), source); } catch { state.errors++; }
      }
      if (start < chunk.length) parts.push(chunk.subarray(start));
    }
  }
  state.size = stat.size;
  state.modified = stat.mtimeMs;
  return state;
}

export async function collect({includeAgents=true,onAgent}={}) {
  const events = new Map(), profiles = [], live = new Set();
  for (const source of sources) {
    const list = [], errors = new Set();
    for (const dir of source.dirs) await discover(dir, list, errors);
    let last = 0, invalid = 0;
    for (const file of list) {
      live.add(file);
      try {
        const state = await scanFile(file, source.name);
        invalid += state.errors;
        for (const [key,row] of state.rows) { events.set(key, row); last = Math.max(last, row.at); }
      } catch { errors.add(file); }
    }
    const detected=list.length>0||source.dirs.some(d=>fs.existsSync(path.dirname(d)));
    if(detected)profiles.push({ name: source.name, files: list.length, last, errors: errors.size, invalid,detected,location:source.name==='Codex'?'sessions 与 archived_sessions':'projects · JSONL' });
  }
  for (const file of files.keys()) if (!live.has(file)) files.delete(file);
  if(includeAgents){
    const discovered=await scanAgents({onAgent});
    profiles.push(...discovered.sources);
    for(const [id,row] of discovered.events)events.set('agent:'+id,row);
  }
  const bins = new Map();
  for (const row of events.values()) {
    const at = Math.floor(row.at / 60000) * 60000;
    const key = JSON.stringify([at,row.source,row.model,row.via]);
    const bin = bins.get(key) || { at, source: row.source, via:row.via, model: row.model, input:0, read:0, write:0, output:0, requests:0 };
    for (const field of ['input','read','write','output']) bin[field] += row[field];
    if(row.input+row.read+row.write+row.output>0){
      const price=officialAmount(row);
      if(price==null)bin.unpriced=true;
      else bin.official=(bin.official??0)+price;
    }
    bin.requests+=row.requests??1;
    for(const [unit,value] of Object.entries(row.charges||{})){
      bin.charges??={};
      bin.charges[unit]=(bin.charges[unit]||0)+value;
    }
    bins.set(key,bin);
  }
  return { records: [...bins.values()].sort((a,b) => a.at-b.at), sources: profiles, updated: Date.now() };
}
