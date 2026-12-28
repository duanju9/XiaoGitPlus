// From site/: source .android-build/env201.sh; node android/refread-test.mjs
// Actual reader, Markdown, link resolver, report and shelf code. Only a simulated
// official account transport; no bridge, server, real account, model or network.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url),{JSDOM}=require('jsdom');
const {window:w}=new JSDOM('',{url:'https://appassets.androidplatform.net/',runScripts:'outside-only'});
const $=s=>w.document.querySelector(s), $$=s=>[...w.document.querySelectorAll(s)];
const settle=async()=>{for(let i=0;i<4;i++)await new Promise(resolve=>setImmediate(resolve));};
const click=async s=>{const el=$(s);assert.ok(el,`missing ${s}: ${w.document.body.textContent.slice(0,400)}`);el.click();await settle();};
const press=async (label,root='#xgit-reader')=>{
  const el=$$(root+' button').find(b=>b.textContent===label);
  assert.ok(el,`missing ${label}: ${$(root)?.textContent.slice(0,400)}`);el.click();await settle();
};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
w.TextDecoder=TextDecoder;w.markdownit=require('markdown-it');w.DOMPurify=require('dompurify')(w);

// Request callbacks execute before transaction completion just as for IndexedDB.
const tables={books:new Map(),texts:new Map()};
function result(value){const r={result:structuredClone(value)};queueMicrotask(()=>r.onsuccess());return r;}
w.indexedDB={open(){
  const r={result:{close(){},transaction(){
    const tx={objectStore(name){const t=tables[name];return {
      get:key=>result(t.get(key)),getAll:()=>result([...t.values()]),clear:()=>t.clear(),
      put:(val,key)=>t.set(key ?? val.id,structuredClone(val)),delete:key=>t.delete(key)
    };}};
    setImmediate(()=>tx.oncomplete());return tx;
  }}};
  queueMicrotask(()=>r.onsuccess());return r;
}};

const id='Demo/Guide',ref='feature/Reading',sha='a'.repeat(40),other='b'.repeat(40),empty='c'.repeat(40);
const api=`https://api.github.com/repos/${id}`,raw=`https://raw.githubusercontent.com/${id}/`,gh=`https://github.com/${id}`;
const doc='# First edition\n\nA public guide for reading on Android.\n\n[使用文档](./next.md) [安装](../INSTALL.md) '+
  '[越界](../../other.md) [转到默认版]('+gh+'/blob/HEAD/default.md)\n\n![目录图](./cover.png)\n\nAuthorization: Bearer PRIVATE_TOKEN';
const notes=[],calls=[],actions=[],prompts=[],errors=[];
w.addEventListener('error',e=>errors.push(e.message));
let tip=sha,privateRepo=false,blocked=false,accountCalls=0,nativeCalls=0,stopped=false,late,delay='';
let login='fixture',epoch=1,denied=0,anonymousCalls=0;
const channel=()=>login?'GitHub 官方 API · 已登录':'GitHub 公开访问 · 未登录';
const readError=status=>({401:'GitHub 授权已过期',403:'GitHub 拒绝访问',409:'账号已变化',429:'GitHub 登录账号已达限额'})[status] || `HTTP ${status}`;
w.xgitAccount={user:()=>login?{login}:null,channel,epoch:()=>epoch,readError,
  request:async()=>{accountCalls++;throw Error('unexpected second lookup');}};
w.xgitMobile={directory:async()=>{nativeCalls++;throw Error('unexpected default tree');}};
w.xgitAskFile=()=>{throw Error('unexpected HEAD question');};
const json=data=>Response.json(data);
const entry=(name,hash)=>({ref:'refs/heads/'+name,object:{type:'commit',sha:hash}});
const readme=(text,path='README.md')=>json({type:'file',path,encoding:'base64',
  content:Buffer.from(text).toString('base64'),download_url:'https://outside.invalid/fake'});
