# 伴工室 · StarMates

谁在工作，谁就来到你的桌面。GPT 忙起来会展开龙翼魔法屏，DeepSeek 身边有小潜艇巡游。两位伙伴一起开工时，她们还会走近彼此，递份文件、分块点心，或者在收工时击个掌。

![我的工位里，DeepSeek 在海边窗前向你打招呼](docs/screenshots/overview.png)

**[下载 Windows 安装包](https://gitee.com/LHao-XIA/tokenscope/releases/download/v2.2.1/StarMates-Setup-2.2.1-windows-x64.exe)** · [GitHub 备用](https://github.com/wnn-xhh/starmates/releases/download/v2.2.1/StarMates-Setup-2.2.1-windows-x64.exe) · [更新说明](https://gitee.com/LHao-XIA/tokenscope/releases/tag/v2.2.1) · [桌宠使用指南](docs/deskmates.md)

适用于 Windows 10 / 11 64 位，当前版本 **2.2.1**。已安装 2.1.1 或 2.2.0 角色包的用户只需更新主程序。手动升级前请从系统托盘退出旧版。

## 2.2.1 更新

- 修复部分动作周围的白边和灰雾。打开「偏好设置 → 桌面伙伴」，可以隐藏脚下的名称，保留多任务和等待提示。
- 伙伴长时间思考时会继续留在工位。思考、重连和报错都有对应的动作和台词，白龙还会派幼龙出去探路。
- 「今天的小记」增加了调用次数、估算思考时长和报错次数。点卡片就能查看今天或近 7 天的排行。

## 初次见面

1. 安装并打开伴工室。在 **偏好设置 → 角色素材包** 点击「一键下载并安装全部」，也可以[单独安装 A 包或 B 包](#安装角色素材包)。
2. 在 **偏好设置 → 空闲时谁陪我** 选一两位常驻伙伴，或让她们随机出场。伴工室在本机识别工作状态，任务开始后，对应的伙伴会自动来到桌面。
3. 单击桌宠，听听她今天想说什么。拖动她可以调整位置，双击打开控制台，按 `Ctrl + Alt + H` 临时隐藏或恢复。

## 界面截图

以下是安装角色包后的实际界面，关系簿使用模拟记录。

### 桌宠小剧场

DeepSeek 闻到了黄油味，Claude 会让她提前茶歇吗？选好主角和搭档，点击「搭档日常」就能看她们演一段。点「换她先说」，还可以听听另一位怎么开场。预演不会增加好感度。

![DeepSeek 和 Claude 的双人小剧场，DeepSeek 正问能不能提前茶歇](docs/screenshots/theater.png)

### 伙伴关系簿

11 位伙伴，55 组搭档。打开 **成员图鉴 → 伙伴关系簿**，可以看到她们第一次一起开工的日子、相伴了多久，以及彼此怎么称呼对方。成为「最佳拍档」后，会解锁这对搭档的隐藏故事和纪念章。

![伙伴关系簿中选中了 GPT 和 DeepSeek 组成的饼干补给队，已收藏小鱼纪念章](docs/screenshots/bonds.png)

[看看 11 位伙伴的立绘](docs/screenshots/crew.png) · [看看 GPT 的四级工位](docs/screenshots/workstation.png) · [看看桌宠设置](docs/screenshots/settings.png) · [偷看一段隐藏故事（含剧透）](docs/screenshots/story.png)

## 安装角色素材包

主程序自带简版形象。想让小剧场里的 DeepSeek 和 Claude 一起出场，装 A 包就够了。装齐两包可以看到全部 11 位伙伴的立绘、Q 版形象和单人动作。双人演出、隐藏故事和纪念章随主程序提供。


| 下载 | 包含角色 |
| --- | --- |
| [角色包 A（约 78 MiB）](https://gitee.com/LHao-XIA/tokenscope/releases/download/v2.2.0/StarMates-Characters-2.2.0-A.zip) · [GitHub 备用](https://github.com/wnn-xhh/starmates/releases/download/v2.2.0/StarMates-Characters-2.2.0-A.zip) | DeepSeek、GPT、Claude、Gemini、Qwen |
| [角色包 B（沿用 2.1.1，约 87 MiB）](https://gitee.com/LHao-XIA/tokenscope/releases/download/v2.1.1/StarMates-Characters-2.1.1-B.zip) · [GitHub 备用](https://github.com/wnn-xhh/starmates/releases/download/v2.2.0/StarMates-Characters-2.2.0-B.zip) | Grok、Kimi、GLM、MiniMax、豆包、实习生 |

已有 ZIP 文件时，在「角色素材包」卡片里展开手动导入，选择文件或把它拖进卡片。可以同时导入两个包，无需解压或重启。使用自定义角色前请先备份同名文件夹。

[角色包目录和自定义动作](docs/deskmates.md#可选的本地角色包) · [源码启动与 Windows 打包](docs/windows.md) · [GitHub 发行页](https://github.com/wnn-xhh/starmates/releases/tag/v2.2.1) · [安装包 SHA-256](https://gitee.com/LHao-XIA/tokenscope/releases/download/v2.2.1/StarMates-Setup-2.2.1-windows-x64.exe.sha256)

## 原画与角色设计致谢

感谢 [ZipZipPipe](https://www.pixiv.net/users/18604994) 创作的 [AI 娘系列](https://www.pixiv.net/artworks/148186519)。DeepSeek 鲸鱼娘的原设作者是 [上善无形（上善）](https://www.bilibili.com/opus/1231977657712771073)，[ZipZipPipe](https://t.bilibili.com/1231980045693616162) 在此基础上创作了 DeepSeek 女仆鲸鱼娘。

角色素材包参考了 [SelinLee / ai-moe-atlas](https://github.com/SelinLee/ai-moe-atlas/blob/b9611ab416f0d38aa0d42937aa22fe176aaa2b20/docs/REFERENCES.zh.md) 收录的作品。角色包作为 [Gitee 发行版](https://gitee.com/LHao-XIA/tokenscope/releases/tag/v2.2.0) 和 [GitHub 发行版](https://github.com/wnn-xhh/starmates/releases/tag/v2.2.0) 的独立附件提供，不含社区原画。各角色的参考图、作者和使用条件见[美术署名与来源](CREDITS.md)。
