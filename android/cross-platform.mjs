// Chromium integration checks. These do not run a native WebView or Electron.
// Each platform gets a separate browser origin. All remote traffic is mocked.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [android,web,desktop,ios]=process.argv.slice(2).map(s=>resolve(s));
const phone='https://appassets.androidplatform.net',site='https://web.xgit.invalid',pc='https://pc.xgit.invalid';
const csp=readFileSync('android/MainActivity.java','utf8').match(/"default-src 'none'[^"\n]*"/g).map(JSON.parse)[2];
const pcCsp=readFileSync(desktop+'/app/main.cjs','utf8').match(/'Content-Security-Policy':"([^"]+)"/)[1];
const target=[['Android',phone+'/index.html',360],['Windows',pc+'/index.html',850],['Web',site+'/index.html',1100],
  ['iOS',pathToFileURL(ios+'/Payload/XiaoGitPlus.app/web/index.html').href,390]];
const browser=await chromium.launch({args:['--no-zygote','--single-process','--disable-gpu','--disable-dev-shm-usage']});
try{
  const p=await browser.newPage({locale:'zh-CN',viewport:{width:360,height:820}}),errors=[];
  p.setDefaultTimeout(14000);p.on('pageerror',e=>{errors.push(e.message);console.error(e.message.slice(0,160));});
  await p.route(/^https?:/,r=>{
    const u=new URL(r.request().url());
    if(u.origin===site && u.pathname==='/index.html')return r.fulfill({path:web+'/docs/index.html'});
    if([phone,pc].includes(u.origin)&&/^\/[\w.-]+$/.test(u.pathname)){
      const path=(u.origin===phone?android+'/assets':desktop+'/app/assets')+u.pathname;
      if(u.pathname==='/favicon.ico')return r.fulfill({body:'',status:404});
      return r.fulfill({path,headers:{'Content-Security-Policy':u.origin===phone?csp:pcCsp}});
    }
    return r.fulfill({json:{items:[]},headers:{'Access-Control-Allow-Origin':'*'}});
  });
  await p.addInitScript(({phone,pc})=>{
    const login=()=>({status:200,data:{login:''}});
    if(location.origin===pc)window.xgitDesktop={has:()=>false,clear:()=>{},github:async()=>login(),public:async()=>({items:[]}),translate:async t=>t};
    if(location.origin===phone)window.XGitBridge={has:()=>false,clear:()=>{},saved:()=>false,github:id=>queueMicrotask(()=>xgitReply(id,200,btoa(JSON.stringify(login()))))};
    if(!localStorage.xgit){
      localStorage.xgit=JSON.stringify({ack:1,personal:false,recording:false,reading:'original',save:[location.origin===phone?'demo/from-phone':'demo/receiver'],prompt:'platform-private'});
      if(location.origin===phone)localStorage['xgit.knowledge.v1']=JSON.stringify({v:1,notes:[{uid:'8'.repeat(32),id:'demo/from-phone',title:'本机资料',text:'演示用跨端记录',tags:['私有'],at:Date.now(),archived:false,category:'验证'}]});
    }
  },{phone,pc});
  let text;
  const pass='isolated transfer mock phrase',click=s=>p.locator(s).first().click();
  for(const [name,url,width] of target){
    await p.setViewportSize({width,height:820});await p.goto(url,{waitUntil:'domcontentloaded'});
    await click('#assistantStart button');await p.waitForSelector('#xgit-assistant[open]');
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.equal(await p.evaluate(()=>!!(window.xgitTransfer&&window.xgitTrials&&window.xgitReports&&window.xgitKnowledge&&window.xgitBriefing&&window.xgitDiscovery&&window.xgitAppearance)),true);
    if(name==='Windows'){
      await p.emulateMedia({colorScheme:'dark'});await p.waitForSelector('html[data-xg-theme=dark]');
      await p.screenshot({path:android+'/assistant-wide.png'});await p.emulateMedia({colorScheme:'light'});
    }
    await click('[data-assist=close]');await click('aside [data-nav="设置"]');
    assert.equal(await p.locator('#androidUpdate').count(),name==='Android'?1:0);
    await click('[data-xga-theme=dark]');await click('#xgTransfer>summary');
    await p.fill('#xgTransfer [data-pass]',pass);
    if(name==='Android'){
      await p.check('#xgTransfer [value=knowledge]');await p.fill('#xgTransfer [data-repeat]',pass);
      await click('#xgTransfer [data-make]');await click('#xgTransfer [data-show]');
      text=await p.inputValue('#xgTransfer [data-cipher]');
      assert.equal(JSON.parse(text).format,'XiaoGit/transfer/1');assert.doesNotMatch(text,/platform-private|from-phone|跨端记录/);
    }else{
      await click('#xgTransfer details summary');await p.fill('#xgTransfer [data-paste]',text);
      await click('#xgTransfer [data-unpack]');await p.waitForSelector('#xgTransfer [data-next]');
      assert.match(await p.innerText('#xgTransfer [role=status]'),/收藏 \+1/);
      assert.equal(await p.evaluate(()=>localStorage.getItem('xgit.knowledge.v1')),null);
      await Promise.all([p.waitForEvent('domcontentloaded'),click('#xgTransfer [data-next]')]);
      await p.waitForSelector('#assistantStart button');
      assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.xgit).save),['demo/receiver','demo/from-phone']);
      assert.equal(await p.getAttribute('html','data-xg-theme'),'dark');
    }
    await click('aside [data-nav="收藏"]');await click('[data-act=knowledge]');
    await p.waitForSelector('#xg-knowledge[open]');assert.match(await p.innerText('#xg-knowledge'),/演示用跨端记录/);
    assert.ok(await p.evaluate(pass=>!JSON.stringify(localStorage).includes(pass),pass));
    await p.screenshot({path:android+'/exchange-'+name+'.png'});
    assert.deepEqual(errors,[]);
    console.log(`PASS: ${name} staged Chromium entry, assistant, settings, channel isolation, ${name==='Android'?'encrypted export':'explicit import, merge, reload'} and notes`);
  }
}finally{await browser.close();}
