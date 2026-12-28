// Offline transport, concurrency, privacy, cancellation and DOM checks. Add
// --dom to exercise the same scripts and controls in the local Chromium.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
globalThis.window={};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const marker='private-note-not-for-cache';
const cards=Array.from({length:12},(_,i)=>({id:`fixture/item${i}`,repoId:i+1,desc:i===1?'生活经验手册':'Android utility',comment:marker}));
const repo=(x,patch={})=>({full_name:x.id,id:x.repoId,private:false,description:x.desc,archived:false,
  license:{spdx_id:'MIT'},pushed_at:'2025-02-02T00:00:00Z',...patch});
const mockReadme=`# Public guide\n## Usage\nFree of charge. No account required.\n## 目录\n中文文档 ${marker}`;
const releases=[{draft:false,prerelease:false,published_at:'2025-02-01T00:00:00Z',tag_name:'v1.2.0',assets:[{state:'uploaded',name:'client.apk'}]}];
const calls=[],blocked=new Set();
let route,stopped=false,page='发现',active=0,peak=0;
globalThis.fetch=async(url,options)=>{
  const match=url.match(/^https:\/\/api\.github\.com\/repos\/(fixture\/item\d+)(\/readme|\/releases\?per_page=30)?$/i);
  assert.ok(match,url);
  const [,id,path='']=match, x=cards.find(c=>c.id===id.toLowerCase());
  assert.ok(x); assert.ok(!blocked.has(id));
  assert.equal(options.credentials,'omit'); assert.equal(options.redirect,'error');
  assert.equal(options.referrerPolicy,'no-referrer'); assert.equal(options.cache,'no-store');
  assert.deepEqual(Object.keys(options.headers),['Accept']);
  assert.ok(!JSON.stringify([url,options]).includes(marker));
  calls.push({id,path,options});
  peak=Math.max(peak,++active);
  try {
    const response=await route?.(x,path,options);
    if (response) return response;
    await tick();
    if (path==='/readme') return new Response(mockReadme,{headers:{'content-type':'text/markdown'}});
    return Response.json(path?releases:repo(x));
  } finally { active--; }
};
for (const file of ['atlas','lens','probe','enrich']) await import(`../public/${file}.js`);
const modules=window;
const {key,ttl}=window.xgitEnrich;
const memory=()=>{
  const data=new Map();
  return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
};
const instance=(storage=memory(),overrides={})=>{
  // Each simulated tab has its own DOM lifecycle, even when it shares the
  // same storage. Do not accumulate pagehide listeners on one test global.
  globalThis.window=Object.assign(new EventTarget(),modules);
  globalThis.document=Object.assign(new EventTarget(),{hidden:false});
  const lens=window.xgitLens.create({storage,stopped:()=>stopped});
  const queue=window.xgitEnrich.create({storage,lens,allowed:id=>!blocked.has(id),place:()=>page,stopped:()=>stopped,...overrides});
  return {queue,lens,storage};
};

// No passive networking. Limit to five, preserve visible order across a saved
// subset, dedupe names and numeric IDs, never add visible-but-unsaved cards.
{
  const {queue,lens,storage}=instance();
  blocked.add(cards[2].id);
  const bad=[{id:'x/..'},{id:'fixture/item10',private:true},{id:'fixture/item11',visibility:'internal'}];
  const candidates=[...bad,...cards.slice(0,8),{...cards[3],id:'fixture/item03'},{...cards[4],id:cards[4].id.toUpperCase()}];
  const plan=queue.preview(candidates,{priority:[cards[9],cards[1],cards[0],cards[3]]});
  assert.equal(plan.ready,7); assert.equal(plan.entries.length,5); assert.equal(plan.requests,14);
  assert.deepEqual(plan.entries.slice(0,3).map(e=>e.id),[cards[1].id,cards[0].id,cards[3].id]);
  assert.equal(queue.auto(candidates),undefined); assert.equal(calls.length,0);
  assert.equal(storage.data.size,0); assert.equal(queue.state().enabled,false);
  const promise=queue.start(plan);
  assert.equal(queue.start(plan),promise);
  const portrait=queue.inspect(cards[0]);
  assert.equal(calls.length,2);
  const progress=await promise;
  assert.equal((await portrait).license,'MIT'); assert.equal(progress.done,5);
  assert.equal(progress.requests,14); assert.equal(calls.length,14); assert.equal(peak,2);
  assert.equal(calls.filter(c=>c.id===cards[1].id).length,2,'reading material skips releases');
  assert.ok(calls.every(c=>![cards[2].id,cards[9].id].includes(c.id)));
  assert.equal(storage.data.size,0); assert.ok(lens.matches(cards[0],{cost:['免费','无需注册']},true));
  const next=queue.preview(candidates);
  assert.equal(next.ready,2); assert.equal(next.skipped,5);
  await assert.rejects(queue.start(plan),/重新确认/);
  blocked.clear();
}

