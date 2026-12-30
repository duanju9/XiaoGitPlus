// Exercise the packaged app and Android message envelope. No live account,
// real repository data, user files, or external network are used.
import assert from 'node:assert/strict';
import {fixture,build} from './suite-fixture.mjs';
const init=()=>{
  const id='eternity4719/HowToLiveBetter',other='field/HowToLiveBetter';
  const date=new Date(Date.now()-3600000).toISOString();
  const repo=(full_name,n)=>({id:n,full_name,private:false,visibility:'public',fork:n===202,archived:false,
    description:'低成本人生指南 · 模拟资料',default_branch:'main',stargazers_count:5,topics:[],created_at:date,pushed_at:date,updated_at:date});
  const item=repo(id,101),fork=repo(other,202),ref='guide/rent',tip='a'.repeat(40),base='1'.repeat(40),next='2'.repeat(40);
  const commit=sha=>({sha,commit:{tree:{sha},committer:{date},author:{name:'测试作者'}}});
  const root='/repos/'+id,otherRoot='/repos/'+other;
  const wire=x=>btoa(unescape(encodeURIComponent(JSON.stringify(x))));
  window.apiCalls=[];window.missed=[];window.rejectFile=0;window.checks=0;window.rejectAuth=0;
  function reply(action,v){
    const ok=data=>({status:200,data,remaining:4100});
    if(action==='current')return ok({login:'reader-demo',saved:true});
    if(action==='recheck' && v.as==='reader-demo' && Object.keys(v).join()==='as'){
      checks++;return rejectAuth?{status:rejectAuth}:ok({login:'reader-demo',saved:true});
    }
    if(action==='cancel')return ok({login:'reader-demo',saved:true});
    if(action==='logout')return ok({login:''});
    if(action==='api' && v.as==='reader-demo' && v.method==='GET' && v.path==='/user/starred?per_page=20&page=1')return ok([]);
    if(action==='api' && v.as==='reader-demo' && v.method==='GET' && v.path.startsWith('/user/starred/'))return {status:404};
    if(action!=='publicGet'||v.as!=='reader-demo'||typeof v.raw!=='boolean'||Object.keys(v).sort().join()!= 'as,path,raw'){
      missed.push([action,v.path]);return {status:403};
    }
    apiCalls.push(v);
    const p=v.path;
    if(p.startsWith('/search/repositories?')){
      const q=new URL('https://api.github.com'+p).searchParams.get('q');
      if(!q.endsWith(' archived:false is:public'))missed.push(p);
      return ok({items:q.startsWith('stars:')?[]:[item,{...fork,private:true,description:'不应显示'}]});
    }
    if(p===root)return ok(item);
    if(p===otherRoot)return ok(fork);
    if(p===root+'/branches?per_page=30&page=1')return ok([{name:'main',commit:{sha:base}},{name:ref,commit:{sha:tip}}]);
    if(p===root+'/forks?sort=newest&per_page=30&page=1')return ok([fork]);
    if(p===root+'/branches/main')return ok({name:'main',commit:commit(base)});
    if(p===otherRoot+'/branches/main')return ok({name:'main',commit:commit(next)});
    if(p===root+'/git/matching-refs/heads/guide' || p===root+'/git/ref/heads/'+ref){
      const entry={ref:'refs/heads/'+ref,object:{sha:tip,type:'commit'}};
      return ok(p.includes('matching-refs')?[entry]:entry);
    }
    if(p===root+'/git/matching-refs/tags/guide')return ok([]);
    if(p===root+`/compare/${base}...${next}`)return ok({base_commit:commit(base),merge_base_commit:commit(base),
      ahead_by:1,behind_by:0,status:'ahead',commits:[commit(next)],files:[{filename:'docs/checklist.md',status:'added',additions:2,deletions:0,
        patch:'@@ -0,0 +1,2 @@\n+## 租房清单\n+入住前核对水电表。'}]});
    if(p===root+'/contents/docs/checklist.md?ref='+tip){
      if(!v.raw)return ok({type:'file',path:'docs/checklist.md'});
      if(rejectFile)return {status:rejectFile,data:false,...(rejectFile===429?{remaining:0,retryAfter:90}:{})};
      return ok('# 模拟租房清单\n\n这是指定分支的模拟文件。\n\n![插图](home.png)');
    }
    missed.push(p);return {status:404};
  }
  window.XGitBridge={has:()=>false,saved:()=>false,clear:()=>{},github(i,action,body){
    const output=reply(action,JSON.parse(body));queueMicrotask(()=>xgitReply(i,200,wire(output)));
  },request(i,action){missed.push(action);xgitReply(i,403,'');}};
};
const id='eternity4719/HowToLiveBetter',url='https://github.com/'+id, tip='a'.repeat(40);
await fixture(async({p,click,calls,nav})=>{
  const h=p.locator('.xgf-head'),versions=p.locator('#xgitVersions[open]'),reader=p.locator('#xgit-reader[open]');
  const screen=name=>p.screenshot({path:build+'/official-'+name+'.png'});
  const submit=async text=>{
    if(!await p.locator('#query').isVisible())await click('[data-xgc=search]');
    await p.fill('#query',text);await p.press('#query','Enter');await h.waitFor();
  };
  const v=key=>click('#xgitVersions [data-version='+key+']');
  const button=name=>h.getByRole('button',{name,exact:true});
  const signed=()=>p.evaluate(()=>apiCalls);
  try {
    await submit('低成本人生指南');await p.locator(`article[data-id="${id}"]`).waitFor();
    assert.match(await h.innerText(),/官方 API · 已登录/);assert.doesNotMatch(await p.innerText('#feed'),/不应显示/);
    await submit(url);await button('分支与维护版').click();await v('branches');
    await versions.locator('.vx-list').getByText(/guide\/rent/).first().waitFor();
    assert.match(await versions.innerText(),/账号额度余 4100/);await screen('branches');
    await v('back');await v('forks');await versions.locator('.vx-list').getByText(/field\/HowToLiveBetter/).first().waitFor();
    await p.getByLabel('在版本里找').fill('租房');await p.getByLabel('查找目标').selectOption('chapter');await v('scan');
    await versions.locator('.vx-list').getByText(/租房清单/).first().waitFor();await v('inspect');
    assert.match(await versions.innerText(),/差异新增章节标题/);await v('close');
    await submit(url+'/blob/guide/rent/docs/checklist.md');await button('打开指定路径').click();
    await reader.getByText(/这是指定分支的模拟文件/).first().waitFor();assert.match(await reader.innerText(),/官方 API/);
    assert.equal(await reader.locator('img[src*="raw.githubusercontent.com"]').count(),0);await screen('read');
    await click('.xr-close');
    for(const reject of [401,403,429]){
      await p.evaluate(code=>window.rejectFile=code,reject);await button('打开指定路径').click();
      await reader.getByText(/未切换版本/).first().waitFor();assert.match(await reader.innerText(),new RegExp(String(reject)));
      if(reject===401){
        assert.doesNotMatch(await reader.innerText(),/已过期|退出后/);
        const retry=()=>reader.getByRole('button',{name:'重新读取'}).click(),n=(await signed()).length;
        assert.equal(await p.evaluate(()=>checks),0);await p.evaluate(()=>window.rejectAuth=401);
        await retry();await reader.getByText(/未接受当前授权/).first().waitFor();
        assert.equal((await signed()).length,n);assert.equal(await p.evaluate(()=>checks),1);await screen('denied');
        await reader.getByRole('button',{name:'重新授权'}).click();assert.ok(await p.isChecked('#ghKeep'));
        await click('#ghDismiss');assert.equal(await p.evaluate(()=>xgitAccount.user().login),'reader-demo');
        await p.evaluate(()=>window.rejectAuth=0);await retry();await reader.getByText(/登录已核验，但/).first().waitFor();
        assert.equal((await signed()).length,n+1);
        await p.evaluate(()=>window.rejectFile=0);await retry();await reader.getByText(/这是指定分支的模拟文件/).first().waitFor();
        assert.equal(await p.evaluate(()=>checks),3);assert.equal((await signed()).length,n+2);
        assert.ok(await p.evaluate(()=>xgitAccount.user().saved));
      }
      if(reject===429){
        assert.match(await reader.innerText(),/登录账号.*限额/);await screen('limit');
        const n=(await signed()).length;await reader.getByRole('button',{name:'重新读取'}).click();
        await reader.getByText(/未切换版本/).first().waitFor();assert.equal((await signed()).length,n);
      }
      await click('.xr-close');
    }
    await nav('热榜');await p.locator('.trend-source').getByText(/按总 Star 排序/).first().waitFor();
    const requests=await signed();
    for(const segment of ['/branches?','/forks?','/compare/','/git/matching-refs/heads/guide','/git/matching-refs/tags/guide'])assert.ok(requests.some(c=>c.path.includes(segment)),segment);
    assert.ok(requests.some(c=>c.path.includes('pushed%3A')));
    const files=requests.filter(c=>c.raw);assert.equal(files.length,6);assert.ok(files.every(c=>c.path===`/repos/${id}/contents/docs/checklist.md?ref=${tip}`));
    await nav('设置');await click('[data-act=ghAccount]');await click('#ghCheck');await p.waitForSelector('#ghMsg:has-text("已核验")');
    assert.equal(await p.evaluate(()=>checks),4);await screen('verified');await click('#ghDismiss');
    assert.deepEqual(await p.evaluate(()=>missed),[]);
    assert.deepEqual(calls.filter(s=>/^https:\/\/(?:api\.github\.com|raw\.githubusercontent\.com|github\.com\/trending)/.test(s)),[]);
    assert.ok(!await p.evaluate(()=>JSON.stringify(localStorage).includes('reader-demo')));
    console.log('PASS signed navigator: 401 recheck failure/success, same commit, renewed login cancel, account controls, 403, 429 and retry pause; zero guest API/raw/Trending requests');
  }catch(e){console.error(await p.evaluate(()=>({last:apiCalls.slice(-4),missed,screen:(document.querySelector('dialog[open]')||document.body).innerText.slice(0,380)})));throw e;}
},{init,route:r=>r.abort(),width:390});

