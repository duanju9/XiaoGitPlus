// Test staged Android WebView assets with a mock native bridge and no external calls.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {JSDOM} = createRequire(import.meta.url)('jsdom');
const asset = name => fs.readFileSync(`${process.argv[2]}/assets/${name}`,'utf8');
const dom = new JSDOM(asset('index.html'),{url:'https://appassets.androidplatform.net/index.html',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window, d=w.document, $=s=>d.querySelector(s), $$=s=>[...d.querySelectorAll(s)];
assert.ok($('script[src="/mobile.js"]'));
// A bundle can contain the right assets and still receive a native 403. The
// browser fixtures serve files directly, so check the WebView's exact paths too.
const java = fs.readFileSync(new URL('./MainActivity.java',import.meta.url),'utf8');
const permitted = new RegExp('^'+JSON.parse(java.match(/path\.matches\(("[^"\n]+")\)/)[1])+'$');
const translation = new Set(java.match(/TRANSLATION_ASSETS = [^;]+;/)[0].match(/"\/[^"\n]+"/g).map(JSON.parse));
const assetPaths = new Set(['/index.html','/github.js','/app.js','/data.json','/diagram-worker.js',...translation]);
for (const el of $$('script[src],link[rel=stylesheet]')) assetPaths.add(el.getAttribute('src') || el.getAttribute('href'));
for (const path of assetPaths) {
  assert.ok(translation.has(path) || permitted.test(path),`WebView denies ${path}`);
  assert.ok(fs.statSync(`${process.argv[2]}/assets${path}`).size,`Empty asset ${path}`);
}
assert.ok(!permitted.test('/unknown.js') && !permitted.test('/other/resume.js'));
console.log(`PASS: ${assetPaths.size} packaged resources present and allowed by Android WebView`);
w.Response=Response; w.Headers=Headers; w.TextDecoder=TextDecoder; w.scrollTo=()=>{}; w.HTMLElement.prototype.scrollIntoView=()=>{};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true}; w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
w.IntersectionObserver=class {observe(){} unobserve(){} disconnect(){}};
w.localStorage.xgit=JSON.stringify({ack:1});
let endpoint='', remember=false, failed=false; const calls=[];
const writes=[];
const authEvents=[];let authMode='success';
let logged=false,starred=false;
const publicRepo={id:43,full_name:'team/demo',private:false,description:'demo'};
const issue={number:17,id:417,title:'手机测试帖',body:'说明',state:'open',comments:2,user:{id:1,login:'tester'}};
const comments=[{id:1,issue_url:'https://api.github.com/repos/team/demo/issues/17',body:'我发的',user:issue.user},{id:2,body:'其他人发的',user:{login:'other',id:2}}];
function mockGitHub(action,params){
 const ok=data=>({status:200,data});
 if(['begin','activate','poll','cancel'].includes(action))authEvents.push({action,...params});
 if(action==='begin')return ok({user_code:'ABCD-1234',ticket:7,interval:5,expires_in:899});
 if(action==='activate'){assert.equal(params.ticket,7);return ok({copied:params.copy,opened:params.open});}
 if(action==='poll'){
   assert.equal(params.ticket,7);
   if(authMode!=='success')return ok({error:authMode});
   logged=true;return ok({login:'tester',saved:params.remember});
 }
 if(action==='token'){logged=true;return ok({login:'tester'})}
 if(action==='logout')logged=false;
 if(action==='publicGet'){
   assert.ok(logged);assert.equal(params.as,'tester');
   if(params.path==='/repos/team/demo/readme')return ok({type:'file',path:'README.md',encoding:'base64',content:Buffer.from('# Test\n# Architecture\nCPU backend.\n# Deployment\nExample.').toString('base64')});
   if(params.path==='/repos/team/demo')return ok(publicRepo);
   if(params.path.startsWith('/search/repositories?'))return ok({items:[]});
   return {status:404,data:false};
 }
 if(action!=='api')return ok({login:logged?'tester':''});
 assert.ok(logged); const {path,method,body}=params;const route=path.split('?')[0];
 if(route==='/repos/team/demo')return ok(publicRepo);
 if(route==='/repos/team/secret')return ok({full_name:'team/secret',private:true});
 if(route==='/user/starred')return ok([{private:true,full_name:'team/secret'},publicRepo]);
 if(route==='/user/following')return ok([{login:'friend'}]);
 if(route.includes('events/public'))return ok([{public:true,repo:{name:'team/demo'},actor:{login:'friend'},type:'PushEvent'}]);
 if(route==='/graphql')return ok({data:{repository:{isPrivate:false,hasDiscussionsEnabled:true,discussions:{pageInfo:{},nodes:[{number:9,title:'讨论样本'}]}}}});
 if(method!=='GET') {
    writes.push(params);if(method==='PUT'||method==='DELETE'){starred=method==='PUT';return {status:204,data:true};}
   return ok(method==='POST'?issue:true);
 }
  if(route.startsWith('/user/starred/'))return starred?{status:204,data:true}:{status:404};
 if(route.endsWith('/issues'))return ok([issue]);
 if(route.endsWith('/issues/17'))return ok(issue);
 if(route.endsWith('/comments'))return ok(comments);
 if(route.includes('comments/'))return ok(comments[Number(route.split('/').pop())-1]);
 if(route.endsWith('/releases'))return ok([{tag_name:'v1.1',body:'版本信息'}]);
 throw Error(path);
}
w.XGitBridge={has:b=>!!endpoint&&b===endpoint,saved:()=>remember,clear:()=>{endpoint='';remember=false},
  github(id,action,payload){const result=mockGitHub(action,JSON.parse(payload));queueMicrotask(()=>w.xgitReply(id,200,Buffer.from(JSON.stringify(result)).toString('base64')))},
  configure(b,k,s){if(!k&&b!==endpoint)return '更换地址请补密钥';endpoint=b;remember=s;return ''},
  request(id,act,b,body){
    if(act==='directory') {
      const {path}=JSON.parse(body);
      const items=b.startsWith('missing/')?[]:path===''?[{contentType:'directory',path:'src'},{contentType:'directory',path:'../bad'}]:[{contentType:'file',path:'src/core.dart'},{contentType:'file',path:'src/.env'}];
      return queueMicrotask(()=>w.xgitReply(id,200,Buffer.from(JSON.stringify({items})).toString('base64')));
    }
    assert.equal(act,'chat');assert.equal(b,endpoint);const req=JSON.parse(body);calls.push(req);
    const result={choices:[{message:{content:'模拟答案 [1] <img src=x>'}}],usage:{total_tokens:20}};
    queueMicrotask(()=>w.xgitReply(id,failed?429:200,Buffer.from(JSON.stringify(result)).toString('base64')));
  }};
w.fetch=async(url,options)=>{
  if(url==='/data.json')return Response.json(JSON.parse(asset('data.json')));
  if(url.startsWith('https://api.github.com/search/'))return Response.json({items:[]});
  if(url.startsWith('https://raw.githubusercontent.com/')){
    if(url.endsWith('/src/core.dart'))return new Response('// code\nvoid drawFrame() {\n  pipeline.flushLayout();\n}');
    if(url.includes('missing/')||!url.endsWith('README.md'))return new Response('',{status:404});
    return new Response('# Test\n# Architecture\nCPU backend.\n# Deployment\nExample.');
  }
  assert.ok(url.startsWith('https://api.github.com/repos/'));assert.ok(!options.headers.Authorization);
  if (url.endsWith('/team/demo/issues/17')) return Response.json(issue);
  if (url.includes('/team/demo/issues/17/comments')) return Response.json(comments);
  if(url.includes('missing/'))return new Response('',{status:404});
  if(url.endsWith('/readme'))return new Response('# Test\n# Architecture\nCPU backend.\n# Deployment\nExample.');
  return Response.json({description:'A test repo', language:'C'});
};
for(const name of ['icons','md','purify','format','research','account','immersive','bookshelf','reader','favorites','releases','inbox'])w.eval(asset(name+'.js'));
const rendered=w.xgitMarkdown('|a|b|\n|---|---|\n|1|2|\n\n<img onerror=alert(1) src="evil"><script>bad</script><a href="javascript:alert(2)">test</a><button data-act="labAsk">click</button>',{images:true,repo:'team/demo'});
assert.match(rendered,/<table/);assert.doesNotMatch(rendered,/onerror=|<script|javascript:|data-act/);
const mobile=asset('mobile.js').split('import("./app.js")')[0].replace(/^import .*;$/m,'');
await w.eval(`(async()=>{${asset('github.js').replace('export async function','async function')}\n${mobile}\nawait (async()=>{${asset('app.js')}\n})();})()`);
const wait=async fn=>{for(let i=0;i<80;i++){if(fn())return;await new Promise(r=>setTimeout(r,15))}throw Error('Timed out '+fn+' '+$('#labStatus').textContent)};
const ask=async text=>{$('#labInput').value=text;$('#labSend').click();await wait(()=>!$('#labSend').disabled)};
assert.equal($$('article').length,35);
$('article .art').click();await wait(()=>$('dialog').open);const view=$$('dialog button').find(b=>b.textContent==='查看 GitHub');assert.ok(view);view.click();await wait(()=>$('.xr-copy'));assert.ok(w.xgitReader.isOpen());w.xgitBack();assert.equal(w.xgitReader.isOpen(),false);assert.equal($('dialog').open,true);$('dialog').close();
$('article [data-act=labAsk]').click();await ask('介绍');assert.equal(calls.length,0);assert.match($('#labStatus').textContent,/配置 API/);
$('#labSetup').click();$('#url').value='https://mock.example/v1/chat/completions';$('#model').value='demo';$('#key').value='mock-placeholder';$('#keepKey').checked=true;
$('[data-act=test]').click();await wait(()=>calls.length===1&&!$('[data-act=test]').disabled);
assert.equal(endpoint,'https://mock.example/v1');assert.equal(remember,true);assert.equal($('#key').value,'');assert.ok(!w.localStorage.xgit.includes('mock-placeholder'));
$('aside [data-nav="AI 探索"]').click();$('.lab-intro button').click();assert.equal($$('#labItems button').length,1);
await ask('核心架构是什么');assert.equal($$('.lab-answer').length,1);assert.equal($('.lab-answer img'),null);assert.ok(calls.at(-1).messages[1].content.includes('CPU backend'));assert.equal(calls.at(-1).model,'demo');assert.ok(!('thinking' in calls.at(-1)));
assert.match(calls.at(-1).messages[1].content,/pipeline.flushLayout/);assert.equal($('#labDepth').value,'auto');
$('.lab-refs a[href*="core.dart"]').click();await wait(()=>$('.xr-line.xr-hit'));assert.match($('.xr-code').textContent,/drawFrame/);w.xgitBack();assert.equal($('#research').open,true);
$('#labFiles [data-code]').click();await wait(()=>$('.xr-tree-entry'));assert.equal($$('.xr-tree-entry').length,1);$('.xr-tree-entry').click();await wait(()=>$('.xr-file-entry'));assert.equal($$('.xr-ask-file').length,1);$('.xr-ask-file').click();assert.equal($('#labDepth').value,'deep');assert.match($('#labFiles').textContent,/core.dart/);assert.equal(w.xgitReader.isOpen(),false);
$('#labFiles [data-unpin]').click();$('#labDepth').value='auto';
await ask('然后呢');assert.equal(calls.at(-1).messages[3].role,'assistant');
$('#labRepos').value='https://github.com/a/b.git\na/b\nc/d\nmissing/project';$('#labImport').click();assert.equal($$('#labItems button').length,4);assert.equal($$('.lab-answer').length,0);
$('#labRepos').value='one/more';$('#labImport').click();assert.match($('#labStatus').textContent,/最多/);
const before=calls.length;$('#labCheck').click();await wait(()=>!$('#labCheck').disabled);assert.equal(calls.length,before);assert.equal($$('#labEvidence details').length,4);
await ask('比较路线');assert.equal(calls.length,before);assert.equal($('#labContinue').hidden,false);$('#labContinue').click();await wait(()=>!$('#labSend').disabled);assert.equal(calls.at(-1).messages.length,3);assert.equal($$('.lab-refs a').length,4);assert.match($('.lab-refs').textContent,/资料缺失/);
$('#labItems button:last-child').click();
failed=true;await ask('反馈');assert.equal($('#labInput').value,'反馈');assert.match($('#labStatus').textContent,/额度/);
$('#labItems button').click();assert.equal($('#labChat').textContent,'');$('#labClose').click();
failed=false;const old=calls.length;w.xgitReader.open('missing/project');w.xgitReader.close();$('.lab-intro button').click();while($('#labItems button'))$('#labItems button').click();$('#labRepos').value='missing/project';$('#labImport').click();await ask('架构实现');assert.equal(calls.length,old);assert.equal($('#labContinue').hidden,true);$('#labClose').click();
for(const href of ['https://github.com/login/device','https://github.com/team/demo/releases/download/v1/demo.apk','https://github.com.evil.invalid/team/demo','https://github.com/team/demo/tree/HEAD/../x'])assert.equal(w.xgitReader.navigate(href),false);
assert.ok(w.xgitReader.navigate('https://github.com/team/demo/blob/HEAD/src/core.dart#L2-L3'));await wait(()=>$('.xr-line[data-line="2"].xr-hit'));assert.equal($$('.xr-hit').length,2);w.xgitReader.close();
console.log('PASS: GitHub inside app, automatic source context, manual file selection, line ranges, back stack, no-source guard');
$('header [data-nav="设置"]').click();$('#url').value='https://different.example/v1';$('#url').dispatchEvent(new w.Event('input'));$('[data-act=apply]').click();assert.equal(endpoint,'https://mock.example/v1');$('#forgetKey').click();assert.equal(endpoint,'');
console.log('PASS: bundled UI, no-key guard, model settings, mock connection, private key isolation, Q&A follow-ups, four-repository comparison, deduplication, missing README, HTTP 429, context reset, endpoint switch and erase');
const reader='#xgit-reader',text=()=>$(reader).textContent;
const btn=t=>$$(reader+' button').find(b=>b.textContent===t);
const press=async t=>{await wait(()=>btn(t));btn(t).click()};
$('#ghHome').click();$('#xgit-reader input').value='https://github.com/team/demo/issues/17';await press('打开项目');await wait(()=>text().includes('手机测试帖'));w.xgitReader.back();
const realNow=w.Date.now;let now=realNow();w.Date.now=()=>now;
const foreground=ms=>{now+=ms;w.dispatchEvent(new w.Event('xgit-foreground'));};
$('#xgit-reader input[type=checkbox]').click();await press('一键登录 GitHub');await wait(()=>$('#ghMsg').textContent.includes('已复制'));
assert.equal(authEvents[0].client,'');assert.deepEqual(authEvents[1],{action:'activate',ticket:7,copy:true,open:true});
assert.equal($('#ghCode b').textContent,'ABCD-1234');assert.equal($('#ghKeep').checked,true);
assert.ok(!JSON.stringify(w.localStorage).includes('ABCD-1234'));
foreground(2000);assert.equal(authEvents.filter(x=>x.action==='poll').length,0);
authMode='slow_down';foreground(3100);await wait(()=>!$('#ghRenew').disabled);foreground(6000);
assert.equal(authEvents.filter(x=>x.action==='poll').length,1);
authMode='success';foreground(4100);await wait(()=>text().includes('team/demo'));assert.ok(w.xgitAccount.user().saved);assert.ok(!$('#ghCode'));
await press('管理账号');$('#ghLogout').click();await wait(()=>!w.xgitAccount.user()&&!$('#ghLogin').open);
await press('一键登录 GitHub');await wait(()=>$('#ghMsg').textContent.includes('已复制'));foreground(900000);assert.equal($('#ghCode').hidden,true);assert.match($('#ghMsg').textContent,/过期/);
$('#ghConnect').click();await wait(()=>$('#ghMsg').textContent.includes('已复制'));authMode='access_denied';foreground(5200);await wait(()=>$('#ghMsg').textContent.includes('取消'));assert.equal($('#ghCode b').textContent,'');assert.equal($('#ghConnect').disabled,false);
$('#ghDismiss').click();await press('其他登录方式');$('#ghClient').value='CUSTOMID';$('#ghConnect').click();await wait(()=>$('#ghMsg').textContent.includes('已复制'));assert.equal(authEvents.at(-2).client,'CUSTOMID');$('#ghCopy').click();await wait(()=>authEvents.at(-1).open===false);assert.equal(authEvents.at(-1).copy,true);
$('#ghDismiss').click();const doneCount=authEvents.length;foreground(60000);assert.equal(authEvents.length,doneCount);w.Date.now=realNow;
console.log('PASS: one-tap device authorization, clipboard and browser request, expiry, throttling, foreground resume, encrypted-save choice, refusal, retry and cancel');
await press('其他登录方式');$('#usePat').click();$('#ghToken').value='temporary-mock-input';$('#ghConnect').click();await wait(()=>text().includes('team/demo'));
assert.ok(!text().includes('team/secret'));assert.ok(!JSON.stringify(w.localStorage).includes('temporary-mock-input'));
await press('我的关注');await wait(()=>text().includes('friend'));await press('收到的动态');await wait(()=>text().includes('推送提交'));await press('我的 Star');await wait(()=>$('.xr-entry'));$('.xr-entry').click();await wait(()=>text().includes('CPU backend'));
await press('☆ 加星');assert.equal(writes.length,0);await press('确认加星');await wait(()=>writes.length===1);assert.equal(writes[0].method,'PUT');await press('★ 取消加星');await press('确认取消加星');await wait(()=>writes.length===2);assert.equal(writes[1].method,'DELETE');await wait(()=>btn('☆ 加星'));
await press('发布');await wait(()=>text().includes('v1.1'));await press('讨论');await wait(()=>text().includes('讨论样本'));await press('Issues');await wait(()=>text().includes('手机测试帖'));
await press('新建 Issue');$('.xr-field').value='新标题';$('textarea.xr-field').value='新正文';await press('预览并核对');assert.equal(writes.length,2);await press('确认新建 Issue');await wait(()=>text().includes('其他人发的'));
assert.deepEqual(writes.at(-1).body,{title:'新标题',body:'新正文'});assert.equal($$('#xgit-reader button').filter(b=>b.textContent==='编辑').length,2);
await press('写评论');$('textarea.xr-field').value='模拟回复';await press('预览并核对');assert.equal(writes.length,3);await press('确认发表评论');await wait(()=>text().includes('其他人发的'));assert.equal(writes.at(-1).body.body,'模拟回复');
await press('编辑');$('textarea.xr-field').value='修改正文';await press('预览并核对');await press('确认编辑 Issue');await wait(()=>text().includes('其他人发的'));assert.equal(writes.at(-1).method,'PATCH');
await assert.rejects(w.xgitAccount.request('/repos/team/demo/issues/comments/2',{method:'PATCH',body:{body:'fail'}}),e=>e.status===403);
await assert.rejects(w.xgitAccount.request('/repos/team/secret/issues'),e=>e.status===403);
assert.equal(writes.length,5);w.xgitAccount.open();$('#ghLogout').click();await wait(()=>!w.xgitAccount.user());
console.log('PASS: Markdown sanitization, account, Stars, following, feed, README, releases, discussions, public Issue create/comment/edit with confirmation, private & foreign write guards, logout');w.close();