// A transport ignoring AbortSignal must not resurrect evidence or schedule
// another lane. The same applies to a private/blocked transition after preview.
{
  calls.length=0;
  const {queue,lens}=instance(), pending=[];
  route=()=>new Promise(resolve=>pending.push(resolve));
  const done=queue.start(queue.preview(cards));
  assert.equal(calls.length,2);
  queue.stop();
  assert.equal((await done).cancelled,true);
  assert.ok(calls.every(c=>c.options.signal.aborted));
  pending.forEach((resolve,i)=>resolve(Response.json(repo(cards[i]))));
  await tick(); assert.equal(calls.length,2); assert.equal(lens.proof(cards[0].id),undefined);
  const plan=queue.preview(cards.slice(0,2));
  blocked.add(cards[1].id);
  route=x=>{blocked.add(x.id); return Response.json(repo(x));};
  const result=await queue.start(plan);
  assert.equal(result.done,0); assert.equal(calls.length,3); blocked.clear();
  route=x=>Response.json(repo(x,{id:99999}));
  await assert.rejects(queue.inspect(cards[0]),/身份/); assert.equal(calls.length,4);
  route=undefined;
  await assert.rejects(window.xgitProbe.inspect(cards[0].id,{onRequest:()=>false}),e=>e.name==='AbortError');
  assert.equal(calls.length,4);
}
for (const status of [200,403,429]) {
  calls.length=0;
  const {queue,lens}=instance();
  let late;
  route=x=>x===cards[0]?Response.json(repo(x),{status,headers:{'X-RateLimit-Remaining':'0','Retry-After':'30'}}):new Promise(resolve=>{late=resolve;});
  const result=await queue.start(queue.preview(cards));
  assert.ok(result.limited); assert.ok(queue.state().limited); assert.equal(queue.state().quota,0);
  assert.ok(queue.state().reset>Date.now()); assert.equal(calls.length,2);
  assert.ok(calls[1].options.signal.aborted); assert.equal(result.done,status===200?1:0);
  assert.equal(!!lens.proof(cards[0].id),status===200);
  await assert.rejects(queue.start(queue.preview(cards)),/受限/);
  late(Response.json(repo(cards[1]))); await tick(); assert.equal(calls.length,2);
  route=undefined;
}

// The explicit foreground grant does not apply to search or favorites, and
// cannot issue more than five repository checks across repeated redraws.
{
  calls.length=0;
  const {queue}=instance();
  queue.setAuto(true);
  for (page of ['收藏','搜索','设置']) assert.equal(queue.auto(cards),undefined);
  assert.equal(calls.length,0);
  page='发现'; await queue.auto(cards.slice(0,2));
  assert.equal(queue.state().left,3); assert.equal(calls.length,5);
  assert.equal(queue.auto(cards.slice(0,2)),undefined);
  page='热榜'; await queue.auto(cards); assert.equal(queue.state().automatic,false);
  assert.equal(calls.length,14); assert.equal(queue.auto(cards.slice(5)),undefined);
  assert.equal(calls.length,14);
  queue.setAuto(true);
  const pending=queue.auto(cards.slice(5));
  document.hidden=true; document.dispatchEvent(new Event('visibilitychange'));
  assert.equal((await pending).cancelled,true); assert.equal(queue.state().automatic,false);
  document.hidden=false; page='发现'; await tick();
  assert.equal(queue.auto(cards.slice(5)),undefined); assert.equal(calls.length,16);
}

