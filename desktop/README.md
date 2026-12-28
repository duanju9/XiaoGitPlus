# Windows 桌面版 · 2.2.0

[下载 x64 便携包](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.2.0/XiaoGit-2.2.0-Windows-x64.zip)后在 Windows 10 / 11 右键「全部解压」，打开 `XiaoGit.exe`。无需管理员权限，不依赖 Node 服务。请勿分离运行时文件。此社区版未做 Windows 代码签名，建议使用 PowerShell `Get-FileHash .\XiaoGit-2.2.0-Windows-x64.zip` 对照[同版 SHA256SUMS.txt](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.2.0/SHA256SUMS.txt)，不要关闭系统保护。

在「发现」选 Skill 或给 Agent 用，也可以按 AI 形态、Agent 用途、适配助手组合筛选。点击卡片标签查看依据。单仓核验可额外勾选检查技能文件名，不下载技能正文、不执行指令。

从旧版升级时先备份重要资料，退出旧程序后将新版解压到新文件夹。搜索框可粘贴仓库或文件链接；「分支与维护版」可看分支、Fork 和差异。登录后搜索、文件和资料核验都走账号的 GitHub 官方 API。遇到授权或限流错误不会改用匿名请求；登录时的活跃榜按近期推送项目的总 Star 排序，不是 Trending 原榜。

右上「手机同步」或 `Ctrl+Shift+S`：先在有数据的设备完成首次同步，再在另一端授权相同 GitHub 账号、检查云端、输入相同口令。详见[使用步骤](../README.md#把安卓手机收藏同步到电脑)。`/` 搜索，按 Alt 显示桌面菜单。翻译使用可选的本机服务；浏览、同步和模型请求无需它。部分外链和 GitHub 官网授权由系统浏览器处理。

这是免安装版，不是随 U 盘携带个人数据的版本。数据目录为 `%APPDATA%\XiaoGitReader`。请不要将目录复制给别人或复制到其他设备。桌面端关闭进程后登录凭据、API Key 和解锁状态失效。锁定同步不会删除已经合并的本机收藏和历史。退出公用电脑前请在设置里清除本机数据。

## 构建

需要 Node.js 22+、npm 和 Python 3.11+。使用 [Electron 45.8.2 官方发行包](https://github.com/electron/electron/releases/tag/v45.8.2) 中的 `electron-v45.8.2-win32-x64.zip`。以下命令在仓库根目录执行，运行时路径按实际替换：

```sh
npm ci --ignore-scripts
node desktop/github-test.cjs
python3 desktop/build.py --runtime /path/to/electron-v45.8.2-win32-x64.zip
```

构建脚本验证固定的官方 SHA-256 和 PE x64 架构，只装入列出的前端资源、主进程、预加载桥和许可文件，输出 `.desktop-build/build.*/XiaoGit-2.2.0-Windows-x64.zip`。用 `--stage-only` 可只生成应用目录。界面运行在 `xiaogit://app` 安全来源；渲染端不开放 Node，跨域页面不能调用 IPC。主进程使用受限 GitHub 接口，普通登录不请求 Gist。只在用户选择同步时请求涵盖所有 Gist 的 `gist` 权限。自行分发建议替换两端的 OAuth Client ID，勿放入 Client Secret。

## 跨端测试

`github-test.cjs` 仅使用模拟网络。使用同版 Electron 测试桌面交互时，请使用隔离的测试用户和独立干净的应用配置目录；先准备 Android 构建产物、Playwright 及 Chromium。以下为 Bash 示例，`android` 和 `stage` 分别设置为 Android 构建输出目录和 `build.py` 打印的目录，`electron` 是测试系统上的可执行文件。夹具路径必须不存在。

```sh
export XG_STAGE="$stage" XG_FIXTURE="$stage/mock-android.json"
XG_FIXTURE="$XG_FIXTURE" node android/sync-test.mjs "$android"
electron desktop/smoke.cjs
XG_PHONE="$XG_FIXTURE" XG_FROM_PC="$stage/from-pc.json" node android/sync-test.mjs "$android"
```

模拟账号、Gist 和模型返回；真实执行 WebCrypto 加解密，验证 Android → 桌面创建副本 → 桌面点赞 → Android 合并。不能代替 Windows 实机或真实账号验收。
