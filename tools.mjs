import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFile, spawn} from 'node:child_process';
import {promisify} from 'node:util';

const run = promisify(execFile);

export const TOOL_CATEGORIES = {
  ide: 'AI 编辑器',
  cli: '命令行',
  desktop: '桌面应用',
  extension: '编辑器扩展'
};

export const TOOL_CATALOG = [
  {
    name: 'Antigravity',
    vendor: 'Google',
    category: 'ide',
    summary: 'Google 推出的 Agent 优先 AI 开发平台与智能 IDE',
    downloadUrl: 'https://antigravity.google/',
    appPatterns: [/^Antigravity/i, /^Google Antigravity/i],
    exePaths: ['{local}/Programs/Antigravity/Antigravity.exe', '{local}/Antigravity/Antigravity.exe', '{pf}/Antigravity/Antigravity.exe'],
    cli: ['antigravity', 'agy'],
    probes: ['{roaming}/Antigravity', '{home}/.gemini/antigravity', '{home}/.gemini/antigravity-ide']
  },
  {
    name: 'Cursor',
    vendor: 'Anysphere',
    category: 'ide',
    summary: '主流 AI 代码编辑器，深度集成多模型补全与 Agent 编程',
    downloadUrl: 'https://cursor.com/downloads',
    appPatterns: [/^Cursor/i],
    exePaths: ['{local}/Programs/cursor/Cursor.exe', '{pf}/cursor/Cursor.exe'],
    cli: ['cursor', 'cursor-agent'],
    probes: ['{home}/.cursor', '{roaming}/Cursor']
  },
  {
    name: 'Claude Code',
    vendor: 'Anthropic',
    category: 'cli',
    summary: 'Anthropic 官方终端编程 Agent，支持仓库级理解与自动化执行',
    downloadUrl: 'https://claude.com/product/claude-code',
    cli: ['claude'],
    probes: ['{claude}']
  },
  {
    name: 'Codex',
    vendor: 'OpenAI',
    category: 'cli',
    summary: 'OpenAI 官方命令行编程代理，支持多轮代码修改与命令执行',
    downloadUrl: 'https://openai.com/codex/',
    cli: ['codex'],
    probes: ['{codex}']
  },
  {
    name: 'TRAE',
    vendor: '字节跳动',
    category: 'ide',
    summary: '字节跳动推出的 AI 原生 IDE，内置 Builder 与多模型协作',
    downloadUrl: 'https://www.trae.cn/download',
    appPatterns: [/^Trae/i],
    exePaths: ['{local}/Programs/Trae CN/Trae CN.exe', '{local}/Programs/Trae/Trae.exe', '{pf}/Trae CN/Trae CN.exe', '{pf}/Trae/Trae.exe'],
    cli: ['trae', 'trae-cn'],
    probes: ['{home}/.trae-cn', '{home}/.trae', '{roaming}/Trae CN', '{roaming}/Trae']
  },
  {
    name: 'Windsurf',
    vendor: 'Codeium',
    category: 'ide',
    summary: '具备 Cascade 智能流式协作能力的 AI 代码编辑器',
    downloadUrl: 'https://windsurf.com/download',
    appPatterns: [/^Windsurf/i],
    exePaths: ['{local}/Programs/Windsurf/Windsurf.exe', '{pf}/Windsurf/Windsurf.exe'],
    cli: ['windsurf'],
    probes: ['{roaming}/Windsurf', '{home}/.windsurf']
  },
  {
    name: 'Qoder',
    vendor: '阿里巴巴',
    category: 'ide',
    summary: '新一代 AI 编程与智能体工作平台，支持 Quest 自主任务',
    downloadUrl: 'https://qoder.com/download',
    appPatterns: [/^Qoder/i],
    exePaths: ['{local}/Programs/Qoder CN/Qoder CN.exe', '{local}/Programs/Qoder/Qoder.exe', '{pf}/Qoder CN/Qoder CN.exe', '{pf}/Qoder/Qoder.exe'],
    cli: ['qoder', 'qodercli'],
    probes: ['{home}/.qoder-cn', '{home}/.qoder', '{roaming}/com.qodercn.app.stable']
  },
  {
    name: 'Kiro',
    vendor: 'AWS',
    category: 'ide',
    summary: 'AWS 推出的规范驱动（Spec-driven）AI 开发 IDE',
    downloadUrl: 'https://kiro.dev/downloads/',
    appPatterns: [/^Kiro/i],
    exePaths: ['{local}/Programs/Kiro/Kiro.exe', '{pf}/Kiro/Kiro.exe'],
    cli: ['kiro', 'kiro-cli'],
    probes: ['{home}/.kiro', '{roaming}/Kiro']
  },
  {
    name: 'WorkBuddy',
    vendor: '腾讯',
    category: 'desktop',
    summary: '一站式 AI 办公与编程智能体桌面工作台',
    downloadUrl: 'https://www.codebuddy.cn/',
    appPatterns: [/^WorkBuddy/i],
    exePaths: ['{local}/Programs/WorkBuddy/WorkBuddy.exe', '{pf}/WorkBuddy/WorkBuddy.exe'],
    cli: ['workbuddy'],
    probes: ['{home}/.workbuddy', '{home}/.workbuddy-ai']
  },
  {
    name: 'OpenCode',
    vendor: 'OpenCode',
    category: 'cli',
    summary: '开源多模型终端与桌面编程 Agent，支持自定义模型接入',
    downloadUrl: 'https://opencode.ai/download',
    appPatterns: [/^OpenCode/i],
    exePaths: ['{local}/Programs/OpenCode/OpenCode.exe'],
    cli: ['opencode'],
    probes: ['{home}/.local/share/opencode', '{home}/.config/opencode']
  },
  {
    name: 'Gemini CLI',
    vendor: 'Google',
    category: 'cli',
    summary: 'Google 官方开源终端 AI Agent，直接调用 Gemini 模型工作',
    downloadUrl: 'https://github.com/google-gemini/gemini-cli',
    cli: ['gemini'],
    probes: ['{home}/.gemini/tmp']
  },
  {
    name: 'Claude 桌面版',
    vendor: 'Anthropic',
    category: 'desktop',
    summary: 'Anthropic 官方桌面客户端，支持 MCP 工具与本地协作',
    downloadUrl: 'https://claude.ai/download',
    appPatterns: [/^Claude$/i, /^Claude Desktop/i],
    exePaths: ['{local}/AnthropicClaude/claude.exe', '{local}/Programs/Claude/Claude.exe'],
    probes: ['{roaming}/Claude']
  },
  {
    name: 'Gemini 桌面版',
    vendor: 'Google',
    category: 'desktop',
    summary: 'Google Gemini 桌面客户端应用',
    downloadUrl: 'https://gemini.google.com/',
    appPatterns: [/^Google Gemini/i, /^Gemini$/i],
    exePaths: ['{local}/Google/Gemini/Gemini.exe', '{local}/Programs/Gemini/Gemini.exe'],
    probes: ['{roaming}/gemini', '{local}/Google/Gemini']
  },
  {
    name: 'Cherry Studio',
    vendor: 'CherryHQ',
    category: 'desktop',
    summary: '开源多模型 AI 桌面客户端，支持知识库、助手与 MCP',
    downloadUrl: 'https://cherry-ai.com/download',
    appPatterns: [/^Cherry Studio/i],
    exePaths: ['{local}/Programs/Cherry Studio/Cherry Studio.exe', '{pf}/Cherry Studio/Cherry Studio.exe'],
    probes: ['{roaming}/CherryStudio', '{home}/.cherrystudio']
  },
  {
    name: 'DeepSeek Harness',
    vendor: 'DeepSeek',
    category: 'desktop',
    summary: 'DeepSeek 开源智能体运行框架与桌面工作台',
    downloadUrl: 'https://www.deepseek.com/',
    appPatterns: [/^DeepSeek Harness/i, /^dsh-desktop/i],
    exePaths: ['{local}/Programs/DeepSeek Harness/DeepSeek Harness.exe'],
    cli: ['dsh'],
    probes: ['{home}/.dsh', '{roaming}/@deepseek-ai/dsh-desktop']
  },
  {
    name: 'MiniMax Agent',
    vendor: 'MiniMax',
    category: 'desktop',
    summary: 'MiniMax 多模态智能体工作台，支持长程任务与多工具协作',
    downloadUrl: 'https://agent.minimaxi.com/',
    appPatterns: [/^MiniMax/i, /^Mavis/i],
    exePaths: ['{local}/Programs/MiniMax/MiniMax.exe', '{local}/Programs/MiniMax Agent/MiniMax Agent.exe'],
    cli: ['mavis'],
    probes: ['{home}/.minimax', '{home}/.mavis', '{roaming}/MiniMax']
  },
  {
    name: 'ZCode',
    vendor: '智谱 AI',
    category: 'desktop',
    summary: '智谱 GLM 驱动的智能编程与 Agent 桌面工具',
    downloadUrl: 'https://zcode.net.cn/',
    appPatterns: [/^ZCode/i],
    exePaths: ['{local}/Programs/ZCode/ZCode.exe', '{pf}/ZCode/ZCode.exe'],
    cli: ['zcode'],
    probes: ['{home}/.zcode', '{roaming}/ZCode']
  },
  {
    name: 'Grok Agent',
    vendor: 'xAI',
    category: 'cli',
    summary: '基于 xAI Grok 模型的终端智能体与实时检索编程助手',
    downloadUrl: 'https://x.ai/',
    cli: ['grok'],
    probes: ['{home}/.grok']
  },
  {
    name: 'Qwen Agent',
    vendor: '阿里通义',
    category: 'cli',
    summary: '通义千问开源命令行与代码智能体工具',
    downloadUrl: 'https://qwenlm.github.io/qwen-code-docs/',
    cli: ['qwen'],
    probes: ['{home}/.qwen-agent', '{home}/.qwen']
  },
  {
    name: 'Kimi Work',
    vendor: '月之暗面',
    category: 'desktop',
    summary: 'Kimi 本地桌面智能体与命令行助手',
    downloadUrl: 'https://www.kimi.com/',
    appPatterns: [/^Kimi/i],
    exePaths: ['{local}/Programs/Kimi/Kimi.exe', '{local}/Programs/Kimi Work/Kimi Work.exe'],
    cli: ['kimi'],
    probes: ['{home}/.kimi-work']
  },
  {
    name: '豆包',
    vendor: '字节跳动',
    category: 'desktop',
    summary: '字节跳动官方 AI 桌面助手，支持划词、写作与语音对话',
    downloadUrl: 'https://www.doubao.com/download/desktop',
    appPatterns: [/^豆包/, /^Doubao/i],
    exePaths: ['{local}/Doubao/Doubao.exe', '{local}/Programs/Doubao/Doubao.exe', '{pf}/Doubao/Doubao.exe'],
    probes: ['{home}/.doubao', '{roaming}/Doubao']
  },
  {
    name: 'Chatbox',
    vendor: 'Chatbox',
    category: 'desktop',
    summary: '轻量跨平台 AI 桌面客户端，支持主流 API 与本地模型',
    downloadUrl: 'https://chatboxai.app/',
    appPatterns: [/^Chatbox/i],
    exePaths: ['{local}/Programs/chatbox/Chatbox.exe', '{pf}/Chatbox/Chatbox.exe'],
    probes: ['{roaming}/xyz.chatboxapp.app']
  },
  {
    name: 'GitHub Copilot',
    vendor: 'GitHub',
    category: 'extension',
    summary: 'GitHub 官方 AI 编程搭档，提供 IDE 扩展与 Copilot CLI',
    downloadUrl: 'https://github.com/features/copilot',
    cli: ['copilot'],
    extensions: ['github.copilot', 'github.copilot-chat'],
    probes: ['{home}/.copilot', '{roaming}/Code/User/globalStorage/github.copilot-chat']
  },
  {
    name: 'Cline',
    vendor: 'Cline',
    category: 'extension',
    summary: '开源自主编程 IDE 扩展，支持读写文件、终端执行与 MCP',
    downloadUrl: 'https://cline.bot/',
    cli: ['cline'],
    extensions: ['saoudrizwan.claude-dev'],
    probes: ['{home}/.cline', '{roaming}/Code/User/globalStorage/saoudrizwan.claude-dev']
  },
  {
    name: 'Roo Code',
    vendor: 'Roo Code',
    category: 'extension',
    summary: '多角色模式驱动的开源 VS Code 智能编程扩展',
    downloadUrl: 'https://roocode.com/',
    extensions: ['rooveterinaryinc.roo-cline'],
    probes: ['{roaming}/Code/User/globalStorage/rooveterinaryinc.roo-cline']
  },
  {
    name: 'Kilo Code',
    vendor: 'Kilo Code',
    category: 'extension',
    summary: '融合架构、编码与调试工作流的开源 AI 编程扩展',
    downloadUrl: 'https://kilocode.ai/',
    cli: ['kilo', 'kilocode'],
    extensions: ['kilocode.kilo-code'],
    probes: ['{home}/.kilocode', '{roaming}/Code/User/globalStorage/kilocode.kilo-code']
  },
  {
    name: 'Continue',
    vendor: 'Continue',
    category: 'extension',
    summary: '开源可定制 AI 代码助手扩展，支持自由接入任意模型',
    downloadUrl: 'https://www.continue.dev/',
    cli: ['cn'],
    extensions: ['continue.continue'],
    probes: ['{home}/.continue']
  },
  {
    name: 'CodeBuddy',
    vendor: '腾讯云',
    category: 'extension',
    summary: '腾讯云 AI 代码助手，提供 IDE 插件与智能研发能力',
    downloadUrl: 'https://cloud.tencent.com/product/codebuddy',
    appPatterns: [/^CodeBuddy/i],
    exePaths: ['{local}/Programs/CodeBuddy/CodeBuddy.exe'],
    cli: ['codebuddy'],
    extensions: ['tencent-cloud.coding-copilot'],
    probes: ['{home}/.codebuddy', '{local}/CodeBuddyExtension']
  },
  {
    name: 'JetBrains Junie',
    vendor: 'JetBrains',
    category: 'ide',
    summary: 'JetBrains 官方编程 Agent，深度集成 IntelliJ 系列 IDE',
    downloadUrl: 'https://www.jetbrains.com/junie/',
    cli: ['junie'],
    probes: ['{home}/.junie']
  },
  {
    name: 'Accio',
    vendor: 'Alibaba',
    category: 'desktop',
    summary: 'AI 商业研究与全球供应链智能体桌面工具',
    downloadUrl: 'https://www.accio.com/',
    appPatterns: [/^Accio/i],
    exePaths: ['{local}/Programs/Accio/Accio.exe'],
    probes: ['{home}/.accio', '{roaming}/Accio']
  },
  {
    name: 'OpenClaw',
    vendor: 'OpenClaw',
    category: 'cli',
    summary: '开源本地自主 AI 助理与自动化 Agent 框架',
    downloadUrl: 'https://openclaw.ai/',
    cli: ['openclaw'],
    probes: ['{home}/.openclaw']
  },
  {
    name: 'Aider',
    vendor: 'Aider',
    category: 'cli',
    summary: '广受欢迎的开源终端 AI 结对编程工具，原生集成 Git',
    downloadUrl: 'https://aider.chat/',
    cli: ['aider'],
    probes: ['{home}/.aider.conf.yml', '{home}/.aider']
  },
  {
    name: 'Goose',
    vendor: 'AAIF / Block',
    category: 'cli',
    summary: '开源可扩展本地开发者 Agent，支持桌面与命令行模式',
    downloadUrl: 'https://github.com/aaif-goose/goose',
    appPatterns: [/^Goose/i],
    exePaths: ['{local}/Programs/Goose/Goose.exe'],
    cli: ['goose'],
    probes: ['{home}/.config/goose']
  },
  {
    name: 'Factory Droid',
    vendor: 'Factory AI',
    category: 'cli',
    summary: 'Factory AI 推出的软件工程自主执行终端代理',
    downloadUrl: 'https://factory.ai/',
    cli: ['droid'],
    probes: ['{home}/.factory']
  },
  {
    name: 'Amp',
    vendor: 'Amp / Sourcegraph',
    category: 'cli',
    summary: '高自主度前沿 AI 编程代理与终端开发环境',
    downloadUrl: 'https://ampcode.com/',
    cli: ['amp'],
    probes: ['{home}/.config/amp']
  },
  {
    name: 'Hermes Agent',
    vendor: 'Nous Research',
    category: 'cli',
    summary: 'Nous Research 推出的开源多步推理智能体工具',
    downloadUrl: 'https://github.com/NousResearch/hermes-agent',
    cli: ['hermes'],
    probes: ['{home}/.hermes']
  },
  {
    name: 'Docker Agent (cagent)',
    vendor: 'Docker',
    category: 'cli',
    summary: 'Docker 推出的多智能体声明式运行框架',
    downloadUrl: 'https://docs.docker.com/ai/cagent/',
    cli: ['cagent'],
    probes: ['{home}/.config/cagent']
  }
];

