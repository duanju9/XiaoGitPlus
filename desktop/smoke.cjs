// Run under a test-only Electron with a staged app and the mock Android fixture.
// No real GitHub credentials, no external requests, no sending data to an AI endpoint.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {app,session,shell,clipboard,dialog}=require('electron');
const folder=path.resolve(process.env.XG_STAGE), input=JSON.parse(fs.readFileSync(process.env.XG_FIXTURE));
const pinned='xiaogit-sync-v1-'+input.device+'.txt',files=new Map();
const gist=(id,name,content)=>({id,owner:{id:Number(input.uid)},description:'XiaoGit encrypted sync v1',public:false,
  files:{[name]:{filename:name,content,size:content.length,truncated:false}}});
files.set('abc',gist('abc',pinned,input.content));
let activated=false,copied=false,posts=0;
shell.openExternal=async url=>{assert.equal(url,'https://github.com/login/device');activated=true;};
clipboard.writeText=s=>{assert.equal(s,'TEST-1234');copied=true;};
dialog.showErrorBox=(title,msg)=>{console.error(title,msg);app.exit(3);};
global.fetch=async(url,opt={})=>{
  const u=new URL(url),p=u.pathname;
  const result=(obj,status=200)=>Response.json(obj,{status,headers:{'X-OAuth-Scopes':'public_repo, read:discussion, gist'}});
  if(p==='/login/device/code'){
    assert.match(opt.body,/read:discussion gist/);return result({user_code:'TEST-1234',device_code:'not-real',verification_uri:'https://github.com/login/device',expires_in:180,interval:5});
  }
  if(p==='/login/oauth/access_token')return result({access_token:'mock-testing-only'});
  if(p==='/user')return result({login:'alice',id:Number(input.uid)});
  if(p==='/gists'&&opt.method==='GET')return result([...files.values()]);
  if(p==='/gists'&&opt.method==='POST'){
    const req=JSON.parse(opt.body),name=Object.keys(req.files)[0];assert.equal(req.public,false);assert.notEqual(name,pinned);
    assert.doesNotMatch(opt.body,/correct-test-phrase|org\/base|mock-testing-only|secret-archive/);
    const copy=gist('def',name,req.files[name].content);files.set(copy.id,copy);posts++;return result(copy,201);
  }
  if(p.startsWith('/gists/')&&opt.method==='GET')return result(files.get(p.slice(7)));
  if(p==='/gists/def'&&opt.method==='PATCH'){
    const req=JSON.parse(opt.body),name=Object.keys(req.files)[0];assert.notEqual(name,pinned);
    const copy=gist('def',name,req.files[name].content);files.set('def',copy);return result(copy);
  }
  return result({},403);
};
app.whenReady().then(()=>session.defaultSession.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(_,cb)=>cb({cancel:true})));
app.on('browser-window-created',(_,win)=>{
  const wc=win.webContents;
  wc.on('console-message',(_e,details)=>{if(['error','warning'].includes(details.level)&&!details.message.includes('ERR_BLOCKED'))console.log(details.message.slice(0,300));});
  wc.on('did-fail-load',(_e,code,error)=>console.error('load failed',code,error));
  wc.once('did-finish-load',async()=>{
    try{
      const evaluate=code=>wc.executeJavaScript(code,true);
      const wait=async expression=>{
        for(let i=0;i<140;i++){
          if(await evaluate('!!('+expression+')'))return;
          await new Promise(r=>setTimeout(r,90));
        }
        throw Error('Timeout: '+expression+' / '+await evaluate(`document.body.innerText.slice(-300)`));
      };
      const click=async sel=>{await wait(`document.querySelector('${sel}')`);await evaluate(`document.querySelector('${sel}').click()`);};
      const screen=async name=>{
        await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
        fs.writeFileSync(path.join(folder,name+'.png'),(await wc.capturePage()).toPNG());
      };
      console.log('Window loaded:',wc.getURL());
      assert.equal(await evaluate(`window.isSecureContext&&!!crypto.subtle&&!window.require&&!window.process&&!!window.xgitDesktop`),true);
      await wait(`document.querySelector('#notice').open||document.querySelector('.pc-sync')`);
      if(await evaluate(`document.querySelector('#notice').open`))await click('#enterApp');
      await wait(`document.querySelector('.pc-sync')`);
      await wait(`document.querySelector('article')`);
      await wait(`document.querySelector('#guide').open`);await click('#guide [data-close]');
      await screen('discover');await click('.pc-sync');await screen('link');
      await click('#syncAuth');await click('#ghConnect');await wait(`document.querySelector('#syncCheck')`);
      assert.ok(activated&&copied);await click('#syncCheck');await wait(`document.querySelector('#syncPass')&&!document.querySelector('#syncPass').disabled`);
      await evaluate(`document.querySelector('#syncPass').value='correct-test-phrase-642'`);
      await click('#syncUnlock');await wait(`document.querySelector('#syncMessage')?.innerText.includes('同步完成')`);
      const state=JSON.parse(await evaluate('localStorage.xgit'));
      assert.ok(state.save.includes('org/base')&&state.history.includes('outside/other')&&state.pins.includes('robot'));
      assert.equal(state.boards[0].name,'硬件榜');assert.equal(posts,1);assert.equal(files.size,2);
      assert.equal(files.get('abc').files[pinned].content,input.content);
      assert.doesNotMatch(JSON.stringify(state),/mock-testing-only|correct-test-phrase|secret-archive/);
      assert.match(await evaluate(`document.querySelector('#syncArchive').textContent`),/secret-archive/);
      await screen('sync');await click('#syncClose');await click('aside [data-nav="收藏"]');
      await wait(`document.querySelector('article[data-id="org/base"]')`);
      await click('article[data-id="org/base"] [data-act="点赞"]');
      await click('.pc-sync');await click('#syncNow');
      await wait(`document.querySelector('#syncMessage')?.innerText.includes('同步完成')&&!document.querySelector('#syncNow').disabled`);
      assert.equal(files.get('abc').files[pinned].content,input.content);
      assert.ok(JSON.parse(await evaluate('localStorage.xgit')).like.includes('org/base'));
      const [name,file]=Object.entries(files.get('def').files)[0];
      fs.writeFileSync(path.join(folder,'from-pc.json'),JSON.stringify({device:name.slice('xiaogit-sync-v1-'.length,-4),content:file.content}));
      await click('#syncLock');await click('#syncClose');
      await evaluate(`xgitAccount.clear()`);assert.equal(await evaluate('xgitAccount.user()'),null);
      console.log('PASS Electron: isolated window + preload + device flow + Android ciphertext → desktop + private second replica, archive, logout');app.exit(0);
    }catch(e){console.error(e);app.exit(1);}
  });
});
setTimeout(()=>{console.error('window start timeout');app.exit(2);},45000);
require(path.join(folder,'app/main.cjs'));
