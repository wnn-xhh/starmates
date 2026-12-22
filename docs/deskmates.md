# 伴工室 · StarMates

使用外部角色包前请阅读[美术署名与来源](../CREDITS.md)，其中列出了原作者、参考图与使用条件。

这条开发分支对应 [V2.1](../deskmates_plan_v2.1.md)。Windows 桌面版使用左侧导航。安装包内置简版形象，原画、Q 版和动作素材从本机独立角色包读取。

## 体验

点击侧栏下方的桌宠可编辑当前桌面。工作时自动显示对应伙伴，空闲时可固定一至两位，也可以随机轮换。全屏自动隐藏或按热键临时隐藏时，侧栏同步显示隐藏状态。右键菜单打开后可点击外部或按 Esc 收起。

首页的「今天的小记」和「近 7 天的小记」根据本机用量记录计算。一次模型请求算一次帮忙，一次对话可能有多次请求。时长按发生过请求的不同分钟数估算，同一分钟多个模型同时使用只记一次。排行榜的工作时长则按各位伙伴的实时工作状态分别计算。

1. 在 Windows x64 上运行 `npm run preview:windows`，生成 `release/StarMates-Preview/`。打开该目录下的 `StarMates.exe`，保留旁边的文件和目录。为避免同时运行两套桌宠，请先退出旧版。
2. 选择「桌宠小剧场」，指定主角和搭档，点击「并肩工作」「交接文件」「多任务」「夺冠」等。每次预演 9 秒，或点「恢复实时」。预演期间仍记录真实活动，预演本身不写入用量、时长和排行。预演会同时反映在连接本机同一服务的桌面和网页上。
3. 左键拖动、单击互动、双击打开控制台、悬停看用量。右键角色或托盘图标可以切换显示器、切换活动范围、打开开机自启或关闭桌宠。默认不开机自启。Ctrl+Alt+H 隐藏或恢复，热键冲突、开启鼠标穿透时从托盘操作。
4. 关闭控制台后保留进程，约 30 秒后释放网页控件。选择托盘菜单「退出伴工室」才退出。若要移动或移除预览目录，先取消自启动并退出。
5. `npm start` 只运行本机服务与网页。访问终端打印的地址，默认 http://127.0.0.1:4317/ 。浏览器预览不会创建透明窗口。网页和 Windows 宿主分别启动时是两个实例，数据目录也各自独立。

## 哪些数据会变化

- 桌面版使用 `%LOCALAPPDATA%\StarMates\data`。若目标文件不存在，首次运行从旧版数据目录复制设置、活动统计、账单和价格缓存，不删除旧文件。两边此后各自保存，修改不会双向同步。源码服务使用项目下的 `.local`。桌面端和网页端共用当前服务的配置。
- `starmates.json` 保存工作节奏、显示选项和自定义模型归属。`activity-stats.json` 按日保存活跃毫秒数。只保存聚合值，已有活跃时长不会随自定义归属追溯重算。历史 Token、请求、费用则会按新归属重新汇总。
- Codex、Claude Code 和 WorkBuddy 监听本机会话日志。WorkBuddy 根据请求、推理、工具调用和回合结束记录判断状态，优先显示实际响应模型。Antigravity 只读检查会话库和 WAL 中最新的步骤及模型元数据，无需等待用量汇总。任务按会话合并。客户端尚未写入模型时可能暂由实习生代班，未匹配的型号可在成员图鉴中分配。明确的进行中信号最多保留两分钟，超时后转入等待。其他工具仍以用量统计和近期提示为主。
- 本地实时接口不传递原始消息、工具参数、会话路径或任务标识。沿用价格和汇率查询。预览版通过 `preview.flag` 跳过应用自动更新检查。请勿用正式发行命令发布此预览目录。

## 可选的本地角色包

桌面目录为 `%LOCALAPPDATA%\StarMates\characters\<id>\`，网页开发目录为 `.local/characters/<id>/`。可用 ID 为 gpt、claude、deepseek、gemini、grok、qwen、kimi、glm、minimax、doubao、intern。仅使用你有权使用的素材。

控制台优先读取同目录的 portrait.png 和 avatar.png。桌面读取 UTF-8 manifest.json，示例如下。文件路径相对于角色包，使用透明正方形 PNG，建议 256 或 512 像素，单边上限 1024。帧和分层应对齐相同画布。

```json
{
  "schemaVersion": 1,
  "id": "claude",
  "version": "1.0.0",
  "minEngineVersion": "2.0.0",
  "anchors": { "crown": [0.5, 0.08], "desk": [0.5, 0.78] },
  "parts": {
    "body": "chibi/body.png",
    "head": "chibi/head.png",
    "eyes_open": "chibi/open.png",
    "eyes_blink": "chibi/blink.png"
  },
  "animations": {
    "walk": ["walk/01.png", "walk/02.png"],
    "type_normal": ["type/01.png", "type/02.png"],
    "done": ["done/01.png", "done/02.png"]
  },
  "credits": {},
  "license": {}
}
```

按动作名、状态名、idle、分层、内置助手的顺序尝试。可选动作有 start、type_normal、type_fast、wait、join、handoff、receive、highfive、crown、done、error、stop、drag、land、walk、tap、sleep、read、snack、tea、stretch。支持的分层依次为 hair_back、tail、body、head、ears、eyes_open 或 eyes_blink。只使用 crown、desk 两个归一化锚点。脚本不执行。使用托盘菜单「重新加载角色包」刷新桌宠，重新打开控制台页面刷新立绘。

## 验证与后续工作

- 运行 `npm test`。新增测试使用合成事件和临时日志，不要求登录任何模型。
- 预览验证覆盖单屏 Windows 透明命中、鼠标穿透开关、托盘隐藏及恢复服务、双角色交接，浏览器大屏和窄屏四个主要页面。独立调试时可设置 `DESKMATES_DATA` 指向临时数据目录。
- 待完成的项目包括逐工具实时接入、更多动画锚点、专属角色美术、完整台词库、排行榜升降、全屏多显示器实机验证、长时间 CPU/内存与 GDI 压测、正式安装包品牌迁移与签名升级回滚验证。

## 可变帧时长与专属动作

角色包可以选填以下字段。旧角色包继续使用 animations 和 parts。桌面预览程序检测到同目录的 preview.flag 和 characters 时，桌宠和控制台会优先使用这个角色目录。正式构建仍使用原有个人目录。

```json
{
  "clips": {
    "emote01": {
      "frames": ["motion/01/1.png", "motion/01/2.png", "motion/01/3.png", "motion/01/2.png"],
      "ms": [250, 120, 480, 120]
    }
  },
  "bindings": {"tap": "emote01"},
  "ambient": ["emote01"]
}
```

frames 与 ms 数量应相等，每段最多 128 帧，每帧 20 至 10000 毫秒。切换事件或收到新的事件序号会重新计时。未映射事件、无效片段和缺帧按原回退顺序处理。ambient 是空闲时随机播放一次的候选列表，安静模式下停用。动作自带的茶杯、零食、书本不再叠画。角色包与图鉴只留在本地。
