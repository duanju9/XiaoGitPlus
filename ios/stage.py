"""Bundle read-only public assets for WKWebView; no Android project or signing keys required."""
import base64, json, re, shutil, subprocess, sys
from pathlib import Path

def replace(s,old,new):
    if s.count(old)!=1: raise ValueError('Expected one anchor: '+old)
    return s.replace(old,new)

def stage(web,tmp):
    web.mkdir(); (web/'model').mkdir()
    public=Path('public'); android=Path('android'); deps=Path('node_modules')
    for filename in re.findall(r'(?:href|src)="/([a-z]+\.(?:css|js))" data-suite',(public/'index.html').read_text()):
        shutil.copy(public/filename,web)
    for filename in ['style.css','reader.css','extras.css','favorites.css','favorites.js','bookshelf.css','bookshelf.js','releases.js','inbox.js','format.js','account.js','immersive.js','reader.js','research.js']:
        shutil.copy(public/filename,web)
    for lib,name in [('markdown-it/dist/browser/markdown-it.umd.min.js','md.js'),('dompurify/dist/purify.min.js','purify.js'),('lucide/dist/umd/lucide.min.js','icons.js')]:
        shutil.copy(deps/lib,web/name)
    for lib in 'markdown-it dompurify lucide entities linkify-it mdurl argparse uc.micro punycode.js beautiful-mermaid elkjs'.split():
        for license in (deps/lib).glob('LICENSE*'):
            shutil.copy(license,web/(lib+'-'+license.name))
    shutil.copy('LICENSE',web/'LICENSE.txt');shutil.copy(android/'stream.js',web)
    (web/'diagram-notice.txt').write_text('ELK layout engine (EPL-2.0) source: https://github.com/kieler/elkjs and https://github.com/eclipse-elk/elk\n')
    subprocess.run([sys.executable,'android/offline-assets.py',str(tmp)],check=True)
    for name in ('MPL-2.0.txt','translation-notice.txt'):shutil.copy(tmp/name,web)
    subprocess.run(['node_modules/.bin/esbuild','android/diagram-worker.js','--bundle','--platform=browser','--minify','--define:document=null','--target=safari16.4','--outfile='+str(tmp/'diagram.js')],check=True)
    table={}; chunk=786432
    for idx,f in enumerate(sorted(x for x in tmp.iterdir() if x.suffix in {'.bin','.wasm','.spm'})):
        size=f.stat().st_size;count=(size+chunk-1)//chunk;table[f.name]=[idx,size,count]
        with f.open('rb') as reader:
            for n in range(count):
                key=f'part{idx}_{n}'
                (web/'model'/(key+'.js')).write_bytes(b'window.'+key.encode()+b'="'+base64.b64encode(reader.read(chunk))+b'";')
    assert len(table)==5
    wrapper=(tmp/'translator-worker.js').read_text()
    wrapper=replace(wrapper,"await self.fetch(new URL('./bergamot-translator-worker.wasm', self.location))","new Response(binary,{headers:{'Content-Type':'application/wasm'}})")
    # WebKit denies nested importScripts(blob:null/...) in a worker created from a file URL.
    # Include the unmodified Emscripten glue in the initial worker instead of opening another URL.
    # Keep Emscripten in classic (non-strict) script scope, outside the class body;
    # its global_object detector relies on an unbound function's `this`.
    wrapper=replace(wrapper,"self.importScripts('bergamot-translator-worker.js');", 'loadGlue.call(self,Module);')
    preamble="let binary; self.addEventListener('message',e=>{binary=e.data;e.stopImmediatePropagation();},{once:true});\n"
    preamble+="function loadGlue(Module){\n"+(tmp/'bergamot-translator-worker.js').read_text()+"\n}\n"
    (web/'MPL-source').mkdir()
    (web/'MPL-source/translator-worker.js').write_text(preamble+wrapper)
    with (web/'translation-notice.txt').open('a') as notice:
        notice.write('iOS adaptation: local binary messaging and Blob script loading; modified MPL source in MPL-source/translator-worker.js.\n')
    offline=(android/'offline.js').read_text();offline=offline[:offline.index('  async function asset')]+'  const asset=readAsset;\n'+offline[offline.index('  function rpc'):]
    offline=replace(offline,"new Worker('/translator-worker.js')",'await translator(signal)')
    offline=offline[:offline.index('  async function preview')]+"  window.xgitOffline=Object.freeze({translate});\n})();"
    diagrams=replace((android/'diagrams.js').read_text(),"new Worker('/diagram-worker.js')",'localWorker(diagramSource)')
    scripts=['(()=>{\n\"use strict\";', 'const assetTable='+json.dumps(table)+';', 'const curated='+json.dumps(json.loads((public/'data.json').read_text()),ensure_ascii=False)+';', 'const translationSource='+json.dumps(preamble+wrapper)+';', 'const diagramSource='+json.dumps((tmp/'diagram.js').read_text(),ensure_ascii=False)+';',replace(Path('github.mjs').read_text(),'export async function github','async function github'),Path('ios/reader-adapter.js').read_text(),offline,diagrams,'})();']
    (web/'ios.js').write_text('\n'.join(scripts))
    code=(public/'app.js').read_text();code=replace(code,"window.xgitDesktop?'<input type=\"hidden\"", "true?'<input type=\"hidden\"")
    code=code.replace('电脑端密钥仅在本次运行有效。','iOS 密钥仅在本次运行有效。').replace('仅 HTTPS。默认只在本次运行使用。','仅 HTTPS，接口需允许跨域。密钥只用于本次运行。').replace('更新 WebView','更新 iOS')
    (web/'app.js').write_text("(async()=>{\n'use strict';\n"+code+"\n})().catch(e=>{console.error(e);document.querySelector('#top').textContent='页面加载失败，请关闭并重新打开小Git书。'});")
    html=(public/'index.html').read_text().replace('src="/','src="').replace('href="/','href="').replace('href=""','href="#"').replace(' onclick="event.preventDefault()"','')
    html=replace(html,'<script src="sync.js"></script>','<script src="stream.js"></script>\n    <script src="ios.js"></script>')
    html=replace(html,'type="module" src="app.js"','src="app.js"')
    html=replace(html,'<title>', '''<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' file: blob: 'wasm-unsafe-eval'; worker-src blob:; style-src 'self' file: 'unsafe-inline'; img-src https: data:; connect-src https:; base-uri 'none'; form-action 'none'; frame-src 'none'">
    <meta name="referrer" content="no-referrer"><title>''')
    html=html.replace('小Git书由 bigww41 维护','小Git书增强版由 duanju9 基于 bigww41 的小Git书维护').replace('网页版由 GitHub Pages 托管。','iOS 测试版使用内置页面，外链由系统打开。').replace('bigww41/xiaogit/issues/new','duanju9/XiaoGitPlus/issues/new')
    html=html.replace('项目简介、公开文档、帖子与应用内 GitHub 原版页的英文段落交给本机英中翻译服务（127.0.0.1:5178）','项目简介及阅读器内的英文使用内置 Bergamot 和 Firefox 英中模型（MPL 2.0）翻译').replace('服务未启动时显示原文。','加载失败时显示原文。').replace('默认不保存密钥。','密钥仅在本次运行使用，接口需允许跨域。')
    html=html.replace('安卓和 Windows 一键登录会将短时有效的设备码写入剪贴板并打开 GitHub 官网。请勿分享设备码。','iOS 测试版仅支持个人令牌，本次页面关闭后需重新连接。').replace('默认关闭。安卓与 Windows 端','iOS 测试版暂不支持。安卓与 Windows 端')
    (web/'index.html').write_text(html)
    with (web/'extras.css').open('a') as css:css.write('\ninput:not([type=checkbox]):not([type=range]),textarea,select {font-size:16px!important}body{-webkit-text-size-adjust:100%}\n')
