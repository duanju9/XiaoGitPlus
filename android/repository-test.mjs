// Optional integration check: use an actual staging directory, Playwright, and public Flutter data.
// No real GitHub session, model key, or remote writes. Run with the build directory as argument.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {chromium} = createRequire(import.meta.url)('playwright');
const dir=process.argv[2]+'/assets',base='https://appassets.androidplatform.net';
const browser=await chromium.launch({args:['--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process']});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'zh-CN'});
  page.setDefaultTimeout(28000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin===base && /^\/[\w.-]+$/.test(u.pathname)) {
      if(u.pathname==='/data.json')return route.fulfill({json:[{id:'flutter/flutter',lang:'Dart',branch:'master',imgs:[],title:'Flutter',desc:'Mobile UI toolkit',zh:'界面工具包',topics:[],stars:10}]});
      return route.fulfill({path:dir+u.pathname});
    }
    if(u.origin==='https://raw.githubusercontent.com' && u.pathname.startsWith('/flutter/flutter/HEAD/') && route.request().resourceType()==='fetch') {
      const r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(11000)});
      return route.fulfill({status:r.status,body:Buffer.from(await r.arrayBuffer()),headers:{'Access-Control-Allow-Origin':'*','Content-Type':'text/plain; charset=utf-8'}});
    }
    if(u.hostname==='api.github.com')return route.fulfill({status:403,headers:{'Access-Control-Allow-Origin':'*'},json:{message:'simulated quota exhausted'}});
    return route.abort();
  });
  await page.exposeFunction('readDirectory',async(repo,body)=>{
    const {path,ref}=JSON.parse(body);
    assert.equal(repo,'flutter/flutter');assert.equal(ref,'HEAD');assert.match(path,/^[a-z/]*$/);
    const u=`https://github.com/${repo}/tree/HEAD${path?'/'+path:''}`;
    const r=await fetch(u,{headers:{Accept:'text/html','User-Agent':'XiaoGit-Android/1.1 (public reader)'},redirect:'error',signal:AbortSignal.timeout(8000)});
    assert.ok(r.ok);const html=await r.text();
    const payload=JSON.parse(html.match(/<script[^>]*react-app\.embeddedData[^>]*>([\s\S]*?)<\/script>/)[1]).payload;
    const items=payload.codeViewTreeRoute.tree.items;console.log('GitHub tree',path||'/',items.length);
    return {items};
  });
  await page.addInitScript(()=>{
    localStorage.xgit=JSON.stringify({ack:1,recording:false,personal:false});
    const reply=(id,data)=>queueMicrotask(()=>window.xgitReply(id,200,btoa(unescape(encodeURIComponent(JSON.stringify(data))))));
    window.XGitBridge={has:()=>true,saved:()=>false,github:id=>reply(id,{status:200,data:{}}),request:async(id,action,repo,body)=>{
      if(action==='directory') return reply(id,await window.readDirectory(repo,body));
      if(action==='chat') {
        window.testPayload=JSON.parse(body).messages[1].content;
        reply(id,{choices:[{message:{content:'本地模拟回答，用于检查源码链接。'}}],usage:{total_tokens:1}});
      }
    }};
  });
  await page.goto(base+'/index.html');
  await page.locator('article .source').first().click();
  await page.getByRole('button',{name:'查看 GitHub',exact:true}).click();
  await page.locator('.xr-copy').waitFor();
  await page.getByRole('button',{name:'代码',exact:true}).click();
  await page.locator('.xr-tree-entry').filter({hasText:/^packages$/}).click();
  await page.locator('.xr-tree-entry').filter({hasText:/^flutter$/}).waitFor();
  await page.locator('.xr-close').click();
  await page.locator('dialog[open] [data-act=labAsk]').click();
  await page.locator('#labQuick button').filter({hasText:'核心架构'}).click();
  await page.locator('#labCheck').click();await page.locator('#labEvidence summary').waitFor();
  assert.equal(await page.evaluate(()=>window.testPayload),undefined);
  console.log(await page.locator('#labEvidence summary').textContent());
  await page.locator('#labSend').click();await page.locator('.lab-answer').waitFor();
  const s=await page.evaluate(()=>window.testPayload);
  for(const needle of ['void drawFrame()', 'flushLayout()', 'Rasterizer::Draw(', 'Shell::OnAnimatorDraw(', 'GetUITaskRunner()', 'compositeFrame()'])assert.ok(s.includes(needle),needle);
  await page.locator('.lab-refs a[href*="rendering/binding.dart"]').click();
  await page.locator('.xr-hit').waitFor();
  const code=await page.locator('.xr-code').textContent();assert.match(code,/flushLayout\(\)/);
  console.log('Source opens at line',await page.locator('.xr-hit').first().getAttribute('data-line'));
  await page.evaluate(()=>window.xgitBack());
  assert.ok(await page.locator('#research').isVisible());assert.equal(page.url(),base+'/index.html');
  assert.equal(browser.contexts()[0].pages().length,1);assert.deepEqual(errors,[]);
  console.log('PASS mobile viewport: repository → tree → automatic code context → line citation → back');
} finally {await browser.close();}
