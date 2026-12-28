// NODE_PATH="$PWD/.android-build/tests/node_modules" node android/readme-path-test.mjs
// Real reader, Markdown parser and sanitizer. No staged APK, live account or network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url), {JSDOM}=require('jsdom');
const {window:w}=new JSDOM('',{url:'https://appassets.androidplatform.net/',runScripts:'outside-only'});
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
w.HTMLDialogElement.prototype.close=function(){this.open=false;};
w.TextDecoder=TextDecoder;
w.markdownit=require('markdown-it');
w.DOMPurify=require('dompurify')(w);

const repo='team/demo', api=`https://api.github.com/repos/${repo}`;
const raw=`https://raw.githubusercontent.com/${repo}/HEAD/`, blob=`https://github.com/${repo}/blob/HEAD/`;
const md='# Demo\n\n[使用文档](./api-architecture.md) [安装](../INSTALL.md)\n\n![图](./figures/flow.png) ![外部](https://outside.example/image.png)';
const file=(path,text=md)=>({type:'file',path,encoding:'base64',content:Buffer.from(text).toString('base64'),download_url:'https://outside.example/ignore'});
const calls=[];
let response=()=>Response.json(file('docs/ReadMe.mdx'));
w.fetch=async (url,init)=>{
  calls.push({url,init});
  if(url===api+'/readme')return response();
  if(url===raw+'docs/api-architecture.md')return new Response('Documentation for the nested package.');
  return new Response('',{status:404});
};
for(const module of ['format','research','reader'])w.eval(readFileSync(new URL(`../public/${module}.js`,import.meta.url),'utf8'));
const research=w.xgitResearch;
async function open(){
  w.xgitReader.open(repo);
  await new Promise(resolve=>setImmediate(resolve));
  const page=w.document.querySelector('#xgit-reader .xr-copy');
  assert.ok(page,w.document.querySelector('#xgit-reader').textContent);
  return page;
}

try {
  const first=await research.readmeDocument(repo);
  assert.equal(first.path,'docs/ReadMe.mdx');assert.equal(first.source,'raw');
  assert.equal(calls.find(c=>c.url===api+'/readme').init.headers.Accept,'application/vnd.github+json');
  const count=calls.length;
  assert.equal(await research.readme(repo),md); // Preserve the public text-only API.
  const page=await open();
  assert.equal(calls.length,count);
  assert.match(page.textContent,/docs\/ReadMe\.mdx/);
  assert.equal(page.querySelector('.xg-md a').href,blob+'docs/api-architecture.md');
  assert.equal(page.querySelector('.xg-entries [data-kind=docs]').href,blob+'docs/api-architecture.md');
  assert.equal(page.querySelector('.xg-entries [data-kind=install]').href,blob+'INSTALL.md');
  assert.equal(page.querySelectorAll('img').length,1);
  assert.equal(page.querySelector('img').src,raw+'docs/figures/flow.png');
  const material=await research.load(repo,{deep:true,question:'架构设计'});
  assert.equal(material.readmePath,first.path);
  assert.ok(material.files.some(f=>f.path==='docs/api-architecture.md'));
  assert.ok(!calls.some(c=>c.url===raw+'api-architecture.md'||c.url.startsWith('https://outside.example/')));

  // Standalone cards use the same signed-in channel but never inherit or
  // replace the reader's cached text. An ordinary Star lookup stays separate.
  const beforeSigned=calls.length,signed=[],lookups=[];
  let answer=()=>Response.json(file('README.md','Account-only text'));
  w.xgitAccount={user:()=>({login:'demo'}),channel:()=>'GitHub 官方 API · 已登录',
    githubFetch:async(url,init)=>{signed.push({url,init});return answer();},
    request:async path=>{lookups.push(path);throw Object.assign(Error('not starred'),{status:404});}};
  assert.match((await research.load(repo,{refresh:true})).readme,/Account-only/);
  answer=()=>Response.json(file('docs/README.md','Freshly read via official API'));
  const card=await research.load(repo,{anonymous:true,refresh:true,fallbackDocs:true});
  assert.equal(card.readmeSource,'api');assert.match(card.readme,/Freshly read/);
  assert.equal((await research.readmeDocument(repo)).text,'Account-only text');
  assert.deepEqual(signed.map(c=>c.url),[api+'/readme',api+'/readme']);
  assert.doesNotMatch(w.localStorage.getItem('xgit.research.v1'),/Account-only|Freshly read/);

  // The official reader honors validated nested paths without issuing an
  // automatic request to raw.githubusercontent.com for the embedded image.
  research.clear();
  let path='plugins/widget/README.md';
  answer=()=>Response.json(file(path));
  const logged=await open();
  assert.equal(logged.querySelector('.xg-md a').href,blob+'plugins/widget/api-architecture.md');
  assert.equal(logged.querySelector('img'),null);
  assert.equal(logged.querySelector('[data-xr-external]').href,blob+'plugins/widget/figures/flow.png');
  research.clear();path='../wrong/README.md';
  assert.equal((await open()).querySelector('.xg-md a').href,blob+'api-architecture.md');
  research.clear();answer=()=>new Response(null,{status:401});
  w.xgitReader.open(repo);await new Promise(resolve=>setImmediate(resolve));
  assert.match(w.document.querySelector('#xgit-reader .xr-error').textContent,/登录/);
  assert.equal(signed.length,5);assert.deepEqual(lookups,Array(3).fill('/user/starred/'+repo));
  assert.equal(calls.length,beforeSigned);
  assert.ok(signed.every(c=>c.url===api+'/readme' && c.init.headers.Accept==='application/vnd.github+json'));
  w.xgitReader.close();delete w.xgitAccount;

  const prefix='中文'.repeat(35000),long=prefix+'trailing'; // 210,000 UTF-8 bytes before the suffix.
  for(const make of [()=>Response.json(file('docs/README.md',long)),()=>new Response(long),
    ()=>new Response(long,{headers:{'Content-Type':'application/vnd.github.raw+json'}})]){
    research.clear();response=make;
    assert.ok((await research.readme(repo))===prefix,'unexpected README byte limit');
  }
  console.log('PASS: nested README links, images, card cache isolation, signed-in reader, 401 without retry and plain/JSON limits');
}finally{w.close();}
