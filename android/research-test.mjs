// node android/research-test.mjs [--live]  (Node 18+, no dependencies)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/research.js', import.meta.url), 'utf8');
const storage = new Map(), calls = [];
const localStorage = {
  getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k)
};
const question = '分析一下使用场景', info = {lang: 'Python', desc: '项目简介', topics: ['memory']};
const raw = 'https://raw.githubusercontent.com/test/repo/HEAD/';
const api = 'https://api.github.com/repos/test/repo';
const routes = new Map();
const mock = async (url, init) => {
  calls.push({url, init});
  const data = routes.get(url) ?? 404;
  if (typeof data === 'function') return data(init);
  if (typeof data === 'number') return new Response(null, {status: data});
  return typeof data === 'string' ? new Response(data) : Response.json(data);
};
function moduleFor(fetch, options = {}) {
  const env = {fetch, localStorage, TextDecoder, atob, AbortController, setTimeout, clearTimeout, ...options};
  runInNewContext(source, env);
  return env.xgitResearch;
}
const research = moduleFor(mock);
const load = opts => research.load('test/repo', {question, info, ...opts});
const md = `![stars](https://img.shields.io/stars.svg)
## Introduction
Project description.
\`\`\`python
# Use cases
fake_heading()
\`\`\`
## Old news
${'Old release. '.repeat(100)}
${'News bulletin.\n'.repeat(850)}
## Use cases
Customer support with ticket history
### Special cases
Predict maintenance.
## Architecture
CPU backend and speech recognizer.
## Deploy with Docker
Run with Kubernetes.
[Architecture](./design/system-architecture.md#data)
[x](../../credentials.py) [z](https://outside.test/code.py) [x](.env) [x](secret/main.py)`;
routes.set(raw + 'README.md', md);
let note = await load();
assert.equal(calls.length, 1);
assert.equal(calls[0].url, raw + 'README.md');
assert.equal(note.desc, info.desc);
assert.equal(note.language, info.lang);
assert.match(note.readme, /^# Use cases\nCustomer support/);
assert.match(note.readme, /Predict maintenance/);
assert.doesNotMatch(note.readme, /shields|fake_heading/);
assert.equal(note.files.length, 0);
assert.ok(JSON.stringify(note).length <= 4500);
assert.match((await load({question: '部署要求'})).readme, /^# Deploy with Docker/);
assert.match((await moduleFor(mock).load('test/repo', {question: '架构设计'})).readme, /^# Architecture/);
assert.equal(calls.length, 1);

routes.set(api + '/git/trees/HEAD?recursive=1', {tree: [
  'README.md', 'docs/README.md', '.env', 'credentials.py', 'secret/main.py', '../src/core.py',
  'src/config.py', 'pyproject.toml', 'src/core.py', 'src/key.pem', 'src/index.py?redirect', 'https://outside.test/app.py'
].map(path => ({path, type: 'blob'}))});
routes.set(raw + 'design/system-architecture.md', '# Architecture\n' + 'Async graph engine.\n'.repeat(300));
routes.set(raw + 'pyproject.toml', '[project]\ndependencies = ["fastapi"]\n' + '1234'.repeat(900));
routes.set(raw + 'src/core.py', 'import os\nclass Engine:\n' + '    pass\n'.repeat(500));
note = await load({deep: true});
assert.equal(note.files.length, 3);
assert.match(note.files[0].text, /Async graph/);
assert.match(note.files[1].text, /fastapi/);
assert.match(note.files[2].text, /class Engine/);
assert.equal(note.issues.length, 0);
assert.equal(calls.length, 5);
assert.ok(JSON.stringify(note).length <= 9000);
assert.match(note.readme, /Customer support/);
await load({deep: true});
assert.equal(calls.length, 5);
const original=JSON.stringify(note);
const purpose=await load({question:'有什么作用可以干什么？',deep:true,prior:note});
assert.equal(purpose.reused,true);
assert.match(purpose.readme,/Customer support/);
assert.deepEqual(purpose.files,note.files);
assert.deepEqual(purpose.directories,note.directories);
assert.equal(JSON.stringify(note),original);
assert.equal(calls.length,5);
assert.equal((await load({deep:false,prior:note})).files.length,0);
const unrelated=await load({deep:true,prior:{...note,id:'other/project',files:[{path:'other.py',text:'foreign'}]}});
assert.equal(unrelated.reused,undefined);assert.doesNotMatch(JSON.stringify(unrelated),/foreign/);
const oversized={...note,files:note.files.map(f=>({...f,text:f.text.repeat(6)}))};
const before=JSON.stringify(oversized);
assert.ok(JSON.stringify(await load({deep:true,prior:oversized})).length<=17500);
assert.equal(JSON.stringify(oversized),before);
routes.set(raw + 'README.md', '# Introduction\nUpdated data.');
assert.match((await load({refresh: true})).readme, /Updated/);
assert.equal(calls.length, 6);
research.clear();
assert.equal(storage.size, 0);
assert.equal((await research.load('owner/..')).issues.length, 1);
assert.equal(calls.length, 6);

routes.set(raw + 'README.md', '<!DOCTYPE html><html>Not found</html>');
routes.set(api + '/readme', 403);
routes.set(raw + 'readme.md', '# Use Cases\nRobot planning.');
routes.set(api + '/git/trees/HEAD?recursive=1', 403);
routes.set(raw + 'repo/__init__.py', 'from .module import Planner');
note = await load({deep: true});
assert.match(note.readme, /Robot planning/);
assert.match(note.issues.join(), /访问受限/);
assert.equal(note.files.length, 2);
routes.clear();
routes.set(api + '/readme', '# Introduction\nAPI fallback');
assert.match((await load({refresh: true})).readme, /API fallback/);
routes.clear();
routes.set(api, {description: 'Only metadata'});
note = await research.load('test/repo', {refresh: true});
assert.equal(note.readme, '');
assert.equal(note.desc, 'Only metadata');
assert.match(note.issues.join(), /README/);
routes.set(raw + 'README.md', '# Features\nRetry successful.');
assert.match((await load()).readme, /Retry successful/);
const future = moduleFor(mock, {Date: {now: () => Date.now() + 3600000}});
routes.set(raw + 'README.md', 'New after TTL');
assert.match((await future.load('test/repo')).readme, /after TTL/);
routes.set(raw + 'README.md', ({signal}) => new Promise((_, reject) => {
  signal.addEventListener('abort', () => reject(Error('aborted')));
}));
const timed = moduleFor(mock, {setTimeout: fn => setTimeout(fn, 5)});
assert.match((await timed.load('test/repo', {refresh: true, info})).issues.join(), /超时/);
const noise = '\x01'.repeat(10000);
routes.set(raw + 'README.md', '# Use cases\nDetails' + noise);
routes.set(raw + 'src/core.py', 'class Core:\n' + noise);
routes.set(raw + 'pyproject.toml', '[project]\n' + noise);
routes.set(raw + 'docs/architecture.md', '# Concepts\nDetails' + noise);
routes.set(api + '/git/trees/HEAD?recursive=1', {tree: [{type: 'blob', path: 'src/core.py'}]});
for (const deep of [false, true]) {
  const data = await load({refresh: true, deep, info: {desc: noise, lang: noise, topics: Array(10).fill(noise)}});
  assert.ok(JSON.stringify(data).length <= (deep ? 9000 : 4500));
}
for (const {url, init} of calls) {
  assert.ok(url.startsWith(raw) || url.startsWith(api));
  assert.doesNotMatch(url, /outside|secret|credential|\.env|config\.py|\.\./);
  assert.equal(init.credentials, 'omit');
  assert.equal(init.redirect, 'error');
  assert.equal(init.referrerPolicy, 'no-referrer');
  assert.equal(Object.keys(init.headers).join(), 'Accept');
}
console.log('PASS offline: raw priority, fallback, ranking, deep files, JSON budgets, cache/TTL, retry, timeout and URL safety');

// Generic plugin layout: no root README, no access to recursive trees, arbitrary package names.
const dirs={'':['plugins','private'],plugins:['widgets'],'plugins/widgets':['src'],'plugins/widgets/src':['echo']};
const scanned=[];
const plugin=moduleFor(async url=>url.endsWith('plugins/widgets/src/echo/main.cpp')?new Response('void process() {}'):
  url.endsWith('about.txt')?new Response('A collection of tools for a host.'):new Response('',{status:403}),{
  xgitMobile:{directory:async(id,path)=>{
    scanned.push(path);const prefix=path?path+'/':'';
    const items=(dirs[path]||[]).map(s=>({contentType:'directory',path:prefix+s}));
    if(!path)items.push({contentType:'file',path:'about.txt'});
    if(path==='plugins/widgets/src/echo')items.push({contentType:'file',path:prefix+'main.cpp'});
    return {items};
  }}
});
plugin.clear();
const other=await plugin.load('other/collection',{deep:true,question:'画出架构图'});
assert.equal(other.readme,'');assert.ok(other.files.some(f=>f.text.includes('void process')));
assert.ok(other.files.some(f=>f.path==='about.txt'));assert.ok(!scanned.includes('private'));
const docsOnly=await plugin.load('other/collection',{fallbackDocs:true});assert.equal(docsOnly.files.length,1);assert.equal(docsOnly.files[0].kind,'doc');
assert.equal((await plugin.load('other/collection')).files.length,0);
console.log('PASS: nested plugin source, alternative text guide, README-only privacy boundary');

// All signed reads must pass through the gateway, including raw-shaped inputs
// (translated there to /contents raw mode). Never reuse guest/other-account data.
{
  const id='test/repo',ref='fix/Docs',sha='a'.repeat(40),root=api+'/contents/?ref=HEAD';
  const tree=api+'/git/trees/HEAD?recursive=1',readme=api+'/readme',branch=api+'/git/ref/heads/'+ref;
  const version=readme+'?ref='+sha,at=raw.replace('/HEAD/',`/${sha}/`);
  const seen=[],leaks=[];
  let who='reader-a',epoch=1,unknown=false,changed,mode='',stopAt='',status,paused,release;
  const fail=()=>{leaks.push('fetch');throw Error('anonymous fetch forbidden');};
  const bridge={directory:async()=>{leaks.push('HTML');return {items:[]};}};
  const official={user:()=>who?{login:who}:null,epoch:()=>epoch,requiresApi:()=>!!who||unknown,
    readError:s=>'官方读取失败 '+s,
    githubFetch:async (url,init)=>{
      if(!who&&!unknown)return fail();
      seen.push({url,init});
      if(unknown)throw Object.assign(Error('unknown session'),{status:401});
      if(url===paused)return new Promise(resolve=>{release=resolve;});
      if(url===stopAt){if(status===0)throw Error('private error body');return new Response(null,{status});}
      if(url===api)return Response.json({private:false,full_name:id,default_branch:'main'});
      if(url===branch)return Response.json({ref:'refs/heads/'+ref,object:{type:'commit',sha}});
      if(url===readme||url===version)return Response.json({type:'file',encoding:'base64',path:'README.md',
        content:Buffer.from(`Raspberry Pi guide ${mode || who} ${url===version?'snapshot':'current'}`).toString('base64')});
      if(url===root)return Response.json([{type:'file',path:`${who}.txt`}]);
      if(url===api+'/contents/?ref='+sha)return Response.json([{type:'file',path:'guide.txt'}]);
      if(url===at+'guide.txt')return new Response('Snapshot guide only');
      if(url===tree)return Response.json({tree:['src/core.py','src/driver.py','docs/manual.md'].map(path=>({type:'blob',path}))});
      if(url.startsWith(raw)||url.startsWith(at))return new Response('Reader material: '+who+' '+url.split('/').pop());
      return new Response(null,{status:404});
    }};
  const signed=moduleFor(fail,{xgitAccount:official,xgitMobile:bridge,
    addEventListener:(type,fn)=>{if(type==='xgit-account-changed')changed=fn;}});
  const requestURLs=()=>seen.splice(0).map(({url,init})=>{
    assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.ok(init.signal);
    assert.deepEqual(Object.keys(init.headers),['Accept']);
    assert.equal(init.headers.Accept,url.startsWith('https://raw.')?'application/vnd.github.raw+json':'application/vnd.github+json');
    return url;
  });
  assert.equal((await signed.repository(id)).branch,'main');
  assert.equal((await signed.list(id))[0].path,'reader-a.txt');
  assert.match((await signed.file(id,'src/core.py',ref)).text,/reader-a/);
  assert.deepEqual(requestURLs(),[api,root,branch,at+'src/core.py']);
  const deep={deep:true,question:'代码架构',selected:['src/pin.py']};
  const first=await signed.load(id,deep);
  assert.equal(first.readmeSource,'api');assert.match(first.readme,/reader-a/);
  assert.ok(first.files.some(f=>f.path==='src/pin.py'));
  assert.ok(first.files.every(f=>f.url.startsWith('https://github.com/test/repo/blob/HEAD/')));
  assert.deepEqual(new Set(requestURLs()),new Set([readme,tree,...['src/pin.py','src/core.py','src/driver.py','docs/manual.md'].map(p=>raw+p)]));
  assert.equal((await signed.load(id,{deep:true,prior:first})).reused,true);
  assert.deepEqual(requestURLs(),[]);
  mode='fresh-card';
  const standalone={anonymous:true,fallbackDocs:true,prior:first};
  assert.match((await signed.load(id,standalone)).readme,/fresh-card/);
  assert.match(await signed.readme(id),/reader-a/);assert.deepEqual(requestURLs(),[readme]);
  assert.match((await signed.load(id,{...standalone,ref})).readme,/snapshot/);
  assert.deepEqual(requestURLs(),[branch,version]);
  stopAt=version;status=404;
  const fallback=await signed.load(id,{...standalone,ref,sha});
  assert.equal(fallback.files[0].text,'Snapshot guide only');
  assert.deepEqual(requestURLs(),[version,api+'/contents/?ref='+sha,at+'guide.txt']);
  stopAt=mode='';who='reader-b';epoch++;
  assert.equal((await signed.list(id))[0].path,'reader-b.txt');
  const second=await signed.load(id,{deep:true,prior:first});
  assert.equal(second.reused,undefined);assert.match(second.readme,/reader-b/);
  assert.doesNotMatch(JSON.stringify(second),/reader-a/);assert.ok(requestURLs().includes(tree));
  assert.doesNotMatch(JSON.stringify([...storage]),/reader-a|reader-b|fresh-card/);
  // A reauthorization of the very same name also creates a distinct session.
  epoch++;mode='reauthorized';assert.match(await signed.readme(id),/reauthorized/);
  assert.deepEqual(requestURLs(),[readme]);
  for (status of [401,403,409,429,0]) {
    for(const [url,options,expected] of [[readme,{...deep,refresh:true},[readme]],
      [version,{...standalone,ref,sha},[version]],[tree,{...deep,refresh:true},[readme,tree]],
      [raw+'src/pin.py',{...deep,refresh:true},[readme,tree,raw+'src/pin.py']]]) {
      stopAt=url;
      const result=await signed.load(id,options);
      assert.equal(result.status,status);assert.ok(result.issues.join().includes(official.readError(status)));
      assert.doesNotMatch(JSON.stringify(result),/private error body/);
      assert.deepEqual(requestURLs(),expected);
    }
    stopAt=root;
    await assert.rejects(signed.list(id,'','HEAD',true),e=>e.status===status);
    assert.deepEqual(requestURLs(),[root]);
  }
  stopAt='';paused=branch;
  const pending=signed.file(id,'guide.txt',ref);
  const signal=seen.at(-1).init.signal;
  who='';epoch++;changed();assert.ok(signal.aborted);
  release(Response.json({ref:'refs/heads/'+ref,object:{type:'commit',sha}}));
  await assert.rejects(pending,e=>e.status===409);assert.deepEqual(requestURLs(),[branch]);
  unknown=true;epoch++;
  await assert.rejects(signed.list(id),e=>e.status===401);
  assert.equal((await signed.load(id,{...standalone,deep:true})).status,401);
  assert.deepEqual(requestURLs(),[root,readme]);
  const incomplete=moduleFor(fail,{xgitAccount:{user:()=>({login:'incomplete'}),request:async()=>{}},xgitMobile:bridge});
  await assert.rejects(incomplete.readme(id),e=>e.status===401);
  await assert.rejects(incomplete.list(id),e=>e.status===401);
  assert.deepEqual(leaks,[]);
  console.log('PASS: official gateway, signed sampling, detached cards, pinned fallback, no guest retries, epoch and unknown-account isolation');
}

if (process.argv.includes('--live')) {
  const live = moduleFor(fetch);
  live.clear();
  for (const [id, pattern] of [
    ['mem0ai/mem0', /Customer Support|Healthcare|Productivity & Gaming/i],
    ['hindsightai/hindsight', /Per-User Memories|conversational AI agents|autonomously/i],
    ['topoteretes/cognee', /Company Brain|Give agents memory|Ground agents/i]
  ]) {
    for (const deep of [false, true]) {
      const result = await live.load(id, {question, deep});
      const sample = result.readme.split('\n').find(s => pattern.test(s));
      const length = JSON.stringify(result).length;
      console.log(id, deep ? 'deep' : 'normal', length, sample?.slice(0, 130),
        result.files.map(f => f.path), result.issues);
      if (!sample || length > (deep ? 9000 : 4500) || deep !== !!result.files.length) process.exitCode = 1;
    }
  }
  if (!process.exitCode) console.log('PASS live: 3 repositories × normal/deep');
}
