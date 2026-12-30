# 安装 XiaoGitPlus（小Git书增强版）2.3.4

从 [2.3.4 发布页](https://github.com/duanju9/XiaoGitPlus/releases/tag/v2.3.4) 选择对应平台，下载后先核对[同版 SHA-256](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.4/SHA256SUMS.txt)。升级前请备份重要资料。

**Android 8.0+**：[下载 APK](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.4/XiaoGit-2.3.4.apk)（正式版版本码 38）。装有同名 2.3.4 试用版（37）的用户需手动下载；同签名旧版可尝试覆盖升级。遇到冲突不要直接卸载，以免丢失本机资料。

**Windows 10 / 11 x64**：[下载便携 ZIP](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.4/XiaoGit-2.3.4-Windows-x64.zip)，退出旧版，全部解压到新文件夹后双击 `XiaoGit.exe`，不要单独移动 EXE。本版未做 Windows 代码签名，不要关闭系统防护。与 Android 加密同步请用[桌面版](desktop/README.md)，不是网页预览。

**iOS / iPadOS 16.4+ 测试版**（构建号 33）：[下载 Xcode 工程](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.4/XiaoGitPlus-2.3.4-Xcode.zip)，按 [Mac 签名与运行步骤](ios/README.md) 安装到 iPhone 或 iPad。另有[未签名 IPA](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.4/XiaoGitPlus-2.3.4-iOS-unsigned.ipa)，不能直接安装。尚未在 Apple 真机上验证，不支持设备码登录或 Gist 同步。

## 第一次使用

- **从仓库写初稿**：打开项目详情 → 找同类 · 写稿 → 选对照或单仓写稿 → 整理素材。已有资料能在本机整理，按需联网取 README 或深度取材。「AI 写稿」只会预填问题，需手动发送；首次配置接口后可返回检查创作问题。
- **迁移收藏夹**：先在保有完整分组的设备备份。若使用 Android 与 Windows 的加密同步，请在双方分别勾选「同步收藏夹名称与项目归属」。默认不传夹名，详见[同步步骤](README.md#把安卓手机收藏同步到电脑)。
- **收藏**：点项目书签先选收藏夹。可用「默认收藏夹」（未分组），也可多选或新建。点「完成」才保存，关闭或返回不保存。再点书签可改选或取消收藏，不会改变 GitHub Star。
- **组合项目**：到「收藏 → 项目」选分组，点「目标组合工作台」分析整组，或用「批量」勾选后点「组合所选」。写下目标，调整分工并核对缺口，即可离线生成 Agent 任务书，复制提示词或导出 Markdown，不会自动执行。
- **留作下次使用**：「保存方案」便于接着编辑，「保存任务书」保留当时的文字，都能从「方案库」打开。分组目标、方案和任务书仅在本机明文保存，不参与同步、加密迁移或基础备份。工作台确认后才向 GitHub 核验资料；AI 复核也需预览确认后才发送任务书和指令。
- **续读与封面**：读公开教程时点「开启续读」，无需先收藏，下次从项目详情或收藏中的「最近在读」继续。公开浏览默认加载屏幕内的封面，动图点按播放。可在「设置 → 隐私与数据」开启「封面省流」。若详情提示「省流中，点按加载」，也可能是检测到了系统省流或慢速网络。
- **GitHub 401**：已登录时在阅读器点「重新读取」，先核验原账号，通过后在原处重读。也可到「设置 → GitHub 账号 → 连接或管理账号 → 检查登录」。若 GitHub 拒绝当前授权，用原账号「重新授权」，不必先退出；若登录已核验但仍读不到，请检查仓库权限。

## 可选：部署本地网页服务

用户可以直接把下面这段话交给有终端权限的 AI 助手。

> 请把 https://github.com/duanju9/XiaoGitPlus 的 v2.3.4 版本克隆到本机的独立目录，按 INSTALL.md 安装并验证本地版，然后帮我打开。不要上传密钥或开放公网端口。

1. 检查 Git、Node.js 22+ 和 npm。运行 `git clone --branch v2.3.4 https://github.com/duanju9/XiaoGitPlus.git`，然后进入 XiaoGitPlus。已存在同名目录时保留用户文件，使用新目录或复用已确认的同一项目。没有 Git 也可在[同版发布页](https://github.com/duanju9/XiaoGitPlus/releases/tag/v2.3.4)下载 Source code (zip) 后解压。
2. 在新目录运行 `npm ci --ignore-scripts`。确认 5178 端口空闲，在独立终端或宿主托管的后台进程运行 `npm start`。端口被占用时先识别已有服务，不要杀掉其他进程。
3. 验证 http://127.0.0.1:5178/status 返回含布尔值 ready 的 JSON（false 表示未配置 AI，属于正常状态），首页标题含「小Git书」，再用内置或系统浏览器打开 http://127.0.0.1:5178/ 。告知用户停止方式（服务终端按 Ctrl+C）和下次启动命令。
4. 不需要 GitHub 账号或 API Key。如需 AI，让用户自行在设置中输入密钥。没有 Node 环境时也可直接预览 docs/index.html，使用浏览器直连模式。

## 本机双语版（可选）

列表和详情可切换「双语 / 仅中文 / 原文」。本机网页和 Windows 桌面版可通过本机 Python 3 进程按需翻译英文简介和文档，失败时保留原文。浏览器最多缓存 300 条简介，清除本站数据时一并移除。静态预览不运行离线模型。Android 和 iOS 2.3.4 已内置英中翻译模型，不必执行下列步骤，见 [Android 构建说明](android/README.md)和 [iOS 说明](ios/README.md)。

首次搭建翻译环境时，在仓库根目录用 Bash 运行以下命令。示例需要 Python 3.11+（使用 `hashlib.file_digest`），已验证环境为 Linux ARM64、Python 3.12、Node.js 24。模型和依赖仅放在 `.translation/`，不随 Git 提交。Windows 桌面版使用翻译时，也需按上节步骤在本机运行 `npm start`，并保持服务可访问。

```sh
python3 -m pip install --only-binary=:all: --target .translation/lib ctranslate2==4.9.5 sentencepiece==0.2.3
node --input-type=module <<'JS'
import fs from 'node:fs';
import { pipeline } from 'node:stream/promises';
const r = await fetch('https://argos-net.com/v1/translate-en_zh-1_9.argosmodel');
if (!r.ok) throw Error(String(r.status));
await pipeline(r.body, fs.createWriteStream('.translation/en-zh.zip', { flags: 'wx' }));
JS
python3 - <<'PY'
import hashlib, zipfile
with open('.translation/en-zh.zip', 'rb') as f:
    if hashlib.file_digest(f, 'sha256').hexdigest() != '433e7c4f034d87fbe2353161e05f18646d7999452f801a4e1f0378522b9850ab':
        raise ValueError('模型文件与已验证版本不符')
with zipfile.ZipFile('.translation/en-zh.zip') as z:
    for name in ['metadata.json', 'README.md', 'sentencepiece.model', 'model/shared_vocabulary.json', 'model/model.bin', 'model/config.json']:
        z.extract('translate-en_zh-1_9/' + name, '.translation')
PY
```

模型来自 Argos Translate 英中包 1.9，原始 OPUS-MT 模型作者 Jörg Tiedemann 和 Santhosh Thottingal（2020），许可 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

## 可选插件

- DeepSeek Harness 桌面版在插件管理中添加本地目录 dsh，重启后点侧栏「小Git书」。命令行安装可在仓库根目录执行 `dsh plugin --profile desktop add "link:$PWD/dsh"`（macOS / Linux），并确认该 profile 的 dsh.profile.bundles 含 dsh-xiaogit。使用链接时保留源目录。
- WorkBuddy 支持本地插件的版本可导入 workbuddy 目录（包含隐藏的 .codebuddy-plugin）。仅支持技能导入时选 workbuddy/skills/xiaogit 文件夹，也可把该文件夹放入用户目录下的 .workbuddy/skills。重新加载后说「打开小Git书」。同一台电脑选择一种安装方式即可。