// Only validated enum codes, dates and the public repository identity can be
// reloaded. A cache opt-in is independent of both edits and automatic mode.
{
  calls.length=0;
  const {storage,lens,queue}=instance();
  lens.save(cards[0].id,{kind:['框架'],cost:[]},lens.revision);
  queue.setCache(true); assert.equal(queue.state().automatic,false);
  await queue.inspect(cards[0]);
  assert.equal(lens.describe(cards[0]).tags.kind[0],'框架');
  const raw=storage.getItem(key);
  assert.ok(raw.includes(cards[0].id));
  assert.doesNotMatch(raw,/private-note|README|免费|框架|Free of charge|client\.apk|v1\.2\.0|https?:/);
  const fresh=instance(storage);
  assert.equal(fresh.queue.state().enabled,true); assert.equal(fresh.queue.state().automatic,false);
  assert.equal(fresh.lens.proof(cards[0].id).cached,true); assert.equal(fresh.lens.proof(cards[0].id).readme,undefined);
  assert.equal(fresh.lens.describe(cards[0]).tags.kind[0],'框架');
  fresh.lens.save(cards[0].id,{},fresh.lens.revision);
  assert.ok(fresh.lens.matches(cards[0],{kind:['小工具'],cost:['免费','无需注册']},true));
  assert.equal(fresh.lens.describe(cards[0]).facts.release.value,'2025-02-01');
  assert.equal(fresh.lens.proof(cards[0].id,{repoId:77}),undefined);
  assert.equal(fresh.lens.proof(cards[0].id,{pushedAt:'2026-01-01T00:00:00Z'}),undefined);
  assert.equal(fresh.queue.preview([cards[0]]).entries.length,0);
  assert.equal(calls.length,3);
  const conflicting=instance(storage);
  fresh.queue.setCache(false);
  assert.throws(()=>conflicting.queue.setCache(true),/其他页面/);
  assert.equal(storage.getItem(key),null);
  storage.setItem(key,raw);
  const now=Date.now;
  try {
    Date.now=()=>now()+ttl+60000;
    assert.equal(instance(storage).lens.proof(cards[0].id),undefined);
    assert.deepEqual(JSON.parse(storage.getItem(key)).rows,[]);
  } finally { Date.now=now; }
  storage.setItem(key,'{broken');
  const broken=instance(storage);
  assert.ok(broken.queue.state().warning); assert.throws(()=>broken.queue.setCache(true));
  assert.equal(storage.getItem(key),'{broken');
  stopped=true; broken.queue.clear(); stopped=false; assert.equal(storage.getItem(key),null);
  const readOnly=instance(storage,{readOnly:true});
  assert.throws(()=>readOnly.queue.setCache(true)); assert.equal(storage.getItem(key),null);
  const partial=instance(storage);
  route=(x,path)=>path==='/readme'?Response.json({}, {status:404}):undefined;
  const p=await partial.queue.start(partial.queue.preview(cards.slice(0,2),{basic:true}));
  assert.equal(p.partial,2); assert.equal(p.requests,4);
  assert.equal(partial.queue.preview(cards.slice(0,2)).ready,1,'upgrade light to release check only for software');
  route=undefined;
}
// An anonymous pause cannot block a new session. An old batch cannot resume
// in the next session, even if both simulated transports ignore cancellation.
{
  const {queue,lens}=instance(), mock=globalThis.fetch;
  calls.length=0;
  route=()=>new Response(null,{status:429,headers:{'Retry-After':'180'}});
  const old=queue.preview(cards);
  await assert.rejects(queue.inspect(cards[0]),/受限/);
  assert.ok(queue.state().limited);
  let epoch=0, anonymous=0;
  globalThis.fetch=async()=>{anonymous++; throw Error('unexpected anonymous call');};
  globalThis.xgitAccount={epoch:()=>epoch,user:()=>({login:'fixture'}),githubFetch:mock,readError:code=>'已登录错误 '+code};
  const change=()=>{epoch++;window.dispatchEvent(new Event('xgit-account-changed'));};
  change();
  assert.equal(queue.state().limited,false); assert.equal(queue.state().quota,null);
  await assert.rejects(queue.start(old),/重新确认/);
  route=undefined;
  assert.equal((await queue.inspect(cards[0])).license,'MIT');
  assert.equal(calls.length,4);
  route=()=>new Response(null,{status:401});
  await assert.rejects(queue.inspect(cards[1]),/已登录错误 401/);
  assert.equal(queue.state().restriction,'已登录错误 401');
  change();
  const pending=[];
  route=()=>new Promise(resolve=>pending.push(resolve));
  queue.setAuto(true);
  const done=queue.auto(cards.slice(2));
  assert.equal(pending.length,2);
  change();
  assert.equal(queue.state().automatic,false); assert.equal(queue.state().progress,null);
  assert.ok(calls.slice(-2).every(c=>c.options.signal.aborted));
  pending.forEach((resolve,i)=>resolve(Response.json(repo(cards[i+2]))));
  assert.equal((await done).cancelled,true); await tick();
  assert.equal(calls.length,7); assert.equal(anonymous,0);
  assert.equal(lens.proof(cards[2].id),undefined);
  route=undefined; globalThis.fetch=mock; delete globalThis.xgitAccount;
}
console.log('PASS: foreground opt-in, two lanes, five repositories, cancel/late/hidden/block, session grants and quota, IDs, memory and enum cache');

