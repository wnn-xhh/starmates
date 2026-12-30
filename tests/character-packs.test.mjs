import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import {Readable} from 'node:stream';
import {importCharacterPackZip, inspectInstalledPacks, downloadAndImportPack, PackImportError} from '../src/character-packs.mjs';
import {officeService} from '../src/office-service.mjs';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;
  for (const {name, data, deflate = true} of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const raw = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
    const body = deflate ? zlib.deflateRawSync(raw) : raw;
    const method = deflate ? 8 : 0;
    const crc = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    localParts.push(local, nameBuf, body);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0x0800, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(body.length, 20);
    cd.writeUInt32LE(raw.length, 24);
    cd.writeUInt16LE(nameBuf.length, 28);
    cd.writeUInt32LE(offset, 42);
    cdParts.push(cd, nameBuf);

    offset += local.length + nameBuf.length + body.length;
  }
  const cdSize = cdParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, ...cdParts, eocd]);
}

const PNG_HEAD = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);

test('imports nested official pack zip, skips videos and unsafe entries, and merges packs', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'starmates-packs-'));
  const packsDir = path.join(tmp, 'characters');
  try {
    const zipA = path.join(tmp, 'packA.zip');
    await fs.writeFile(zipA, buildZip([
      {name: 'StarMates-Characters-2.1.0-A/characters/deepseek/manifest.json', data: '{"schemaVersion":1,"id":"deepseek"}'},
      {name: 'StarMates-Characters-2.1.0-A/characters/deepseek/portrait.png', data: PNG_HEAD, deflate: false},
      {name: 'StarMates-Characters-2.1.0-A/characters/deepseek/avatar.png', data: PNG_HEAD},
      {name: 'StarMates-Characters-2.1.0-A/characters/deepseek/motion/01/1.png', data: PNG_HEAD},
      {name: 'StarMates-Characters-2.1.0-A/characters/deepseek/bad.exe', data: 'MZ'},
      {name: 'StarMates-Characters-2.1.0-A/演示/deepseek.mp4', data: 'video'},
      {name: 'StarMates-Characters-2.1.0-A/characters/deepseek/../../escape.png', data: PNG_HEAD},
      {name: 'StarMates-Characters-2.1.0-A/characters/gpt/portrait.png', data: PNG_HEAD}
    ]));

    const resA = await importCharacterPackZip(zipA, packsDir);
    assert.deepEqual(resA.imported, ['gpt', 'deepseek']);
    assert.equal(resA.count, 2);
    assert.equal(resA.files, 5);
    assert.equal(resA.skipped, 2);
    assert.deepEqual(resA.installed.deepseek.sort(), ['avatar.png', 'manifest.json', 'portrait.png']);
    assert.deepEqual(resA.installed.gpt, ['portrait.png']);
    await assert.rejects(() => fs.stat(path.join(packsDir, 'deepseek', 'bad.exe')));
    await assert.rejects(() => fs.stat(path.join(tmp, 'escape.png')));

    // Single-character root manifest zip merges without overwriting existing members
    const zipB = path.join(tmp, 'grok-single.zip');
    await fs.writeFile(zipB, buildZip([
      {name: 'manifest.json', data: '{"schemaVersion":1,"id":"grok"}'},
      {name: 'avatar.png', data: PNG_HEAD}
    ]));
    const resB = await importCharacterPackZip(zipB, packsDir);
    assert.deepEqual(resB.imported, ['grok']);
    const installed = await inspectInstalledPacks(packsDir);
    assert.deepEqual(Object.keys(installed).sort(), ['deepseek', 'gpt', 'grok']);
  } finally {
    await fs.rm(tmp, {recursive: true, force: true});
  }
});

test('rejects invalid zips and archives without recognizable characters', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'starmates-packs-bad-'));
  const packsDir = path.join(tmp, 'characters');
  try {
    const notZip = path.join(tmp, 'not.zip');
    await fs.writeFile(notZip, 'hello world');
    await assert.rejects(() => importCharacterPackZip(notZip, packsDir), PackImportError);

    const emptyPack = path.join(tmp, 'other.zip');
    await fs.writeFile(emptyPack, buildZip([{name: 'readme.txt', data: 'hi'}]));
    await assert.rejects(() => importCharacterPackZip(emptyPack, packsDir), PackImportError);
  } finally {
    await fs.rm(tmp, {recursive: true, force: true});
  }
});

test('officeService /api/pet/packs/import imports zip and bumps packsVersion', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'starmates-route-'));
  const service = await officeService(tmp, () => {}, false);
  try {
    const zipBuf = buildZip([
      {name: 'characters/claude/manifest.json', data: '{"schemaVersion":1,"id":"claude"}'},
      {name: 'characters/claude/portrait.png', data: PNG_HEAD}
    ]);
    const req = Readable.from([zipBuf]);
    req.method = 'POST';
    req.headers = {origin: 'http://127.0.0.1:4317', 'content-type': 'application/zip'};
    const url = new URL('http://127.0.0.1:4317/api/pet/packs/import');
    let status = 0, payload = '';
    await service.route(req, {}, url, (code, _type, body) => { status = code; payload = body; });
    assert.equal(status, 200);
    const data = JSON.parse(payload);
    assert.equal(data.ok, true);
    assert.deepEqual(data.imported, ['claude']);
    assert.equal(data.packsVersion, 2);
    assert.deepEqual(data.installed.claude.sort(), ['manifest.json', 'portrait.png']);
  } finally {
    await service.close();
    await fs.rm(tmp, {recursive: true, force: true});
  }
});

test('downloadAndImportPack falls back when primary returns HTML and supports cancellation', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'starmates-dl-'));
  const packsDir = path.join(tmp, 'characters');
  try {
    const zipBuf = buildZip([
      {name: 'characters/deepseek/manifest.json', data: '{"schemaVersion":1,"id":"deepseek"}'},
      {name: 'characters/deepseek/portrait.png', data: PNG_HEAD}
    ]);
    const packDef = {
      id: 'a',
      label: '角色包 A',
      sources: [
        {name: 'Primary', url: 'https://primary.test/a.zip'},
        {name: 'Fallback', url: 'https://fallback.test/a.zip'}
      ]
    };
    const seenSources = [];
    const fetchMock = async (url) => {
      if (url.includes('primary')) {
        return new Response('<html>login required</html>', {status: 200, headers: {'content-type': 'text/html'}});
      }
      return new Response(zipBuf, {status: 200, headers: {'content-length': String(zipBuf.length)}});
    };
    const result = await downloadAndImportPack(packDef, packsDir, {
      fetchImpl: fetchMock,
      onProgress: (p) => seenSources.push(`${p.stage}:${p.source}`)
    });
    assert.deepEqual(result.imported, ['deepseek']);
    assert.ok(seenSources.includes('downloading:Primary'));
    assert.ok(seenSources.includes('downloading:Fallback'));
    assert.ok(seenSources.includes('installing:Fallback'));

    const ac = new AbortController();
    ac.abort();
    await assert.rejects(
      () => downloadAndImportPack(packDef, packsDir, {fetchImpl: fetchMock, signal: ac.signal}),
      (e) => e instanceof PackImportError && e.status === 499
    );
  } finally {
    await fs.rm(tmp, {recursive: true, force: true});
  }
});
