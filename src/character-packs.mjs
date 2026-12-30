import fs from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import {members} from '../public/members.js';

export const OFFICIAL_PACKS = {
  a: {
    id: 'a',
    label: '角色包 A',
    sizeText: '约 78 MiB',
    roles: ['deepseek', 'gpt', 'claude', 'gemini', 'qwen'],
    sources: [
      {name: 'Gitee', url: 'https://gitee.com/LHao-XIA/tokenscope/releases/download/v2.2.0/StarMates-Characters-2.2.0-A.zip'},
      {name: 'GitHub', url: 'https://github.com/wnn-xhh/starmates/releases/download/v2.2.0/StarMates-Characters-2.2.0-A.zip'}
    ]
  },
  b: {
    id: 'b',
    label: '角色包 B',
    sizeText: '约 87 MiB',
    roles: ['grok', 'kimi', 'glm', 'minimax', 'doubao', 'intern'],
    sources: [
      {name: 'Gitee', url: 'https://gitee.com/LHao-XIA/tokenscope/releases/download/v2.1.1/StarMates-Characters-2.1.1-B.zip'},
      {name: 'GitHub', url: 'https://github.com/wnn-xhh/starmates/releases/download/v2.2.0/StarMates-Characters-2.2.0-B.zip'}
    ]
  }
};

const ALLOWED_EXT = new Set(['.png', '.json', '.txt', '.md']);
const MAX_PNG_BYTES = 16 * 1024 * 1024;
const MAX_TEXT_BYTES = 1 * 1024 * 1024;
const MAX_TOTAL_BYTES = 512 * 1024 * 1024;
const MAX_DOWNLOAD_BYTES = 300 * 1024 * 1024;
const MAX_FILES = 4000;
const INVALID_SEGMENT = /[<>:"|?*\x00-\x1f]/;

export class PackImportError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'PackImportError';
    this.status = status;
  }
}

export async function inspectInstalledPacks(packsDir) {
  const installed = {};
  for (const id of await fs.readdir(packsDir).catch(() => [])) {
    if (!Object.hasOwn(members, id)) continue;
    const files = await fs.readdir(path.join(packsDir, id)).catch(() => []);
    const found = files.filter(f => ['avatar.png', 'portrait.png', 'manifest.json'].includes(f));
    if (found.length) installed[id] = found;
  }
  return installed;
}

function decodeName(buf, utf8) {
  if (utf8) return buf.toString('utf8');
  try {
    return new TextDecoder('gbk').decode(buf);
  } catch {
    return buf.toString('utf8');
  }
}

function normalizeEntryPath(raw) {
  const clean = raw.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!clean) return '';
  const parts = clean.split('/');
  if (parts.some(p => !p || p === '.' || p === '..' || INVALID_SEGMENT.test(p))) return '';
  if (parts[0] === '__MACOSX') return '';
  return parts.join('/');
}

async function readExact(fh, length, position) {
  const buf = Buffer.allocUnsafe(length);
  let offset = 0;
  while (offset < length) {
    const {bytesRead} = await fh.read(buf, offset, length - offset, position + offset);
    if (!bytesRead) throw new PackImportError('压缩包数据不完整，请重新下载后再试。');
    offset += bytesRead;
  }
  return buf;
}

function findEocd(tail) {
  for (let i = tail.length - 22; i >= 0; i--) {
    if (tail.readUInt32LE(i) === 0x06054b50) {
      const commentLen = tail.readUInt16LE(i + 20);
      if (i + 22 + commentLen === tail.length) return i;
    }
  }
  return -1;
}

