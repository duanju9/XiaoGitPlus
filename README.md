# XiaoGitPlus · 小Git书增强版

**开源 GitHub 阅读器，提供 Android 和 Windows 正式版，以及 iPhone / iPad 测试版。** 在手机上刷热榜、离线翻译英文文档、根据源码提问并查看架构图。浏览公开项目和手机本地翻译无需登录或填写模型密钥；AI 问答需自配接口。

XiaoGitPlus is an open-source GitHub reader for Android and Windows. The experimental iOS / iPadOS build requires signing and has not been tested on Apple hardware.

| 下载 | 使用方式 |
| --- | --- |
| **[Android 8.0+ · 1.1.13 APK](https://github.com/duanju9/XiaoGitPlus/releases/download/v1.1.13/XiaoGit-1.1.13.apk)** | 同签名旧版可覆盖升级，无需卸载。建议更新 Android System WebView。[校验值](https://github.com/duanju9/XiaoGitPlus/releases/download/v1.1.13/SHA256SUMS.txt) |
| **[Windows 10 / 11 x64 · 1.1.6 ZIP](https://github.com/duanju9/XiaoGitPlus/releases/download/v1.1.6/XiaoGit-1.1.6-Windows-x64.zip)** | 右键「全部解压」，双击 `XiaoGit.exe`，不需要安装 Node.js。不要只复制 EXE。[校验值](https://github.com/duanju9/XiaoGitPlus/releases/download/v1.1.6/SHA256SUMS.txt) |
| **[iPhone / iPad · 1.1.13 测试版](https://github.com/duanju9/XiaoGitPlus/releases/tag/v1.1.13-ios.1)** | iOS / iPadOS 16.4+。建议下载 [Xcode 工程](https://github.com/duanju9/XiaoGitPlus/releases/download/v1.1.13-ios.1/XiaoGitPlus-1.1.13-Xcode.zip)，按[签名指南](ios/README.md)在 Mac 上安装。[未签名 IPA](https://github.com/duanju9/XiaoGitPlus/releases/download/v1.1.13-ios.1/XiaoGitPlus-1.1.13-iOS-unsigned.ipa) **不能直接安装**。[校验值](https://github.com/duanju9/XiaoGitPlus/releases/download/v1.1.13-ios.1/SHA256SUMS.txt) |

[全部版本](https://github.com/duanju9/XiaoGitPlus/releases) · [Windows 构建与使用](desktop/README.md) · [Android 构建](android/README.md) · [反馈问题](https://github.com/duanju9/XiaoGitPlus/issues)。Windows 版未做代码签名，请核对校验值，不要关闭系统防护。

> **认准仓库 `duanju9/XiaoGitPlus`。** 本项目由 [duanju9](https://github.com/duanju9) 基于 [bigww41/xiaogit](https://github.com/bigww41/xiaogit) 独立维护，保留原项目提交历史和 [MIT 许可](LICENSE)，不是上游官方发行版。感谢原作者 bigww41！
>
> 应用名称仍为「小Git书」。加密同步目前只支持 Android 与 Windows。iOS 测试版未上架 App Store 或 TestFlight，尚未在 Apple 真机上验证。

**[九张功能图与推广文案](docs/media/README.md)** · [九图打包下载](https://github.com/duanju9/XiaoGitPlus/releases/download/v1.1.13-ios.1/XiaoGitPlus-1.1.13-Media.zip) · [历史七图备份](https://github.com/duanju9/XiaoGitPlus/releases/download/v1.1.13-ios.1/XiaoGitPlus-1.1.6-Posters.zip)

## 可以做什么？

| 看 GitHub 热榜 | 中英对照读文档 | AI 对比项目 | 手机与电脑同步 |
| :---: | :---: | :---: | :---: |
| <img src="docs/android/trending116.png" width="220" alt="GitHub 日榜、周榜和月榜"> | <img src="docs/android/bilingual116.png" width="220" alt="React 公开说明中英对照"> | <img src="docs/android/compare116.png" width="220" alt="比较 LocalSend 与 Syncthing 的使用场景"> | <img src="docs/android/sync116.png" width="220" alt="加密合并两台设备的收藏，问答单独启用"> |

- **发现和阅读**：按分类浏览图文卡片，查看 Trending 日、周、月榜，读公开仓库的 README、Issue 和版本更新。安卓 1.1.7 起可直接离线英译简中；Windows 和安卓 1.1.6 仍需[本机翻译服务](INSTALL.md)。
- **源码与提问**：按目录和行号定位源码。可从收藏、GitHub Star、热榜混选最多 4 个项目，先检查资料，再按实际使用场景提问。AI 需要自配模型接口，可能产生费用。
- **可选同步**：默认关闭；使用同一 GitHub 账号、独立同步口令和每台设备各自的加密 Gist，不同步令牌或模型 API Key。

*以上为安卓 1.1.6 包内页面渲染，账号、同步内容和 AI 回答为演示数据。*

## iPhone / iPad 测试版

| 发现页 | 离线英译中 |
| :---: | :---: |
| <img src="docs/ios/home.png" width="258" alt="iOS 包内的发现页"> | <img src="docs/ios/bilingual.png" width="258" alt="React 说明中英对照"> |

上图由 Linux WebKit 加载包内页面生成，并非 iPhone 实机截图。已测试首次进入、离线模型与图表渲染，热榜和 AI 流式响应使用模拟数据。未验证 Apple 签名、真机启动和原生网络请求。

测试版可选用个人访问令牌连接 GitHub，仅在本次会话保留凭据。暂不支持设备码登录、Gist 同步或外链翻译，外部链接由系统打开。详见 [iOS 功能与限制](ios/README.md)。

## 把安卓手机收藏同步到电脑

1. **手机先上传**：打开「设置 → 加密同步 → 登录并授权 Gist」。若已登录，点「授权 Gist」。确认 GitHub 官网账号与权限，返回后点「检查云端」。首次创建独立同步口令（至少 12 个字符），等到显示「同步完成」。
2. **电脑再合并**：右上角「手机同步」或 `Ctrl+Shift+S`，授权同一个 GitHub 账号，检查云端，输入相同口令。已有数据却显示 0 份时请先核对账号。每台设备各自创建一份密文，不要复制应用数据目录。
3. **以后使用**：两端都可打开「自动同步」，仅在应用运行、已登录且解锁时生效。需要马上切换设备时，先在原设备「立即同步」，再在目标设备点一次。电脑退出后需要重新登录，两端重新启动都要解锁。

可同步收藏、点赞、作者关注、屏蔽、最近 200 项历史、兴趣与权重、阅读模式和自定义榜单。新设备的独有项目会合并，同名设置首次优先沿用云端。开启「保存并同步新问答」后还可恢复最近的单条问答（最多 30 条或约 175 KB），继续追问。**GitHub 登录令牌、模型 API Key、模型配置、留言和隐私开关不参与同步**。本机收藏不会自动变成 GitHub Star。

同步使用 GitHub Secret Gist，`gist` 权限覆盖账号的全部 Gist；应用只读写专用同步文件。链接持有者能下载密文。口令不上传，忘记无法找回。清除本机数据不会删除云端或历史版本。详见[隐私声明](NOTICE.md)。不使用同步无需额外授权。

![桌面版发现页，右上角可打开手机同步](docs/desktop/discover.png)

*桌面界面截图：使用同版 Electron 在 Linux ARM64 测试环境渲染，关闭外部图片。并非 Windows 实机截图。*

## Android 1.1.13 更新记录

本次合并 1.1.6 之后的安卓端改动，无需逐版安装。

- **1.1.13 · GitHub 原版网页**：修复跳转链接被误报为「无法在只读模式中打开此页」。原版页面改用独立的应用内浏览窗口，支持正常跳转、翻译及加载失败重试。账号授权和文件下载仍需使用系统浏览器。
- **1.1.12 · 问答链接翻译**：官网、演示和文档网页可切换双语、仅中文或原文。纯文本说明可以翻译；源码和指定行号保留原样。
- **1.1.11 · 大型仓库取材**：根目录没有 README 时继续查找子目录说明和相关文件，标明取材范围。
- **1.1.10 · 试用与安装入口**：区分在线试用、项目主页、下载页和依赖库。项目解读可引用实际说明，不再仅依据简介。
- **1.1.9 · 连续追问**：沿用当前项目的文档和源码摘录，刷新可重新读取。
- **1.1.8 · 流式问答与架构图**：支持停止生成、切换普通回答和本地预览 Mermaid 图表。
- **1.1.7 · 内置离线英译中**：手机不再需要额外部署翻译服务。新网页和项目资料的加载仍需要网络。

**试试看**：在「项目问答」中加入 `airwindows/airwindows`，输入「能直接用吗？有试用入口吗？画出架构图」，先点「检查资料」。检查不消耗模型额度；只有发送问题才调用配置的模型。单个插件的样本不代表整个仓库。

## 早期版本

- **1.1.6 · Windows 便携版**：独立桌面窗口，手机与电脑可以合并收藏及阅读偏好，支持手动和自动同步。
- **1.1.5 · 可选加密同步**：多设备独立副本，问答记录单独开启。同步格式与本次发布兼容。
- **1.1.4 · 沉浸双语**：安卓端支持对公开文档、帖子和应用内 GitHub 原版阅读页进行双语阅读，保留代码。实时翻译仍需本机翻译服务。
- **1.1.3 · 从收藏和热榜提问**：打开「热榜 → GitHub 热榜」查看[日榜、周榜和月榜](https://github.com/trending)，按原榜顺序显示排名与新增 Star。点「提问」，或从「本机收藏」「我的 Star」「GitHub 热榜」混选项目对比。修复部分硬件仓库显示 0 字符的问题，支持 `README.mdx` 和子目录说明文档。
- **1.1.2 · 一键登录**：在「GitHub」点「一键登录 GitHub」，应用复制短码并打开官网。在第一个格子粘贴，核对账号和权限后授权，切回应用即可。无需自行注册 OAuth 应用。
- **1.1.1 · 应用内读源码**：常用仓库、帖子及源码链接在应用内打开。问架构和实现时，自动模式会尝试读取相关源码。也可以在「代码」里选文件，点回答中的引用跳转到原文。

**试一下硬件项目：** 在项目问答中加入 [ZitaoTech/Hackberry-Pi_Zero](https://github.com/ZitaoTech/Hackberry-Pi_Zero)，选「核心架构是什么？」并点「检查资料」。展开可核对主说明、屏幕、键盘和 I²C 等资料。检查不调用模型；只读取文本，不解析 PDF、图片或固件。

## 在手机上怎么用？

| 发现项目 | 阅读仓库 |
| :---: | :---: |
| <img src="docs/android/discover.png" width="310" alt="发现页的图文项目卡片与中英双语切换"> | <img src="docs/android/readme.png" width="310" alt="手机阅读 README 与切换仓库栏目"> |
| 按分类浏览，切换双语、仅中文或原文。 | 点「项目与帖子」读文档、看讨论和版本更新。 |

| AI 对比 | Issue 与评论 |
| :---: | :---: |
| <img src="docs/android/compare.png" width="310" alt="多仓库对比回答、表格和资料来源"> | <img src="docs/android/issues.png" width="310" alt="Issue 详情、楼主和评论区"> |
| 点「+ 对比」，先检查资料，再提问或追问。 | 打开帖子看回复，登录后可评论，发送前先预览。 |

以上截图使用 1.1.0 安装包内的界面，在手机尺寸视口渲染。仓库、图片、用户、帖子及模型回答均为演示数据，不代表真实项目或账号。

**试一次对比：** 选中两个项目，输入「我想离线使用，哪一个更适合？请列出依据和不确定的地方」。先点「检查资料」查看每个仓库读到了什么，再决定是否使用深度模式。提问需要配置自己的模型 API，可能产生费用。

**翻译说明：** 安卓 1.1.7 起，[内置模型](android/README.md)可在手机本地翻译英文简介、README 和帖子。无需另装服务或填写 API Key，首次需等待模型加载；不支持时显示原文，请更新系统 WebView 后重试。获取新的 GitHub 内容仍需联网。Windows 1.1.6 和更早的安卓包使用[本机翻译服务](INSTALL.md)。

## 其他使用方式

[上游网页版](https://bigww41.github.io/xiaogit/) · [上游插件下载](https://github.com/bigww41/xiaogit/releases/latest) · [本地安装](INSTALL.md)。上游网页和预生成文件可能与本分支的 Android 功能不同。

| 入口 | 使用方法 |
| --- | --- |
| 网页版 | 打开上面的链接，或下载 docs/index.html 在浏览器中打开 |
| DeepSeek Harness | 解压 dsh-xiaogit.zip，添加含 package.json 的插件目录，重启后点侧栏「小Git书」 |
| WorkBuddy | 导入 workbuddy-xiaogit.zip 解压后的插件目录，或导入 xiaogit-skill.zip 内的技能，说「打开小Git书」 |
| 本地服务 | 按 [安装步骤](INSTALL.md) 启动，可交给电脑上的 AI 执行 |
| Android 实验版 | 见 [构建与测试](android/README.md)，WebView 加载随包资源，浏览、账号和问答不依赖 Node 服务 |

DSH 面板嵌入线上站点，需要能访问 GitHub Pages。WorkBuddy 优先使用内置浏览器，也可以预览随包附带的 HTML。宿主未提供自动预览工具时，点击返回的文件链接打开。

网页与插件版默认匿名调用 GitHub，AI 功能使用自己填写的密钥直连所选接口，受跨域规则限制。收藏等数据保存在当前浏览器或宿主的本地存储中，不同入口可能不共享，禁用存储时无法持久保存。请勿在不信任的页面填写密钥。

## 项目阅读、问答与 GitHub 账号

- 在项目卡片或详情中选择「项目与帖子」，也可在顶部 GitHub 入口粘贴公开仓库、Issue 或讨论链接。支持阅读 README、Issues、讨论及发布记录。GitHub 讨论需要登录，在官网参与。
- 「项目问答」提供自动、仅 README、深度三种模式。登录后优先通过 GitHub API 读取公开仓库的 README 和目录树；限流或超时时尝试公开页面与文件直链。文件摘录不等于完整源码审计。公开资料在本机缓存 30 分钟；「刷新」重新取材。
- 发送问题时，项目摘录、问题与至多 4 轮历史发送给所选模型，深度模式可能花费更多 Token。问答默认不存档；启用加密问答后会保存新问答。回答、帖子中的 Markdown 经 markdown-it 和 DOMPurify 处理。
- 登录可查看公开 Star、关注列表和收到的公开事件；本机收藏与 Star 相互独立。在有权限的公开仓库可加星、取消加星、新建 Issue、评论及编辑本人的内容。提交前请核对目标账号、仓库和公开内容。退出不会撤销已发表内容或 GitHub 授权。
- 网页端个人访问令牌仅当前页面使用。安卓端支持 GitHub 设备授权，也可通过「其他登录方式」使用自己的 OAuth App 或个人访问令牌，可选用 Android Keystore 加密保存。GitHub 账号不提供 AI 额度；请勿把令牌或密钥填入问答框。

## 使用与隐私

首次进入会展示[使用与隐私声明](NOTICE.md)。个性化推荐、记录浏览行为和自动 AI 推荐均默认关闭。可在「设置 → 隐私与数据」随时更改。关闭记录后停止新增浏览活动和页面快照，主动操作及模型用量仍在本机保存。关闭个性化后不再根据历史排序或自动发送推荐主题。已保存的数据可在同一处确认清除，各浏览器和插件环境需要分别操作。

原创代码使用 [MIT 许可](LICENSE)。Lucide 图标遵循[第三方许可](docs/lucide-LICENSE.txt)，第三方项目及配图不在本项目 MIT 授权范围内。

## 本地版

Node.js 22+，运行 `npm ci` 和 `npm start`，打开 http://127.0.0.1:5178 。仅监听本机，无需注册。

首页来自 public/data.json 的 24 个 GitHub 仓库快照，中文标题为编辑撰写，图片由来源网站加载。分类、搜索、近期新建榜和后续分页通过 GitHub API 获取，结果缓存 10 分钟。未认证访问有频率限制。远程 README 配图不可用时显示项目名。精选榜按累计 Star 排序，不代表每日增量。图像和项目归原作者所有。

可在设置页填写 DeepSeek 密钥（刷新清除），或为本地 Node 进程提供 DEEPSEEK_API_KEY。默认模型 deepseek-flash，thinking.type 为 disabled。也可使用兼容的自定义接口，需允许浏览器跨域请求，并支持相应参数。请只填信任的服务地址。服务进程的密钥只发给 DeepSeek，不用于自定义接口。请勿将本地服务暴露到公网。

AI 探索会发送提示词、需求及候选仓库摘要，开启个性化后还会附加兴趣标签，通常分两次请求。AI 解读还会尝试读取公开说明与使用入口。每日预算按浏览器本地已记录的用量判断，单次请求可能超过剩余额度。开启个性化后首页根据本机行为调整排序，偏好滑块同时用于本地排序和 AI 筛选。点赞、收藏、作者关注、浏览记录及留言保存在当前浏览器，不同步到 GitHub。关注后，详情页会从 GitHub 获取该作者的其他项目，最多预览 3 个。关注页轮流展示各位作者的项目，向下滚动会继续加载，某位作者的项目看完后由其余作者接续。点击卡片或详情里的作者头像、名称可按 Star 数浏览该作者的项目，向下滚动加载更多。

首次确认隐私选项后，新手引导会逐步高亮导航按钮、搜索框、自定义标签和换一批，并打开项目详情演示关注和分享，可跳过，也可在「设置 → 隐私与数据 → 新手引导」重看。切换分类或离开发现页时，已显示的列表和阅读位置会临时保留在当前页面内，点「换一批」可主动更新。详情页点「分享」可复制当前仓库地址或包含该地址的 Agent 安装提示词。

按 / 搜索。详情页用左右键切图、上下键切换项目、Esc 关闭。点击图片切换适应与裁切预览。

## 推荐、标签与启动设置

- 打开「设置 → 启动与推荐」后保存。开启记录后默认恢复上次页面，另一选项在启动时刷新发现页。页面离开或切到后台时保存列表、分页、探索输入、项目弹窗与滚动位置。密钥不会随页面保存。
- 发现页优先展示新拉取的项目。关闭记录时，当前标签页仅为首页翻页临时保留两个页码，不保存搜索词或项目列表。开启恢复时，重新打开会回到原位置。在发现页或搜索页顶部手动刷新浏览器会继续换一批，打开详情或已向下滚动时保留阅读位置。
- 详情页的 # 标签来自仓库 Topics。未填写 Topics 的精选仓库使用编辑补充标签，其余仓库尝试使用语言名，补充标签在详情中标明。点击文字按 topic 精确搜索，书签用于收藏。手动搜索也可输入 #robotics。
- 开启浏览记录后，IndexedDB 的 xgit-activity/events 记录卡片可见、按钮点击、打开详情、停留、点赞、收藏、屏蔽、标签、跳转等活动。曝光按本次列表去重，详情可见至少 3 秒才计停留。完整记录保留在本机，清除站点数据会删除记录与收藏。
- 开启个性化后，最近 500 条有效互动参与本机排序，权重以 7 天为半衰期，并结合现有收藏、历史、关注、重复浏览、热度和探索偏好。发现页结合兴趣标签检索与普通热门结果，刷新首页或加载下一批时使用更新后的偏好。
- 自动 AI 推荐默认关闭。启用后按照 5、10、20、50、100 次有效互动的间隔，发送最多最近 100 次互动的标签计数摘要以及通用提示词、偏好和兴趣标签。默认间隔 20 次。调用共用每日预算，失败时使用本机排序。自动分析只接受已知标签的数字权重，限定在 -6 到 6，不执行模型输出。
- 「导出推荐脚本」生成可独立导入的 xiaogit-recommend.mjs，默认导出函数接收含 id、topics、stars 的项目数组。脚本带有本地兴趣快照，不含密钥、原始日志或浏览过的项目列表。导出后不会自动同步后续偏好。

## 自定义首页标签和热榜

在发现页分类或热榜列表后点击「＋」，用自然语言描述需求，再点「AI 生成脚本」。模型调用一次，按固定字段输出参数，浏览器校验后生成可预览、可导出的查询与排序脚本。也可手动设置。保存后的规则仅存在当前浏览器中，重新使用不再请求模型。自定义首页标签与 GitHub Topics 收藏各自独立。

搜索条件包括关键词或 topic、语言、新建天数和最低 Star 数。候选集来自 GitHub 按 Star 降序返回的结果。自定义榜单在已加载的候选中综合 Star 对数和关键词命中比例排序，首页标签只对新增批次排序。导出 .mjs 提供 query() 和默认排序函数。

普通搜索、标签搜索和 AI 探索向下滚动时追加结果。「换一批」将整批去重后的新项目排在旧结果之前，两批之间用一条横线分隔，提示按实际渲染数量计数。没有更多结果时保留原顺序。AI 探索续页沿用第一次生成的关键词，每个非空新批次调用模型筛选一次，达到预算或筛选失败时改用本地排序。单次查询最多请求 40 页。

## 我的兴趣画像

「我的 → 兴趣画像」默认折叠，展开可查看来源并逐项删除。按当前项目的点赞与收藏、已收藏的标签、近 7 天主动查看的标签、近 30 天对至少两个同主题项目的深入浏览计算。深入浏览要求单次可见阅读至少 10 秒或点击仓库链接。每个项目最多贡献一个可识别的主题。单纯打开、曝光不建画像，AI 只能微调已有证据的主题。删除后该主题不再参与画像、兴趣检索、推荐脚本和后续 AI 行为分析，历史和收藏保留。使用「已移除」恢复时按仍有效的证据重新计算。


## 构建

安装依赖后运行 `npm run build`，同步生成 docs/index.html 和 WorkBuddy 的单文件副本。GitHub Pages 从 main 分支的 /docs 发布。