// A cold start can see a locked keystore. Retry only the visible public
// document, not an account page, a guest request or the previous user's write.
await fixture(async({p,calls})=>{
  const reader=p.locator('#xgit-reader[open]'),art=p.locator('article .art canvas').first();
  await art.waitFor();const frame=await art.elementHandle();
  await p.evaluate(()=>xgitReader.open('test/core'));
  await reader.getByText(/暂时读不到已保存的/).first().waitFor();
  const retry=()=>reader.getByRole('button',{name:'重新读取'}).click();
  await retry();await reader.getByText(/请解锁设备后重试/).first().waitFor();
  assert.equal(await p.evaluate(()=>xgitAccount.user()),null);
  await p.evaluate(()=>window.unlocked=true);await retry();
  await reader.locator('.xr-copy h1').filter({hasText:'Recovered article'}).first().waitFor();
  assert.equal(await p.evaluate(()=>xgitAccount.user()?.login),'reader-demo');
  assert.deepEqual(await p.evaluate(()=>window.reads),['/repos/test/core/readme']);
  assert.equal(await frame.evaluate(node=>node.isConnected),true);
  assert.deepEqual(calls,['https://opengraph.githubassets.com/1/test/core']);
  console.log('PASS: locked startup → explicit same-account recovery, original README once, retained cover, no anonymous API or writes');
},{init:()=>{
  window.reads=[];window.unlocked=false;
  window.XGitBridge.github=(i,action,raw)=>{
    const {as,path,method}=JSON.parse(raw);
    const ok=data=>({status:200,data});let out={status:401};
    if(action==='recheck' && as==='')out=unlocked?ok({login:'reader-demo',saved:true}):{status:423};
    else if(action==='publicGet' && as==='reader-demo'){
      reads.push(path);out=ok({type:'file',path:'README.md',encoding:'base64',content:btoa('# Recovered article\n\nPublic test document.')});
    }else if(action==='api' && as==='reader-demo' && method==='GET' && path==='/user/starred?per_page=20&page=1')out=ok([]);
    else if(action==='api' && method==='GET' && path==='/user/starred/test/core')out={status:404};
    else if(action!=='current')throw Error('Unexpected '+action);
    queueMicrotask(()=>xgitReply(i,200,btoa(JSON.stringify(out))));
  };
},route:r=>r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')})});
