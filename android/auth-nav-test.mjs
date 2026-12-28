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
  window.apiCalls=[];window.missed=[];window.rejectFile=0;
  function reply(action,v){
    const ok=data=>({status:200,data,remaining:4100});
    if(action==='current')return ok({login:'reader-demo',saved:true});
    if(action==='logout')return ok({login:''});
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
    for(const reject of [403,429]){
      await p.evaluate(code=>window.rejectFile=code,reject);await button('打开指定路径').click();
      await reader.getByText(/未切换版本/).first().waitFor();assert.match(await reader.innerText(),new RegExp(String(reject)));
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
    const files=requests.filter(c=>c.raw);assert.equal(files.length,3);assert.ok(files.every(c=>c.path===`/repos/${id}/contents/docs/checklist.md?ref=${tip}`));
    assert.deepEqual(await p.evaluate(()=>missed),[]);
    assert.deepEqual(calls.filter(s=>/^https:\/\/(?:api\.github\.com|raw\.githubusercontent\.com|github\.com\/trending)/.test(s)),[]);
    assert.ok(!await p.evaluate(()=>JSON.stringify(localStorage).includes('reader-demo')));
    console.log('PASS signed navigator: keyword, exact, branches, fork diff, slash ref, pinned file, 403, 429 and retry pause, signed ranking; zero guest API/raw/Trending requests');
  }catch(e){console.error(await p.evaluate(()=>({last:apiCalls.slice(-4),missed,screen:(document.querySelector('dialog[open]')||document.body).innerText.slice(0,380)})));throw e;}
},{init,route:r=>r.abort(),width:390});
