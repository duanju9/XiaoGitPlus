# Android 1.1.13 · GitHub 网页跳转与离线翻译

「GitHub 原版」不再使用只接受 HTTP 200 的静态预览。普通公开网页交由独立 WebView 正常加载，可跟随 HTTPS 跳转。主页面出现网络错误、访问限制或 404 时可查看原因并重试；站点本身失效、受限或需要登录时，应用无法替代权限。热榜和目录仍由独立的受限匿名请求提取，不加载远程脚本。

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
node android/airwindows-test.mjs .android-build/build.XXXXXXXX
javac --release 8 -encoding UTF-8 -d .android-build/tests android/ProjectUrl.java android/tests/ProjectUrlTest.java
java -cp .android-build/tests local.xiaogit.reader.ProjectUrlTest
javac --release 8 -encoding UTF-8 -d .android-build/tests android/ChatTransport.java android/tests/ChatTransportTest.java
java -cp .android-build/tests local.xiaogit.reader.ChatTransportTest
```

界面测试采用模拟的 GitHub 和模型响应，不发送真实的评论、Star 或模型请求。仍需自行验证真机安装、授权与网络行为。
