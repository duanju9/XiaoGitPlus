// Standalone offline browser test. Intercept every navigation and every API call;
// there is no need for an assembled app, live GitHub account or network access.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({args:['--no-zygote','--single-process','--disable-gpu','--disable-dev-shm-usage']});
try {
  const origin='https://appassets.androidplatform.net';
  const p=await browser.newPage({viewport:{width:320,height:760},isMobile:true,hasTouch:true,locale:'zh-CN'});
  p.setDefaultTimeout(6000);
  const errors=[],unexpected=[];
  p.on('pageerror',e=>{console.error(e);errors.push(e.message);});
  await p.route('**/*',route=>{
    const u=new URL(route.request().url());
    if (u.origin===origin && u.pathname==='/index.html') return route.fulfill({contentType:'text/html',headers:{'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src https://api.github.com"},body:`<!doctype html><html lang="zh-CN" data-xg-theme="light"><head>
      <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/suite.css"><link rel="stylesheet" href="/appearance.css"><link rel="stylesheet" href="/versions.css">
      <script src="/versiondata.js"></script><script src="/versions.js"></script></head><body><div id="settings"></div></body></html>`});
    if (u.origin===origin && /^\/(?:style|suite|appearance|versions|versiondata)\.(?:css|js)$/.test(u.pathname)) return route.fulfill({path:'public'+u.pathname});
    unexpected.push(u.href);return route.abort();
  });
  await p.goto(origin+'/index.html');
  await p.evaluate(()=>{
    const sha=n=>n.toString(16).padStart(40,'0');
    const commit=sha=>({sha,commit:{tree:{sha},committer:{date:'2025-01-23T00:00:00Z'},author:{name:'Writer'}}});
    const repo=(n,full_name=`p${n}/book`)=>({id:n,full_name,private:false,default_branch:'main',fork:true,stargazers_count:n===33?0:5000,
      description:n===33?'<img src=x onerror="alert(1)">': ''});
    const source={...repo(880,'root/book'),fork:false}, parent=repo(881,'parent/book'), root={...repo(882,'seed/book'),parent,source};
    const entry='guide/rent', base=sha(883);
    const forks=Array.from({length:200},(_,i)=>repo(i+1));
    window.calls=[];window.actions=[];window.accepted=[];
    window.fetch=async (href,options)=>{
      const u=new URL(href), [,,owner,name,...parts]=u.pathname.split('/'), path=parts.join('/'), n=Number(owner.slice(1));
      if (u.origin!=='https://api.github.com' || options.credentials!=='omit' || options.redirect!=='error' || options.referrerPolicy!=='no-referrer') throw Error('not anonymous');
      calls.push(href);
      const result=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
      if (window.pause) return new Promise(()=>{});
      if (!path) return result(owner==='seed'?root:owner==='elsewhere'?{...repo(909,'elsewhere/book'),fork:false}:
        owner==='renamed'?{...repo(990,'renamed/manual'),source,parent}:{...repo(n),source,parent:root});
      if (path==='forks') {const offset=(Number(u.searchParams.get('page'))-1)*30;return result(forks.slice(offset,offset+30));}
      if (path==='branches') return result(['feature/night','main','Feature/Night'].map((name,i)=>({name,commit:{sha:sha(820+i)}})));
      if (path.startsWith('branches/')) {
        if (window.missing) return result({},404);
        if (owner==='seed' && path==='branches/guide%2Frent') return result({name:entry,commit:commit(base)});
        if (owner[0]==='p') return result({name:'main',commit:commit(n===1?base:sha(n))});
      }
      if (path.startsWith('compare/')) {
        const [a,b]=path.slice(8).split('...');
        const found=b===sha(33);
        return result({base_commit:commit(a),merge_base_commit:commit(a),ahead_by:1,behind_by:0,status:'ahead',commits:[commit(b)],
          files:[{filename:found?'指南/租住.md':'misc.md',status:'added',additions:2,deletions:0,
            patch:'@@ -0,0 +1,2 @@\n+'+(found?'## 租房清单':'日常')+'\n+<img src=x onerror=alert(1)>'}]});
      }
      if (path==='releases') return result([{tag_name:'v2',published_at:'2025-02-01T00:00:00Z',draft:false,prerelease:false,assets:[{name:'demo.apk',state:'uploaded'}]}]);
      return result({},404);
    };
    const opts={allowed:id=>id!=='blocked/book',storage:localStorage,stopped:()=>false,toast:t=>actions.push(t),check:x=>!x.private,
      projects:()=>[{id:'seed/book',branch:'main',repoId:882},{id:'elsewhere/book',branch:'main'}],
      accept:x=>{accepted.push(x.id);return x;},run:(kind,id,opt)=>{actions.push([kind,id,opt]);return true;}};
    window.v=xgitVersions.create(opts);v.settings(document.querySelector('#settings'));
    window.start=()=>v.open('seed/book',{ref:entry,path:'docs/指南.md',type:'blob'});start();
  });
  const dialog=p.locator('#xgitVersions');
  const b=(action,within=dialog)=>within.locator(`[data-version="${action}"]`).first();
  const idle=()=>p.waitForFunction(()=>!document.querySelector('#xgitVersions .xg-body')?.inert);
  const click=async(action,within)=>{await b(action,within).click();await idle();};
  const text=()=>dialog.innerText();
  const count=()=>p.evaluate(()=>calls.length);
  const row=id=>dialog.locator(`[data-repo="${id}"]`).first();
  async function layout() {
    const bad=await dialog.evaluate(d=>[d,...d.querySelectorAll('.xg-body,.vx-card,.vx-pane,.vx-selects,.vx-row,.vx-patch')]
      .filter(n=>n.clientWidth && n.scrollWidth>n.clientWidth+1).map(n=>[n.className,n.scrollWidth,n.clientWidth]));
    assert.deepEqual(bad,[]);
  }
  assert.equal(await count(),0);assert.match(await text(),/guide\/rent/);await layout();
  await click('entry');await click('share');assert.equal(await dialog.locator('input').inputValue(),'https://github.com/seed/book/blob/guide/rent/docs/%E6%8C%87%E5%8D%97.md');
  await click('back');await click('back');await click('forks');assert.equal(await count(),1);
  assert.match(await text(),/已载入 30 个/);await layout();
  await p.getByLabel('在版本里找').fill('租房');await p.getByLabel('查找目标').selectOption('chapter');
  await click('scan');assert.match(await text(),/可继续查下一页/);assert.match(await text(),/证据命中 0/);
  await click('load-scan');assert.match(await text(),/已载入 60 个/);assert.match(await text(),/租房清单/);
  assert.equal(await dialog.locator('.vx-list [data-repo]').first().getAttribute('data-repo'),'p33/book');
  assert.deepEqual(await p.evaluate(()=>accepted),[]);assert.equal(await dialog.locator('img').count(),0);
  await click('more');assert.match(await text(),/已载入 90 个/);
  assert.equal(await dialog.locator('.vx-list [data-repo]').first().getAttribute('data-repo'),'p61/book');
  await click('all-loaded');assert.match(await text(),/租房清单/);
  await p.evaluate(()=>{window.pause=true;});const total=await count();await b('scan').click();await b('stop').click();await idle();
  assert.equal(await count(),total+1);assert.match(await text(),/已停止/);assert.match(await text(),/租房清单/);
  await p.evaluate(()=>{window.pause=false;});
  await click('more-visible');
  for (const id of ['p33/book','p31/book','p32/book','p34/book']) await click('pick',row(id));
  assert.match(await text(),/最多同时对比 3/);await click('selected');await click('compare');
  assert.equal(await dialog.locator('.vx-compare [data-repo]').count(),3);
  for (const width of [320,360,390,430,768,1024]) {await p.setViewportSize({width,height:760});await layout();}
  await p.setViewportSize({width:320,height:760});await p.evaluate(()=>document.documentElement.dataset.xgTheme='dark');
  await click('inspect',row('p33/book'));assert.match(await text(),/差异新增章节标题/);
  await dialog.getByText(/^候选独有变化/).click();await dialog.getByText(/^新增 · 指南/).click();
  await dialog.locator('.vx-patch').waitFor();await layout();assert.equal(await dialog.locator('img').count(),0);
  await click('pin');await click('lock');await click('prefer-locked');await click('save');
  assert.deepEqual(await p.evaluate(()=>actions.at(-1).slice(0,2)),['save','p33/book']);
  assert.equal(await p.evaluate(()=>v.preferred('seed/book').id),'p33/book');
  await click('share-sha');assert.match(await dialog.locator('input').inputValue(),/p33\/book\/tree\/0+21$/);await click('back');
  await click('child-branches');assert.match(await text(),/feature\/night/);assert.match(await text(),/Feature\/Night/);
  await click('back');await click('releases');assert.match(await text(),/demo.apk/);await click('back');
  await click('read-file');assert.deepEqual(await p.evaluate(()=>actions.at(-1)),['read','p33/book',{ref:'main',sha:'21'.padStart(40,'0'),type:'blob',path:'指南/租住.md',line:1}]);
  const prior=await count();await p.evaluate(()=>start());assert.equal(await count(),prior);assert.match(await text(),/本机首选/);assert.match(await text(),/guide\/rent/);
  await click('family');assert.match(await text(),/直接上游.*parent\/book/);assert.match(await text(),/网络源头.*root\/book/);
  await click('inspect',row('parent/book'));await click('base');assert.match(await text(),/用最初入口作基准/);await click('restore-base');
  await click('back');await click('back');
  await dialog.getByText('粘贴 Fork 地址补入').click();await p.getByLabel('owner/repo 或 GitHub 仓库主页').fill('elsewhere/book');await click('paste');
  assert.match(await text(),/未证实同源/);assert.equal(await dialog.locator('[data-version=pick]').count(),0);await click('back');
  await dialog.getByText('粘贴 Fork 地址补入').click();await p.getByLabel('owner/repo 或 GitHub 仓库主页').fill('https://github.com/renamed/manual');await click('paste');
  assert.match(await text(),/间接同源/);await click('back');await click('library');await layout();
  await p.evaluate(()=>{window.missing=true;});await click('check-update');assert.match(await text(),/未找到或无权/);
  await click('old-tip');assert.equal(await p.evaluate(()=>actions.at(-1)[2].sha),'21'.padStart(40,'0'));
  await p.evaluate(()=>v.library());await click('open-saved');await click('entry');await click('study-sha');
  assert.deepEqual(await p.evaluate(()=>actions.at(-1)),['study','p33/book',{ref:'main',sha:'21'.padStart(40,'0')}]);
  assert.equal(await p.evaluate(()=>calls.some(url=>decodeURIComponent(url).includes('租房'))),false);
  await p.evaluate(()=>v.clear());assert.equal(await p.evaluate(()=>localStorage.getItem(xgitVersions.key)),null);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
  console.log('versionview: 320–1024 CSS px, 200 synthetic candidates, 2-page search, cancel, 3-way compare, exact file links, preferences and deleted branch fallback passed');
} finally {await browser.close();}