if (process.argv.includes('--dom')) {
  const {chromium}=createRequire(import.meta.url)('playwright');
  const browser=await chromium.launch({args:['--no-zygote','--single-process','--disable-gpu','--disable-dev-shm-usage']});
  try {
    const p=await browser.newPage({viewport:{width:320,height:740},isMobile:true,locale:'zh-CN'});
    p.setDefaultTimeout(7500);
    const requests=[],errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>{
      const url=r.request().url();
      if (url==='https://shape.invalid/') return r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><main></main><section></section>'});
      const m=url.match(/^https:\/\/api\.github\.com\/repos\/fixture\/item(\d+)(\/.*)?$/);
      if (!m) return r.abort();
      requests.push(url);
      const headers={'Access-Control-Allow-Origin':'*'};
      if (m[2]==='/readme') return r.fulfill({headers,contentType:'text/markdown',body:mockReadme});
      return r.fulfill({headers,json:m[2]?releases:repo(cards[Number(m[1])])});
    });
    await p.goto('https://shape.invalid/');
    const path=name=>fileURLToPath(new URL('../public/'+name,import.meta.url));
    for (const name of ['suite.css','atlas.css']) await p.addStyleTag({path:path(name)});
    for (const name of ['atlas','lens','probe','enrich','atlasview']) await p.addScriptTag({path:path(name+'.js')});
    await p.evaluate(rows=>{
      const storage=localStorage, lens=xgitLens.create({storage});
      const main=document.querySelector('main'), section=document.querySelector('section');
      const draw=()=>window.view.filter(main,rows,draw);
      window.view=xgitAtlasView.create({lens,storage,stopped:()=>false,allowed:id=>id!=='fixture/item4',
        visible:()=>[rows[1],rows[0],...rows.slice(2)],saved:()=>[rows[0],rows[1],rows[4]],place:()=>'发现',
        changed:draw,projects:()=>rows,extend:q=>{window.sent=q;},run:(...args)=>{window.route=args;}});
      draw(); window.rows=rows;
      section.append(view.card({id:'empty/card'}));
      view.settings(section);
      view.openFilters();
    },cards);
    const click=key=>p.locator(`dialog[open] [data-atlas="${key}"]`).first().click();
    const fits=async selector=>assert.ok(await p.locator(selector).evaluate(node=>node.scrollWidth<=node.clientWidth+1),selector+' overflows');
    assert.equal(await p.locator('section .xgv-chips').isVisible(),false);
    await fits('#atlasFilters'); await fits('.xgv-pane');
    await p.locator('[data-axis=cost]').click(); await p.locator('[data-choice="不适用"]').click();
    await click('apply'); assert.deepEqual(await p.evaluate(()=>view.getFilters()),{cost:['不适用']});
    await p.evaluate(()=>view.openFilters()); await click('extend');
    assert.deepEqual(await p.evaluate(()=>window.sent),{cost:['不适用']});
    await p.evaluate(()=>view.openFilters()); await click('manage'); await fits('#atlasEnrich');
    await click('cache'); assert.equal(await p.evaluate(()=>localStorage.getItem('xgit.enrich.v1')),null);
    await click('confirm-cache'); await click('batch-saved');
    assert.equal(await p.locator('.xgv-plan').count(),2);
    assert.equal(await p.locator('.xgv-plan strong').first().innerText(),cards[1].id);
    assert.equal(requests.length,0);
    await click('confirm-batch'); await p.getByText(/本批结束/).first().waitFor();
    assert.equal(requests.length,5);
    assert.doesNotMatch(await p.evaluate(()=>localStorage.getItem('xgit.enrich.v1')),/private-note|client\.apk/);
    await click('close'); await p.evaluate(()=>view.portrait(rows[1]));
    await fits('#atlasPortrait .xg-body');
    assert.doesNotMatch(await p.locator('#atlasPortrait').innerText(),/显卡|安装包|试用清单|待核实/);
    assert.equal(await p.locator('[data-dimension]').count(),11);
    await p.locator('[data-fact=contents] summary').click();
    assert.match(await p.locator('#atlasPortrait').innerText(),/核验时间/);
    await click('versions'); assert.deepEqual(await p.evaluate(()=>window.route),['versions',cards[1].id]);
    await p.evaluate(()=>{document.documentElement.dataset.xgTheme='dark';view.openFilters();});
    await click('manage'); await click('clear-proofs'); await click('confirm-clear-proofs');
    assert.equal(await p.evaluate(()=>localStorage.getItem('xgit.enrich.v1')),null);
    await click('auto'); assert.equal(requests.length,5); await click('confirm-auto');
    await p.waitForFunction(()=>!document.querySelector('.xgv-running'));
    assert.equal(requests.length,19);
    assert.ok(!requests.some(url=>url.includes('item4'))); assert.deepEqual(errors,[]);
    await p.evaluate(()=>{
      window.xgitAccount={user:()=>({login:'fixture'}),channel:()=> 'GitHub 官方 API · 已登录',epoch:()=>1};
      window.dispatchEvent(new Event('xgit-account-changed')); view.portrait(rows[0]);
    });
    await click('sources');
    const terms=await p.locator('#atlasPortrait').innerText();
    assert.match(terms,/GitHub 官方 API · 已登录/); assert.match(terms,/身份校验请求另计/);
    assert.doesNotMatch(terms,/匿名|不带登录凭据/);
    await click('manage'); await click('batch-page');
    assert.match(await p.locator('#atlasEnrich').innerText(),/身份校验请求另计/);
    await p.evaluate(()=>window.dispatchEvent(new Event('xgit-account-changed')));
    assert.equal(await p.locator('#atlasEnrich').count(),0); assert.equal(requests.length,19);
    assert.deepEqual(errors,[]);
    console.log('PASS: offline 320px filter, empty card, preview/confirm, saved-only, cache, reading evidence, versions, auto grant');
  } finally { await browser.close(); }
}