async function readZipEntries(fh, fileSize) {
  if (fileSize < 22) throw new PackImportError('文件不是有效的 ZIP 压缩包。');
  const tailLen = Math.min(fileSize, 65557);
  const tailStart = fileSize - tailLen;
  const tail = await readExact(fh, tailLen, tailStart);
  const eocdOffset = findEocd(tail);
  if (eocdOffset < 0) throw new PackImportError('无法识别此 ZIP 压缩包，请确认文件完整。');

  let entryCount = tail.readUInt16LE(eocdOffset + 10);
  let cdSize = tail.readUInt32LE(eocdOffset + 12);
  let cdOffset = tail.readUInt32LE(eocdOffset + 16);

  if (entryCount === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const locatorPos = eocdOffset - 20;
    if (locatorPos >= 0 && tail.readUInt32LE(locatorPos) === 0x07064b50) {
      const zip64Offset = Number(tail.readBigUInt64LE(locatorPos + 8));
      const zip64 = await readExact(fh, 56, zip64Offset);
      if (zip64.readUInt32LE(0) === 0x06064b50) {
        entryCount = Number(zip64.readBigUInt64LE(32));
        cdSize = Number(zip64.readBigUInt64LE(40));
        cdOffset = Number(zip64.readBigUInt64LE(48));
      }
    }
  }

  if (cdSize > 64 * 1024 * 1024 || cdOffset < 0 || cdOffset + cdSize > fileSize) {
    throw new PackImportError('压缩包目录结构异常，无法读取。');
  }

  const cd = await readExact(fh, cdSize, cdOffset);
  const entries = [];
  let pos = 0;
  for (let i = 0; i < entryCount && pos + 46 <= cd.length; i++) {
    if (cd.readUInt32LE(pos) !== 0x02014b50) {
      throw new PackImportError('压缩包目录损坏，请重新下载后再试。');
    }
    const flags = cd.readUInt16LE(pos + 8);
    const method = cd.readUInt16LE(pos + 10);
    let compressedSize = cd.readUInt32LE(pos + 20);
    let uncompressedSize = cd.readUInt32LE(pos + 24);
    const nameLen = cd.readUInt16LE(pos + 28);
    const extraLen = cd.readUInt16LE(pos + 30);
    const commentLen = cd.readUInt16LE(pos + 32);
    const externalAttr = cd.readUInt32LE(pos + 38);
    let localOffset = cd.readUInt32LE(pos + 42);
    const nameStart = pos + 46;
    const extraStart = nameStart + nameLen;
    if (extraStart + extraLen + commentLen > cd.length) break;

    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) {
      let ep = extraStart;
      const extraEnd = extraStart + extraLen;
      while (ep + 4 <= extraEnd) {
        const headerId = cd.readUInt16LE(ep);
        const dataSize = cd.readUInt16LE(ep + 2);
        ep += 4;
        if (headerId === 0x0001 && ep + dataSize <= extraEnd) {
          let dp = ep;
          if (uncompressedSize === 0xffffffff && dp + 8 <= ep + dataSize) {
            uncompressedSize = Number(cd.readBigUInt64LE(dp));
            dp += 8;
          }
          if (compressedSize === 0xffffffff && dp + 8 <= ep + dataSize) {
            compressedSize = Number(cd.readBigUInt64LE(dp));
            dp += 8;
          }
          if (localOffset === 0xffffffff && dp + 8 <= ep + dataSize) {
            localOffset = Number(cd.readBigUInt64LE(dp));
          }
          break;
        }
        ep += dataSize;
      }
    }

    const rawName = decodeName(cd.subarray(nameStart, extraStart), (flags & 0x0800) !== 0);
    const isDir = rawName.endsWith('/') || rawName.endsWith('\\');
    const unixMode = (externalAttr >>> 16) & 0o170000;
    const isSymlink = unixMode === 0o120000;
    const encrypted = (flags & 0x0001) !== 0;
    const normalized = normalizeEntryPath(rawName);
    if (!isDir && !isSymlink && normalized) {
      entries.push({path: normalized, method, compressedSize, uncompressedSize, localOffset, encrypted});
    }
    pos = extraStart + extraLen + commentLen;
  }
  return entries;
}

async function extractEntryData(fh, entry, maxBytes) {
  if (entry.encrypted) throw new PackImportError('暂不支持加密的 ZIP 压缩包。');
  if (entry.method !== 0 && entry.method !== 8) {
    throw new PackImportError('压缩包使用了不支持的压缩方式，请使用标准 ZIP 格式。');
  }
  if (entry.uncompressedSize > maxBytes) {
    throw new PackImportError(`文件 ${entry.path} 体积超出限制。`);
  }
  const localHeader = await readExact(fh, 30, entry.localOffset);
  if (localHeader.readUInt32LE(0) !== 0x04034b50) {
    throw new PackImportError('压缩包条目损坏，请重新下载后再试。');
  }
  const nameLen = localHeader.readUInt16LE(26);
  const extraLen = localHeader.readUInt16LE(28);
  const dataOffset = entry.localOffset + 30 + nameLen + extraLen;
  const raw = await readExact(fh, entry.compressedSize, dataOffset);
  if (entry.method === 0) return raw;
  try {
    return zlib.inflateRawSync(raw, {maxOutputLength: maxBytes});
  } catch (e) {
    if (e?.code === 'ERR_BUFFER_TOO_LARGE') {
      throw new PackImportError(`文件 ${entry.path} 解压后超出体积限制。`);
    }
    throw new PackImportError('解压角色素材失败，请确认 ZIP 文件完整。');
  }
}

