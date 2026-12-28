import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {webkit,chromium}=createRequire(import.meta.url)('playwright');
const output=resolve(process.argv[2]), file=pathToFileURL(output+'/Payload/XiaoGitPlus.app/web/index.html').href;
const browser=process.env.CHROMIUM?await chromium.launch({args:['--no-zygote','--single-process','--disable-gpu']}):await webkit.launch(process.env.WEBKIT_EXEC_PATH?{executablePath:process.env.WEBKIT_EXEC_PATH+'/MiniBrowser'}:{});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,250))});
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
  page.setDefaultTimeout(12000);
  await page.route(/^https?:/,async r=>{
    const u=new URL(r.request().url()),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type, authorization','Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
    if(r.request().method()==='OPTIONS')return r.fulfill({headers,status:204});
    if(u.hostname==='api.github.com'&&u.pathname.endsWith('/readme'))return r.fulfill({headers,json:{path:'README.md',encoding:'base64',type:'file',content:Buffer.from('React is a JavaScript library for building user interfaces.').toString('base64')}});
    if(u.hostname==='raw.githubusercontent.com')return r.fulfill({headers,body:'React is a JavaScript library for building user interfaces.'});
    if(u.hostname==='mock.example.org')return r.fulfill({headers,contentType:'text/event-stream',body:'data: {"choices":[{"delta":{"content":"项目资料"}}]}\n\ndata: [DONE]\n\n'});
    return r.fulfill({headers,json:{items:[],private:false,full_name:'react/react',visibility:'public'}});
  });
  if(process.env.TRACE_WORKER)await page.addInitScript(()=>{
    const Original=Worker;
    window.Worker=class extends Original{constructor(...args){super(...args);this.addEventListener('message',({data})=>{if(data?.error)console.error(JSON.stringify(data.error));});}};
  });
  await page.goto(file);await page.waitForSelector('#notice[open]');await page.click('#enterApp');
  await page.locator('article').first().waitFor();await page.evaluate(()=>document.querySelector('#guide[open]')?.close());
  const count=await page.locator('article').count();console.log('cards:',count);assert(count>0);
  await page.screenshot({path:output+'/home.png'});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  await page.locator('article .art').first().click();
  await page.click('dialog[open] [data-act="收藏"]');
  await page.click('dialog[open] [data-act="关闭"]');
  await page.click('[data-xgc=saved]');
  await page.click('.fav-card');await page.fill('#favNote','iOS 本机测试');
  await page.click('#favoritePanel [data-submit]');
  assert.equal(await page.innerText('.fav-note'),'iOS 本机测试');
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  await page.click('[data-act=tab2]');await page.waitForSelector('#releaseBox');
  await page.click('[data-act=bookshelf]');await page.waitForSelector('#bookshelf-dialog[open]');
  await page.click('#bookshelf-dialog .xb-bar button');
  await page.click('[data-xgc=menu]');await page.click('aside [data-nav="设置"]');
  assert.equal(await page.locator('#keepKey').getAttribute('type'),'hidden');assert.equal(await page.locator('[data-act=cloudSync]').count(),0);
  assert.equal(await page.locator('#androidUpdate').count(),0);
  console.log('PASS: local annotation, release inbox and offline shelf entry, no Android update controls');
  await page.evaluate(()=>{xgitMobile.configure('https://mock.example.org','only-a-test');});
  const text=await page.evaluate(async()=>{
    const ctrl=new AbortController(),reply=await xgitMobile.stream('https://mock.example.org','{}',()=>{},ctrl.signal);
    xgitMobile.clear();return reply.text;
  });assert.equal(text,'项目资料');
  assert(!await page.evaluate(()=>JSON.stringify(localStorage).includes('only-a-test')));
  const rank=await page.evaluate(async()=>{
    if(!window.webkit)window.webkit={};
    if(!window.webkit.messageHandlers)window.webkit.messageHandlers={};
    window.webkit.messageHandlers.trend={postMessage:async period=>period==='weekly'?'<article class="Box-row"><h2><a href="/example/tool">Tool</a></h2><a href="/example/tool/stargazers">50</a><span>10 stars this week</span></article>':''};
    const sample=await xgitMobile.trending('weekly');return sample[0]?.gain;
  });assert.equal(rank,10);
  await page.evaluate(()=>{const box=document.createElement('div');document.body.append(box);xgitDiagrams.paint(box,'```mermaid\nflowchart TD\nA[文档] --> B[译文]\n```',false,[]);});
  await page.waitForFunction(()=>document.querySelector('.xg-preview img')?.naturalWidth>0);
  console.log('PASS: weekly ranking fixture, local diagram worker');
  await page.evaluate(()=>xgitReader.open('react/react'));
  const translated=await page.evaluate(async()=>{try{return await xgitMobile.translate(['Send a file from your computer to your phone.']);}catch(e){return String(e);}});
  console.log('Bergamot:',translated);assert.match(translated.translations?.[0]||'',/手机|电话/);
  await page.locator('.xr-copy p .xbi-zh').first().waitFor({timeout:30000});
  console.log('README:',await page.locator('.xr-copy p .xbi-zh').first().innerText());
  await page.screenshot({path:output+'/bilingual.png'});
  await page.setViewportSize({width:820,height:1120});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  assert.deepEqual(errors,[]);console.log('PASS iOS packaged file entry, privacy choices, phone/tablet layout, ephemeral key, mock SSE, offline model, README');
}finally{await browser.close()}
