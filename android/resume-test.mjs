// NODE_PATH=... node android/resume-test.mjs <fresh staged WebView directory>
// Persistent Chromium profile, real Markdown/sanitizer + shelf, all HTTP intercepted.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,mkdtempSync} from 'node:fs';
import {navigate} from './ui-nav.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const dir=process.argv[2],profile=mkdtempSync(dir+'/resume-profile-'), origin='https://appassets.androidplatform.net';
const csp=readFileSync('android/MainActivity.java','utf8').match(/"default-src 'none'[^"\n]*"/g).map(JSON.parse)[2];
const repo='team/guide', path='教程/第 3 章.md', sha='a'.repeat(40), other='b'.repeat(40);
const sample='# Git 实践课\n\n<p data-act="forget" id="fake" data-resume="fake">动手之前，准备一个练习目录。</p>\n\n'+
  Array.from({length:180},(_,i)=>`## ${[42,87].includes(i+1)?'检查结果':'第 '+(i+1)+' 节'}\n\n`+
    `练习 ${i+1}：先查看工作区的变化，再挑选要提交的文件。\n\nInstallation\n\n`+
    '把有关联的改动放在一起，写清楚为什么要修改，方便日后回看。\n\n```sh\ngit diff --stat\n```').join('\n\n');
const errors=[];
let context,p,changed=false;
async function launch() {
  context=await chromium.launchPersistentContext(profile,{args:['--disable-gpu','--disable-dev-shm-usage','--no-zygote','--single-process'],
    viewport:{width:390,height:780},hasTouch:true,isMobile:true,locale:'zh-CN'});
  p=context.pages()[0];p.setDefaultTimeout(9000);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e);});
  await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if (u.origin===origin && /^\/[\w.-]+$/.test(u.pathname)) {
      if (u.pathname==='/data.json') return r.fulfill({json:[{id:repo,title:'Git 实践课',topics:['tutorial'],desc:'从一次提交开始，循序渐进学习版本管理。',stars:341,imgs:[]}]});
      return r.fulfill({path:dir+'/assets'+u.pathname,headers:{'Content-Security-Policy':csp}});
    }
    const headers={'Access-Control-Allow-Origin':'*'};
    if (u.hostname==='raw.githubusercontent.com' && /^\/team\/guide\//i.test(u.pathname)) {
      assert(!r.request().headers().authorization);
      return r.fulfill({headers,body:changed?'# 新版\n\n完全不同的正文。\n\n'.repeat(200):sample});
    }
    return r.fulfill({status:404,headers,body:''});
  });
  await p.addInitScript(()=>{
    if (!sessionStorage.seeded && !localStorage.xgit) localStorage.xgit=JSON.stringify({ack:1,reading:'original',recording:false,personal:false,save:[]});
    sessionStorage.seeded='yes';
    window.XGitBridge={has:()=>false,saved:()=>false,clear:()=>{},github(id,op){
      if(!['current','logout'].includes(op))throw Error('unexpected account access');
      queueMicrotask(()=>xgitReply(id,200,btoa(JSON.stringify({status:200,data:{login:''}}))));
    }};
  });
  await p.goto(origin+'/index.html');await p.waitForSelector('article');
}
const rows=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('xgit.resume.v1'))?.rows || []);
const close=()=>p.click('#xgit-reader .xr-close');
const shot=name=>p.screenshot({path:`${dir}/resume-${name}.png`});
const open=async (file,version={ref:'HEAD'},name=repo)=>{
  assert(await p.evaluate(([repo,path,opt])=>path?xgitReader.openRef(repo,{...opt,type:'blob',path}):xgitReader.open(repo),[name,file,version]));
  await p.waitForSelector('.xr-copy .xg-md');
};
const frame=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
const seek=async (n,shelf=false)=>{
  await p.evaluate(([n,shelf])=>{
    const s=document.querySelector(shelf?'.xb-scroll':'.xr-scroll'), h=s.querySelectorAll('.xg-md h2')[n-1];
    s.scrollTop+=h.getBoundingClientRect().top-s.getBoundingClientRect().top;
  },[n,shelf]);await frame();
};
const visible=async (n,shelf=false)=>{
  await p.waitForFunction(([n,shelf])=>{
    const s=document.querySelector(shelf?'.xb-scroll':'.xr-scroll'), el=s?.querySelectorAll('.xg-md h2')[n-1];
    if (!el) return false;
    const dy=el.getBoundingClientRect().top-s.getBoundingClientRect().top;
    return dy>=-3 && dy<Math.min(100,s.clientHeight/2);
  },[n,shelf]);
};
const top=async()=>{await frame();assert.equal(await p.locator('.xr-scroll').evaluate(n=>n.scrollTop),0);};
const restored=async n=>{await p.waitForSelector('.xr-page .xrp-hint button');await visible(n);};
try {
  await launch();await open();await shot('ask');
  assert.equal(await p.locator('.xg-md [data-resume],.xg-md #fake,.xg-md [data-act]').count(),0);
  await seek(40);await close();assert.deepEqual(await rows(),[]);
  await open();await p.click('.xrp-yes');await seek(144);
  await p.waitForFunction(()=>JSON.parse(localStorage['xgit.resume.v1']).rows.length===1);
  await seek(87);await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;});
  const [saved]=await rows();assert.ok(saved.furthest>.77 && saved.progress<.51 && saved.progress>.45);
  assert.equal(saved.anchor.ordinal,0);assert.match(saved.anchor.group,/:1$/);
  assert.doesNotMatch(JSON.stringify(saved),/练习|检查结果|Installation|原文|精选/);
  await close();await open();await restored(87);await shot('reader');
  await p.reload();await p.waitForSelector('article');await open('README.md',{ref:'HEAD'},'Team/Guide');await restored(87);
  await close();await context.close();await launch();await open();await restored(87);
  console.log('PASS: no collection or profiling, 180 sections, 80% →',Math.round(saved.progress*100)+'%, duplicate heading 87, throttle, background, reopen, reload and cold Chromium relaunch');

  // Insert an actual image above the anchor after restore. Reflow font and viewport.
  await p.evaluate(()=>{const img=new Image();img.width=200;img.height=450;document.querySelector('.xg-md').prepend(img);});await frame();await visible(87);
  await p.evaluate(()=>document.documentElement.style.setProperty('--xg-reader-size','21px'));await frame();await visible(87);
  await p.setViewportSize({width:780,height:390});await frame();await visible(87);
  await p.setViewportSize({width:390,height:780});await frame();await visible(87);
  await p.click('.xr-language [data-reading=both]');await p.waitForSelector('.xg-md .xbi-zh');await frame();await visible(87);
  await p.click('.xr-language [data-reading=original]');await frame();await visible(87);
  await p.evaluate(()=>document.querySelector('.xr-scroll').dispatchEvent(new Event('touchstart',{bubbles:true})));
  await seek(67);await p.evaluate(()=>document.querySelector('.xg-md').dispatchEvent(new Event('load')));await visible(67);
  await p.selectOption('.xga-toc','13');await visible(12);await close(); // h1 is first
  await p.evaluate(()=>document.documentElement.style.removeProperty('--xg-reader-size'));
  await p.evaluate(()=>xgitReader.navigate('https://github.com/team/guide/blob/HEAD/README.md#检查结果-1'));await visible(87);
  await p.evaluate(()=>xgitReader.navigate('https://github.com/team/guide/blob/HEAD/README.md#L50'));await p.waitForSelector('.xr-hit');
  assert.equal(await p.locator('.xr-copy').count(),0);await p.click('.xr-back');await visible(87);await close();
  await open();await restored(12);await p.click('.xrp-hint button');await top();await close();
  console.log('PASS: image reflow, reader size, rotation, bilingual, touch cancellation, explicit heading/line, back and start over');

  await open('guide.md');await seek(70);await close();await open('Guide.md');await top();await close();
  await open('unit.mdx');await seek(52);
  const line=await p.evaluate(()=>{
    const s=document.querySelector('.xr-scroll'),paragraph=s.querySelectorAll('h2')[51].nextElementSibling;
    s.scrollTop+=paragraph.getBoundingClientRect().top-s.getBoundingClientRect().top+paragraph.offsetHeight*.45;
    return s.scrollTop;
  });
  await close();await open('unit.mdx');await p.waitForSelector('.xrp-hint');
  assert(Math.abs(line-await p.locator('.xr-scroll').evaluate(n=>n.scrollTop))<=2);
  assert.ok((await rows())[0].anchor.inside>.4);await close();
  await open('guide.md');await restored(70);await close();assert.equal((await rows())[0].path,'guide.md');
  await p.evaluate(()=>xgitReader.navigate('https://github.com/team/guide/blob/HEAD/guide.md?token=never-store-this#L2'));
  await p.waitForSelector('.xr-hit');await close();assert.doesNotMatch(JSON.stringify(await rows()),/never-store-this/);
  for (const rev of [{ref:'next',sha},{ref:'next',sha:other},{ref:'Next',sha},{ref:sha,sha}]) {
    await open(path,rev);await top();await seek(rev.sha===other?39:88);await close();
  }
  await open(path,{ref:'next',sha:other});await restored(39);await close();
  await open(path);await top();await seek(84);await close();
  await p.click('article .cover');await p.waitForSelector('.xrp-project button');await shot('project');
  await p.click('.xrp-project button');await restored(84);assert.match(await p.innerText('.xr-content'),/教程\/第 3 章\.md/);await close();
  await p.click('.detail [data-act=关闭]');await navigate(p,'收藏');await p.waitForSelector('#resumeRecent .xrp-open');await shot('recent');
  await p.click('#resumeRecent .xrp-open');await restored(84);await close();
  changed=true;await open(path);await p.getByText(/内容已更新/).waitFor();await top();await close();changed=false;
  await open(path);await restored(84);
  assert.doesNotMatch(await p.evaluate(()=>localStorage.xgit+' '+localStorage.xgitPage),/第 3 章|检查结果|xgit.resume/);
  console.log('PASS: case-sensitive path/ref, commit isolation, project continuation, recent, content change, no profile/page leak');

  await p.click('.xb-save button:enabled');await p.waitForSelector('.xb-save button:enabled');await seek(91);await close();
  await p.click('[data-act=bookshelf]');await p.click('.xb-read');await visible(91,true);
  await assert.rejects(p.evaluate(()=>xgitBookshelf.exportMarks()),/没有可迁移/);
  await seek(55,true);await p.evaluate(()=>xgitBack());await p.waitForSelector('.xb-copy',{state:'detached'});
  await open(path);await restored(55);await close();
  await p.evaluate(()=>{const d=JSON.parse(localStorage['xgit.resume.v1']);d.rows=[];localStorage['xgit.resume.v1']=JSON.stringify(d);});
  await open(path);await p.waitForSelector('.xr-page .xrp-hint button');
  const legacy=await p.locator('.xr-scroll').evaluate(n=>n.scrollTop/(n.scrollHeight-n.clientHeight));assert.ok(legacy>.25 && legacy<.34);
  assert.ok((await rows())[0].anchor,'legacy progress migrated to a paragraph');
  await seek(68);await close();
  await p.click('#resumeRecent .xrp-forget');await p.click('#resumeRecent .xrp-forget');await p.waitForSelector('#resumeRecent button',{state:'detached'});
  await p.waitForFunction(async()=>!(await xgitBookshelf.catalog())[0].progress);await open(path);await top();await seek(60);await close();
  console.log('PASS: exact online/offline reuse both ways, portable progress remains offline-only, legacy fraction, forget one');

  await navigate(p,'设置');await p.uncheck('#resumeReading');const before=await rows();await open(path);await top();await seek(30);await close();assert.deepEqual(await rows(),before);
  await p.check('#resumeReading');await open(path);await restored(60);await close();
  await p.getByText('清空阅读位置',{exact:true}).click();await p.locator('.xrp-settings').getByText('确认清空').click();assert.deepEqual(await rows(),[]);
  await p.evaluate(()=>{
    const file=xgitResearch.file;
    xgitResearch.file=()=>new Promise(resolve=>{window.finishOld=()=>resolve({text:'# 迟到'});});
    xgitReader.openRef('team/guide',{ref:'HEAD',path:'late.md'});xgitResearch.file=file;
  });
  await open(path);await p.evaluate(()=>finishOld());await top();assert.equal(await p.locator('.xg-md h2').count(),180);
  await p.evaluate(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='xgit.resume.v1')throw Error('quota');return set.call(this,k,v);};});
  await seek(30);await p.getByText('暂时无法保存阅读位置').waitFor();await visible(30);await close();assert.deepEqual(await rows(),[]);
  await p.click('#clearData');await p.click('#confirmErase');await p.waitForSelector('#notice[open]');
  assert.equal(await p.evaluate(()=>localStorage.getItem('xgit.resume.v1')),null);assert.deepEqual(errors,[]);
  console.log('PASS: pause, clear, late response, quota failure and full erase');
} finally { await context?.close(); }