const EDITOR_HOSTS = [
  {dir: '.vscode', label: 'VS Code', cli: ['code'], exePaths: ['{local}/Programs/Microsoft VS Code/Code.exe', '{pf}/Microsoft VS Code/Code.exe']},
  {dir: '.cursor', label: 'Cursor', cli: ['cursor'], exePaths: ['{local}/Programs/cursor/Cursor.exe', '{pf}/cursor/Cursor.exe']},
  {dir: '.windsurf', label: 'Windsurf', cli: ['windsurf'], exePaths: ['{local}/Programs/Windsurf/Windsurf.exe', '{pf}/Windsurf/Windsurf.exe']},
  {dir: '.trae-cn', label: 'TRAE', cli: ['trae-cn', 'trae'], exePaths: ['{local}/Programs/Trae CN/Trae CN.exe', '{local}/Programs/Trae/Trae.exe']}
];

let registryCache = [];
let registryAt = 0;

async function queryWindowsApps(force = false) {
  if (process.platform !== 'win32') return [];
  if (!force && Date.now() - registryAt < 300000) return registryCache;
  const script = "$ErrorActionPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' | Where-Object DisplayName | Select-Object DisplayName,InstallLocation,DisplayIcon,UninstallString | ConvertTo-Json -Compress";
  try {
    const {stdout} = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {windowsHide: true, timeout: 10000, maxBuffer: 2e6});
    const parsed = JSON.parse(stdout.replace(/^\uFEFF/, '') || '[]');
    registryCache = Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    registryCache = [];
  }
  registryAt = Date.now();
  return registryCache;
}

