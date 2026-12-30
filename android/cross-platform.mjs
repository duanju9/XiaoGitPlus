// Chromium integration checks. These do not run a native WebView or Electron.
// Each platform gets a separate browser origin. All remote traffic is mocked.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {navigate} from './ui-nav.mjs';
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
    const headers={'Access-Control-Allow-Origin':'*'};
    if(u.hostname==='api.github.com' && u.pathname==='/repos/cross/sample')return r.fulfill({headers,json:{id:333,full_name:'cross/sample',private:false,default_branch:'main',description:'离线示例'}});
    return r.fulfill({json:{items:[]},headers});
  });
  const replicas=new Map();
  await p.exposeFunction('syncFixture',(op,v)=>{
    assert.equal(v.as,'fake-reader');
    assert.doesNotMatch(JSON.stringify(v),/跨端空夹|手机归档|电脑改名|私人备注|from-phone|receiver|mock phrase/);
    const uid='76211',ok=data=>({status:200,data});
    if(op==='syncList')return ok({uid,items:[...replicas].map(([device,{id}])=>({id,device}))});
    assert.equal(v.uid,uid);const old=replicas.get(v.device);
    if(op==='syncRead'){assert.equal(old.id,v.id);return ok(old);}
    assert.equal(op,'syncWrite');assert.equal(v.id,old?.id||'');assert.match(v.content,/^XGS1\./);
    const item={id:v.id||String(replicas.size+1),content:v.content};replicas.set(v.device,item);return ok(item);
  });
  await p.addInitScript(({phone,pc})=>{
    const login=()=>({status:200,data:{login:''}});
    const fake='cross-platform-unit-only';
    const repo={id:678,full_name:'cross/Official',private:false,description:'mock'};
    const signed=path=>{
      window.signedPaths.push(path);
      if(path==='/user/starred?per_page=20&page=1')return [repo];
      if(path==='/search/users?per_page=10&q=cro%20in%3Alogin')return {items:[{login:'cross',type:'User',email:'omit'}]};
      if(path.startsWith('/search/repositories?') && path.endsWith('archived%3Afalse%20is%3Apublic'))return {items:[repo]};
      if(path==='/repos/cross/Official')return repo;
      throw Error('Unexpected read '+path);
    };
    const github=(op,v)=>{
      if(op.startsWith('sync'))return window.syncFixture(op,v);
      if(op==='token' && v.token===fake)return {status:200,data:{login:'fake-reader'}};
      if(op==='api' && v.as==='fake-reader' && v.method==='GET' && v.path==='/user/starred?per_page=20&page=1')return {status:200,data:signed(v.path)};
      if(op==='publicGet' && v.as==='fake-reader' && v.raw===false)return {status:200,data:signed(v.path)};
      return login();
    };
    if(location.origin===pc)window.xgitDesktop={has:()=>false,clear:()=>{},github:async(...args)=>github(...args),public:async()=>({items:[]}),translate:async t=>t};
    if(location.origin===phone)window.XGitBridge={has:()=>false,clear:()=>{},saved:()=>false,github:(id,op,raw)=>queueMicrotask(async()=>xgitReply(id,200,btoa(JSON.stringify(await github(op,JSON.parse(raw))))))};
    window.testAccount=async()=>{
      window.signedPaths=[];
      const native=[phone,pc].includes(location.origin),old=window.fetch;
      window.fetch=async(url,options)=>{
        if(!String(url).startsWith('https://api.github.com/'))return old(url,options);
        if(native || options?.headers?.Authorization!=='Bearer '+fake)throw Error('Wrong authorization path');
        return Response.json(String(url).endsWith('/user')?{login:'fake-reader'}:signed(String(url).slice('https://api.github.com'.length)));
      };
      try {
        const account=window.xgitAccount;
        account.open();document.querySelector('#usePat')?.click();
        const change=new Promise(resolve=>window.addEventListener('xgit-account-changed',()=>resolve(),{once:true}));
        document.querySelector('#ghToken').value=fake;document.querySelector('#ghConnect').click();await change;
        const data=await window.xiaogitStandalone('/search?sort=best&q=sample');
        const meta=await (await account.githubFetch('https://api.github.com/repos/cross/Official')).json();
        const authors=await account.searchAuthors('cro');
        return data.length===1 && data[0].id===repo.full_name && meta.id===repo.id && signedPaths.length===4 &&
          xgitReader.starInfo(repo.full_name).state==='on' && authors.length===1 && authors[0].login==='cross' && !('email' in authors[0]) && !JSON.stringify(localStorage).includes(fake);
      } finally {window.fetch=old;}
    };
    if(!localStorage.xgit){
      localStorage.xgit=JSON.stringify({ack:1,personal:false,recording:false,reading:'original',save:[location.origin===phone?'demo/from-phone':'demo/receiver'],prompt:'platform-private'});
      if(location.origin===phone){
        localStorage['xgit.knowledge.v1']=JSON.stringify({v:1,notes:[{uid:'8'.repeat(32),id:'demo/from-phone',title:'本机资料',text:'演示用跨端记录',tags:['私有'],at:Date.now(),archived:false,category:'验证'}]});
        localStorage['xgit.favorites.v1']=JSON.stringify({v:1,groups:[{id:'g1',name:'手机归档'},{id:'g2',name:'跨端空夹'}],items:{'demo/from-phone':{groups:['g1'],note:'私人备注',status:''}}});
      }
    }
  },{phone,pc});
  let text;
  const pass='isolated transfer mock phrase',click=s=>p.locator(s).first().click();
  async function enable(){
    await p.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));
    await navigate(p,'设置');await click('[data-act=cloudSync]');await click('#syncCheck');
    await p.check('#syncFolders');await p.fill('#syncPass',pass);
    if(await p.locator('#syncRepeat').count())await p.fill('#syncRepeat',pass);
    await click('#syncUnlock');await p.waitForSelector('#syncMessage:has-text("同步完成")');
    assert.match(await p.innerText('#syncMessage'),/收藏夹 2/);await click('#syncClose');
  }
  for(const [name,url,width] of target){
    await p.setViewportSize({width,height:820});await p.goto(url,{waitUntil:'domcontentloaded'});
    const small=width<=800, assistant=small?'[data-xgc=assistant]':'#assistantStart button';
    await p.waitForSelector('#feed article');
    assert.equal(await p.locator('body>aside').isVisible(),!small);
    assert.ok(await p.evaluate(()=>!!(window.xgitFinder && window.xgitVersions && window.xgitHorizon && window.xgitCompact && window.xgitEnrich && window.xgitReader.openRef)));
    assert.equal(await p.inputValue('#labLimit'),'8000');
    assert.ok(await p.evaluate(()=>typeof xgitReader.refreshSaved==='function' && xgitFinder.intent('多智能体协作').team));
    assert.ok(await p.locator('#feed article > button.tag[data-star=unknown][aria-label^="GitHub Stars"]').first().isVisible());
    assert.equal(await p.evaluate(()=>xgitFinder.parse('@cross').text),'user:cross');
    assert.ok(await p.evaluate(()=>!!(window.xgitCreator?.create && window.xgitColumn?.brief && window.xgitRelations?.peers && window.xgitFinder?.lookup)));
    if(small)await click('[data-xgc=search]');
    await p.fill('#query','多智能体协作');await p.press('#query','Enter');
    for(const id of ['imhuso/mira','flyhero/antumi','stablyai/orca']){
      await p.waitForSelector(`#feed article[data-id="${id}"] > .tag`);
    }
    await click(small?'[data-xgc=back]':'[data-act=clearSearch]');
    console.log(`PASS: ${name} smart search, visible Stars, reader save hook and answer defaults`);
    const missing=await p.evaluate(()=>[
      'xgitStudio.create','xgitBlueprint.analyze','xgitBlueprint.review','xgitBlueprint.brief','xgitResume.attach','xgitCovers.create'
    ].filter(api=>{
      const [module,method]=api.split('.');
      return typeof window[module]?.[method]!=='function';
    }));
    assert.deepEqual(missing,[],`${name}: missing or non-callable APIs: ${missing.join(', ')}`);
    console.log(`PASS: ${name} staged studio, blueprint, resume and cover APIs`);
    if(small)await click('[data-xgc=search]');
    await p.fill('#query','https://github.com/cross/sample.git?view=tmp');await p.press('#query','Enter');
    await p.locator('.xgf-head').getByRole('button',{name:'分支与维护版'}).click();
    assert.match(await p.innerText('#xgitVersions'),/cross\/sample/);
    await click('[data-version=close]');await click(small?'[data-xgc=back]':'[data-act=clearSearch]');
    await click(small?'[data-xgc=filter]':'#atlasBar [data-atlas=filters]');
    assert.equal(await p.locator('#atlasFilters [data-axis]').count(),14);
    assert.ok(await p.evaluate(()=>{
      const {tags}=xgitAtlas.infer({desc:'A collection of Agent Skills for Codex.'});
      return tags.form.includes('Skill 合集') && tags.client.includes('Codex') && tags.agent.includes('给 Agent 用');
    }));
    await click('#atlasFilters [data-atlas=option][data-choice="小工具"]');await click('[data-atlas=apply]');
    await click('#feed [data-atlas=portrait]');await click('#atlasPortrait [data-atlas=relations]');
    assert.ok(await p.evaluate(()=>!!(window.xgitAtlas&&window.xgitLens&&window.xgitProbe&&window.xgitRelations&&window.xgitAtlasView)));
    await click('#atlasPortrait [data-atlas=close]');await click('[data-atlas=reset]');
    console.log(`PASS: ${name} staged local filters, project portrait and relations`);
    await click(assistant);await p.waitForSelector('#xgit-assistant[open]');
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    assert.equal(await p.evaluate(()=>!!(window.xgitTransfer&&window.xgitTrials&&window.xgitReports&&window.xgitKnowledge&&window.xgitBriefing&&window.xgitDiscovery&&window.xgitAppearance)),true);
    if(name==='Windows'){
      await p.emulateMedia({colorScheme:'dark'});await p.waitForSelector('html[data-xg-theme=dark]');
      await p.screenshot({path:android+'/assistant-wide.png'});await p.emulateMedia({colorScheme:'light'});
    }
    await click('[data-assist=close]');await navigate(p,'收藏');
    for(const action of ['[data-fav=studio]','[data-xs=analyze]','[data-xs=compose]','[data-xs=brief]'])await click(action);
    const handoff=await p.inputValue('#xgit-studio textarea.xs-text');
    assert.match(handoff,/https:\/\/github.com\/demo\/(?:from-phone|receiver)/);
    assert.doesNotMatch(handoff,/platform-private|演示用跨端记录|手机归档|跨端空夹|私人备注/);
    for(let i=0;i<4;i++)await click('#xgit-studio [data-xs=back]');
    assert.equal(await p.evaluate(()=>localStorage.getItem('xgit.studio.v1')),null);
    console.log(`PASS: ${name} favorites → offline agent brief, no storage writes`);
    await navigate(p,'设置');
    for(const key of ['#horizonSettings','#atlasSettings','[data-finder-settings]','.vx-settings'])assert.ok(await p.locator(key).isVisible());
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
      await p.waitForSelector(assistant);
      assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.xgit).save),['demo/receiver','demo/from-phone']);
      const org=await p.evaluate(()=>JSON.parse(localStorage['xgit.favorites.v1']));
      assert.deepEqual(org.groups.map(g=>g.name),['手机归档','跨端空夹']);
      assert.deepEqual(org.items['demo/from-phone'].groups,[org.groups[0].id]);
      assert.equal(org.items['demo/from-phone'].note,'');
      assert.equal(await p.getAttribute('html','data-xg-theme'),'dark');
    }
    await navigate(p,'收藏');await click('[data-act=knowledge]');
    await p.waitForSelector('#xg-knowledge[open]');assert.match(await p.innerText('#xg-knowledge'),/演示用跨端记录/);
    assert.ok(await p.evaluate(pass=>!JSON.stringify(localStorage).includes(pass),pass));
    await p.screenshot({path:android+'/exchange-'+name+'.png'});
    assert.equal(await p.evaluate(()=>Promise.race([window.testAccount(),new Promise(resolve=>setTimeout(()=>resolve(false),5000))])),true,name);
    console.log(`PASS: ${name} staged signed search and exact lookup without guest retry`);
    if(name==='Android'||name==='Windows'){
      await p.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()));
      if(name==='Windows'){
        // Start the Gist leg with the projects already present but no folders.
        await p.evaluate(()=>localStorage.removeItem('xgit.favorites.v1'));await p.reload();
        await p.waitForSelector('#feed article');assert.equal(await p.evaluate(()=>window.testAccount()),true);
      }
      await enable();await navigate(p,'收藏');
      assert.match(await p.innerText('.fav-groups'),/手机归档\s+1.*跨端空夹\s+0/s);
      if(name==='Windows'){
        await click('[data-fav=manage]');await click('.fav-group-row:has-text("手机归档") [data-rename]');
        await p.fill('#favName','电脑改名');await click('#favoritePanel [data-submit]');await click('#favoritePanel [data-cancel]');
        await click('.pc-sync');await click('#syncNow');await p.waitForSelector('#syncMessage:has-text("同步完成")');
      }
    }
    assert.deepEqual(errors,[]);
    console.log(`PASS: ${name} staged Chromium entry, assistant, settings, channel isolation, ${name==='Android'?'encrypted export':'explicit import, merge, reload'} and notes`);
  }
  assert.equal(replicas.size,2);
  await p.setViewportSize({width:360,height:820});await p.goto(phone+'/index.html');await p.waitForSelector('#feed article');
  assert.equal(await p.evaluate(()=>window.testAccount()),true);await enable();
  const received=await p.evaluate(()=>JSON.parse(localStorage['xgit.favorites.v1']));
  assert.equal(received.groups.find(g=>g.id==='g1').name,'电脑改名');
  assert.equal(received.items['demo/from-phone'].note,'私人备注');
  assert.deepEqual(errors,[]);console.log('PASS: Android → Windows opt-in folder backfill → Android rename, no notes via Gist, four-platform manual transfer including empty folders');
}finally{await browser.close();}
