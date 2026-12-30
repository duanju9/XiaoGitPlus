// Staged Android UI and real allowlists with fictitious GitHub identities.
import assert from 'node:assert/strict';
import {fixture,build} from './suite-fixture.mjs';
const init=()=>{
  window.testCalls=[];window.missed=[];
  const demo=(id,full_name)=>({id,full_name,private:false,visibility:'public',owner:{login:full_name.split('/')[0]},stargazers_count:1234,
    description:'离线演示用开源项目',language:'Go',topics:[]});
  window.XGitBridge={has:()=>false,clear:()=>{},saved:()=>false,github(i,action,body){
    const v=JSON.parse(body),{path}=v;
    const send=(data,status=200)=>queueMicrotask(()=>xgitReply(i,200,btoa(unescape(encodeURIComponent(JSON.stringify({status,data}))))));
    if(action==='current')return send({login:'demo-reader',saved:true});
    if(action==='api' && v.as==='demo-reader' && v.method==='GET' && path==='/user/starred?per_page=20&page=1')return send([demo(4,'sample-lab/NoteKit')]);
    if(action==='publicGet' && v.as==='demo-reader' && v.raw===false){
      testCalls.push(path);
      if(path==='/search/users?per_page=10&q=samp%20in%3Alogin')return send({items:[
        {login:'sample-lab',type:'Organization',email:'hidden'}, {login:'Sample-Lab',type:'Organization'},
        {login:'sample-one',type:'User'}, {login:'bad/name',type:'User'},{login:'service',type:'Bot'},{login:'hidden',private:true,type:'User'}]});
      if(path==='/search/users?per_page=10&q=limited%20in%3Alogin')return send(false,429);
      if(path.startsWith('/search/repositories?')){
        const q=new URL('https://api.github.com'+path).searchParams.get('q');
        if(q.toLowerCase()==='user:sample-lab archived:false is:public')return send({items:[demo(4,'sample-lab/NoteKit'),
          {...demo(5,'SAMPLE-LAB/Paper'),stargazers_count:0},demo(6,'sample/Else'),{...demo(7,'sample-lab/Private'),private:true},
          {...demo(8,'sample-lab/Forged'),owner:{login:'other'}}]});
        return send({items:[]});
      }
    }
    missed.push([action,path]);send(false,403);
  },request(i,action){missed.push([action]);xgitReply(i,403,'');}};
};
await fixture(async({p,click,calls})=>{
  const head=p.locator('.xgf-head'), ids=()=>p.locator('#feed article').evaluateAll(ns=>ns.map(n=>n.dataset.id));
  const ready=()=>p.waitForFunction(()=>document.querySelector('.xgf-head')&&!document.querySelector('.xgf-head button[disabled]'));
  const query=async text=>{
    if(!await p.locator('#query').isVisible())await click('[data-xgc=search]');
    await p.fill('#query',text);await p.press('#query','Enter');await ready();
  };
  const authors=()=>p.evaluate(()=>testCalls.filter(s=>s.startsWith('/search/users')));
  const similar=()=>head.getByRole('button',{name:'找相近作者',exact:true}).click();
  await query('samp');assert.deepEqual(await authors(),[]);
  await similar();await head.locator('.xgf-authors').waitFor();
  assert.deepEqual(await authors(),['/search/users?per_page=10&q=samp%20in%3Alogin']);
  assert.deepEqual(await head.locator('.xgf-authors button').allTextContents(),['@sample-lab · 组织','@sample-one · 个人']);
  assert.doesNotMatch(await head.innerText(),/hidden|service|bad\/name/);
  await head.locator('.xgf-authors button').first().click();await ready();
  assert.equal(await head.locator('h2').innerText(),'sample-lab 的项目');
  assert.deepEqual(await ids(),['sample-lab/NoteKit','SAMPLE-LAB/Paper']);
  assert.equal(await p.getAttribute('article > .tag','data-star'),'on');
  assert.equal(await p.locator('article > .tag').last().getAttribute('data-star'),'unknown');
  assert.equal(await p.locator('article > .tag').last().innerText(),'0');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.screenshot({path:build+'/search-author.png'});
  for (const q of ['@sample-lab','作者：sample-lab','user:sample-lab','https://github.com/sample-lab/']){
    await query(q);assert.deepEqual(await ids(),['sample-lab/NoteKit','SAMPLE-LAB/Paper']);
  }
  await query('NoteKt');assert.match(await p.innerText('.xgf-why'),/一处拼写差异/);
  await query('sample-lab');await head.getByRole('button',{name:'按作者查',exact:true}).click();await ready();
  assert.equal(await head.locator('h2').innerText(),'sample-lab 的项目');
  const before=await p.evaluate(()=>testCalls.length);
  await query('https://github.com/sample-lab?token=skip');await query('user:a--b');
  assert.equal(await p.evaluate(()=>testCalls.length),before);
  await click('[data-xgc=back]');await click('[data-act=assistant]');
  await p.getByLabel('本机找项目').fill('@sample-lab');await click('[data-assist=find]');
  assert.equal(await p.evaluate(()=>testCalls.length),before,'no automatic assistant lookup');
  await p.getByRole('button',{name:'按作者联网查询'}).click();await ready();
  assert.deepEqual(await ids(),['sample-lab/NoteKit','SAMPLE-LAB/Paper']);
  await query('@limited');await similar();await ready();assert.match(await head.innerText(),/限额|额度/);
  assert.deepEqual(await p.evaluate(()=>missed),[]);assert.equal((await authors()).length,2);
  assert.equal(calls.filter(s=>s.startsWith('https://api.github.com/')).length,0);
  console.log('PASS: signed exact owner and profile URL, typo, explicit similar authors, personal/organization, invalid input, quota, no guest/model, list Star identity');
},{init,route:r=>r.abort()});

await fixture(async({p,click,calls})=>{
  await click('[data-xgc=search]');await p.fill('#query','@sam');await p.press('#query','Enter');
  await p.getByRole('button',{name:'找相近作者'}).click();await p.waitForSelector('.xgf-authors');
  assert.equal(await p.innerText('.xgf-authors'),'@sample · 个人');
  assert.deepEqual(calls.filter(x=>x.includes('/search/users')),['https://api.github.com/search/users?per_page=10&q=sam%20in%3Alogin']);
  console.log('PASS: anonymous account lookup, exact URL, no cookies, auth or private profile data');
},{route:(r,u)=>{
  if(u.hostname!=='api.github.com')return r.abort();
  const headers={'Access-Control-Allow-Origin':'*'};
  if(u.pathname==='/search/users'){
    assert.equal(r.request().method(),'GET');assert.ok(!Object.keys(r.request().headers()).some(k=>['authorization','cookie','referer'].includes(k)));
    return r.fulfill({headers,json:{items:[{login:'sample',type:'User',email:'private'},{login:'no',type:'Bot'}]}});
  }
  return r.fulfill({headers,json:{items:[]}});
}});
