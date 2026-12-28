# 小Git书增强版 · iOS 2.3.0 测试版（构建号 32）

目标设备为运行 iOS / iPadOS 16.4 及以上的 ARM64 iPhone 或 iPad。**未签名 IPA 不能在 Safari 或「文件」中直接安装。** 本版未上架 App Store 或 TestFlight，尚未在 Apple 真机上验证签名、启动或运行。

[下载 Xcode 工程（推荐）](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.0/XiaoGitPlus-2.3.0-Xcode.zip) · [未签名 IPA](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.0/XiaoGitPlus-2.3.0-iOS-unsigned.ipa) · [SHA-256](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.0/SHA256SUMS.txt)

## 在自己的 Mac 上签名并安装

1. 解压随附的 Xcode 工程包，在 Mac 用 Xcode 打开 `XiaoGitPlus.xcodeproj`。本地资源和翻译模型都已包含，不用运行 Node 服务。
2. 打开 Xcode → Settings → Accounts，登录自己的 Apple 账号。选中项目下的 XiaoGitPlus target → Signing & Capabilities，保持 Automatically manage signing，选择自己的 Team。若标识已被占用，将 Bundle Identifier 改为归自己所有的唯一值；以后升级保持相同的 Team 和标识。
3. 将 iPhone / iPad 连接到 Mac 并在本人设备上确认信任，按系统提示开启开发者模式。选择这台设备作为运行目标，按 ⌘R。Xcode 会用官方 SDK 重新编译和签名后安装，不必先安装未签名包。
4. 若需分发签名 IPA，用具备相应权限的开发者团队执行 Product → Archive → Distribute App，并按目标设备和开发者资质选择适用的分发方式。个人免费签名有设备、有效期等限制，不能用来公开分发。不要把 Apple 密码、验证码、证书私钥交给他人或不明签名网站。

## 2.3.0：从收藏生成 Agent 任务书

1. 点项目书签，先选收藏夹。可沿用「默认收藏夹」（未分组），也可多选或新建。点「完成」才保存，关闭不保存。再点书签可改选或取消收藏。
2. 在「收藏 → 项目」选分组，打开「目标组合工作台」分析整组可见项目；只用部分项目时，点「批量」，勾选后选「组合所选」。
3. 输入目标，点「拆解项目」调整分工，再点「生成组合方案」查看步骤与缺口。可离线生成 Agent 任务书，不会自动执行。点「保存方案」后可从「方案库」继续编辑；另点「保存任务书」可保留这次的文字。
4. 可尝试「复制提示词」或「导出 Markdown」。剪贴板和文件保存行为未经真机验证，请在所选位置核对文件；若系统不支持保存，可手动把全文复制到备忘录。

分组目标、方案和任务书仅在本机明文保存，不参与基础备份或加密迁移。工作台在确认后才向 GitHub 请求公开资料或搜索缺少的项目；若选用 AI 复核，预览确认后才把任务书和指令发送给指定接口。

## 功能与边界

- **续读**：读公开教程时点「开启续读」，无需先收藏或下载。位置只记在本机，下次从项目详情或「收藏 → 项目 → 最近在读」继续。内置英译简中模型，获取新内容仍需联网。内存不足时可切回原文。
- **封面**：公开浏览默认加载屏幕内的图片，优先展示项目截图或演示图。详情显示来源及加载状态，动图点按播放。在「设置 → 隐私与数据」打开「封面省流」，或检测到系统省流、慢速网络时，新图片改为点按加载。收藏列表只复用已加载的封面。
- **发现与阅读**：可按 Skill、「给 Agent 用」或适配助手筛选，区分技能合集、索引、管理器、MCP 服务、Agent 本体和开发框架。单仓可选核验技能文件名，不能据此断言兼容或安全。支持中文别名、仓库及路径直达、分支和社区维护版比较、固定提交阅读文档和源码。
- **GitHub 账号**：公开浏览无需登录。登录只支持个人访问令牌，请按最小权限授权。登录后通过账号的 GitHub 官方 API 读取，失败不改用匿名访问；活跃榜按近期推送项目的总 Star 排序，不是 Trending 原榜。
- **遇到 401**：已登录时在阅读器点「重新读取」，先核验原账号，成功后在原处重读。也可到「设置 → GitHub 账号 → 连接或管理账号 → 检查登录」。若 GitHub 不接受当前授权，点「重新授权」并填写原账号的有效令牌，无需先退出。
- **项目问答与对比**：支持流式回答和 Mermaid 图。自配模型接口需支持 HTTPS、OpenAI 兼容格式和跨域访问。提问会将资料摘录交给指定接口，可能产生费用。
- **平台限制**：令牌与模型密钥仅在本次页面会话使用。iOS 不支持设备码登录、Gist 同步或外链翻译，网页外链由系统打开。
- 建议首次运行先不登录、不填密钥，验证首页、打开一个仓库并切换双语，再测试收藏、旋转及外部链接。

## 从仓库构建

在仓库根目录执行 `npm ci`、`python3 -B ios/build.py`，输出在 `.ios-build/build.*/`。首次构建需要网络以取得固定哈希的开源翻译文件。推荐 macOS + Xcode（使用官方 SDK）；Linux 交叉编译仅供生成未签名开发测试包，需 Clang 和 ld64.lld 18，可设置 `CLANG`、`LD64_LLD` 为工具路径。仅动态引用设备系统框架，没有打包 Apple 系统库。

对已有构建目录运行 `python3 -B ios/xcode.py .ios-build/build.XXXX` 可生成包含本地资源的独立 Xcode 工程包。`node ios/test.mjs .ios-build/build.XXXX` 用安装了 Playwright 的 WebKit 测试页面，设置 `CHROMIUM=1` 可用 Chromium 复核。网页测试不等同于真机验证。

基于 bigww41/xiaogit，由 duanju9 维护。保留 MIT 和各依赖授权，详见 web 目录中的许可、翻译说明及修改过的 MPL 源文件。
