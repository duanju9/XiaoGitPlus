# Windows 桌面版 · 2.3.4

2.3.4 从详情点「找同类 · 写稿」，核对用途和技术路线，按需取材，整理带出处的栏目初稿。整理素材不调用模型；在问答点发送才会交给已配置的模型，可能计费。

从 2.3.0 升级后，可选择跨设备同步收藏夹、按名称和用途补查公开项目、在卡片看 Stars、阅读 README 时直接收藏仓库。问答和对比可选单次 3,000 / 8,000 / 16,000 Token；模型报告长度截断后，点「继续回答」可续写，可能再次计费。

2.3.3 可搜 `@作者`、`作者:账号`、`user:账号` 或 GitHub 个人主页。输入账号片段后可点「找相近作者」；本机项目名和作者也可按近似拼写找。星标实心黄代表已确认加星，空心可点开核实，确认后才加星或取消。登录后仅预读最近一页 Star。Windows 仍只在本次运行中登录，安卓的加密保持登录不会同步到电脑。

[下载 x64 便携包](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.4/XiaoGit-2.3.4-Windows-x64.zip)后在 Windows 10 / 11 右键「全部解压」，打开 `XiaoGit.exe`。无需管理员权限，不依赖 Node 服务。请勿分离运行时文件。此社区版未做 Windows 代码签名，建议使用 PowerShell `Get-FileHash .\XiaoGit-2.3.4-Windows-x64.zip` 对照[同版 SHA256SUMS.txt](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.4/SHA256SUMS.txt)，不要关闭系统保护。

## 从收藏生成 Agent 任务书

1. 点项目详情里的书签，先选收藏夹。可保留「默认收藏夹」（未分组），也可以多选或新建。点「完成」才保存，直接关闭会放弃改动。再点书签可改选或「取消收藏」。
2. 到「收藏 → 项目」选分组，打开「目标组合工作台」。默认带入整组可见项目，不受搜索、筛选或页码限制。只想用其中几个？点「批量」，勾选后点「组合所选」。
3. 写下目标，点「拆解项目」，调整各项目的分工和用途。点「生成组合方案」核对步骤与缺口，再点「生成 Agent 任务书」，可复制提示词或导出 Markdown。全程可离线操作，不会自动安装或合并项目。
4. 想以后接着改，点「保存方案」；想保留这次的文字，另点「保存任务书」。两者都在「方案库」中，修改方案不会改写已存的任务书。

分组目标、方案和任务书以明文保存在本机，不参与手机同步、加密迁移或基础备份。工作台只在确认后向 GitHub 核验公开资料或搜索缺少的项目；可选的 AI 复核只在预览确认后把任务书和指令交给指定模型。

## 续读与封面

- 阅读公开教程时点「开启续读」，不用先收藏或下载。下次从项目详情或「收藏 → 项目 → 最近在读」继续。进度仅保存在本机，与浏览记录开关无关。
- 公开浏览时默认加载屏幕内的封面，优先显示项目截图或演示图，动图点按播放。详情会标明图片来源或「当前离线」等状态。可在「设置 → 隐私与数据」开启「封面省流」。若详情提示「省流中，点按加载」，也可能是检测到了系统省流或慢速网络。收藏列表只复用已加载的封面。

## 发现、升级与同步

在「发现」选 Skill 或「给 Agent 用」，也可以按 AI 形态、Agent 用途、适配助手组合筛选。点击卡片标签查看依据。单仓核验可额外勾选检查技能文件名，不下载技能正文、不执行指令。

搜索框可粘贴仓库或文件链接；「分支与维护版」可看分支、Fork 和差异。登录后搜索、文件和资料核验都走账号的 GitHub 官方 API。遇到授权或限流错误不会改用匿名请求；登录时的活跃榜按近期推送项目的总 Star 排序，不是 Trending 原榜。

**阅读时遇到 GitHub 401**：不必先退出。已登录时点「重新读取」，应用先核验原账号，成功后在原处重读。也可到「设置 → GitHub 账号 → 连接或管理账号 → 检查登录」主动核验。若 GitHub 不接受当前授权，选「重新授权」并使用原账号；若登录已核验但仍读不到，请检查仓库权限。

按 `/` 搜索，按 Alt 显示桌面菜单。翻译使用可选的[本机服务](../INSTALL.md#本机双语版可选)；浏览、同步和模型请求无需它。部分外链和 GitHub 官网授权由系统浏览器处理。

**与 Android 同步**：点右上角「手机同步」或按 `Ctrl+Shift+S`。先在有数据的设备完成首次同步，再在另一端授权同一个 GitHub 账号、检查云端、输入相同口令。2.3.0 只传收藏，不传夹名。2.3.1 起，在两端分别开启「同步收藏夹名称与项目归属」即可补齐已有分组，包括空夹和多夹。改名、移出和删除夹也会同步。备注和状态只留在本机。详见[使用步骤](../README.md#把安卓手机收藏同步到电脑)。

**升级与本机数据**：先备份重要资料，退出旧程序后将新版解压到新文件夹。免安装不代表数据随 U 盘携带。数据目录为 `%APPDATA%\XiaoGitReader`，请勿复制给别人或其他设备。关闭进程后登录凭据、API Key 和解锁状态失效。锁定同步不会删除已经合并的本机收藏和历史。退出公用电脑前请在设置里清除本机数据。

## 构建

需要 Node.js 22+、npm 和 Python 3.11+。使用 [Electron 45.8.2 官方发行包](https://github.com/electron/electron/releases/tag/v45.8.2) 中的 `electron-v45.8.2-win32-x64.zip`。以下命令在仓库根目录执行，运行时路径按实际替换：

```sh
npm ci --ignore-scripts
node desktop/github-test.cjs
python3 desktop/build.py --runtime /path/to/electron-v45.8.2-win32-x64.zip
```

构建脚本验证固定的官方 SHA-256 和 PE x64 架构，只装入列出的前端资源、主进程、预加载桥和许可文件，输出 `.desktop-build/build.*/XiaoGit-2.3.4-Windows-x64.zip`。用 `--stage-only` 可只生成应用目录。界面运行在 `xiaogit://app` 安全来源；渲染端不开放 Node，跨域页面不能调用 IPC。主进程使用受限 GitHub 接口，普通登录不请求 Gist。只在用户选择同步时请求涵盖所有 Gist 的 `gist` 权限。自行分发建议替换两端的 OAuth Client ID，勿放入 Client Secret。

## 跨端测试

`github-test.cjs` 仅使用模拟网络。使用同版 Electron 测试桌面交互时，请使用隔离的测试用户和独立干净的应用配置目录；先准备 Android 构建产物、Playwright 及 Chromium。以下为 Bash 示例，`android` 和 `stage` 分别设置为 Android 构建输出目录和 `build.py` 打印的目录，`electron` 是测试系统上的可执行文件。夹具路径必须不存在。

```sh
export XG_STAGE="$stage" XG_FIXTURE="$stage/mock-android.json"
XG_FIXTURE="$XG_FIXTURE" node android/sync-test.mjs "$android"
electron desktop/smoke.cjs
XG_PHONE="$XG_FIXTURE" XG_FROM_PC="$stage/from-pc.json" node android/sync-test.mjs "$android"
```

模拟账号、Gist 和模型返回；真实执行 WebCrypto 加解密，验证 Android → 桌面创建副本 → 桌面点赞 → Android 合并。不能代替 Windows 实机或真实账号验收。
