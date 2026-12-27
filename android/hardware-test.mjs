// node android/hardware-test.mjs [--live]. Public text only; no real account, tokens or model.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../public/research.js',import.meta.url),'utf8');
const id='ZitaoTech/Hackberry-Pi_Zero';
const home=`https://raw.githubusercontent.com/${id}/HEAD/`;
const root='# Demo\nRaspberry Pi handheld with keyboard and GPIO.\n[Screen](Screen) [ignore](../../private/test.sh) [ignore](https://github.com/other/repo/tree/main/Schematic)';
const entries=(files=[],dirs=[])=>({items:[...files.map(path=>({path,contentType:'file'})),...dirs.map(path=>({path,contentType:'directory'}))]});
const files=new Map(),dirs=new Map(),requests=[];
const denied=()=>new Response('',{status:403});
const mock=async(url,init)=>{
  assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.deepEqual(Object.keys(init.headers),['Accept']);
  requests.push(url);
  if(url.startsWith('https://api.github.com/'))return denied();
  assert.ok(url.startsWith(home));
  assert.doesNotMatch(url,/\.\.|secret|private|credential|\.pdf|\.uf2|Schematic|outside|config\.py/i);
  const text=files.get(decodeURIComponent(url.slice(home.length)));
  return text?new Response(text):new Response('',{status:404});
};
function make(fetch=mock,options={}){
  const env={fetch,AbortController,setTimeout,clearTimeout,TextDecoder,atob,...options};
  runInNewContext(source,env);return env.xgitResearch;
}
const xgitMobile={directory:async(repo,p)=>{
  assert.equal(repo,id);
  assert.doesNotMatch(p,/\.\.|secret|private|credential/i);
  return dirs.get(p)||entries();
}};
const app=make(mock,{xgitMobile});
await assert.rejects(app.readme('owner/..'));assert.equal(requests.length,0);
await assert.rejects(app.readme(id));
files.set('README.mdx',root);
dirs.set('',entries(['README.mdx','secret.py','private/a.md','../main.py'],['Screen','Keyboard','I2C-Port','Scripts','../private']));
dirs.set('Screen',entries(['Screen/README.md','Screen/manual.pdf']));
dirs.set('I2C-Port',entries(['I2C-Port/Readme.MDX','I2C-Port/config.py']));
dirs.set('Keyboard',entries(['Keyboard/README.md','Keyboard/firmware.uf2']));
dirs.set('Scripts',entries(['Scripts/flash board.sh','Scripts/传感器.ino','Scripts/.env','Scripts/secret.py']));
files.set('Screen/README.md','Screen display driver.');files.set('Keyboard/README.md','Keyboard layout.');
files.set('I2C-Port/Readme.MDX','I2C sensor wiring, GPIO10.');
files.set('Scripts/flash board.sh','#!/bin/sh\necho board');files.set('Scripts/传感器.ino','void setup() {}');
const normal=await app.load(id);
assert.equal(normal.readmePath,'README.mdx');assert.equal(normal.readmeSource,'raw');assert.ok(normal.hardware);
assert.match(normal.readme,/handheld/);assert.ok(JSON.stringify(normal).length<=4500);
const count=requests.length;
assert.equal(await app.readme(id),root);assert.equal(requests.length,count);
const deep=await app.load(id,{question:'硬件架构、I2C 接口和脚本',deep:true});
assert.ok(deep.hardware);assert.equal(deep.readmeSource,'cache');assert.ok(JSON.stringify(deep).length<=17500);
assert.ok(deep.files.some(f=>f.path==='I2C-Port/Readme.MDX' && f.kind==='doc' && /GPIO10/.test(f.text)));
assert.ok(deep.files.some(f=>f.path==='Scripts/flash board.sh' && f.kind==='code' && f.url.includes('%20')));
assert.ok(deep.files.some(f=>f.path.endsWith('.ino') && f.kind==='code'));
dirs.delete('Scripts');
const justDocs=await app.load(id,{question:'介绍',deep:true,refresh:true});
assert.ok(justDocs.hardware && justDocs.files.length>=2 && justDocs.files.every(f=>f.kind==='doc'));
assert.ok(JSON.stringify(justDocs).length<=9000);
files.clear();dirs.clear();
files.set('rEaDmE.MdX','Case-sensitive GPIO.');dirs.set('',entries(['rEaDmE.MdX']));
const alt=await app.load(id,{refresh:true});assert.equal(alt.readmePath,'rEaDmE.MdX');assert.match(alt.readme,/Case-sensitive/);
files.clear();dirs.set('',entries([],['docs']));dirs.set('docs',entries(['docs/READme.RST']));files.set('docs/READme.RST','Nested main guide.');
assert.equal((await app.load(id,{refresh:true})).readmePath,'docs/READme.RST');

