// Real staged UI and CSP. All repositories, dates, files and identities here
// are synthetic fixtures; no conclusions about live projects are intended.
import assert from 'node:assert/strict';
import {fixture,build} from './suite-fixture.mjs';
const id='eternity4719/HowToLiveBetter', url='https://github.com/'+id, title='低成本人生指南';
const alias='我的离线生活手册', other='another/HowToLiveBetter', ref='guide/rent', tip='aa11223344'.repeat(4);
const file='docs/checklist.md', path=url+'/blob/'+ref+'/'+file;
const now=new Date(Date.now()-3600000).toISOString();
const repo=(name,n,desc,stars=0)=>({full_name:name,id:n,private:false,visibility:'public',fork:false,archived:false,
  description:desc,default_branch:'main',stargazers_count:stars,topics:[],created_at:now,pushed_at:now,updated_at:now});
const goal=repo(id,101,title+' · 示例生活经验与阅读清单',2),similar=repo(other,102,'低成本生活指南与人生经验',95000);
const batch=[similar,goal,...Array.from({length:22},(_,i)=>repo('sample/Guide'+i,200+i,'生活方式与经验'))];
const items=[repo('fresh/Zero',441,'刚创建的应用，零星也能找到'),repo('FRESH/zero',441,'重复'),
  repo('moved/Zero',441,'转移重复'),{...repo('old/Manual',442,'旧项目'),created_at:'2020-01-01T00:00:00Z'},
  {...repo('secret/Test',443,'仅私有'),private:true},repo('fresh/Tool',444,'命令行工具',5)];
