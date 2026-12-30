import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {TOOL_CATALOG, detectTools, launchTool} from '../src/tools.mjs';
import {toolIcon} from '../public/tool-icons.js';

test('every catalog tool has a valid official URL and a local downloaded icon file', async () => {
  for (const item of TOOL_CATALOG) {
    assert.match(item.downloadUrl, /^https:\/\//, `missing https url for ${item.name}`);
    const html = toolIcon(item.name);
    const m = /src="\/tool-icons\/([^"]+)"/.exec(html);
    assert.ok(m, `missing local official icon for ${item.name}`);
    const stat = await fs.stat(path.join(process.cwd(), 'public', 'tool-icons', m[1]));
    assert.ok(stat.isFile() && stat.size > 100, `icon file invalid for ${item.name}`);
  }
});

test('detectTools identifies desktop apps (including ico DisplayIcon), CLI commands and extensions', async t => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'starmates-tools-'));
  t.after(() => fs.rm(tmp, {recursive: true, force: true}));

  const doubaoDir = path.join(tmp, 'Doubao');
  await fs.mkdir(doubaoDir, {recursive: true});
  const doubaoExe = path.join(doubaoDir, 'Doubao.exe');
  const doubaoIco = path.join(doubaoDir, 'icon.ico');
  await fs.writeFile(doubaoExe, 'MZ');
  await fs.writeFile(doubaoIco, 'ICO');

  const extDir = path.join(tmp, '.vscode', 'extensions', 'saoudrizwan.claude-dev-3.0.0');
  await fs.mkdir(extDir, {recursive: true});

  const cmdMap = new Map([
    ['codex', {name: 'codex', path: 'C:\\bin\\codex.cmd', rank: 1}],
    ['code', {name: 'code', path: 'C:\\bin\\code.cmd', rank: 1}],
    ['wt', {name: 'wt', path: 'C:\\bin\\wt.exe', rank: 0}]
  ]);

  const apps = [{DisplayName: '豆包', DisplayIcon: `"${doubaoIco}"`, InstallLocation: ''}];
  const opts = {home: tmp, roaming: tmp, local: tmp, pf: tmp, codex: path.join(tmp, '.codex'), claude: path.join(tmp, '.claude'), apps, commandMap: cmdMap};
  const list = await detectTools(opts);

  const doubao = list.find(x => x.name === '豆包');
  assert.equal(doubao.installed, true);
  assert.equal(doubao.canLaunch, true);
  assert.equal(doubao.launchKind, 'app');

  const codex = list.find(x => x.name === 'Codex');
  assert.equal(codex.installed, true);
  assert.equal(codex.canLaunch, true);
  assert.equal(codex.launchKind, 'cli');

  const cline = list.find(x => x.name === 'Cline');
  assert.equal(cline.installed, true);
  assert.equal(cline.canLaunch, true);
  assert.equal(cline.launchLabel, '在 VS Code 中打开');

  const kiro = list.find(x => x.name === 'Kiro');
  assert.equal(kiro.installed, false);
  assert.equal(kiro.canLaunch, false);

  const spawned = [];
  const spawnMock = (file, args) => { spawned.push([file, args]); return {unref() {}}; };
  await launchTool('豆包', {...opts, spawnImpl: spawnMock, platform: 'win32'});
  assert.equal(spawned[0][0], doubaoExe);

  await launchTool('Codex', {...opts, spawnImpl: spawnMock, platform: 'win32'});
  assert.equal(spawned[1][0], 'C:\\bin\\wt.exe');
  assert.deepEqual(spawned[1][1].slice(-2), ['/k', 'codex']);

  await assert.rejects(() => launchTool('UnknownTool', {...opts, spawnImpl: spawnMock}), e => e.status === 400);
  await assert.rejects(() => launchTool('Kiro', {...opts, spawnImpl: spawnMock}), e => e.status === 404);
});
