# XiaoGitPlus · 小Git书增强版

**一个用中文逛 GitHub、读文档、整理开源项目的阅读器。** 喜欢的项目可以收进多个收藏夹。想把它们用在一起时，选一组项目，写下需求，就能比较各自适合做什么，整理成可编辑的方案和 Agent 任务书。

[下载 2.3.0](https://github.com/duanju9/XiaoGitPlus/releases/tag/v2.3.0) · [安装指南](INSTALL.md) · [九张功能图](docs/media/README.md) · [隐私说明](NOTICE.md) · [反馈问题](https://github.com/duanju9/XiaoGitPlus/issues)

![小Git书增强版 2.3.0：左为双列项目发现页，右为按能力查看候选项目的整组对比总览](docs/media/v2.3.0/cover.jpg)

浏览公开项目不需要登录。整理收藏、用已有资料生成方案和任务书不需要模型密钥。**AI 问答和复核是可选功能**，需要自配接口，可能产生费用。

XiaoGitPlus is an independent, open-source GitHub reader for Android and Windows. Explore repositories, read bilingual documentation, compare projects and export an implementation brief. The experimental iOS build requires signing.

## 下载与升级

| 平台 | 安装方式 |
| --- | --- |
| **[Android 8.0+ · APK](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.0/XiaoGit-2.3.0.apk)** | 版本码 **33**，沿用原包名和签名。先备份，再直接覆盖同签名旧版。已装 2.3.0 试用版（31 / 32）请手动下载，应用内只比较版本名。不要为解决冲突而卸载。 |
| **[Windows 10 / 11 x64 · 便携 ZIP](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.0/XiaoGit-2.3.0-Windows-x64.zip)** | 退出旧版，完整解压到新目录，运行 `XiaoGit.exe`。无需安装 Node.js。未做 Windows 代码签名，请核对校验值，不要关闭系统防护。 |
| **[iPhone / iPad · Xcode 工程](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.0/XiaoGitPlus-2.3.0-Xcode.zip)** | iOS / iPadOS 16.4+ 开发测试版。按[签名指南](ios/README.md)在 Mac 上编译安装。另有[未签名 IPA](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.0/XiaoGitPlus-2.3.0-iOS-unsigned.ipa)，**不能直接安装**，未在 Apple 真机验证。 |

[SHA-256 校验值](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.0/SHA256SUMS.txt) · [功能图与分享文案 ZIP](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.0/XiaoGitPlus-2.3.0-Media.zip) · [全部版本](https://github.com/duanju9/XiaoGitPlus/releases) · [变化记录](android/CHANGELOG-local.md)

> 本项目由 [duanju9](https://github.com/duanju9) 基于 [bigww41/xiaogit](https://github.com/bigww41/xiaogit) 独立维护，应用名称仍为「小Git书」。保留原项目提交历史和 [MIT 许可](LICENSE)，不是上游官方发行版。感谢原作者 bigww41！

## 从收藏到方案：做一个外语菜单阅读器

假设你找到了一个 OCR 识字项目、两个翻译库和一个语音工具。真正要做决定的是：**两个翻译库选哪个？语音工具要整套接入，还是只用朗读？**

| ① 点书签，选收藏夹 | ② 写目标，挑候选 | ③ 定分工，查缺口 |
| :---: | :---: | :---: |
| [![收藏到，支持多选和新建](docs/media/v2.3.0/02.jpg)](docs/media/v2.3.0/02.jpg) | [![目标组合工作台的需求输入页](docs/media/v2.3.0/03.jpg)](docs/media/v2.3.0/03.jpg) | [![组合方案中的分工和接入步骤](docs/media/v2.3.0/05.jpg)](docs/media/v2.3.0/05.jpg) |

1. **点书签就选夹**。可以用默认收藏夹，也可以多选或新建。点「完成」才保存，返回不会误收藏。再点书签能调整归属或取消收藏。本机收藏不会变成 GitHub Star。
2. **在「收藏 → 项目」选中目标组，打开「目标组合工作台」**。写下「在安卓手机上离线识别菜单，翻译并朗读」。默认分析整组可见项目，不受页码和搜索筛选限制；也能从「批量 → 组合所选」开始，或跨组增减。
3. **按能力比较**。筛出两个翻译库，查看平台、技术栈、许可线索，选一个当翻译模块。语音工具只勾朗读。可选最简、择优、本地优先、可扩展四种策略。资料不够时，确认后再核验公开信息或搜索缺口。
4. **保存或导出**。方案可以重开、修改和另存；「保存任务书」则保留当时的文字。可离线复制或导出 Markdown，交给选定的 Agent。不会自动安装依赖、合并代码或运行任务书。

工作台给的是待核对的建议，不是兼容性、许可或安全保证。分组目标、方案和任务书只在本机明文保存，不进入基础备份、自动同步或加密迁移。请勿填写密钥，导出前先核对内容。

## 2.3.0 还改了什么？

- **公开项目封面**：进入屏幕后默认加载，详情显示来源。滚动、页面重绘或暂停播放时保留已显示的静帧。无可用配图时仍有本机插画。动图点按播放；省流或慢速网络下按需加载。收藏列表只复用当前缓存，不保证重启后还有原图。
- **教程续读**：单独选择「开启续读」后，回来时可从项目详情或收藏中的「最近在读」继续。无需先收藏。进度只保存在本机；要离线打开，请另存文档到书架。
- **已登录却收到 401**：在阅读器点「重新读取」，先核验原账号，成功后读回原版本。也可去「设置 → GitHub 账号 → 连接或管理账号 → 检查登录」。若 GitHub 仍拒绝授权，再用原账号「重新授权」，无需先退出。不会改用游客、换提交或自动重发写操作。
- **保存更可靠**：同页连续修改方案时，保留最新角色、能力和用途。留言未能写入时不清空输入框。此版已包含本地 2.2.1 的修改，不需要安装过渡版。

## 发现、阅读和比较

| 想做什么 | 从哪里开始 |
| --- | --- |
| 找仓库、分支或文件 | 搜索 `owner/repo`、中文名，或粘贴公开 GitHub 链接。可确认本机别名、比较 Fork 和分支差异、固定到一次提交。 |
| 找 Skill、MCP 或 Agent | 发现 → Skill / 给 Agent 用；或在助手输入「给 Codex 用的技能合集」。可检查分类依据，确认后再联网扩搜。单仓可选检查技能文件名，不读取技能正文，不执行脚本。 |
| 看热榜 | 未登录可看 GitHub Trending；登录后使用官方 API 活跃榜，按近期推送项目的总 Star 排序。两者口径不同。 |
| 看懂英文和源码 | README、帖子、发布和代码可在应用内阅读。Android、iOS 内置英译简中模型；Windows 和本地网页需要[本机翻译服务](INSTALL.md#本机双语版可选)。获取新内容需要联网。 |
| 研究和对比 | 从本机收藏、Star 或热榜选 1–4 个项目。先点「检查资料」，再选自动、仅 README 或深度模式提问，也可保存研究卡、试用记录和笔记。 |
| 追踪版本 | 在「收藏 → 更新」手动检查订阅、周报和版本说明差异。订阅不等于 GitHub Star。 |

[更多使用示例](android/README.md#如何按需求找项目) · [全部九张图](docs/media/README.md) · 图片为 Android 版本的手机尺寸页面渲染，使用示例数据，并非实机截屏。

## 把安卓手机收藏同步到电脑

1. **手机先上传**：打开「设置 → 加密同步」，登录并单独授权 Gist，检查云端，首次创建至少 12 个字符的独立同步口令，等到「同步完成」。
2. **电脑再合并**：点「手机同步」或按 `Ctrl+Shift+S`，授权同一 GitHub 账号，检查云端并输入相同口令。若已有云端数据却显示 0 份，先核对账号。不要复制整个应用数据目录。
3. **以后使用**：可以手动点「立即同步」，也可开启自动同步。只有应用运行、已登录、已解锁时才生效。电脑重启程序后需重新登录，两端都要重新解锁。

同步默认关闭，仅 Android 与 Windows 支持。收藏、点赞、关注、屏蔽、最近 200 项历史和部分偏好可合并；新问答需单独开启。**收藏夹、私注、方案、登录凭据和模型密钥不同步**。`gist` 权限涵盖账号全部 Gist，应用只读写专用 Secret Gist。知道链接的人可以下载密文，口令丢失无法找回。清空本机不会删除云端或历史版本。

手动「跨设备 · 加密迁移」与 Gist 同步相互独立，可选择资料、预览再合并。离线进度单独迁移，不含正文。基础备份、Markdown 和导出的任务书是明文，请妥善保管。

## 账号、隐私和模型

- 登录后用当前 GitHub 账号查询公开项目。搜索与普通读取分别计额，公开性核验也会占用额度。可查看 Star 和公开事件，在有权限的公开仓库提交 Issue 或评论。提交前请核对账号和内容，退出本机不会撤销 GitHub 授权或已发表的内容。
- 个性化推荐、记录浏览行为和自动 AI 推荐默认关闭。在「设置 → 隐私与数据」调整偏好、封面省流或清除本机数据。阅读位置由独立开关控制。图片来源站点会收到 IP 等网络信息，不会收到应用的 GitHub 令牌。
- 模型接口只填可信地址。问答会发送问题、所选资料和最多四轮上下文；自动 AI 推荐需另开，会发送标签和互动摘要。工作台复核只在预览确认后发送任务书与指令。模型可能计费，回答和架构图需自行核实。
- 详见[使用与隐私声明](NOTICE.md)。Lucide 图标遵循[第三方许可](docs/lucide-LICENSE.txt)。项目截图、商标等归各自权利人所有。

## 本地使用与开发

Node.js 22+，在项目根目录运行：

```sh
npm ci
npm start
```

访问 `http://127.0.0.1:5178`。不要把服务暴露到公网。首页含 32 个精选仓库快照，后续搜索与分页访问 GitHub。可在设置中选 OpenAI 兼容接口，或仅为本地进程设置 `DEEPSEEK_API_KEY`。服务器密钥不用于自定义接口。

- `npm run build` 生成[浏览器单文件版](docs/index.html)及 WorkBuddy 的内置副本。下载 HTML 后在可信环境打开；静态版受浏览器的存储与跨域策略限制，不含手机翻译模型。此仓库未启用 Pages。[上游网页](https://bigww41.github.io/xiaogit/)与[上游插件](https://github.com/bigww41/xiaogit/releases/latest)由原作者维护，功能可能不同。
- 平台构建与测试：[Android](android/README.md) · [Windows](desktop/README.md) · [iOS](ios/README.md) · [本地部署与翻译](INSTALL.md)。打包页面和升级回归使用模拟环境，不等于在目标设备上完成安装验收。
