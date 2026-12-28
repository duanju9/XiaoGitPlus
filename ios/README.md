# 小Git书增强版 · iOS 2.2.0 测试版

适配 iOS / iPadOS 16.4 及以上的 ARM64 设备。未签名 IPA 不能在 Safari 或「文件」中直接点击安装。它不是 App Store 或 TestFlight 发行版。未在真实 Apple 设备上签名、启动或验证。

[下载 Xcode 工程（推荐）](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.2.0/XiaoGitPlus-2.2.0-Xcode.zip) · [未签名 IPA](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.2.0/XiaoGitPlus-2.2.0-iOS-unsigned.ipa) · [SHA-256](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.2.0/SHA256SUMS.txt)

## 在自己的 Mac 上签名并安装

1. 解压随附的 Xcode 工程包，在 Mac 用 Xcode 打开 `XiaoGitPlus.xcodeproj`。本地资源和翻译模型都已包含，不用运行 Node 服务。
2. 打开 Xcode → Settings → Accounts，登录自己的 Apple 账号。选中项目下的 XiaoGitPlus target → Signing & Capabilities，保持 Automatically manage signing，选择自己的 Team。若标识已被占用，将 Bundle Identifier 改为归自己所有的唯一值；以后升级保持相同的 Team 和标识。
3. 将 iPhone / iPad 连接到 Mac 并在本人设备上确认信任，按系统提示开启开发者模式。选择这台设备作为运行目标，按 ⌘R。Xcode 会用官方 SDK 重新编译和签名后安装，不必先安装未签名包。
4. 若需分发签名 IPA，用具备相应权限的开发者团队执行 Product → Archive → Distribute App，并按目标设备和开发者资质选择适用的分发方式。个人免费签名有设备、有效期等限制，不能用来公开分发。不要把 Apple 密码、验证码、证书私钥交给他人或不明签名网站。

## 功能与边界

- 2.2.0（构建号 29）：在发现页按 Skill 或「给 Agent 用」筛选，区分技能合集、索引、管理器、MCP 服务、Agent 本体和开发框架。可按适配助手筛选；单仓可选核验默认分支的技能文件名，不能据此断言兼容或安全。
- 2.1.1（构建号 28）：支持中文别名、仓库及指定路径直达、分支和社区维护版差异、固定提交阅读、项目分类与资料核验。登录后通过当前账号的 GitHub 官方 API 读取，失败不退回匿名访问；登录时的活跃榜按近期推送项目的总 Star 排序，不是 Trending 原榜。
- 发现、搜索、收藏、热榜、仓库文档和源码阅读、项目问答与对比、流式回答和 Mermaid 图。内置英译简中模型，获取新内容仍需联网。英文原文与译文可切换，内存不足时优先切到原文。
- AI 接口需自己配置，必须支持 HTTPS、OpenAI 兼容格式和跨域访问。提问会将资料摘录交给指定接口，可能产生费用。仅在本次页面运行期间保留密钥。
- 公开内容无需登录。可选 GitHub 账号只支持当前会话使用的个人访问令牌，请按最小权限授权。未接入安卓端设备码登录、Gist 同步、密钥持久保存；网页外链交给系统打开，不提供安卓外链翻译。iOS 版暂不承诺与安卓功能完全一致。
- 建议首次运行先不登录、不填密钥，验证首页、打开一个仓库并切换双语，再测试收藏、旋转及外部链接。

## 从仓库构建

在仓库根目录执行 `npm ci`、`python3 -B ios/build.py`，输出在 `.ios-build/build.*/`。首次构建需要网络以取得固定哈希的开源翻译文件。推荐 macOS + Xcode（使用官方 SDK）；Linux 交叉编译仅供生成未签名开发测试包，需 Clang 和 ld64.lld 18，可设置 `CLANG`、`LD64_LLD` 为工具路径。仅动态引用设备系统框架，没有打包 Apple 系统库。

对已有构建目录运行 `python3 -B ios/xcode.py .ios-build/build.XXXX` 可生成包含本地资源的独立 Xcode 工程包。`node ios/test.mjs .ios-build/build.XXXX` 用安装了 Playwright 的 WebKit 测试页面，设置 `CHROMIUM=1` 可用 Chromium 复核。网页测试不等同于真机验证。

基于 bigww41/xiaogit，由 duanju9 维护。保留 MIT 和各依赖授权，详见 web 目录中的许可、翻译说明及修改过的 MPL 源文件。