async function detectCharacterRoots(fh, entries) {
  // Map root prefix (e.g. "characters/deepseek" or "pkg/deepseek" or "") -> member id
  const roots = new Map();
  const seenIds = new Set();

  const register = (prefix, id) => {
    if (!Object.hasOwn(members, id) || seenIds.has(id)) return;
    roots.set(prefix, id);
    seenIds.add(id);
  };

  // Pass 1: <...>/<id>/manifest.json
  for (const entry of entries) {
    const parts = entry.path.split('/');
    if (parts.length >= 2 && parts[parts.length - 1].toLowerCase() === 'manifest.json') {
      const id = parts[parts.length - 2].toLowerCase();
      if (Object.hasOwn(members, id)) {
        register(parts.slice(0, -1).join('/'), id);
      }
    }
  }

  // Pass 2: <...>/<id>/portrait.png or avatar.png (for portrait-only custom packs)
  for (const entry of entries) {
    const parts = entry.path.split('/');
    const leaf = parts[parts.length - 1].toLowerCase();
    if (parts.length >= 2 && (leaf === 'portrait.png' || leaf === 'avatar.png')) {
      const id = parts[parts.length - 2].toLowerCase();
      if (Object.hasOwn(members, id)) {
        register(parts.slice(0, -1).join('/'), id);
      }
    }
  }

  // Pass 3: root-level manifest.json for a single-character archive
  if (!roots.size) {
    const rootManifest = entries.find(e => e.path.toLowerCase() === 'manifest.json');
    if (rootManifest) {
      try {
        const buf = await extractEntryData(fh, rootManifest, MAX_TEXT_BYTES);
        const parsed = JSON.parse(buf.toString('utf8'));
        const id = typeof parsed?.id === 'string' ? parsed.id.toLowerCase() : '';
        if (Object.hasOwn(members, id)) register('', id);
      } catch {}
    }
  }

  return roots;
}