const fork={...repo('field/HowToLiveBetter',555,'租住清单 · 仅演示'),fork:true};
const base='1'.repeat(40),candidate='2'.repeat(40);
const commit=sha=>({sha,commit:{tree:{sha},committer:{date:now},author:{name:'模拟作者'}}});
let resume,started;
const waiting=new Promise(resolve=>started=resolve),release=new Promise(resolve=>resume=resolve);
const route=async(r,u)=>{
  const req=r.request(),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'};
  if(req.resourceType()==='image')return r.abort();
  assert.equal(req.method(),'GET');assert.ok(!req.headers().authorization && !req.headers().cookie);
  const json=data=>r.fulfill({json:data,headers});
  if(u.hostname==='raw.githubusercontent.com' && u.pathname===`/${id}/${tip}/${file}`)
    return r.fulfill({headers,body:'# 模拟租房清单\n\n按实际提交阅读。',contentType:'text/plain; charset=utf-8'});
  if (u.hostname==='api.github.com') {
    const q=u.searchParams.get('q')||'';
    if(u.pathname==='/search/repositories'){
      if(q.startsWith(title))return json({items:u.searchParams.get('page')==='2'?[goal,repo('next/Found',321,'翻页候选')]:batch});
      if(q.startsWith('慢请求')){started();await release;return json({items:[repo('late/Bad',991,'迟到结果')]}).catch(()=>{});}
      if(q.includes('created:') || q.includes('pushed:'))return json({items});
      if(q.startsWith('android'))return json({items:[repo('demo/Mobile',992,'Android 小工具，下载 APK 安装使用') ]});
      return json({items:[]});
    }
    if(u.pathname==='/repos/'+id)return json(goal);
    if(u.pathname==='/repos/'+other)return json(similar);
    if(u.pathname==='/repos/'+fork.full_name+'/branches/main')return json({name:'main',commit:commit(candidate)});
    if(u.pathname===`/repos/${id}/compare/${base}...${candidate}`)return json({
      base_commit:commit(base),merge_base_commit:commit(base),ahead_by:1,behind_by:0,status:'ahead',commits:[commit(candidate)],
      files:[{filename:file,status:'added',additions:2,deletions:0,patch:'@@ -0,0 +1,2 @@\n+## 租房清单\n+入住前核对水电表。'}]});
    const part=u.pathname.slice(('/repos/'+id).length);
    if(part==='/branches')return json([{name:'main',commit:{sha:'1'.repeat(40)}},{name:ref,commit:{sha:tip}}]);
    if(part==='/forks')return json([fork]);
    if(part==='/releases')return json([]);
    if(part==='/git/matching-refs/heads/guide')return json([{ref:'refs/heads/'+ref,object:{sha:tip,type:'commit'}}]);
    if(part==='/git/matching-refs/tags/guide')return json([]);
    if(part==='/contents/'+file && u.searchParams.get('ref')===tip)return json({type:'file',path:file});
  }
  return r.fulfill({headers,json:{},status:404});
};
const init=()=>{
  if(!sessionStorage.testNav){
    localStorage.xgit=JSON.stringify({ack:1,personal:false,recording:true,restore:true,reading:'original',save:['test/core']});
    sessionStorage.testNav='yes';
  }
};
await fixture(async({p,click,nav,calls})=>{
  const head=p.locator('.xgf-head'), feed=p.locator('#feed article'), versions=p.locator('#xgitVersions[open]');
  const shot=name=>p.screenshot({path:build+'/navigator-'+name+'.png'});
  const tap=key=>click(`[data-xgc="${key}"]`),v=key=>click('#xgitVersions [data-version='+key+']');
  const back=async()=>assert.ok(await p.evaluate(()=>xgitBack()));
  const requests=()=>calls.filter(u=>u.startsWith('https://api.github.com/search/'));
  const wait=async (loc,re)=>loc.getByText(re).first().waitFor();
  const button=(name,root=head)=>root.getByRole('button',{name,exact:true});
  const submit=async text=>{
    if(!await p.locator('#query').isVisible())await tap('search');
    await p.fill('#query',text);await p.press('#query','Enter');await head.waitFor();
  };
  const check=async()=>{
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1 &&
      [...document.querySelectorAll('dialog[open] .xg-body')].every(n=>n.scrollWidth<=n.clientWidth+1)));
  };
  const local=async key=>p.evaluate(k=>localStorage.getItem(k),key);
  const backup=()=>p.evaluate(()=>xgitBackup.encode(localStorage,true));
  const errors=async()=>console.error('Last screen:',(await p.innerText('body')).slice(0,520),calls.slice(-3));
  try {
    const before=requests().length;
    await submit(`${title} ${url}.git?from=privateMarker#readme`);await button('分支与维护版').waitFor();
    assert.equal(await head.locator('.xgf-id').innerText(),id);assert.equal(await feed.count(),0);
    assert.equal(requests().length,before);assert.ok(calls.includes('https://api.github.com/repos/'+id));
    assert.equal(await p.inputValue('#query'),url);await check();await shot('exact');
    await button('收藏仓库').click();assert.ok(!JSON.parse(await local('xgit')).save.includes(id));
    await p.click('#favoritePanel [data-submit]');assert.ok(JSON.parse(await local('xgit')).save.includes(id));
    await button('分支与维护版').click();await wait(versions,/社区维护版/);await check();await shot('versions');
    const showRows=async key=>{
      const first=versions.locator('.vx-list [data-version=candidate]').filter({hasText:key}).first();
      await first.waitFor();await first.evaluate(n=>n.scrollIntoView({block:'center'}));await check();
    };
    await v('branches');await showRows(ref);await shot('branches');
    await v('back');await v('forks');await showRows(fork.full_name);await shot('forks');
    await p.getByLabel('在版本里找').fill('租房');await p.getByLabel('查找目标').selectOption('chapter');await v('scan');
    await wait(versions.locator('.vx-list'),/租房清单/);await showRows(fork.full_name);await shot('evidence');
    await v('inspect');assert.match(await versions.innerText(),/差异新增章节标题/);
    await versions.getByText(/^候选独有变化/).click();await versions.getByText(/^新增 · docs/).click();
    await versions.locator('.vx-patch').first().evaluate(n=>n.scrollIntoView({block:'center'}));await check();await shot('diff');await v('close');
    const n=calls.length;await submit(url+'，https://github.com/'+other);await wait(head,/请选择要核对/);
    assert.equal(await head.locator('.xgf-choice').count(),2);assert.equal(calls.length,n);
    await button(id).click();await button('分支与维护版').waitFor();assert.equal(requests().length,before);
    await submit(title);await wait(head,/GitHub 24/);assert.equal(await feed.first().getAttribute('data-id'),id);
    assert.match(await feed.first().innerText(),/简介含搜索短语/);assert.match(await feed.first().innerText(),/同名/);
    assert.equal(new URL(requests().at(-1)).searchParams.has('sort'),false);await check();await shot('chinese');
    await click('[data-act=more]');await p.locator('article[data-id="next/Found"]').waitFor();
    assert.equal(await feed.count(),25);assert.equal(new URL(requests().at(-1)).searchParams.get('page'),'2');
    await submit(title);await wait(head,/GitHub 24/);assert.equal(await feed.count(),24);
    const n1=requests().length;await button('强制刷新').click();await wait(head,/GitHub 24/);
    await p.waitForFunction(()=>!document.querySelector('.xgf-head [data-act=refresh]').disabled);
    assert.equal(requests().length,n1+1);assert.equal(new URL(requests().at(-1)).searchParams.get('page'),'1');
    await button('记住这个中文名',feed.first()).click();await p.getByLabel('本机别名',{exact:true}).fill(alias);
    await button('确认记住',feed.first()).click();assert.ok((await local('xgit.finder.v1')).includes(alias));
    await submit(alias);await wait(head,/本机别名只在/);await wait(feed.first(),/你确认的本机别名/);
    assert.equal(await feed.first().getAttribute('data-id'),id);assert.equal(requests().length,n1+1);await shot('alias');
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    assert.ok(!(await backup()).includes(alias));assert.ok(!(await local('xgitPage')||'').includes(alias));
    assert.equal(await feed.locator('img[src^="https:"]').count(),0);
    await submit('慢请求');await waiting;await submit(path+'?source=privateMarker');resume();
    await button('打开指定路径').waitFor();assert.match(await head.innerText(),/guide\/rent/);
    assert.equal(await feed.count(),0);await check();await shot('path');
    await button('分支与维护版').click();assert.match(await versions.innerText(),/guide\/rent/);
    await v('entry');await v('lock');await v('prefer-locked');await v('close');
    assert.ok((await local('xgit.versions.v1')).includes(tip));assert.ok(!(await backup()).includes(tip));
    await button('打开指定路径').click();await wait(p.locator('#xgit-reader'),/按实际提交阅读/);
    assert.ok(calls.some(c=>c.includes('/'+tip+'/'+file)));assert.ok(!calls.some(c=>c.includes('/HEAD/'+file)));
    await check();await shot('read');await back();await head.waitFor();await back();
    await tap('assistant');const assistant=p.locator('#xgit-assistant');
    const ask=async text=>{await p.getByLabel('本机找项目').fill(text);await click('[data-assist=find]');};
    await ask(alias);assert.match(await assistant.innerText(),/你确认的本机别名/);
    assert.equal(await assistant.locator('[data-assist=extend],[data-assist=remote]').count(),0);
    await ask('安卓免费小工具');const n2=requests().length;await click('[data-assist=extend]');
    await p.getByLabel('公开搜索词').fill('android');assert.equal(requests().length,n2);await check();await shot('extend');
    await click('[data-horizon=search]');await p.locator('#horizonSearch [data-repo="demo/Mobile"]').waitFor();
    assert.equal(requests().length,n2+1);assert.equal(new URL(requests().at(-1)).searchParams.get('q'),'android archived:false');
    await click('[data-horizon=close]');await tap('newest');await p.locator('[data-id="fresh/Zero"]').waitFor();
    assert.deepEqual((await feed.evaluateAll(ns=>ns.map(n=>n.dataset.id))).sort(),['fresh/Tool','fresh/Zero']);
    assert.equal(new URL(requests().at(-1)).searchParams.get('sort'),'updated');await check();await shot('new');
    await click('[data-pool=niche]');await p.locator('article[data-id="old/Manual"]').waitFor();
    const beforeCombine=requests().length;
    await click('[data-pool=combined]');assert.equal(requests().length,beforeCombine);
    assert.deepEqual((await feed.evaluateAll(ns=>ns.map(n=>n.dataset.id))).sort(),['fresh/Tool','fresh/Zero','old/Manual']);
    await check();await shot('combined');
    await tap('saved');const m=calls.length;await p.fill('#favQuery',alias);await p.waitForFunction(()=>document.querySelectorAll('article').length===1);
    assert.equal(await feed.first().getAttribute('data-id'),id);await p.fill('#favQuery',path);assert.equal(calls.length,m);
    await submit(id);await button('分支与维护版').waitFor();await back();assert.equal(await p.inputValue('#favQuery'),path);
    await click('[data-act=versionLibrary]');assert.match(await versions.innerText(),/guide\/rent/);await v('close');
    await click('[data-act=tab2]');await p.fill('.release-add input',path);const n3=calls.length;
    await click('[data-cmd=subscribe]');assert.match(await p.innerText('#releaseBox'),/再次点订阅/);assert.equal(calls.length,n3);
    await click('[data-cmd=subscribe]');await p.waitForFunction(()=>localStorage.getItem('xgit.releases.v1')?.includes('HowToLiveBetter'));
    assert.ok(calls.some(c=>c.includes('/'+id+'/releases')));
    await tap('home');await click('[data-xgc=kind][data-kind="框架"]');assert.equal(await feed.count(),0);
    await submit(url);await button('看项目').waitFor();await back();assert.equal(await feed.count(),0);
    assert.equal(await p.locator('[data-xgc=kind][data-kind="框架"]').getAttribute('aria-pressed'),'true');
    await tap('recommend');await click('article [data-xgc=actions]');await click('#xgcSheet [data-xgc=ask]');
    await click('#labAdd summary');
    await p.fill('#labRepos',other+' '+url);await click('#labImport');assert.equal(await p.locator('#labItems button').count(),3);
    await click('#labAdd summary');
    await p.fill('#labRepos',path);await click('#labImport');assert.match(await p.innerText('#labStatus'),/默认分支/);await click('#labClose');
    await submit(url+'?source=privateMarker');await button('看项目').waitFor();
    const beforeReload=calls.length;await p.reload();await wait(head,/本机资料.*未重新核实/);assert.equal(calls.length,beforeReload);
    assert.equal(await head.locator('.xgf-id').innerText(),id);assert.equal(await p.inputValue('#query'),url);
    await back();
    assert.ok(!calls.some(c=>[alias,'privateMarker','安卓免费小工具'].some(v=>decodeURIComponent(c).includes(v))));
    assert.ok(!(await p.evaluate(()=>JSON.stringify(localStorage))).includes('privateMarker'));
    await nav('设置');await click('#clearData');await click('#confirmErase');await p.waitForSelector('#notice[open]');
    for(const k of ['finder','versions','horizon','enrich','releases'])assert.equal(await local('xgit.'+k+'.v1'),null);
    console.log('PASS navigator: exact identity, multi-link, Chinese owner disambiguation, paging/refresh, local alias, stale reply, slash refs, pinned read, forks, assistant, new 0-star, favorites, consent and erase');
  }catch(e){await errors();throw e;}finally{resume();}
},{route,init,width:390});
