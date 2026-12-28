"""Stage the desktop app, optionally pack the verified official Windows x64 runtime."""
from pathlib import Path
import argparse, hashlib, json, re, shutil, struct, tempfile, zipfile

src = Path(__file__).resolve().parent
root = src.parent
version = json.loads((src/'package.json').read_text(encoding='utf-8'))['version']
runtime = 'electron-v45.8.2-win32-x64.zip'
sha = '995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3'
parser = argparse.ArgumentParser()
parser.add_argument('--stage-only', action='store_true')
parser.add_argument('--runtime', type=Path, default=root/'.desktop-build'/runtime)
options = parser.parse_args()
(root/'.desktop-build').mkdir(exist_ok=True)
out = Path(tempfile.mkdtemp(prefix='build.', dir=root/'.desktop-build'))
app = out/'app'
assets = app/'assets'
assets.mkdir(parents=True)
for name in ['package.json','main.cjs','github.cjs','preload.cjs','services.cjs','icon.png']:
    shutil.copyfile(src/name, app/name)
shutil.copyfile(root/'github.mjs', app/'github.mjs')
shutil.copyfile(root/'github.mjs', assets/'github.js')
shutil.copyfile(root/'LICENSE', app/'LICENSE.txt')
for name in ['account.js','app.js','bookshelf.css','bookshelf.js','data.json','extras.css','favorites.css','favorites.js','format.js','immersive.js','inbox.js','reader.css','reader.js','releases.js','research.js','style.css','sync.js']:
    shutil.copyfile(root/'public'/name, assets/name)
for name in ['desktop.css','desktop.js']:
    shutil.copyfile(src/name,assets/name)
for lib, file, name in [('lucide','dist/umd/lucide.min.js','icons.js'),('markdown-it','dist/browser/markdown-it.umd.min.js','md.js'),('dompurify','dist/purify.min.js','purify.js')]:
    dep=root/'node_modules'/lib
    shutil.copyfile(dep/file, assets/name)
    licenses=list(dep.glob('LICENSE*'))
    if not licenses: raise ValueError('Missing license: '+lib)
    for license in licenses: shutil.copyfile(license,app/(lib+'-'+license.name))
for lib in ['entities','linkify-it','mdurl','argparse','uc.micro','punycode.js']:
    for license in (root/'node_modules'/lib).glob('LICENSE*'):
        shutil.copyfile(license,app/(lib+'-'+license.name))
html=(root/'public/index.html').read_text(encoding='utf-8')
for name in re.findall(r'(?:href|src)="/([a-z]+\.(?:css|js))" data-suite',html):
    shutil.copyfile(root/'public'/name,assets/name)
assert html.count('src="/app.js"')==1
html=html.replace('src="/app.js"','src="/desktop.js"').replace('</head>','<link rel="stylesheet" href="/desktop.css"></head>')
html=html.replace(' onclick="event.preventDefault()"','').replace('小Git书由 bigww41 维护','本版由 duanju9 基于 bigww41 的小Git书开发').replace('bigww41/xiaogit/issues/new','duanju9/XiaoGitPlus/issues/new')
html=html.replace('网页版由 GitHub Pages 托管。','桌面界面随程序安装，不启动本地网站。').replace('保存在当前浏览器','保存在当前 Windows 用户的应用数据目录').replace('浏览器移除','应用数据被移除')
html=html.replace('小Git书 · 发现开源好物','小Git书 · Windows '+version)
(assets/'index.html').write_text(html,encoding='utf-8')
print(out,flush=True)
if options.stage_only: raise SystemExit(0)
with options.runtime.open('rb') as file:
    if hashlib.file_digest(file,'sha256').hexdigest()!=sha: raise ValueError('Check official '+runtime+' SHA256')
folder='XiaoGit-'+version+'-Windows-x64'
archive=out/(folder+'.zip')
with zipfile.ZipFile(options.runtime) as electron, zipfile.ZipFile(archive,'x',zipfile.ZIP_DEFLATED,compresslevel=6) as target:
    for n in electron.namelist():
        if n=='resources/default_app.asar' or n.endswith('/'): continue
        if n.startswith('locales/') and n not in ('locales/en-US.pak','locales/zh-CN.pak','locales/zh-TW.pak'): continue
        if n=='electron.exe':
            exe=electron.read(n)
            pe=struct.unpack_from('<I',exe,60)[0]
            assert exe[:2]==b'MZ' and exe[pe:pe+6]==b'PE\x00\x00\x64\x86'
            target.writestr(folder+'/XiaoGit.exe',exe)
        else:target.writestr(folder+'/'+n,electron.read(n))
    for f in sorted(app.rglob('*')):
        if f.is_file():target.write(f,folder+'/resources/app/'+f.relative_to(app).as_posix())
    target.writestr(folder+'/使用说明.txt',(src/'使用说明.txt').read_text(encoding='utf-8').replace('\n','\r\n').encode('utf-8-sig'))
with zipfile.ZipFile(archive) as result:
    assert result.testzip() is None and folder+'/resources/app/main.cjs' in result.namelist()
print(archive,archive.stat().st_size)