async function writeAtomic(target, data) {
  await fs.mkdir(path.dirname(target), {recursive: true});
  const tmp = `${target}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  await fs.writeFile(tmp, data);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await fs.rename(tmp, target);
      return;
    } catch (e) {
      if (attempt === 2 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) {
        await fs.rm(tmp, {force: true}).catch(() => {});
        throw e;
      }
      await new Promise(r => setTimeout(r, 80 * (attempt + 1)));
    }
  }
}

async function copyTree(src, dst) {
  await fs.mkdir(dst, {recursive: true});
  for (const item of await fs.readdir(src, {withFileTypes: true})) {
    const from = path.join(src, item.name);
    const to = path.join(dst, item.name);
    if (item.isDirectory()) {
      await copyTree(from, to);
    } else if (item.isFile()) {
      const data = await fs.readFile(from);
      await writeAtomic(to, data);
    }
  }
}

export async function importCharacterPackZip(zipPath, packsDir) {
  const fh = await fs.open(zipPath, 'r');
  const stageDir = path.join(path.dirname(packsDir), `.pack-stage-${process.pid}-${crypto.randomBytes(4).toString('hex')}`);
  try {
    const stat = await fh.stat();
    const entries = await readZipEntries(fh, stat.size);
    const roots = await detectCharacterRoots(fh, entries);
    if (!roots.size) {
      throw new PackImportError('压缩包里没有找到有效的角色素材（请确认是官方角色包 ZIP，或包含 deepseek、gpt 等角色文件夹）。');
    }

    const rootList = [...roots.entries()].sort((a, b) => b[0].length - a[0].length);
    const importedIds = new Set();
    let files = 0;
    let skipped = 0;
    let totalBytes = 0;

    await fs.mkdir(stageDir, {recursive: true});

    for (const entry of entries) {
      let matchedId = '';
      let rel = '';
      for (const [prefix, id] of rootList) {
        if (!prefix) {
          matchedId = id;
          rel = entry.path;
          break;
        }
        if (entry.path.startsWith(prefix + '/')) {
          matchedId = id;
          rel = entry.path.slice(prefix.length + 1);
          break;
        }
      }
      if (!matchedId || !rel) {
        skipped++;
        continue;
      }

      const ext = path.extname(rel).toLowerCase();
      if (!ALLOWED_EXT.has(ext)) {
        skipped++;
        continue;
      }
      if (++files > MAX_FILES) {
        throw new PackImportError('压缩包内的文件数量过多，已取消导入。');
      }

      const limit = ext === '.png' ? MAX_PNG_BYTES : MAX_TEXT_BYTES;
      const data = await extractEntryData(fh, entry, limit);
      totalBytes += data.length;
      if (totalBytes > MAX_TOTAL_BYTES) {
        throw new PackImportError('压缩包解压后体积过大，已取消导入。');
      }

      const charStage = path.resolve(stageDir, matchedId);
      const target = path.resolve(charStage, rel);
      if (!target.startsWith(charStage + path.sep)) {
        skipped++;
        continue;
      }
      await fs.mkdir(path.dirname(target), {recursive: true});
      await fs.writeFile(target, data);
      importedIds.add(matchedId);
    }

    if (!importedIds.size) {
      throw new PackImportError('没有在压缩包里找到可导入的 PNG 或配置文件。');
    }

    await fs.mkdir(packsDir, {recursive: true});
    const orderedIds = Object.keys(members).filter(id => importedIds.has(id));
    for (const id of orderedIds) {
      await copyTree(path.join(stageDir, id), path.join(packsDir, id));
    }

    return {
      imported: orderedIds,
      count: orderedIds.length,
      files,
      skipped,
      installed: await inspectInstalledPacks(packsDir)
    };
  } finally {
    await fh.close().catch(() => {});
    await fs.rm(stageDir, {recursive: true, force: true}).catch(() => {});
  }
}

async function downloadToFile(url, destFile, {fetchImpl = fetch, signal, onProgress, timeoutMs = 25000} = {}) {
  const controller = new AbortController();
  const onAbort = () => controller.abort(signal?.reason || new Error('cancelled'));
  if (signal) {
    if (signal.aborted) throw new PackImportError('已取消下载。', 499);
    signal.addEventListener('abort', onAbort, {once: true});
  }
  let timer;
  const resetTimer = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
  };
  let out;
  try {
    resetTimer();
    const res = await fetchImpl(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {'User-Agent': 'StarMates/2.2.1'}
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (!res.body) throw new Error('empty body');
    const total = Number(res.headers.get('content-length')) || 0;
    if (total > MAX_DOWNLOAD_BYTES) throw new PackImportError('远程文件体积超过限制。', 413);

    await fs.mkdir(path.dirname(destFile), {recursive: true});
    out = createWriteStream(destFile);
    const reader = res.body.getReader();
    let received = 0;
    let checkedMagic = false;
    let headBuf = Buffer.alloc(0);

    while (true) {
      resetTimer();
      const {done, value} = await reader.read();
      if (done) break;
      const chunk = Buffer.from(value.buffer, value.byteOffset, value.byteLength);
      if (!checkedMagic) {
        headBuf = Buffer.concat([headBuf, chunk]);
        if (headBuf.length >= 4) {
          checkedMagic = true;
          if (headBuf[0] !== 0x50 || headBuf[1] !== 0x4b) {
            throw new Error('not a zip stream');
          }
        }
      }
      received += chunk.length;
      if (received > MAX_DOWNLOAD_BYTES) throw new PackImportError('远程文件体积超过限制。', 413);
      if (!out.write(chunk)) {
        await new Promise((resolve, reject) => {
          out.once('drain', resolve);
          out.once('error', reject);
        });
      }
      onProgress?.({received, total});
    }
    if (!checkedMagic || received < 22) throw new Error('incomplete zip');
    await new Promise((resolve, reject) => {
      out.once('finish', resolve);
      out.once('error', reject);
      out.end();
    });
  } catch (e) {
    if (out) out.destroy();
    await fs.rm(destFile, {force: true}).catch(() => {});
    if (signal?.aborted) throw new PackImportError('已取消下载。', 499);
    if (e instanceof PackImportError) throw e;
    throw e;
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', onAbort);
  }
}

export async function downloadAndImportPack(packDef, packsDir, {fetchImpl = fetch, signal, onProgress} = {}) {
  const tmpZip = path.join(path.dirname(packsDir), `.pack-dl-${packDef.id}-${process.pid}-${crypto.randomBytes(4).toString('hex')}.zip`);
  try {
    let lastError;
    let usedSource = '';
    for (let i = 0; i < packDef.sources.length; i++) {
      const src = packDef.sources[i];
      if (signal?.aborted) throw new PackImportError('已取消下载。', 499);
      onProgress?.({stage: 'downloading', source: src.name, received: 0, total: 0, fallback: i > 0});
      try {
        await downloadToFile(src.url, tmpZip, {
          fetchImpl,
          signal,
          onProgress: ({received, total}) => onProgress?.({stage: 'downloading', source: src.name, received, total, fallback: i > 0})
        });
        usedSource = src.name;
        lastError = null;
        break;
      } catch (e) {
        if (signal?.aborted || (e instanceof PackImportError && e.status === 499)) throw new PackImportError('已取消下载。', 499);
        lastError = e;
      }
    }
    if (lastError) {
      throw new PackImportError(`下载 ${packDef.label} 失败（已尝试所有下载源），请检查网络后重试。`, 502);
    }
    if (signal?.aborted) throw new PackImportError('已取消下载。', 499);
    onProgress?.({stage: 'installing', source: usedSource});
    return await importCharacterPackZip(tmpZip, packsDir);
  } finally {
    await fs.rm(tmpZip, {force: true}).catch(() => {});
  }
}
