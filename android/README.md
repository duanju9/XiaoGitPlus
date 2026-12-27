# Android 1.1.6

与 Windows 共用 `public/sync.js` 和 XGS1 数据格式。首次启用需单独授权 `gist`，该权限覆盖账号下所有 Gist。参见[手机与电脑联动](../README.md#把手机收藏同步到电脑)。

应用使用系统 WebView，最低 Android 8，需较新的 Android System WebView。只有联网权限。内置页面、精选数据和本社区版 OAuth 应用的公开 Client ID，不包含 Client Secret、用户凭据或模型密钥。浏览与模型调用不需要启动本机 Node 服务；新项目双语翻译可选用同一设备的 `127.0.0.1:5178`，参见 [安装步骤](../INSTALL.md)。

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
```

界面测试采用模拟的 GitHub 和模型响应，不发送真实的评论、Star 或模型请求。仍需自行验证真机安装、授权与网络行为。
