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

// The account gateway maps raw-shaped inputs to authenticated /contents calls.
// The browser fetch and HTML directory bridge must not run while signed in.
const apiCalls=[],api=`https://api.github.com/repos/${id}`;let signed=false,html=0;
const official='Raspberry Pi 正式文档：设备说明';
const xgitAccount={user:()=>signed?{login:'test'}:null,githubFetch:async (url,init)=>{
  if(!signed)return mock(url,init);
  apiCalls.push(url);
  if(url===api+'/readme')return Response.json({type:'file',path:'README.mdx',encoding:'base64',content:Buffer.from(official).toString('base64'),download_url:'https://outside.test/ignore'});
  if(url===api+'/git/trees/HEAD?recursive=1')return Response.json({tree:[{type:'blob',path:'Screen/README.md'},{type:'blob',path:'Scripts/fake.sh',mode:'120000'}]});
  if(url===home+'Screen/README.md')return new Response('Official display guide');
  throw Error('unexpected route');
}};
const bridge={directory:async()=>{html++;return entries(['anonymous.txt']);}};
const account=make(mock,{xgitAccount,xgitMobile:bridge});files.clear();files.set('README.mdx',root);files.set('Screen/README.md','Anonymous display guide');
assert.equal(await account.readme(id),root);signed=true;requests.length=0;
const authed=await account.load(id,{deep:true});
assert.equal(authed.readmeSource,'api');assert.equal(authed.readme,official);assert.equal(authed.readmePath,'README.mdx');
assert.deepEqual(apiCalls,[api+'/readme',api+'/git/trees/HEAD?recursive=1',home+'Screen/README.md']);
assert.equal(authed.files[0].text,'Official display guide');assert.equal(await account.readme(id),official);
assert.equal((await account.load(id)).readmeSource,'cache');assert.equal(apiCalls.length,3);
account.clear();assert.equal(await account.readme(id),official);assert.equal(apiCalls.length,4);
xgitAccount.githubFetch=async url=>{apiCalls.push(url);throw Error('offline');};
const unavailable=await account.load(id,{refresh:true,deep:true});
assert.equal(unavailable.readme,'');assert.equal(unavailable.status,0);assert.equal(apiCalls.length,5);
assert.deepEqual(requests,[]);assert.equal(html,0);

// The collection's special nested guide and every sample also use the gateway.
const vst='airwindows/airwindows',prefix=`https://raw.githubusercontent.com/${vst}/HEAD/`,sampled=[];
xgitAccount.githubFetch=async url=>{
  sampled.push(url);
  if(url===prefix+'plugins/LinuxVST/README.md')return new Response('# Guide\nAn audio plug-in for a DAW.');
  if(url===prefix+'what.txt')return new Response('Plug-in collection.');
  if(url===prefix+'plugins/LinuxVST/CMakeLists.txt')return new Response('project(ADClip7)');
  if(url.startsWith(prefix+'plugins/LinuxVST/src/ADClip7/'))return new Response('void processReplacing() {}');
  return denied();
};
const audio=await account.load(vst,{deep:true,question:'介绍源码架构'});
assert.equal(audio.readmeSource,'api');assert.equal(audio.readmePath,'plugins/LinuxVST/README.md');
assert.equal(audio.files.length,5);assert.equal(sampled.length,6);assert.equal(new Set(sampled).size,6);
assert.match(audio.sampleScope,/ADClip7/);assert.deepEqual(requests,[]);assert.equal(html,0);
console.log('PASS: MDX, nested guides, hardware and plugin samples, signed-in README/tree/files, cache isolation and network failure');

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