function expandPath(tpl, env) {
  return tpl
    .replace('{home}', env.home)
    .replace('{roaming}', env.roaming)
    .replace('{local}', env.local)
    .replace('{pf}', env.pf)
    .replace('{codex}', env.codex)
    .replace('{claude}', env.claude);
}

function resolveCommandMap(pathEnv) {
  const map = new Map();
  const extOrder = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', '.ps1', ''] : [''];
  for (const dir of new Set((pathEnv || '').split(path.delimiter).filter(Boolean))) {
    let items;
    try { items = fs.readdirSync(dir, {withFileTypes: true}); } catch { continue; }
    for (const item of items) {
      if (!item.isFile() && !item.isSymbolicLink()) continue;
      const lower = item.name.toLowerCase();
      const ext = path.extname(lower);
      if (process.platform === 'win32' && !extOrder.includes(ext)) continue;
      const base = ext ? lower.slice(0, -ext.length) : lower;
      const full = path.join(dir, item.name);
      const rank = extOrder.indexOf(ext);
      const prev = map.get(base);
      if (!prev || rank < prev.rank) map.set(base, {path: full, name: base, rank});
    }
  }
  return map;
}

function findMainExeInDir(dir, hint = '') {
  if (!dir || !fs.existsSync(dir)) return '';
  const skip = /unins|update|helper|crash|setup|elevate|squirrel/i;
  const pick = list => {
    const exes = list.filter(f => f.isFile() && /\.exe$/i.test(f.name) && !skip.test(f.name));
    if (!exes.length) return '';
    if (hint) {
      const h = hint.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, '');
      const exact = exes.find(f => f.name.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, '').includes(h));
      if (exact) return exact.name;
    }
    return exes[0].name;
  };
  try {
    const entries = fs.readdirSync(dir, {withFileTypes: true});
    const direct = pick(entries);
    if (direct) return path.join(dir, direct);
    for (const sub of entries) {
      if (sub.isDirectory() && /^app[-_.\d]/i.test(sub.name)) {
        const subDir = path.join(dir, sub.name);
        const nested = pick(fs.readdirSync(subDir, {withFileTypes: true}));
        if (nested) return path.join(subDir, nested);
      }
    }
  } catch {}
  return '';
}

