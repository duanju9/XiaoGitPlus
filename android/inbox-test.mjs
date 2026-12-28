// The signed build's WebView assets, no real update, subscription, model or account traffic.
import assert from 'node:assert/strict';
import {navigate} from './ui-nav.mjs';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright');
const build = process.argv[2], origin = 'https://appassets.androidplatform.net';
const csp = readFileSync('android/MainActivity.java','utf8').match(/"default-src 'none'[^"\n]*"/g).map(JSON.parse)[2];
const browser = await chromium.launch({args:['--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process']});
const row = (id, tag) => ({id, draft:false, prerelease:false, tag_name:tag, name:`正式版 ${tag} <strong>`,
  body:'离线说明 <img src=x>', published_at:`2026-01-0${id}T10:00:00Z`, assets:[]});
const release = (id,version) => ({...row(id,'v'+version),assets:[{name:`XiaoGit-${version}.apk`,size:18223749,
  state:'uploaded',browser_download_url:`https://github.com/duanju9/XiaoGitPlus/releases/download/v${version}/XiaoGit-${version}.apk`}]});
// Test a newer stable Android build without expiring at the next version bump.
const channel=readFileSync(build+'/assets/index.html','utf8').match(/name="xgit-android" content="(\d+)\.(\d+)\.(\d+)"/);
assert.ok(channel,'missing Android version');
const [major,minor,patch]=channel.slice(1).map(Number);
const update=`${major}.${minor}.${patch+20}`, noApk=`v${major}.${minor+1}.0`;
const appRows = [{...release(5,`${major+1}.0.0`),prerelease:true},row(4,noApk+'-ios.1'),row(3,noApk),release(2,update),release(1,'1.1.9')];
try {
  const p = await browser.newPage({viewport:{width:320,height:720},isMobile:true,hasTouch:true,locale:'zh-CN'});
  const errors=[], calls=[]; let revision = 1, failed = false;
  p.on('pageerror', e=>{errors.push(e.message); console.error(e.message);});
  p.setDefaultTimeout(9000);
  await p.route('**/*', r => {
    const req = r.request(), u = new URL(req.url());
    if (u.origin === origin && /^\/[\w.-]+$/.test(u.pathname)) {
      if (u.pathname === '/data.json') return r.fulfill({json:[{id:'team/demo',title:'demo',desc:'示例',topics:[],stars:5,imgs:[]}]});
      return r.fulfill({path:build+'/assets'+u.pathname,headers:{'Content-Security-Policy':csp}});
    }
    if (u.hostname === 'api.github.com' && u.pathname.endsWith('/releases')) {
      calls.push({path:u.pathname.toLowerCase(), method:req.method(), auth:req.headers().authorization, cookie:req.headers().cookie});
      const headers = {'Access-Control-Allow-Origin':'*'};
      if (failed) return r.fulfill({status:503,json:{},headers});
      const rows = u.pathname.toLowerCase().includes('/duanju9/') ? appRows :
        Array.from({length:revision}, (_,n) => row(revision-n,`v${revision-n}.0`));
      return r.fulfill({headers,json:rows});
    }
    if (u.hostname==='api.github.com') return r.fulfill({json:{items:[]},headers:{'Access-Control-Allow-Origin':'*'}});
    if (u.pathname.endsWith('.apk')) errors.push('unexpected APK request');
    return r.fulfill({status:404,body:''});
  });
  await p.addInitScript(() => {
    if (!sessionStorage.fixture) {
      sessionStorage.fixture = '1';
      localStorage.xgit=JSON.stringify({ack:1,reading:'original',save:['team/demo']});
    }
    const real = Date.now;
    window.advance = 0;
    Date.now = () => real()+window.advance;
    window.releaseChecks=[];
    window.XGitBridge={has:()=>false,saved:()=>false,clear:()=>{},github:(id,op,raw)=>{
      if(op==='publicGet' && sessionStorage.signed){
        const request=JSON.parse(raw);
        if(request.as!==sessionStorage.signed)throw Error('unexpected account');
        if(request.path.startsWith('/search/repositories?'))return queueMicrotask(()=>xgitReply(id,200,btoa(JSON.stringify({status:200,data:{items:[]}}))));
        if(request.path.endsWith('/releases?per_page=30'))window.releaseChecks.push(request);
        return queueMicrotask(()=>xgitReply(id,200,btoa(JSON.stringify({status:401}))));
      }
      if(!['current','logout'].includes(op))throw Error('unexpected account call');
      if(op==='logout')delete sessionStorage.signed;
      const login=sessionStorage.signed || '';
      queueMicrotask(()=>xgitReply(id,200,btoa(JSON.stringify({status:200,data:{login}}))));
    }};
  });
  const click = s => p.locator(s).first().click();
  const cmd = name => click(`[data-cmd=${name}]`);
  const settings = () => navigate(p,'设置');
  const checkDone = () => p.waitForFunction(()=>!document.querySelector('[data-cmd=refresh]')?.disabled);
  const step = () => p.evaluate(()=>{window.advance+=120000;});
  await p.goto(origin+'/index.html'); await click('article .art');
  assert.equal(calls.length,0);
  await click('[data-act=watch]');await p.waitForFunction(()=>document.querySelector('[data-watch]')?.textContent.includes('已订阅'));
  await click('[data-act=watch]');await p.waitForSelector('.release-sub');
  assert.match(await p.textContent('#releaseBox [data-release-channel]'),/未登录/);
  assert.equal(await p.locator('.release-entry.is-new').count(),0);
  revision = 2; await step(); await cmd('refresh'); await p.waitForSelector('.release-entry.is-new');
  assert.equal(await p.locator('.release-entry').count(),1);
  assert.equal(await p.locator('.release-entry strong strong').count(),0);
  assert.equal(await p.locator('.release-entry a').getAttribute('href'),'https://github.com/team/demo/releases/tag/v2.0');
  assert.equal(await p.locator('.release-entry a').getAttribute('data-xr-external'),'');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await p.screenshot({path:build+'/inbox.png'});
  await cmd('briefing');await p.waitForSelector('#xgit-briefing[open]');
  assert.equal(await p.locator('#xgit-briefing a[href*="/compare/"]').count(),1);
  assert.equal(calls.length,2);await p.evaluate(()=>xgitBack());
  await p.waitForSelector('#xgit-briefing',{state:'detached'});
  await step();await p.route('**/repos/team/demo/releases?*',r=>r.abort());
  await p.evaluate(()=>{document.querySelector('[data-cmd=refresh]').click();document.querySelector('[data-cmd=stop]').click();});
  await checkDone();assert.match(await p.textContent('#releaseBox [role=status]'),/已停止/);
  await p.unroute('**/repos/team/demo/releases?*');
  await step(); failed=true; await cmd('check'); await checkDone(); failed=false;
  assert.equal(await p.locator('.release-entry.is-new').count(),1);
  await cmd('read'); assert.equal(await p.locator('.release-entry.is-new').count(),0);
  await cmd('all'); assert.ok(await p.locator('.release-entry').count()>=1);
  await cmd('cancel'); assert.equal(await p.locator('.release-sub').count(),1); await cmd('confirm');
  assert.equal(await p.locator('.release-sub').count(),0);
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.xgit).save),['team/demo']);
  const appCalls = () => calls.filter(call=>call.path.includes('/duanju9/')).length;
  await settings(); assert.equal(appCalls(),0);
  assert.equal(await p.isChecked('#androidUpdate input'),false);
  await click('#androidUpdate button');
  const expectUpdate=()=>p.waitForFunction(v=>document.querySelector('#androidUpdate [role=status]').textContent.includes(v),update);
  await expectUpdate();
  assert.equal(await p.locator('#androidUpdate a').getAttribute('href'),'https://github.com/duanju9/XiaoGitPlus/releases/tag/v'+update);
  assert.equal(await p.locator('#androidUpdate details img').count(),0);
  await p.check('#androidUpdate input'); await p.reload(); await settings();
  await expectUpdate();
  assert.equal(appCalls(),2);
  await p.reload(); await settings(); assert.equal(appCalls(),2);
  assert.equal(await p.isChecked('#androidUpdate input'),true);
  assert.ok(calls.length>=5 && calls.every(c=>c.method==='GET'&&!c.auth&&!c.cookie));
  const publicCalls = calls.length;
  await p.evaluate(()=>{ sessionStorage.signed='fixture'; }); await p.reload(); await settings();
  assert.match(await p.textContent('#androidUpdate [data-release-channel]'),/官方 API · 已登录/);
  await click('#androidUpdate button');
  await p.waitForFunction(()=>document.querySelector('#androidUpdate [role=status]').textContent.includes('401'));
  assert.deepEqual(await p.evaluate(()=>releaseChecks.map(({path,as})=>[path,as])),[['/repos/duanju9/XiaoGitPlus/releases?per_page=30','fixture']]);
  assert.equal(calls.length,publicCalls);
  await click('#clearData'); await click('#confirmErase'); await p.waitForSelector('#notice[open]');
  assert.equal(await p.evaluate(()=>localStorage.getItem('xgit.android.check.v1')),null);
  assert.equal(await p.evaluate(()=>localStorage.getItem(xgitReleases.key)),null);
  assert.deepEqual(errors,[]);
  console.log('PASS: opt-in tracking, baseline, new and read, request failure, cancel, Android-only stable APK, no downloads, daily opt-in and erase');
} finally { await browser.close(); }