w.fetch=async()=>{anonymousCalls++;throw Error('unexpected anonymous request');};
w.xgitAccount.githubFetch=async (url,options)=>{
  if(!login)return w.fetch(url,options);
  calls.push({url,options});
  if (denied)return new Response(null,{status:denied});
  if (url===delay)return new Promise(resolve=>{late=resolve;});
  if(url===api)return json({id:77,private:privateRepo,visibility:'public',full_name:id,default_branch:'main',description:'Repo-wide metadata'});
  if(url===api+'/git/ref/heads/'+ref && tip)return json(entry(ref,tip));
  if(url===api+'/git/ref/heads/'+ref.toLowerCase())return json(entry(ref,sha)); // wrong case
  if(url===api+'/git/matching-refs/heads/feature')return json([entry('feature',other),entry(ref,sha)]);
  if(url===api+'/git/matching-refs/tags/feature')return json([]);
  for(const [path,hash] of [['Reading/docs/next.md',other],['docs/next.md',sha]]) {
    if(url===`${api}/contents/${path}?ref=${hash}`)return json({path,type:'file'});
  }
  if(url===`${api}/contents/?ref=${sha}`)return json([{path:'docs',type:'dir'},{path:'../bad',type:'file'}]);
  if(url===`${api}/contents/docs?ref=${sha}`)return json([{path:'docs/next.md',type:'file'},{path:'outside.md',type:'file'}]);
  if(url===`${api}/readme?ref=${sha}`)return readme(doc,'docs/ReadMe.md');
  if(url===`${api}/readme?ref=${other}`)return readme('# Second edition\n\nA guide for different readers.');
  if(url===api+'/readme')return readme('# Default edition\n\nDefault branch only.');
  if(url===raw+sha+'/docs/next.md')return new Response('# Nested chapter\n\nOnly on the first branch.');
  if(url===raw+sha+'/docs/ReadMe.md')return new Response(doc);
  if(url===raw+empty+'/blank.md')return new Response('');
  if(url===raw+empty+'/late.md')return new Promise(resolve=>{late=resolve;});
  return new Response('',{status:404});
};
for(const name of ['format','research','finder','bookshelf','reader','reports','knowledge'])
  w.eval(readFileSync(new URL(`../public/${name}.js`,import.meta.url),'utf8'));
const reader=w.xgitReader, research=w.xgitResearch, shelf=w.xgitBookshelf;
const config={storage:w.localStorage,allowed:repo=>!blocked && repo.toLowerCase()===id.toLowerCase(),stopped:()=>stopped,
  run:(...args)=>actions.push(args),toast:s=>notes.push(s),ready:()=>true,ai:async prompt=>{prompts.push(prompt);return '模拟分析';}};
reader.configure(config);
const text=()=>$('#xgit-reader').textContent;
const open=async options=>{assert.equal(reader.openRef(id,options),true);await settle();};
const save=async()=>{const b=$('.xb-save button');assert.ok(b&&!b.disabled,text());await b.onclick();await settle();
  assert.match($('.xb-save [role=status]').textContent,/离线副本/);};