function extractExeFromRegistry(app, hint = '') {
  if (!app) return '';
  const dirs = [];
  if (typeof app.DisplayIcon === 'string' && app.DisplayIcon.trim()) {
    const cleaned = app.DisplayIcon.trim().replace(/^"|"$/g, '').replace(/,-?\d+$/, '').trim();
    if (/\.exe$/i.test(cleaned) && !/unins/i.test(path.basename(cleaned)) && fs.existsSync(cleaned)) {
      return cleaned;
    }
    if (cleaned) dirs.push(path.dirname(cleaned));
  }
  if (typeof app.InstallLocation === 'string' && app.InstallLocation.trim()) {
    dirs.push(app.InstallLocation.trim().replace(/^"|"$/g, ''));
  }
  if (typeof app.UninstallString === 'string' && app.UninstallString.trim()) {
    const m = app.UninstallString.trim().match(/^"([^"]+\.exe)"|^([^\s]+\.exe)/i);
    if (m) dirs.push(path.dirname(m[1] || m[2]));
  }
  for (const dir of new Set(dirs.filter(Boolean))) {
    const found = findMainExeInDir(dir, hint);
    if (found) return found;
  }
  return '';
}

function scanEditorExtensions(home) {
  const byExtension = new Map();
  for (const host of EDITOR_HOSTS) {
    const extDir = path.join(home, host.dir, 'extensions');
    let entries;
    try { entries = fs.readdirSync(extDir); } catch { continue; }
    for (const entry of entries) {
      const id = entry.toLowerCase().replace(/-\d+\..*$/, '');
      if (!byExtension.has(id)) byExtension.set(id, []);
      const list = byExtension.get(id);
      if (!list.includes(host)) list.push(host);
    }
  }
  return byExtension;
}