// First signed-in read must bypass an anonymous cache. Simulate account.request, never a personal account.
const apiCalls=[];let signed=false;
const official='Raspberry Pi 正式文档：设备说明';
const xgitAccount={user:()=>signed?{login:'test'}:null,request:async path=>{
  apiCalls.push(path);
  if(path===`/repos/${id}/readme`)return {type:'file',path:'README.mdx',encoding:'base64',content:Buffer.from(official).toString('base64'),download_url:'https://outside.test/ignore'};
  if(path===`/repos/${id}/git/trees/HEAD?recursive=1`)return {tree:[{type:'blob',path:'Screen/README.md'},{type:'blob',path:'Scripts/fake.sh',mode:'120000'}]};
  throw Error('unexpected route');
}};
const account=make(mock,{xgitAccount});files.clear();files.set('README.mdx',root);files.set('Screen/README.md','Display guide');
assert.equal(await account.readme(id),root);signed=true;requests.length=0;
const authed=await account.load(id,{deep:true});
assert.equal(authed.readmeSource,'api');assert.equal(authed.readme,official);assert.equal(authed.readmePath,'README.mdx');
assert.deepEqual(apiCalls,[`/repos/${id}/readme`,`/repos/${id}/git/trees/HEAD?recursive=1`]);
assert.deepEqual(requests,[home+'Screen/README.md']);assert.equal(await account.readme(id),official);
assert.equal((await account.load(id)).readmeSource,'cache');assert.equal(apiCalls.length,2);
account.clear();assert.equal(await account.readme(id),official);assert.equal(apiCalls.length,3);
xgitAccount.request=async()=>{throw Error('offline');};assert.equal((await account.load(id,{refresh:true})).readmeSource,'raw');
console.log('PASS: MDX, real filename lookup, nested guides, hardware docs vs scripts, link safety, budgets, authenticated README/tree, fallback');

if(process.argv.includes('--live')) {
  const publicFetch=(url,init)=>{
    if(url.startsWith('https://api.github.com/'))return denied();
    assert.ok(url.startsWith(home)||url.startsWith('https://raw.githubusercontent.com/flutter/flutter/HEAD/'));
    return fetch(url,init);
  };
  const live=make(publicFetch,{xgitMobile:{directory:async(repo,path,ref)=>{
    assert.ok(repo===id||repo==='flutter/flutter');assert.equal(ref,'HEAD');
    const suffix=path?'/'+path.split('/').map(encodeURIComponent).join('/'):'';
    const response=await fetch(`https://github.com/${repo}/tree/HEAD${suffix}`,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(6000)});
    assert.ok(response.ok);
    const match=(await response.text()).match(/<script[^>]*react-app\.embeddedData[^>]*>([\s\S]*?)<\/script>/);
    return {items:JSON.parse(match[1]).payload.codeViewTreeRoute.tree.items};
  }}});
  for(const deep of [false,true]) {
    const out=await live.load(id,{deep,question:'硬件架构、I2C 引脚和屏幕',refresh:true});
    console.log(id,deep?'deep':'normal',out.readmePath,out.readmeSource,out.readme.length,'chars',out.files.map(f=>f.kind+':'+f.path),out.issues);
    assert.equal(out.readmePath,'README.mdx');assert.match(out.readme,/Raspberry\s*Pi/i);assert.ok(out.hardware);
    assert.ok(JSON.stringify(out).length<=(deep?17500:4500));
    if(deep)assert.ok(out.files.some(f=>f.kind==='doc'&&/GPIO10/.test(f.text)));
  }
  assert.match(await live.readme(id),/handheld Linux terminal/i);
  const flutter=await live.load('flutter/flutter',{deep:true,question:'核心架构是什么？'});
  assert.ok(!flutter.hardware);assert.ok(flutter.files.some(f=>f.kind==='code' && /void drawFrame\(/.test(f.text)));
  assert.ok(flutter.files.some(f=>f.kind==='code' && /Rasterizer::Draw\(/.test(f.text)));
  assert.ok(JSON.stringify(flutter).length<=17500);
  console.log('PASS live: API blocked, hardware MDX + hardware docs, Flutter pipeline',flutter.files.filter(f=>f.kind==='code').length,'code excerpts');
}
