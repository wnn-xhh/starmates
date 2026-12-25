# 伴工室 · StarMates

从左侧进入「我的工位」，查看正在工作的伙伴、用量趋势和前三名。点击角色或「和她互动」播放动作和台词。可在「成员图鉴」切换立绘和 Q 版，在「桌宠小剧场」预演协作，在「偏好设置」调整桌宠。

[桌面与角色包说明](docs/deskmates.md) · [源码启动与打包](docs/windows.md)

## Windows 桌面版

**[下载伴工室 StarMates 2.1.0 安装包（Windows 10/11，64 位）](https://github.com/wnn-xhh/starmates/releases/download/v2.1.0/StarMates-Setup-2.1.0-windows-x64.exe)**

[2.1.0 下载页与更新说明](https://github.com/wnn-xhh/starmates/releases/tag/v2.1.0) · [SHA-256 校验文件](https://github.com/wnn-xhh/starmates/releases/download/v2.1.0/StarMates-Setup-2.1.0-windows-x64.exe.sha256)

新版提供 11 位伙伴的四级工位，每位从一级起就有动态助手。工作和等待分开计数，多任务保持原速。完整体验请安装 **2.1.0 主程序和下方的新版角色包**。主程序更新时不会覆盖你的角色文件。

升级前请从系统托盘退出伴工室。双击下载的安装包，按提示安装。最后勾选「打开 StarMates」，点击「完成」即可启动。

## 安装角色素材包

主程序自带简版形象。想看到截图里的 DeepSeek 立绘，下载 **A 包**即可。两个包可以单独安装，角色分组与 2.0.1 相同。

2.1.0 角色包保留了 99 组点击互动，新增 11 位伙伴各自的收工短动画，每人有 3 种生活用品搭配。桌宠在「标准」或「活泼」模式下待机时也会随机播放这些短动画。实际任务中的工位升降、工作表情和完整收工过程由 2.1.0 主程序实时绘制。

解压后打开「演示」文件夹，可以直接播放每位伙伴从一级工位到四级工位、收工和休息的完整演示。视频无需安装。

| 下载 | 包含角色 |
| --- | --- |
| [角色包 A（约 75 MB）](https://gitee.com/LHao-XIA/tokenscope/releases/download/v2.1.0/StarMates-Characters-2.1.0-A.zip) · [GitHub 备用](https://github.com/wnn-xhh/starmates/releases/download/v2.1.0/StarMates-Characters-2.1.0-A.zip) | DeepSeek、GPT、Claude、Gemini、Qwen |
| [角色包 B（约 84 MB）](https://gitee.com/LHao-XIA/tokenscope/releases/download/v2.1.0/StarMates-Characters-2.1.0-B.zip) · [GitHub 备用](https://github.com/wnn-xhh/starmates/releases/download/v2.1.0/StarMates-Characters-2.1.0-B.zip) | Grok、Kimi、GLM、MiniMax、豆包、实习生 |

1. 先安装并启动一次 StarMates。在 Windows 右下角的系统托盘中右键点击伴工室图标，选择「退出伴工室」。
2. 右键点击下载的 ZIP，选择「全部解压」。如果下载了两个包，请分别解压。
3. 按 **Win + R**，输入 `%LOCALAPPDATA%\StarMates` 并回车。如果已有自定义角色，请先将原来的 `characters` 文件夹备份到别处。
4. 把解压出来的整个 `characters` 文件夹复制到刚打开的目录中。安装两包时，依次复制到同一目录，提示合并文件夹时选择「是」。升级旧版官方角色包时，选择替换同名文件。更新后每个角色目录下都会有 `shift` 文件夹。
5. 从开始菜单重新打开 StarMates。在「成员图鉴」切换「立绘」和「Q 版」，或回到「我的工位」点击「和她互动」查看动作。

**仍然显示简版形象？** 按 **Win + R**，输入 `%LOCALAPPDATA%\StarMates\characters` 并回车。打开 A 包的 `deepseek` 或 B 包的 `grok` 文件夹，应能看到 `manifest.json`、`portrait.png` 和 `avatar.png`。如果找不到，请检查是否多套了一层解压目录或 `characters`。

源码版请把 `characters` 复制到项目的 `.local` 目录，重启服务并刷新页面。素材仅供非商业使用，请保留[美术署名与来源](CREDITS.md)。

## 原画与角色设计致谢

感谢 [ZipZipPipe](https://www.pixiv.net/users/18604994) 创作的 [AI 娘系列](https://www.pixiv.net/artworks/148186519)。DeepSeek 鲸鱼娘的原设作者是 [上善无形（上善）](https://www.bilibili.com/opus/1231977657712771073)，[ZipZipPipe](https://t.bilibili.com/1231980045693616162) 在此基础上创作了 DeepSeek 女仆鲸鱼娘。

角色素材包参考了 [SelinLee / ai-moe-atlas](https://github.com/SelinLee/ai-moe-atlas/blob/b9611ab416f0d38aa0d42937aa22fe176aaa2b20/docs/REFERENCES.zh.md) 收录的作品。改绘素材作为 [Gitee 发行版](https://gitee.com/LHao-XIA/tokenscope/releases/tag/v2.1.0)和 [GitHub 发行版](https://github.com/wnn-xhh/starmates/releases/tag/v2.1.0)的独立附件提供，不含社区原画。各角色的参考图、作者和使用条件见[美术署名与来源](CREDITS.md)。

StarMates 在本机统计 AI 用量。打开桌面软件或浏览器，就能按天、按工具、按模型查看 Token 消耗、缓存命中率和预估费用，支持人民币和美元。采集服务只监听本机，无需填写 API Key。

## 我为什么做 StarMates

我想知道一件简单的事：今天在这台电脑上用了多少 AI，大概花了多少钱？用量分散在 Codex、Claude Code 和其他 Agent 各自的记录里。即使知道总数，也很难看出是哪一天用得多、哪个模型占了大头，以及有多少输入命中了缓存。

所以我做了 StarMates。打开它，就能看到本机装了哪些工具、哪些留下了用量记录。碰到消耗特别高的一天，我可以点进当天看模型明细，再用模型官网单价估算费用，和自己登记的账单对照。换一台电脑也能照样安装，看看那台机器每天的使用情况，心里有个底。

## 界面截图

以下用量和费用均为模拟数据。截图展示了[安装角色素材包](#安装角色素材包)后的效果。

![我的工位，展示 DeepSeek 人物立绘、近 7 天的小记、用量趋势和伙伴排行](docs/screenshots/overview.png)

点击每日明细中的日期，可继续查看当天各模型的用量。

![每日明细，逐日列出 Token、请求数、缓存命中率和预估费用](docs/screenshots/daily.png)

## 模型与定价

StarMates 在启动时检查价格缓存，运行期间每 24 小时自动向厂商官网查询一次。打开 **模型价格 → 立即更新** 可以随时检查。展开“官网来源”可查看每家厂商最后成功同步的时间。定价页默认显示全部模型，可以搜索型号或厂商，例如输入 `Gemini`，也可直接选择 **Google · Gemini**。用量总览仅统计本机记录中实际出现的调用。

目前接入 OpenAI、Anthropic、Google、DeepSeek、xAI、MiniMax、智谱 Z.AI、阶跃星辰、Kimi、腾讯云和阿里云百炼的公开定价页。软件只请求固定的官方文档地址，用量记录、模型使用清单和账单都留在本机。支持的定价表新增型号或调整单价后，程序会自动识别并按新价格重新估算已有用量。手动设置的费率始终优先。

各来源独立更新。网络异常或页面格式无法识别时，程序沿用上次有效价格，并在运行期间约一小时后重试。首次离线使用内置价格。每个型号都会标注价格来源和日期。桌面版价格缓存位于 `%LOCALAPPDATA%\StarMates\data\official-prices.json`，源码版位于 `.local/official-prices.json`。

当前支持的计费规则包括以下几类。

- GPT-6.3 Astra、GPT-6 Luna、Claude Fable 5.2、Claude Sonnet 5.5 和 Claude Haiku 5.5。长上下文按单次请求的输入量判断，Claude 的缓存写入会按日志区分 5 分钟和 1 小时。
- Gemini 4 Carbon、Gemini 4 Neon、Gemini Helium、Grok 4.7、MiniMax M4 和 GLM-5.4。
- Step 5、DeepSeek V4 Pro、Kimi K3.1 Pro、Hy4 Flash 和 Qwen4 Max。Qwen4 Max 按北京地域估算，涉及缓存读取的请求需在费用设置中补充费率。

自动更新覆盖能识别的标准按量计费表。厂商改版、特殊渠道或新增计费规则可能需要更新解析器。未能确认单价时，仍会统计用量，并在费用栏标注待定价或仅显示已定价部分。

## 数据与费用

- Codex 扫描 `CODEX_HOME` 下的 `sessions` 和 `archived_sessions`，默认目录为 `~/.codex`。新版日志优先采用逐响应的用量记录，旧版使用 Token 计数事件。
- Claude Code 扫描 `CLAUDE_CONFIG_DIR` 下的 `projects`，默认目录为 `~/.claude`。同一消息的重复用量记录按消息 ID 合并。
- 「我的工具」根据已知工具目录、Windows 安装登记、PATH 和编辑器扩展发现本机工具。点击“查看用量”可查看一个工具的全部历史，再切换日期。配置目录可能在卸载后保留。
- WorkBuddy、Grok Agent、Gemini CLI 读取结构化日志。DeepSeek Harness 读取压缩会话，Cherry Studio、MiniMax Agent、OpenCode 和 ZCode 读取本地 SQLite。MiniMax Agent 和 OpenCode 的共享调用按引擎消息 ID 去重。Cursor 检查会话及具有时间戳的消息用量。
- Antigravity 从 `~/.gemini/antigravity/conversations/*.db` 和 `~/.gemini/antigravity-ide/conversations/*.db` 只读采集会话步骤的时间和用量，用生成记录匹配模型名。按消息 ID 去重，缓存读取与普通输入分开统计，输出已包含推理。仅统计本机保留且有用量字段的记录，费用按模型 API 单价估算，无法据此推算订阅实付或剩余额度。
- 在“用量明细”选择 Antigravity 等工具。如果当天没有记录，可点击提示跳到最近一次使用的日期，或选择“全部历史”查看各模型累计用量。
- 缺少用量字段时，「我的工具」会列出可验证的活动，例如 TRAE 会话摘要、Qoder 的会话启动日志、ZCode 的失败请求。只有安装或配置痕迹的工具显示“已发现”。
- “费用账本”汇总各工具原始日志和数据库里的金额，积分单列，实付金额由用户按日登记。
- “模型价格”列出官网链接、核价日期、原始计价币种及适用条件。内置快照核对于 2026-12-21。长上下文按单次请求判断，DeepSeek 国内价格按北京时间及 2026、2027 年节假日分档。缓存保留时长不可知时使用短时写入价。图像输入拆分或渠道价格无法确认时显示待核实。
- 右上角切换 USD / CNY，换算使用页面标明日期的欧洲央行欧元参考汇率交叉计算。服务定期请求央行公开报价，断网时使用最近可用报价或随附的 2026-12-18 快照。自定义费率和手工账单仍按人民币录入。
- 日期按浏览器本地时区划分。每次打开首页默认显示今天从本地零点起的消耗和按小时趋势，首页可切换至近 7 天，进入「用量明细」还可查看近 30 天、全部历史或指定日期。在“按天”表中点击日期可进入当天的模型统计。打开页面期间每分钟更新，也可手动刷新。关掉看板后产生的日志会在下次打开时补读。
- 平均消耗速率计入空闲时间。缓存命中率按缓存读取 Token 占全部输入 Token 的比例计算。输出含日志已计入输出的推理用量。
- 点击“待定价”填写每百万 Token 的人民币费率。同一模型的费率用于所选历史区间。费用设置中的“登记实付”可按日记录账单金额，在每日明细中对照估算。费率和登记金额保存在项目的 `.local/billing.json`。
- 网页对话、其他客户端和远程设备的请求需有相应数据源才能统计。账单折扣、订阅费及其他服务费用以账单为准。