function findHostLaunch(host, env, cmdMap) {
  for (const tpl of host.exePaths || []) {
    const p = expandPath(tpl, env);
    if (fs.existsSync(p)) return {kind: 'app', target: p, label: `在 ${host.label} 中打开`};
  }
  for (const cmd of host.cli || []) {
    const hit = cmdMap.get(cmd);
    if (hit) return {kind: 'gui-cli', target: hit.path, command: cmd, label: `在 ${host.label} 中打开`};
  }
  return null;
}

function resolveToolTarget(spec, env, apps, cmdMap, extMap) {
  let exe = '';
  let registered = false;
  if (spec.appPatterns?.length) {
    const matched = apps.find(a => typeof a?.DisplayName === 'string' && spec.appPatterns.some(re => re.test(a.DisplayName)));
    if (matched) {
      registered = true;
      exe = extractExeFromRegistry(matched, spec.name);
    }
  }
  if (!exe && spec.exePaths?.length) {
    for (const tpl of spec.exePaths) {
      const candidate = expandPath(tpl, env);
      if (fs.existsSync(candidate)) {
        exe = candidate;
        break;
      }
    }
  }

  let cliHit = null;
  for (const cmd of spec.cli || []) {
    const hit = cmdMap.get(cmd);
    if (hit) {
      cliHit = hit;
      break;
    }
  }

  let extHost = null;
  for (const extId of spec.extensions || []) {
    const hosts = extMap.get(extId);
    if (hosts?.length) {
      extHost = hosts[0];
      break;
    }
  }

  const hasData = (spec.probes || []).some(tpl => fs.existsSync(expandPath(tpl, env)));
  const installed = Boolean(exe || registered || cliHit || extHost);

  let launch = null;
  if (exe) {
    launch = {kind: 'app', target: exe, label: '打开应用'};
  } else if (cliHit) {
    const guiLike = spec.category === 'ide' && ['cursor', 'trae', 'trae-cn', 'windsurf', 'qoder', 'kiro', 'antigravity'].includes(cliHit.name);
    launch = guiLike
      ? {kind: 'gui-cli', target: cliHit.path, command: cliHit.name, label: '打开应用'}
      : {kind: 'cli', target: cliHit.path, command: cliHit.name, label: '终端打开'};
  } else if (extHost) {
    launch = findHostLaunch(extHost, env, cmdMap);
  }

  const evidence = [
    exe || registered ? '桌面程序' : '',
    cliHit ? `命令行 (${cliHit.name})` : '',
    extHost ? `${extHost.label} 扩展` : '',
    hasData ? '已有本地数据' : ''
  ].filter(Boolean);

  return {
    name: spec.name,
    vendor: spec.vendor,
    category: spec.category,
    categoryLabel: TOOL_CATEGORIES[spec.category] || spec.category,
    summary: spec.summary,
    downloadUrl: spec.downloadUrl,
    installed,
    hasData,
    canLaunch: Boolean(launch),
    launchKind: launch?.kind || '',
    launchLabel: launch?.label || '',
    evidence,
    _launch: launch
  };
}

