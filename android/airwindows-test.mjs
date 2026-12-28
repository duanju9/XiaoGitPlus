// Staged Android UI. Real public source files; GitHub API and all model calls are intercepted.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
assert.ok(process.argv.includes('--live'),'Optional external fixtures require --live');
const dir=process.argv[2],base='https://appassets.androidplatform.net',repo='airwindows/airwindows';
const raw=`https://raw.githubusercontent.com/${repo}/HEAD/`;
const paths=['plugins/LinuxVST/README.md','what.txt','plugins/LinuxVST/CMakeLists.txt',...['.cpp','.h','Proc.cpp'].map(x=>'plugins/LinuxVST/src/ADClip7/ADClip7'+x)];
const files=new Map();
await Promise.all(paths.map(async path=>{
  const res=await fetch(raw+path,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
  assert.equal(res.status,200,path);files.set(raw+path,await res.text());
}));
const policies=readFileSync('android/MainActivity.java','utf8').match(/"default-src 'none'[^"\n]*"/g).map(s=>JSON.parse(s));
const browser=await chromium.launch({args:['--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process']});
try{
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'zh-CN'});
  const errors=[],seen=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
  await page.context().route('**/*',route=>{
    const u=new URL(route.request().url()),headers={'Access-Control-Allow-Origin':'*'};
    if(u.origin===base&&/^\/[\w.-]+$/.test(u.pathname)){
      if(u.pathname==='/data.json')return route.fulfill({json:[{id:repo,title:'airwindows',desc:'This contains all the Airwindows audio open source code',stars:1,topics:[],imgs:[]}]});
      return route.fulfill({path:dir+'/assets'+u.pathname,headers:{'Content-Security-Policy':policies[u.pathname==='/diagram-worker.js'?0:u.pathname==='/translator-worker.js'?1:2]}});
    }
    if(files.has(u.href))errors.push('unexpected raw fetch');
    return route.fulfill({status:403,body:'',headers});
  });
  await page.exposeFunction('signedFile',v=>{
    assert.equal(v.as,'test-reader');
    if(v.path.startsWith('/search/repositories?'))return {status:200,data:{items:[]}};
    const key=paths.find(path=>v.raw && v.path===`/repos/${repo}/contents/${path}?ref=HEAD`);
    if(!key)return {status:404,data:false};
    seen.push(raw+key);return {status:200,data:files.get(raw+key)};
  });
  await page.addInitScript(()=>{
    localStorage.xgit=JSON.stringify({ack:1,reading:'original'});
    window.calls=[];
    const encoded=s=>btoa(unescape(encodeURIComponent(s)));
    window.XGitBridge={has:()=>true,saved:()=>false,cancelChat(){},
      async github(id,action,params){const r=action==='current'?{status:200,data:{login:'test-reader'}}:action==='publicGet'?await signedFile(JSON.parse(params)):{status:403};xgitReply(id,200,encoded(JSON.stringify(r)));},
      request(id,action,base,payload){
        if(action==='directory')return queueMicrotask(()=>xgitReply(id,403,''));
        calls.push({id,action,body:JSON.parse(payload)});
      }};
    window.finish=text=>xgitChunk(calls.at(-1).id,encoded('data: '+JSON.stringify({choices:[{delta:{content:text}}]})+'\n\ndata: [DONE]\n\n'));
  });
  await page.goto(base+'/index.html');await page.waitForFunction(()=>window.xgitLab&&window.xgitAccount.user());
  await page.evaluate(repo=>xgitLab.ask(repo),repo);
  const q='能直接用吗？有试用入口吗？画出架构图';
  await page.fill('#labInput',q);await page.click('#labCheck');
  await page.waitForFunction(()=>!document.querySelector('#labCheck').disabled);
  assert.equal(await page.evaluate(()=>calls.length),0);
  console.log('Check:',await page.innerText('#labStatus'));assert.match(await page.innerText('#labStatus'),/3 份源码/);
  await page.click('#labSend');await page.waitForFunction(()=>calls.length===1);
  const request=await page.evaluate(()=>calls[0]);assert.equal(request.action,'chatStream');
  const messages=request.body.messages;assert.equal(messages.at(-1).content,q);
  const json=messages[1].content;const [s]=JSON.parse(json.slice(json.indexOf('[')));
  assert.equal(s.readmePath,paths[0]);assert.ok(s.readme.includes('DAW'));assert.equal(s.files.length,5);
  assert.match(s.sampleScope,/ADClip7/);assert.ok(s.files.some(x=>x.text.includes('createEffectInstance')));
  assert.ok(s.files.some(x=>x.text.includes('processReplacing')&&x.text.includes('inputs[0]')));
  assert.deepEqual(s.links.map(x=>x.type),['site','release']);assert.doesNotMatch(json,/ech2\/airwindows-ports/);
  assert.equal(seen.length,6);assert.equal(new Set(seen).size,6);
  await page.evaluate(()=>finish('**这是音频效果插件源码，不是安卓应用。** [1]\n\n以 Linux 版 ADClip7 为例，插件由音乐制作软件（DAW）加载，用来控制音频峰值。\n\n```mermaid\nflowchart TD\n  A[宿主加载 VST 插件] --> B[创建 ADClip7 实例]\n  B --> C[接收左右声道音频]\n  C --> D[处理音频峰值]\n  D --> E[送回宿主]\n```\n\n未发现网页试用。下方是作者主页与桌面整合版入口。'));
  await page.waitForSelector('.lab-answer .xg-preview img');
  assert.equal(await page.locator('.lab-answer .xg-entries a').count(),2);
  assert.equal(await page.locator('.lab-refs a[href*="ADClip7"]').count(),3);
  await page.evaluate(()=>document.querySelector('.lab-answer').scrollIntoView({block:'start'}));
  await page.screenshot({path:dir+'/airwindows.png',fullPage:false});
  await page.fill('#labInput','它是怎么处理音频的？');await page.click('#labSend');await page.waitForFunction(()=>calls.length===2);
  assert.match(await page.evaluate(()=>calls[1].body.messages[1].content),/ADClip7Proc.cpp/);
  assert.equal(seen.length,6);assert.deepEqual(errors,[]);
  console.log('PASS: original question, signed-in fixture, API contents, real repository evidence, streamed mock reply, diagram, citations and follow-up');
}finally{await browser.close();}
