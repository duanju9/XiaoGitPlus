#!/usr/bin/env bash
# Run from the repository root. Keep the signing identity outside the repo.
set -euo pipefail
umask 077
tools=${APK_TOOLS:-../.apk-tools}
identity=${XGIT_SIGN_DIR:-$HOME/.local/share/xiaogit-signing}
mkdir -p "$identity" .android-build
if [[ -e "$identity/app.p12" || -e "$identity/password" ]]; then
  if [[ ! -s "$identity/app.p12" || ! -s "$identity/password" ]]; then
    printf 'Incomplete signing identity; restore the original pair before building.\n' >&2
    exit 1
  fi
fi
out=$(mktemp -d .android-build/build.XXXXXXXX)
mkdir -p "$out"/{classes,assets,dex}
cp public/{app.js,style.css,data.json,favorites.js,favorites.css,bookshelf.js,bookshelf.css,releases.js,inbox.js} android/{mobile,offline,stream,diagrams,site-text}.js "$out/assets/"
# We own the worker's message loop. Make ELK export its in-process layout adapter
# instead of installing a second worker dispatcher (its probe uses typeof document).
node_modules/.bin/esbuild android/diagram-worker.js --bundle --minify --platform=browser --define:document=null --target=chrome100 --outfile="$out/assets/diagram-worker.js"
python3 android/offline-assets.py "$out/assets"
cp public/{account.js,research.js,reader.js,reader.css,format.js,immersive.js,sync.js,extras.css} "$out/assets/"
cp node_modules/markdown-it/dist/browser/markdown-it.umd.min.js "$out/assets/md.js"
cp node_modules/dompurify/dist/purify.min.js "$out/assets/purify.js"
for lib in markdown-it dompurify entities linkify-it mdurl argparse uc.micro punycode.js beautiful-mermaid elkjs; do
  for license in node_modules/"$lib"/LICENSE*; do cp "$license" "$out/assets/$lib-${license##*/}"; done
done
printf 'ELK layout engine (EPL-2.0) source: https://github.com/kieler/elkjs and https://github.com/eclipse-elk/elk\n' > "$out/assets/diagram-notice.txt"
cp github.mjs "$out/assets/github.js"
cp node_modules/lucide/dist/umd/lucide.min.js "$out/assets/icons.js"
cp LICENSE "$out/assets/LICENSE.txt"
cp node_modules/lucide/LICENSE "$out/assets/lucide-LICENSE.txt"
version=$(python3 -c "from xml.etree import ElementTree as ET; print(ET.parse('android/AndroidManifest.xml').getroot().attrib['{http://schemas.android.com/apk/res/android}versionName'])")
[[ "$version" =~ ^[0-9]+[.][0-9]+[.][0-9]+$ ]]
python3 - "$out" "$version" <<'PY'
import re, shutil, sys
from pathlib import Path
version = sys.argv[2]
html = Path('public/index.html').read_text().replace('src="/app.js"','src="/mobile.js"')
for filename in re.findall(r'(?:href|src)="/([a-z]+\.(?:css|js))" data-suite',html):
    shutil.copyfile(Path('public',filename), Path(sys.argv[1],'assets',filename))
html = html.replace('<head>', '<head><meta name="xgit-android" content="'+version+'">')
html = html.replace(' onclick="event.preventDefault()"', '').replace('href="/"', 'href="#"')
html = html.replace('网页版由 GitHub Pages 托管。','此非官方 Android 版内置本地页面。')
html = html.replace('<script src="/icons.js">', '<script src="/offline.js"></script><script src="/icons.js">')
html = html.replace('<script src="/format.js"></script>', '<script src="/format.js"></script><script src="/stream.js"></script><script src="/diagrams.js"></script>')
html = html.replace('小Git书由 bigww41 维护','小Git书增强版由 duanju9 基于 bigww41 的小Git书维护').replace('bigww41/xiaogit/issues/new','duanju9/XiaoGitPlus/issues/new')
html = html.replace('交给本机英中翻译服务（127.0.0.1:5178）','由内置的离线模型在本机翻译，无需另装服务').replace('服务未启动时显示原文。','首次翻译需加载内置模型，失败时保留原文，可更新系统 WebView 后重试。')
html = html.replace('机器翻译仅供参考。', '机器翻译仅供参考。翻译组件：<a href="https://github.com/browsermt/bergamot-translator/tree/8cc5d0495479c9ec56eafafd6bcd7fb5b929ca98">Bergamot 0.4.9</a> 与 <a href="https://github.com/mozilla/firefox-translations-models">Firefox 英中模型</a>（<a href="https://www.mozilla.org/MPL/2.0/">MPL 2.0</a>，原始文件与获取地址随包提供）。')
assert '127.0.0.1:5178' not in html and '/offline.js' in html
html = html.replace('默认不保存密钥。','默认不保存密钥；勾选后由 Android 密钥库加密保存在应用内，可随时移除。')
html = html.replace('当前浏览器', '当前应用').replace('浏览器最多', '本应用最多')
Path(sys.argv[1], 'assets/index.html').write_text(html)
PY
aapt2 compile --dir android/res -o "$out/res.zip"
aapt2 link -o "$out/base.apk" -I "$tools/platform30.jar" --manifest android/AndroidManifest.xml -A "$out/assets" "$out/res.zip"
javac -encoding UTF-8 --release 8 -classpath "$tools/android.jar" -d "$out/classes" android/*.java
java -Xmx512m -cp "$tools/r8.jar" com.android.tools.r8.D8 --lib "$tools/android.jar" --min-api 26 --output "$out/dex" "$out"/classes/local/xiaogit/reader/*.class
python3 - "$out" <<'PY'
from pathlib import Path
import sys, zipfile
out=Path(sys.argv[1])
with zipfile.ZipFile(out/'base.apk','a') as apk:
    apk.write(out/'dex/classes.dex', 'classes.dex', compress_type=zipfile.ZIP_DEFLATED)
PY
zipalign 4 "$out/base.apk" "$out/aligned.apk"
if [[ ! -e "$identity/app.p12" && ! -e "$identity/password" ]]; then
  python3 -c 'import secrets,sys; open(sys.argv[1],"x").write(secrets.token_hex(32)+"\n")' "$identity/password"
  keytool -genkeypair -keystore "$identity/app.p12" -storetype PKCS12 -storepass:file "$identity/password" -alias xiaogit -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=XiaoGit Local Edition'
fi
apk="$out/XiaoGit-$version.apk"
apksigner sign --ks "$identity/app.p12" --ks-pass "file:$identity/password" --ks-key-alias xiaogit --out "$apk" "$out/aligned.apk"
apksigner verify --verbose "$apk"
zipalign -c 4 "$apk"
aapt2 dump badging "$apk"
printf 'Signed APK: %s\n' "$apk"