function buildEnv(options = {}) {
  const home = options.home || os.homedir();
  return {
    home,
    roaming: options.roaming || process.env.APPDATA || path.join(home, '.config'),
    local: options.local || process.env.LOCALAPPDATA || home,
    pf: options.pf || process.env.ProgramFiles || 'C:\\Program Files',
    codex: options.codex || process.env.CODEX_HOME || path.join(home, '.codex'),
    claude: options.claude || process.env.CLAUDE_CONFIG_DIR || path.join(home, '.claude')
  };
}

export async function detectTools(options = {}) {
  const env = buildEnv(options);
  const apps = options.apps ?? await queryWindowsApps(Boolean(options.refresh));
  const cmdMap = options.commandMap ?? resolveCommandMap(options.pathEnv ?? process.env.PATH);
  const extMap = options.extensionMap ?? scanEditorExtensions(env.home);
  return TOOL_CATALOG.map(spec => {
    const resolved = resolveToolTarget(spec, env, apps, cmdMap, extMap);
    const {_launch, ...pub} = resolved;
    return pub;
  });
}

export async function launchTool(name, options = {}) {
  const spec = TOOL_CATALOG.find(item => item.name === name);
  if (!spec) {
    const err = new Error('不支持打开未知工具。');
    err.status = 400;
    throw err;
  }
  const env = buildEnv(options);
  const apps = options.apps ?? await queryWindowsApps(false);
  const cmdMap = options.commandMap ?? resolveCommandMap(options.pathEnv ?? process.env.PATH);
  const extMap = options.extensionMap ?? scanEditorExtensions(env.home);
  const resolved = resolveToolTarget(spec, env, apps, cmdMap, extMap);
  const launch = resolved._launch;
  if (!launch) {
    const err = new Error(`未在本机检测到可启动的 ${spec.name}，请先从官网下载安装。`);
    err.status = 404;
    throw err;
  }

  const spawnImpl = options.spawnImpl || spawn;
  const platform = options.platform || process.platform;
  const startSpawn = (file, args, opts = {}) => {
    const child = spawnImpl(file, args, {detached: true, stdio: 'ignore', ...opts});
    child?.unref?.();
  };

  if (launch.kind === 'app') {
    startSpawn(launch.target, [], {windowsHide: false});
    return {ok: true, name: spec.name, kind: 'app', message: `正在打开 ${spec.name}`};
  }

  if (launch.kind === 'gui-cli') {
    if (platform === 'win32' && /\.(cmd|bat)$/i.test(launch.target)) {
      startSpawn('cmd.exe', ['/d', '/c', launch.target], {windowsHide: true});
    } else {
      startSpawn(launch.target, [], {windowsHide: false});
    }
    return {ok: true, name: spec.name, kind: 'gui-cli', message: `正在打开 ${spec.name}`};
  }

  // CLI tool: open an interactive terminal window running the command.
  if (platform === 'win32') {
    const wt = cmdMap.get('wt');
    const safeTitle = spec.name.replace(/["&|<>^]/g, '');
    if (wt) {
      startSpawn(wt.path, ['new-tab', '--title', safeTitle, 'cmd.exe', '/k', launch.command], {windowsHide: false});
    } else {
      startSpawn('cmd.exe', ['/c', 'start', safeTitle, 'cmd.exe', '/k', launch.command], {windowsHide: false});
    }
    return {ok: true, name: spec.name, kind: 'cli', message: `已在终端中启动 ${spec.name}`};
  }

  const err = new Error(`当前系统暂不支持自动拉起命令行工具，请在终端运行：${launch.command}`);
  err.status = 400;
  throw err;
}
