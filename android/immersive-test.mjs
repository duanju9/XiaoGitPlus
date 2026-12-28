// No network or localhost translation: use staged APK assets and mock public pages.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const folder=process.argv[2],assets=folder+'/assets',base='https://appassets.androidplatform.net';
const address='https://github.com/react/react';
const md='React is a JavaScript library for building user interfaces.';
const html=`<article class="markdown-body"><p>${md}</p><pre>DO_NOT_TRANSLATE</pre></article>`;
const csp=readFileSync('android/MainActivity.java','utf8').match(/"default-src 'none'[^"\n]*"/g).map(s=>JSON.parse(s));
assert.equal(csp.length,3);
const requests=[];
const browser=await chromium.launch({args:['--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process']});
try{
  const context=await browser.newContext({viewport:{width:375,height:810},isMobile:true,hasTouch:true,locale:'zh-CN'});
  const page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(48000);
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,150),m.location().url.slice(0,100))});
  await page.context().route('**/*',route=>{
    const u=new URL(route.request().url());
    requests.push(u.href);
    if(u.origin===base&&/^\/[\w.-]+$/.test(u.pathname)){
      if(u.pathname==='/data.json')return route.fulfill({json:[{id:'react/react',title:'React',desc:'A simple tool for finding open source projects.',topics:[],imgs:[],stars:42}]});
      return route.fulfill({path:assets+u.pathname,headers:{'Content-Security-Policy':csp[u.pathname==='/diagram-worker.js'?0:u.pathname==='/translator-worker.js'?1:2]}});
    }
    if(u.href===address)return route.fulfill({body:html,headers:{'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'none';script-src 'none';style-src 'unsafe-inline';base-uri 'none'"}});
    if(u.origin==='https://demo.example.org')return route.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':"default-src 'none'; style-src 'none'; script-src 'none'"},body:`<!doctype html><meta name="viewport" content="width=device-width"><h1>Documentation</h1>
      <div id="intro">Send a file from your computer to your phone.</div><a href="/plugin">Download</a>
      <p>中文无需翻译</p><code>npm run demo</code><pre>Never translate this private code.</pre>
      <form>Never translate this form.<input value="private-draft"></form><button>Never translate this button.</button>
      <div contenteditable>Never translate this draft.</div><div hidden>Never translate this hidden block.</div>
      <div translate="no">Do not touch this.</div><div id="late"></div>`});
    if(u.origin==='https://api.github.com'&&u.pathname==='/search/repositories')return route.fulfill({json:{items:[]},headers:{'Access-Control-Allow-Origin':'*'}});
    if(route.request().resourceType()==='image')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'});
    return route.fulfill({status:403,headers:{'Access-Control-Allow-Origin':'*'},json:{}});
  });
  await page.addInitScript(({md,base})=>{
    if(location.origin!==base)return;
    localStorage.xgit=JSON.stringify({ack:1,reading:'both'});window.calls=0;
    const respond=(id,data)=>queueMicrotask(()=>xgitReply(id,200,btoa(unescape(encodeURIComponent(JSON.stringify(data))))));
    window.XGitBridge={readingMode:m=>window.mode=m,has:()=>false,saved:()=>false,github(id,act,payload){
      const {path,method}=JSON.parse(payload);let data={login:'test'};
      if(act==='api' || act==='publicGet'){
        if(act==='api'?method!=='GET':JSON.parse(payload).as!=='test' || method!==undefined)throw Error('unexpected account write');
        if(path.endsWith('/readme'))data={type:'file',encoding:'base64',content:md,path:'README.md'};
        else if(path==='/repos/airwindows/airwindows/contents/what.txt?ref=HEAD' && act==='publicGet' && JSON.parse(payload).raw)data='Send a file from your computer to your phone.\n这是中文。\nnpm run demo';
        else if(path.startsWith('/search/repositories?'))data={items:[]};
        else if(path.endsWith('/issues/4'))data={number:4,user:{login:'reader'},body:'Run `npm run demo` to start the server.\n\n```sh\nDO_NOT_TRANSLATE\n```\n\n这是中文，不需要翻译。',title:'How to start the server',comments:1};
        else if(path.includes('/comments'))data=[{id:1,user:{login:'abc'},body:'Please follow the instructions above.'}];
        else if(path.includes('/releases'))data=[{name:'Latest version',tag_name:'v1',body:'This version includes several important bug fixes.'}];
        else if(path.startsWith('/user/starred/'))data=false;
        else data={full_name:'react/react',private:false,visibility:'public'};
      }
      respond(id,{status:200,data});
    },request(){throw Error('No translation or API bridge allowed')},
    previewResult(ticket,answer){window.previewReply={ticket,answer}}};
  },{md:Buffer.from(md).toString('base64'),base});
  const first=s=>page.locator(s).first(),click=s=>first(s).click(),switchTo=m=>click('.xr-language [data-reading='+m+']');
  await page.goto(base+'/index.html');await first('article').waitFor();
  await page.waitForFunction(()=>/开源/.test(document.querySelector('.project-copy .translated')?.textContent));
  console.log('Card:',await first('.project-copy .translated').innerText());
  await page.evaluate(async()=>{
    const actual=window.xgitOffline;
    await actual.preview('test',btoa(JSON.stringify({texts:['Send a file from your computer to your phone.']})));
    window.xgitOffline={translate(texts){
      if(window.deny)throw Error('simulate unavailable engine');
      if(/npm run demo|DO_NOT_TRANSLATE|Authorization|private-draft/.test(texts.join(' ')))throw Error('code leakage');
      window.calls++;return actual.translate(texts);
    }};
  });
  const reply=await page.evaluate(()=>window.previewReply);assert.equal(reply.ticket,'test');assert.match(reply.answer,/手机/);
  await page.evaluate(()=>xgitReader.open('react/react'));
  await first('.xr-copy p .xbi-zh').waitFor();
  const sample=await first('.xr-copy p .xbi-zh').innerText();console.log('React app:',sample);assert.match(sample,/React.*(界面|用户|构建)/);
  assert.ok(await first('.xr-copy p .xbi-en').isVisible());
  await first('.xr-copy p .xbi-zh').evaluate(n=>{document.activeElement.blur();n.parentElement.scrollIntoView({block:'center'});});
  await page.screenshot({path:folder+'/bilingual.png'});
  await switchTo('zh');assert.ok(!await first('.xr-copy p .xbi-en').isVisible());assert.equal(await page.evaluate(()=>mode),'zh');
  await switchTo('original');assert.ok(!await first('.xr-copy p .xbi-zh').isVisible());assert.equal(await page.evaluate(()=>JSON.parse(localStorage.xgit).reading),'original');
  await page.evaluate(()=>{window.deny=true;xgitReader.navigate('https://github.com/react/react/issues/4')});
  await first('pre code').waitFor();await switchTo('both');await first('.xr-retry').waitFor();
  await page.evaluate(()=>window.deny=false);await click('.xr-retry');await first('.xr-translatable .xbi-zh').waitFor();
  assert.equal(await first('pre code').innerText().then(s=>s.trim()),'DO_NOT_TRANSLATE');
  assert.equal(await first('.xr-copy p code').innerText(),'npm run demo');
  await first('.xr-copy p .xbi-zh code').waitFor();
  assert.equal(await first('.xr-copy p .xbi-zh code').innerText(),'npm run demo');
  await page.evaluate(()=>xgitReader.navigate('https://github.com/react/react/releases'));await click('.xr-release summary');await first('.xr-release .xbi-zh').waitFor();
  await click('.xr-close');assert.deepEqual(errors,[]);
  const link='https://raw.githubusercontent.com/airwindows/airwindows/HEAD/what.txt';
  await page.evaluate(url=>xgitReader.navigate(url),link);
  await first('.xr-plain .xbi-zh').waitFor();assert.match(await first('.xr-plain .xbi-zh').innerText(),/手机/);
  await click('.xr-release summary');assert.match(await first('.xr-source pre').innerText(),/npm run demo/);
  await click('.xr-close');await page.evaluate(url=>xgitReader.navigate(url+'#L2'),link);
  await first('.xr-source .xr-hit').waitFor();assert.equal(await page.locator('.xr-language').count(),0);await click('.xr-close');
  const site=await page.context().newPage();await site.goto('https://demo.example.org/');
  const siteScript=readFileSync(assets+'/site-text.js','utf8');
  const guard=`window===top && location.origin==='https://demo.example.org' && window.__xgitSite && window.__xgitSite.key==='test-document' && window.__xgitSite.`;
  await site.evaluate(()=>{window.clicks=0;document.querySelector('a').addEventListener('click',e=>{e.preventDefault();window.clicks++})});
  assert.equal(await site.evaluate(`window===top && location.origin==='https://demo.example.org' && (${siteScript}\n)('test-document','both')`),true);
  assert.equal(await site.evaluate(()=>!!window.XGitBridge||!!window.xgitOffline),false);
  const translateSite=async expected=>{
    const batch=await site.evaluate(guard+'pull()');assert.deepEqual(batch.texts,[expected]);
    const reply=await page.evaluate(async texts=>(await xgitOffline.translate(texts)).translations,batch.texts);
    const encoded=Buffer.from(JSON.stringify(reply)).toString('base64');
    assert.equal(await site.evaluate(guard+`accept(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob('${encoded}'),c=>c.charCodeAt(0)))))`),true);
    assert.deepEqual((await site.evaluate(guard+'pull()')).texts,[]);
  };
  await translateSite('Send a file from your computer to your phone.');
  const intro=site.locator('#intro');assert.match(await intro.innerText(),/Send.*手机/);
  await site.evaluate(guard+"mode('zh')");assert.doesNotMatch(await intro.innerText(),/Send/);
  await site.click('a');assert.equal(await site.evaluate(()=>window.clicks),1);assert.equal(await site.locator('a').innerText(),'下载');
  await site.evaluate(()=>document.querySelector('#late').textContent='A simple tool for finding open source projects.');
  await translateSite('A simple tool for finding open source projects.');assert.match(await site.locator('#late').innerText(),/开源/);
  await site.evaluate(guard+"mode('original')");assert.equal(await intro.innerText(),'Send a file from your computer to your phone.');
  assert.equal(await site.locator('a').innerText(),'Download');assert.equal(await site.locator('input').inputValue(),'private-draft');
  await site.goto('https://demo.example.org/next');assert.ok(!await site.evaluate(guard+"accept(['旧网页译文'])"));await site.close();
  console.log('PASS: Q&A .txt link vs line anchors, isolated site, real offline model, live changes, links, original, stale document, strict CSP');
  const batches=await page.evaluate(()=>calls);assert.ok(batches>=3);
  const translated=await page.evaluate(async t=>(await xgitOffline.translate([t])).translations[0],'[9001] is a JavaScript library for building user interfaces.');
  await page.goto(address);await first('article.markdown-body').waitFor();assert.ok(!await page.evaluate(()=>!!window.XGitBridge));
  const script=readFileSync(assets+'/immersive.js','utf8');
  await page.evaluate(script);await page.evaluate(()=>{window.xgitImmersive.original('both');document.querySelector('article.markdown-body').scrollIntoView()});
  for(let i=0;i<5;i++){
    const {texts}=await page.evaluate(()=>window.xgitImmersive.pull());if(!texts.length)break;
    assert.deepEqual(texts,['[9001] is a JavaScript library for building user interfaces.']);
    await page.evaluate(a=>window.xgitImmersive.accept(a),[translated]);
    if(await first('article.markdown-body p .xbi-zh').isVisible())break;
  }
  const z=await first('article.markdown-body p .xbi-zh').innerText();console.log('React original:',z);assert.match(z,/界面|用户|构建/);
  await page.evaluate(()=>xgitImmersive.original('original'));assert.ok(!await first('article.markdown-body .xbi-zh').isVisible());
  await page.evaluate(()=>xgitImmersive.original('zh'));assert.ok(!await first('article.markdown-body p .xbi-en').isVisible());
  assert.deepEqual(errors,[]);assert.equal(requests.filter(s=>s.endsWith('.bin')).length,2);
  assert.ok(!requests.some(s=>s.startsWith('https://raw.githubusercontent.com/') || s.startsWith('https://api.github.com/')));
  assert.ok(!requests.some(s=>/localhost|127\.0\.0\.1|\/translate$|chat\/completions/.test(s)));
  console.log('PASS: no server, one APK model load, card, preview bridge, original page, modes, code blocks, retry, Issue, release, batches:',batches);
}finally{await browser.close();}
