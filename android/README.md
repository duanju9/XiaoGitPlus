# Android 2.3.0 · 目标组合工作台

[下载 APK](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.0/XiaoGit-2.3.0.apk) · [SHA-256](https://github.com/duanju9/XiaoGitPlus/releases/download/v2.3.0/SHA256SUMS.txt) · 正式版版本码 33，沿用 `local.xiaogit.reader` 和原签名。同签名旧版和两份试用版（31 / 32）可尝试覆盖升级，无需先卸载。请先备份；不支持直接降级。模拟升级不等于真机覆盖验证。

**收藏到**：点详情书签、卡片「… → 收藏到…」或搜索和版本页的「收藏仓库」，直接弹出收藏夹。可沿用默认收藏夹（未分组），也可多选或新建。点「完成」才写入，返回不保存。再次点书签会勾选原来的夹，可改选或明确取消收藏。分组、备注和状态只存本机。

在目标组合工作台为分组填写需求，按整组、批量子集或跨组增减后的候选拆解。对比总览可按能力筛选，点行修改角色、用途和选中的能力。每次最多 2048 个候选；核验默认分支资料需确认，每批 1–12 项。不改代码或执行安装。选择组合策略后可看分工、重合、缺口、许可及待验证项。缺口可带到公开搜索预览。仅凭关键词不能断言可接入。

方案和任务书各最多 80 份，共享约 120 万字符及系统配额。另存任务书后，编辑原方案不改变快照。取消收藏后原记录仍在；含不再可见项目的任务书需要恢复收藏后查看。可离线复制提示词，或通过系统选择器导出 Markdown。只有确认模型预览才会提交任务书。旧版 2.2.1 的本机续读、最近在读和封面改进一并提供。

**确认读取身份**：设置 → GitHub 账号，或打开「分支与维护版」。显示「GitHub 官方 API · 已登录」时，搜索、仓库核对、Fork、差异、目录、README、文件、核验与更新用当前账号读取。无需额外权限；不会给图片、网页、模型或下载地址附加 GitHub 令牌。未登录仍可浏览公开仓库。已登录的热榜按近期推送项目的总 Star 排序，不冒充 Trending 原榜；部分插图改为手动查看，避免自动请求原始文件。

**失败不换身份或版本**：一次 401 不代表授权过期。点「重新读取」先向 GitHub 核验原账号，成功后重读当前内容；也可从「设置 → GitHub 账号 → 连接或管理账号 → 检查登录」主动检查。设备密钥暂时不可用时，先解锁再试。若 GitHub 仍拒绝授权，可直接点「重新授权」，无需先退出。不会自动重发写操作。403 请检查权限，429 请等待限额恢复。搜索与普通读取分别计额，核对公开状态可能另耗额度。

**项目封面**：公开浏览默认加载屏幕内的图片并显示加载提示，详情可见图片来源。优先显示项目配图，缺图时可用 GitHub 公开仓库预览。重绘和暂停播放时保留静帧。离线或收藏列表只复用已加载的图片，不保证重启后仍有图片。可在设置打开「封面省流」，慢速网络或系统省流也会改为点按加载。

## 手机使用路径

- **发现**：手机默认两列，横滑切频道；极窄屏或大字号自动减少列数。左上菜单保留原入口，底栏进入分类、助手、收藏和我的。卡片的「…」收纳提问、对比、分享等。下拉或菜单「换一批」刷新。新项目按建库时间筛选，小众活跃按星数与推送时间筛选；横滑至「合并已载入」可对本次浏览过的这些频道去重，不额外搜一轮。
- **定位仓库**：点右上角放大镜，输入 `owner/repo` 或粘贴 GitHub 链接。不走关键词排行，不把同名仓库、Fork、上游或默认分支互换。多条链接先选一项。含斜杠的分支与路径会核对引用及实际提交，歧义时让你选；无法确认时不回退到默认分支。公开接口可能限流，404 不等于已删除。
- **中文查找**：先核对作者、完整仓库名和命中依据；必要时点「查 README」。确认后点「记住这个中文名」，下次在本机优先匹配，设置中可改绑或清空。重复提交回首批，强制刷新才更新缓存，加载更多才翻页。普通搜索默认相关度，热度与更新时间只在同档内调整。收藏搜索只查本机；订阅检查正式发布，不跟踪分支。
- **分支与维护版**：本仓分支、社区 Fork、直接上游、网络源头与未证实同源分开。选择比较基准，输入想要的变化，按预算核对一批或选 1–3 项对比。可展开变更文件、增删行和提交。比较范围取决于 GitHub 返回的分页与截断，不代表穷尽所有改动。相同内容可折叠，未查不等于没变，Fork 关系也不是安全背书。
- **保留版本**：收藏仓库、固定分支、锁定提交和本机首选是四件事。固定分支需手动检查；首选只提示，不覆盖粘贴地址。指定版本的资料、离线副本和进度与默认版隔离。研究卡可以按版本保存；普通问答与普通项目对比仍按仓库默认分支取材。别名和固定版本记录不随基础备份、加密交换或 Gist 迁移。

## 如何按需求找项目

### 先分清“提供什么”和“谁会用”

发现页点 **Skill**，只筛提供技能的项目；点 **给 Agent 用**，还会看到可供助手调用的工具、MCP 服务端等。多维筛选新增以下三项，合计 14 维、19 种项目主类型。既有类型和缓存枚举编号保留。

| 维度 | 例子 |
| --- | --- |
| AI 形态 | 单项 Skill、Skill 合集、Skill 索引、Skill 管理；MCP 服务端、客户端、SDK；Agent 工具、插件、子代理、Hooks；提示词、指令规则、工作流；开发框架与 SDK、记忆与检索、评测与观测、执行沙箱。只有技能线索、数量不明时仅标 Skill。 |
| Agent 用途 | 给 Agent 用（补充现有助手能力）、开发 Agent（编写或评测助手）、Agent 本体、运行与管理、学习与索引。 |
| 适配助手 | Claude Code、Codex、Cursor、GitHub Copilot、Gemini CLI、OpenCode、OpenClaw、Windsurf、Cline、Claude Desktop。仅表示有适配线索，未实测。 |

例如 `openai/skills` 是 Codex 技能合集；`vercel-labs/agent-browser` 是给 Agent 调用的命令行工具；`openai/openai-agents-python` 用于开发 Agent；`openai/codex` 本身就是 Agent。纯链接目录、技能管理器、教程、生活技能、只说明支持某种格式的项目，不据此认定为技能包。卡片可同时标明主类型与附带形态。

在助手里试试“给 Codex 用的技能合集”“Claude Code 的 Skills”“开发 Agent 的框架”。先查本机，**去 GitHub 找更多** 会先预览候选关键词，再由你确认。8 张新增卡是本地编写的项目摘要，不含下载的技能、实时 Star 数或实测结论。

**可选核验**：点卡片分类标签 → 资料核验 → 勾选「同时检查 Skill 文件」→ 确认联网核验。只在这次单仓核验里额外请求默认分支目录树，最多 4 次资料请求，账号公开性核对另计。忽略常见示例、测试和依赖目录、空文件及符号链接。按筛出的 `SKILL.md` 路径去重，完整清单 1 份推测单项，至少 2 份推测合集，截断只见 1 份不判单项。未找到不代表没有；特殊布局可能漏判，副本可能多计。只看文件名，不能判断内容、可安装性或安全性，不下载技能正文、不执行脚本。结构缓存不保留目录路径与数量。点画像查看依据或手动修正。

### 其他入口

1. **发现、搜索、热榜、收藏 → 多维筛选**。横滑快速选择小工具、大工具、框架、编程语言、底座等，或组合类型、领域、用途、适用人群、目标平台、运行方式、使用门槛、成本与条件、成熟度、价值专题、改造难度。不同维度取交集，同一维度任选；成本条件须同时满足。「待核实」表示本维度尚无线索。筛选只看当前列表，切换栏目重置，收藏在分页前筛选，批量全选包含全部匹配页。
2. **项目卡片 → 分类标签**。点各行查看依据，也可修正任一项、标记待核实或恢复自动判断。实现语言不代表项目本身是编程语言；工具大小按功能范围，不看 Star。没有价格不会判为免费，没有发布线索不会仅凭「Android」判为可直接安装。
3. **资料核验 → 确认联网核验**。默认只检查本仓库元数据、README 与最近 30 条发布中的正式版。可停止、忘记资料。没有资料、拒绝访问或超限会提示；许可、构建线索、改造难度、近期活动及附件名不能替代原文和实测。**项目关系**分开显示来源明确、编辑线索、相似候选，支持查看关联画像、阅读和准备对比，不自动发问。
4. **开源助手**。试试「给我找安卓能直接安装、不用注册、免费的实用小工具」「旧电脑上的本地 AI」「适合用 AI 改造的开源成品，最好有中文文档」。点击条件可逐个移除。中文文档按简介线索判断；「最好有」只优先排序。本地没有不代表 GitHub 没有，联网搜索前可改词再确认。

分类先按项目形态展示：生活指南不默认要求安装包，软件未知费用不算免费。「未说明」收纳缺口；不适用、证据矛盾与未知分开。点「补全公开资料」可选择当前页、收藏或本次前台自动补全，默认仅手动；上限每批 5 仓、并发 2、15 次请求，切后台停止。结果默认只留内存，另行确认可缓存结构化结论 72 小时、最多 60 仓。分类修正最多 500 个仓库，不进同步、备份、迁移或模型。设置中可管理修正、缓存和偏好。

筛选页「去 GitHub 找更多」和助手「按需求找更多」先预览公开词，确认后才查候选；正式匹配、缺证据和未满足条件分组显示。可选的联网核验另行确认，操作不使用付费模型。个性化关闭时不使用分类偏好排序。

## 历史版本

[预览版下载和校验值](https://github.com/duanju9/XiaoGitPlus/releases/tag/v2.0.0-preview.1) · [正式版 1.1.13](https://github.com/duanju9/XiaoGitPlus/releases/tag/v1.1.13)

2.0.0 预览版的版本码为 25，和 2.1.1 包名及签名相同。已模拟从 1.1.14 逐版升级以及从 1.1.14、2.0.0、2.0.1、2.1.0 直接升级至 2.1.1。

## 助手与本机资料

**发现 → 开源助手** 先在本机找项目，或粘贴公开仓库链接。查找本身不会调用模型。可选 2 至 4 项进入对比提问，发送前请核对资料。助手能续接试用、查看更新和研究记录；「准备订阅」只预填仓库名。详细版本变化见 [分阶段变更记录](CHANGELOG-local.md)。

- **研究和试用**：详情 → 项目研究卡，点击后读取公开资料，先看证据再决定是否使用 AI，保存研究卡后可以离线查看。项目试用记录与收藏状态相互独立。检查清单不代表已验证兼容，复制给 Agent 的计划只是模板，不应盲目执行。
- **知识库**：从收藏进入，或从项目详情按仓库筛选。全文检索本机笔记、研究卡、试用结果、收藏摘要与备注，可按离线文档的仓库名和文件名找回原文。只有手动另存的完整问答会成为明文笔记；不会自动索引加密聊天。导出 Markdown 是明文，先核对预览和分页范围。
- **备份、恢复与空间管理**：设置中查看使用量，清理临时缓存；可预览合并基础备份。私注默认不导出。Android 使用系统文件选择器，不常驻获取文件权限。恢复不会故意删除本机项目，同项冲突保留本机。文件大小上限 4 MiB，不是整机备份。
- **跨设备 · 加密迁移**：按需选择基础资料、私注、研究卡、试用记录和笔记，口令至少 12 个字符，不能找回。可手动传文件或密文文本。进度单独生成，仅对收件端已有且原文一致的离线文档向前合并。业务资料合并后将锁定旧同步并重载。请勿把口令和文件存在一起。
- **外观与阅读**：设置里调整主题、卡片布局、正文字号。阅读器和离线书架支持标题目录与返回顶部。个性化开启时可在详情调节推荐，在设置撤销；关闭个性化后不应用这些权重。

- **收藏 → 项目**：旧收藏按原顺序显示；已屏蔽项目仍需先在设置里恢复。分组可多选、改名、删除；批量模式的全选范围是所有符合筛选条件的项目，不限当前 24 张卡片。仓库、标题、简介、备注在本机匹配。删除组不删除收藏。取消收藏后本机备注、状态、分组仍在，再收藏即可恢复。
- **收藏 → 更新**：在项目详情订阅正式版，或在更新页输入公开仓库名或 GitHub 仓库链接。首次导入的版本为已读，之后手动刷新。请求最近一页 30 条发布，跳过草稿和预发布；检查间发布太多时可能遗漏。最多 20 仓、每仓 30 条、合计 300 条记录。一分钟内复用结果，遇限流暂停。取消订阅不取消收藏或 Star。
- **收藏 → 离线**：在阅读器的公开 README、可保存的 Markdown 或 MDX 文档点「保存离线」。副本只含原文，离线打开不加载图片；链接需联网。再次在原文点「联网更新」会重取同一路径和版本引用，失败保留旧版。按文档保存阅读进度。正文共 20 MiB、最多 500 篇，单篇最多 20 万字符且不超过 600000 字节，超出读取上限的预览不能保存。系统清理应用数据或卸载会丢失本机副本。
- **设置 → 应用更新**：只识别增强版仓库正式版本号与对应文件名、官方路径匹配的 Android APK。可自愿开启启动检查（24 小时至多一次），默认关闭。不会下载、安装或验证远端 APK 内容。打开发布页后仍应确认包名、版本与原签名；不要为通过签名冲突而卸载。
- 分组、备注、状态、订阅、离线正文及进度不进入 XGS1 同步或模型。清除全部个人数据将一并删除。发现页详情的匹配提示来自本批实际排序信号；移除兴趣后不再沿用旧检索。常规 JSON 回答若因长度或内容过滤中断，不用于追问或同步；用量缺失时按字符粗估，非账单。

## 原有阅读、翻译和账号能力

「GitHub 原版」不再使用只接受 HTTP 200 的静态预览。普通公开网页交由独立 WebView 正常加载，可跟随 HTTPS 跳转。主页面出现网络错误、访问限制或 404 时可查看原因并重试；站点本身失效、受限或需要登录时，应用无法替代权限。仅未登录时可由独立的受限网页请求提取热榜和目录；应用账号令牌不会注入网页。

项目主页、演示和外部文档在独立 WebView 中打开，默认沿用应用的阅读模式，在顶部切换双语、仅中文和原文。仅将屏幕附近的英文文本分批交给本机离线模型，结果限定当前页面，远程网站没有原生桥。跳过代码、表单、编辑区、嵌入页面和图片；动态站点可能只能翻译部分文字。纯文本说明链接也可以双语阅读，指定行号、源码和常见构建清单保留原样。系统浏览器不受应用内翻译控制。

自动模式会继续查找插件、模块和包目录中的说明，找不到 README 时可使用仓库说明文档，深度问题还会抽取源码。只列出了目录或只有简介时仍不发送。对于 airwindows/airwindows，优先读取 Linux VST 说明，技术问题再读取插件目录说明、构建清单与 ADClip7 的一组源文件；只有成功读到的内容才能作为证据。官网指向的桌面整合版与当前源码仓库分开标注。

项目说明、问答与 AI 解读会从公开 README 和已有主页信息提取入口，区分试用、演示、文档、版本、依赖包等。只根据项目资料解释链接用途，不会自动访问目标站或保证可用。AI 解读会将项目说明摘录、安装示例与公开入口发送到所选模型，不再只发送一句简介。依赖库、插件与可独立运行的软件分别说明，演示与本体分开判断。

普通外部 HTTPS 网页由不带应用 JS 桥的独立窗口打开，可查看域名或自行选择浏览器。账号授权仍走原有流程，文件下载和部分账号链接提示确认。第三方网页可运行自己的脚本，无法调用应用的原生接口。禁止明文、文件和应用内部资源地址；限制 Cookie、定位与自动填充，部分站点可能需要手动切到浏览器。

同一对话里问完架构再追问用途，自动模式会按新问题筛选 README，同时沿用已读的目录、文档及源码摘录。文件摘录按仓库和会话隔离，不写入同步记录。点「检查资料」可核对实际摘录，点「刷新」重新取材；切换项目、清空对话或选择「仅 README」会清除本次对话的文件引用。恢复已同步的技术问题时会重新取材。

项目问答和多项目对比默认向已配置的 OpenAI 兼容接口发送 `stream: true`。收到正文就显示，不展示推理字段；服务端整段返回 JSON 时直接显示。若服务拒绝流式参数，点「流式回答」切换为「普通回答」后手动重发，不会自动重试计费请求。停止生成可保留已显示的文字，不会把半条回答用于追问或同步，服务端可能仍计费。未返回用量的成功流式请求会按字符数粗略估算 Token，不代表实际账单。

在项目中点「画一张架构图」或直接要求画图，模型输出的 Mermaid 代码块会在本地渲染，可切换预览和代码、复制以及放大查看。支持常见流程图、时序图、状态图、类图与实体关系图的子集。语法不支持或超出限制时保留源码。使用 beautiful-mermaid 1.1.3 与 ELK，布局线程不联网，图表只作为静态图片显示。AI 仍需配置自己的模型接口。

与 Windows 共用 `public/sync.js` 和 XGS1 数据格式。首次启用需单独授权 `gist`，该权限覆盖账号下所有 Gist。参见[手机与电脑联动](../README.md#把手机收藏同步到电脑)。

应用使用系统 WebView，最低 Android 8，需较新的 Android System WebView。只有联网权限。内置页面、精选数据和本社区版 OAuth 应用的公开 Client ID，不包含 Client Secret、用户凭据或模型密钥。

选择「双语」或「仅中文」，首个待翻译段落会在本机加载 APK 内的英译简中模型，无需安装 Python、Node、Google 服务或提供 API Key。翻译本身无需联网；获取新的 GitHub 项目仍需联网。切回「原文」停止请求，空闲约一分钟后释放翻译工作线程。若内存不足或 WebView 不支持 WebAssembly SIMD，保留原文；请更新 Android System WebView、关闭占内存的应用后再重试。

构建时 `android/offline-assets.py` 从官方源下载并校验 [Bergamot Translator 0.4.9](https://github.com/browsermt/bergamot-translator/tree/8cc5d0495479c9ec56eafafd6bcd7fb5b929ca98) 与 [Firefox Translations](https://github.com/mozilla/firefox-translations-models) en → zh-Hans 2.2，以后复用 `.android-build/engine` 缓存。原始运行时、模型、MPL 2.0 许可与源码地址随 APK 提供，详见 `assets/translation-notice.txt` 和 `assets/MPL-2.0.txt`。不从网络加载可执行脚本。

## 从源码构建

在仓库根目录运行。需要 Node.js 22+、npm、Python 3、Bash、JDK 17+，以及可在当前 CPU 上运行的 `aapt2`、`apksigner`、`zipalign`。在 `APK_TOOLS` 指定的仓库外目录准备三个文件：

- `android.jar`：Android SDK Platform 35 的 `android.jar`，供 javac 和 D8 使用。
- `platform30.jar`：Android SDK Platform 30 的 `android.jar`，供 ARM64 Linux 上的旧版 AAPT2 读取资源表。
- `r8.jar`：[Google R8 8.3.37](https://storage.googleapis.com/r8-releases/raw/8.3.37/r8.jar)，包含 D8。

```sh
npm ci --ignore-scripts
export APK_TOOLS="$HOME/android-tools"
bash android/build.sh
```

每次构建使用新的 `.android-build/build.*` 目录，最后打印签名包路径。脚本首次运行会生成开发用 PKCS12 签名和口令，默认保存在 `$HOME/.local/share/xiaogit-signing`，可用 `XGIT_SIGN_DIR` 指定仓库以外的私有目录。不要提交或分享凭据；自行构建的应用只能覆盖同包名、同签名且版本号不高于新包的版本。正式分发需另行管理签名。

## 登录与权限

默认匿名浏览。「GitHub → 一键登录 GitHub」会复制本次设备码并打开官网。将短码粘贴到第一个格子，核对账号、应用及权限后自行授权，切回应用查看结果。设备授权请求 `public_repo read:discussion`，其中 `public_repo` 含公开仓库写权限。不要把设备码发给他人。应用不需要 GitHub 密码或 Client Secret。

「其他登录方式」支持个人访问令牌，也可使用启用 Device Flow 的自有 OAuth App 的公开 Client ID。自行分发的分支建议替换 `GitHubSession.java` 中的 `DEFAULT_CLIENT`。GitHub 登录与模型接口相互独立。

## 验证

安装下列测试依赖并在本机准备好 Playwright 的 Chromium 后，可一次执行不带 `--live` 的回归。脚本使用临时测试数据、模拟 GitHub / Gist 和模型，原生传输测试仅用内存和本机回环；不会安装 APK。请对照本次构建实际输出替换目录，保留构建时的 `APK_TOOLS`。`XG_ANDROID_JSON` 指定 Android org.json 运行库 JAR（例如 Debian 的 libandroid-json-java，默认 `/usr/share/java/com.android.json.jar`，不能使用 SDK stub 替代）。

```sh
npm install --prefix .android-build/tests --ignore-scripts --no-audit --no-fund jsdom@26 playwright
.android-build/tests/node_modules/.bin/playwright install chromium
bash android/offline-regression.sh .android-build/build.XXXXXXXX
```

上述回归覆盖原有套件及 `search-api`、`finder`、`compact`、`versions`、`versionview`、`refread`、`shape`、`enrich`、`horizon` 和 `navigator`。模拟仓库、日期、编号、分支与截图均为受控样本，不是线上核验或实际准确率。旧的 `android/milestone.py` 文件白名单只对应历史开发树，不能直接用于本次补丁。跨端装配需要额外的 iOS 交叉编译环境（或 Xcode）；单页 Web 请在独立副本中生成。Chromium 装配检查不代表原生平台或真机通过。

保留账号和 Skill 相关测试，新增 `resume-test`、`covers-test`、`folder-test`、`blueprint-test`、`studio-store-test` 和 `studio-test`。如仍保留受信任的 1.1.14–1.1.20、1.2.0、1.3.0、2.0.0、2.0.1、2.1.0、2.1.1、2.2.0、2.2.1 共十五份暂存资源，可按版本顺序把各自的 `.android-build/build.XXXXXXXX` 用英文冒号连接，作为环境变量 `XG_UPGRADE_STAGES` 传给全量回归。会模拟逐版更新至 2.3.0、1.1.14 直升 2.0.0，以及 1.1.14 和以上各个 2.x 旧版本分别直升 2.3.0。不要传入外来构建目录。

以下为分项运行示例，其中标注联网的脚本不在上述离线回归中：

```sh
node android/research-test.mjs
node android/hardware-test.mjs
node android/trending-test.mjs
# 可选：访问三个公开仓库验证 README 与补充取材
node android/research-test.mjs --live
node android/hardware-test.mjs --live
node android/trending-test.mjs --live --build=.android-build/build.XXXXXXXX
# 将下面的构建目录替换为本次构建输出 APK 所在的目录
npm install --prefix .android-build/tests --ignore-scripts --no-audit --no-fund jsdom@26
NODE_PATH="$PWD/.android-build/tests/node_modules" node android/test.mjs .android-build/build.XXXXXXXX
NODE_PATH="$PWD/.android-build/tests/node_modules" node android/recommend-test.mjs .android-build/build.XXXXXXXX
# 已安装 Playwright 和 Chromium 后，离线测试实际打包的模型、正文和预览回传
node android/immersive-test.mjs .android-build/build.XXXXXXXX
node android/answers-test.mjs .android-build/build.XXXXXXXX
# 可选：从 GitHub 获取真实公开文件，模拟模型回答
node android/airwindows-test.mjs .android-build/build.XXXXXXXX --live
node android/library-test.mjs .android-build/build.XXXXXXXX --live
javac --release 8 -encoding UTF-8 -d .android-build/tests android/ProjectUrl.java android/tests/ProjectUrlTest.java
java -cp .android-build/tests local.xiaogit.reader.ProjectUrlTest
javac --release 8 -encoding UTF-8 -d .android-build/tests android/ChatTransport.java android/tests/ChatTransportTest.java
java -cp .android-build/tests local.xiaogit.reader.ChatTransportTest
```

界面测试采用模拟的 GitHub 和模型响应，不发送真实的评论、Star 或模型请求。仍需自行验证真机安装、授权与网络行为。
