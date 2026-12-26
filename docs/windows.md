# Windows 构建与源码启动

在 Windows 10/11 x64 上运行 `npm run preview:windows` 可生成本地预览，打开 `release/StarMates-Preview/StarMates.exe`。运行 `npm run package:windows` 可构建当前用户的安装包 `release/StarMates-Setup-版本号-windows-x64.exe`。安装包内置运行时，角色包独立保存在本机。窗口使用系统 WebView2，缺少组件时打开默认浏览器。关闭窗口会保留托盘与桌宠，从托盘菜单选择「退出伴工室」才会结束服务。

桌面版将个人设置与伙伴关系记录保存在 `%LOCALAPPDATA%\StarMates\data`。从 Windows「已安装的应用」卸载程序会保留用户数据。

从旧版迁移时，请先退出旧程序并手动安装新版。首次启动会迁移已有设置和本机记录，保留原数据。安装版每次启动都会在后台检查 Gitee 最新正式发行版。发现可用更新时，窗口会显示版本号和更新说明。选择 **立即更新** 后，软件会下载并核对签名、版本号和 SHA-256，随后自动退出、安装并重新打开。选择 **稍后再说** 或取消下载可继续使用当前版本。断网时照常打开。

构建脚本校验固定版本的 Node.js、WebView2 SDK、NSIS 和 libwebp 压缩包，输出安装文件和 SHA-256 校验文件。正式安装包用有损 WebP 压缩动画图片，安装时解码为原尺寸 PNG。源码和本地预览保留原始 PNG。

## 源码启动

使用 Node.js 22.16 或以上版本，在项目目录运行 `npm start`，然后打开 [本机看板](http://127.0.0.1:4317/)。无需安装依赖。退出服务可在启动终端按 Ctrl+C。设置环境变量 `PORT` 可以更换端口。