try {
  // Explicit invalid input never degrades to HEAD or sends any address.
  for(const bad of [{},{ref:''},{ref:'bad//branch'},{ref:'a/../b'},{ref:'a%2Fb'},{ref:'branch\u202e'},{ref:'a?secret=x'},
    {ref,sha:'123'},{ref:sha,sha:other},{ref,path:'../docs'},{ref,type:'blob'},{ref,path:'test.apk',type:'blob'},
    {ref,private:true},{ref,visibility:'internal'}])assert.equal(reader.openRef(id,bad),false);
  for(const url of [gh+'/blob/x/../file',gh+'/tree/x/%2e%2e/docs',gh+'/blob/x/bad%2Fpath.md',
    'https://user@github.com/'+id,'https://github.com.evil.invalid/'+id])assert.equal(reader.navigate(url),false);
  blocked=true;assert.equal(reader.openRef(id,{ref}),false);blocked=false;assert.equal(calls.length,0);

  await open({ref});
  assert.match(text(),/First edition/);assert.ok(text().includes(ref)&&text().includes(sha));
  assert.ok(text().includes(channel()));assert.doesNotMatch(text(),/匿名|未登录/);
  assert.deepEqual(calls.map(c=>c.url),[`${api}/git/ref/heads/${ref}`,`${api}/readme?ref=${sha}`]);
  assert.equal($('.xr-ask,.xr-pick,.xr-ask-file,.xr-star'),null);assert.match(text(),/仅支持默认分支/);
  assert.equal($('.xg-md a').href,`${gh}/blob/${sha}/docs/next.md`);
  assert.equal($('.xg-entries [data-kind=install]').href,`${gh}/blob/${sha}/INSTALL.md`);
  assert.equal($('.xg-md img'),null);assert.equal($('.xg-md [data-xr-external]').href,`${gh}/blob/${sha}/docs/cover.png`);
  assert.ok(!$$('.xg-md a').some(a=>a.href.includes('other.md')));
  await press('研究此提交');assert.deepEqual(JSON.parse(JSON.stringify(actions.at(-1))),['study',id,{ref,sha}]);
  await save();await save(); // updating a pinned snapshot uses the same commit, not the live branch
  const original=[...tables.books.values()][0];assert.equal(original.ref,ref);assert.equal(original.sha,sha);
  await click('.xg-md a[href*="/HEAD/"]');assert.match(text(),/离开当前版本/);await press('取消');
  tip=other; // A branch move between pages must not change the current session.
  await click('.xg-md a');assert.match(text(),/Nested chapter/);assert.ok(text().includes(ref));
  await press('上级目录');assert.equal($$('.xr-file-entry').length,1);await click('.xr-file-entry');
  assert.match(text(),/Nested chapter/);assert.equal($('.xr-ask-file'),null);
  await press('README');assert.match(text(),/First edition/);await press('代码');assert.match(text(),/Nested chapter/);
  await open({ref,type:'tree',tip:sha});await click('.xr-tree-entry');await click('.xr-file-entry');
  assert.match(text(),/Nested chapter/);assert.equal(w.localStorage.getItem('xgit.research.v1'),null);

  // Real link matching: both paths exist. No first-segment assumption; preserve #L when chosen.
  reader.close();assert.ok(reader.navigate(`${gh}/blob/${ref}/docs/next.md?token=ignored#L2`));await settle();
  assert.match(text(),/多种解释/);assert.equal($$('.xr-entry').length,2);
  $$('.xr-entry').find(b=>b.textContent.includes(ref)).click();await settle();
  assert.equal($('.xr-hit').dataset.line,'2');assert.ok(text().includes(ref));
  privateRepo=true;reader.close();const beforePrivate=calls.length;
  reader.navigate(`${gh}/tree/${ref}`);await settle();assert.equal(calls.length,beforePrivate+1);assert.ok($('.xr-error'));
  privateRepo=false;
  await open({ref:ref.toLowerCase()});assert.ok($('.xr-error'));assert.doesNotMatch(text(),/First edition/);
  await open({ref,sha:empty,type:'blob',path:'blank.md'});assert.match(text(),/文件为空/);assert.ok(!$('.xb-save'));
  await open({ref,sha:empty,type:'blob',path:'late.md'});const stale=calls.at(-1);
  await open({ref,sha});assert.ok(stale.options.signal.aborted);late(new Response('obsolete response'));await settle();
  assert.match(text(),/First edition/);assert.doesNotMatch(text(),/obsolete response/);

  // Two commits of one branch are separately readable and cannot exchange progress.
  tables.books.get(original.id).progress=.73;
  await open({ref});assert.match(text(),/Second edition/);await save();
  const books=await shelf.catalog();assert.equal(books.length,2);
  assert.equal(books.find(b=>b.sha===sha).progress,.73);assert.equal(books.find(b=>b.sha===other).progress,0);
  tip=null;await open({ref});assert.match(text(),/未找到或无权访问/);const offlineStart=calls.length;
  await press('查找旧副本');assert.equal($$('.xb-read').length,2);
  $$('.xb-read').find(b=>b.textContent.includes(sha)).click();await settle();
  assert.match($('.xb-copy').textContent,/First edition/);assert.equal($('.xb-copy img'),null);
  assert.equal($('.xb-copy a').href,`${gh}/blob/${sha}/docs/next.md`);
  assert.equal(calls.length,offlineStart);$('#bookshelf-dialog').close();reader.close();
  assert.ok(!calls.some(c=>c.url.includes('HEAD')||c.url===api+'/readme'));assert.equal(accountCalls+nativeCalls+anonymousCalls,0);
  for(const code of [401,403,409,429]) {
    denied=code;const before=calls.length;
    await open({ref,sha});assert.ok(text().includes(readError(code)) && text().includes('未切换版本'));
    assert.doesNotMatch(text(),/匿名|未登录|Default edition|First edition/);
    assert.deepEqual(calls.slice(before).map(c=>c.url),[`${api}/readme?ref=${sha}`]);
  }
  denied=0;reader.close();

  const reports=w.xgitReports.create(config),card=()=>$('#xgit-reports').textContent;
  const report=action=>click(`[data-report="${action}"]`);
  const gather=async v=>{const before=calls.length;reports.open({id,...v,desc:'PRIVATE_DESC',note:'PRIVATE_NOTE'});
    assert.equal(calls.length,before);await report('load');};
  await gather({});assert.match(card(),/Default edition/);assert.ok(card().includes(channel()));await report('save');
  const versionStart=calls.length;
  tip=sha;await gather({ref});assert.match(card(),/First edition/);assert.ok(card().includes(sha));
  assert.doesNotMatch(card(),/Default edition|PRIVATE_DESC|PRIVATE_NOTE|PRIVATE_TOKEN/);
  await report('ai');assert.equal(prompts.length,0);await report('confirm');assert.equal(prompts.length,1);
  assert.match(prompts[0],/First edition/);assert.doesNotMatch(prompts[0],/PRIVATE_|feature\/Reading|Default edition/);
  await report('save');assert.equal($('#xgit-reports a').href,`${gh}/tree/${sha}`);
  tip=other;await gather({ref});assert.match(card(),/指向已变化/);assert.equal(reports.list().find(r=>r.ref).tip,sha);
  await gather({ref,sha:other});assert.match(card(),/Second edition/);await report('save');
  await gather({ref,sha});await report('save');assert.equal(reports.list().length,4);
  reports.open({id:id.toUpperCase(),ref});assert.match(card(),/模拟分析/);
  reports.open({id,ref,sha:other});assert.match(card(),/Second edition/);assert.doesNotMatch(card(),/模拟分析/);
  reports.open({id,ref:ref.toLowerCase()});assert.doesNotMatch(card(),/已存本机/);
  const pack=reports.snapshot(), rows=JSON.parse(pack).rows;
  assert.equal(reports.merge(pack).conflicts,4);
  for(const bad of [{...rows[0],ref:'../escape'},{...rows[0],sha:'bad'},{...rows[0],tip:sha}])
    assert.throws(()=>reports.merge(JSON.stringify({v:1,rows:[bad]})));
  await gather({ref,sha:empty});assert.ok(!$('[data-report=save],[data-report=ai]'));
  assert.equal(reports.snapshot(),pack);reports.close();
  assert.ok(!calls.slice(versionStart).some(c=>c.url.includes('HEAD')||c.url===api+'/readme'));
  for(const [target,url] of [[{},api+'/readme'],[{ref,sha},`${api}/readme?ref=${sha}`]]) {
    delay=url;
    await gather(target);const count=calls.length, signal=calls.at(-1).options.signal;
    reports.close();assert.ok(signal.aborted);late(new Response('',{status:404}));await settle();
    assert.equal(calls.length,count);assert.equal(reports.snapshot(),pack);
  }
  delay=raw+sha+'/docs/ReadMe.md';await open({ref,sha});
  const savedAt=tables.books.get(original.id).savedAt;
  const update=$('.xb-save button').onclick();await settle();
  reader.close();assert.ok(calls.at(-1).options.signal.aborted);late(new Response(doc));await update;await settle();
  assert.equal(tables.books.get(original.id).savedAt,savedAt);delay='';
  const old=research.load;
  research.load=async()=>({id,readme:'wrong revision',ref,sha:other});
  await gather({ref,sha});assert.doesNotMatch(card(),/wrong revision/);assert.ok(!$('[data-report=ai]'));
  research.load=old;reports.close();

  const row=reports.list().find(r=>r.sha===sha),kb=w.xgitKnowledge.create({...config,records:()=>[{...row,kind:'报告'}]});
  kb.open();const kpress=name=>press(name,'#xg-knowledge');await kpress('查看全文');await kpress('记笔记');
  $('#xg-knowledge [aria-label="标题"]').value='个人笔记';$('#xg-knowledge [aria-label="正文"]').value='LOCAL_ONLY';
  await kpress('保存笔记');assert.ok(kb.list()[0].text.includes(ref)&&kb.list()[0].text.includes(sha));
  assert.equal(reports.snapshot(),pack);
  // Logout while resolving a symbolic ref must not issue an unauthenticated
  // follow-up read or render the old result, even if the transport ignores abort.
  delay=`${api}/git/ref/heads/${ref}`;await open({ref});
  const pending=calls.at(-1),beforeLogout=calls.length;
  assert.equal(pending.url,delay);assert.match(text(),/官方 API/);assert.doesNotMatch(text(),/匿名/);
  login='';epoch++;w.dispatchEvent(new w.Event('xgit-account-changed'));reader.accountChanged();
  assert.ok(pending.options.signal.aborted);late(json(entry(ref,sha)));await settle();
  assert.doesNotMatch(text(),/First edition/);assert.equal(calls.length,beforeLogout);
  assert.equal(accountCalls+nativeCalls+anonymousCalls,0);
  for(const {url,options} of calls){
    assert.ok(url.startsWith(api)||url.startsWith(raw));assert.doesNotMatch(url,/ignored|outside|PRIVATE_|LOCAL_ONLY/);
    assert.equal(options.credentials,'omit');assert.ok(['error','manual'].includes(options.redirect));
    assert.equal(options.referrerPolicy,'no-referrer');assert.ok(options.signal);assert.equal(options.headers.Authorization,undefined);
  }
  stopped=true;reports.clear();await shelf.clear();assert.equal(reports.snapshot(),null);assert.equal(tables.books.size,0);
  assert.deepEqual(errors,[]);
  console.log('PASS: official ref reads, quota/auth failures, logout cancellation, ambiguous links, pinned navigation, offline snapshots and scoped reports');
} finally { w.close(); }
