// Official icons downloaded from each tool's website (stored locally under public/tool-icons/).
const ICON_FILES = {
  Antigravity: 'antigravity.svg',
  Cursor: 'cursor.svg',
  'Claude Code': 'claude-code.svg',
  Codex: 'codex.svg',
  TRAE: 'trae.png',
  Windsurf: 'windsurf.svg',
  Qoder: 'qoder.svg',
  Kiro: 'kiro.svg',
  WorkBuddy: 'workbuddy.svg',
  OpenCode: 'opencode.png',
  'Gemini CLI': 'gemini-cli.png',
  'Claude 桌面版': 'claude.svg',
  'Gemini 桌面版': 'gemini.png',
  'Cherry Studio': 'cherry-studio.png',
  'DeepSeek Harness': 'deepseek-harness.ico',
  'MiniMax Agent': 'minimax-agent.png',
  ZCode: 'zcode.png',
  'Grok Agent': 'grok-agent.ico',
  'Qwen Agent': 'qwen-agent.png',
  'Kimi Work': 'kimi-work.png',
  豆包: 'doubao.png',
  Chatbox: 'chatbox.png',
  'GitHub Copilot': 'github-copilot.svg',
  Cline: 'cline.svg',
  'Roo Code': 'roo-code.png',
  'Kilo Code': 'kilo-code.svg',
  Continue: 'continue.png',
  CodeBuddy: 'codebuddy.svg',
  'JetBrains Junie': 'jetbrains-junie.svg',
  Accio: 'accio.svg',
  OpenClaw: 'openclaw.svg',
  Aider: 'aider.png',
  Goose: 'goose.png',
  'Factory Droid': 'factory-droid.svg',
  Amp: 'amp.svg',
  'Hermes Agent': 'hermes-agent.ico',
  'Docker Agent (cagent)': 'docker-agent-cagent.ico'
};

export function toolIcon(name) {
  const file = ICON_FILES[name];
  if (file) {
    return `<img class="tool-badge-img" src="/tool-icons/${file}" alt="" width="30" height="30" loading="lazy">`;
  }
  const ch = (String(name || '?').trim()[0] || '?').toUpperCase();
  return `<span class="tool-badge-fallback" aria-hidden="true">${ch}</span>`;
}
