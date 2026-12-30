// Run against the signed build's staged WebView assets. All provider responses are local fixtures.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const dir=process.argv[2],base='https://appassets.androidplatform.net';
const policies=readFileSync('android/MainActivity.java','utf8').match(/"default-src 'none'[^"\n]*"/g).map(s=>JSON.parse(s));
assert.equal(policies.length,3);
const browser=await chromium.launch({args:['--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'zh-CN'});
 const errors=[],denied=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
 page.on('console',m=>{if(m.type()==='error')console.log('webview',m.text().slice(0,180),m.location().url.slice(0,110))});
 page.on('worker',w=>console.log('worker',w.url()));
 await page.context().route('**/*',async r=>{
   const u=new URL(r.request().url());
   if(u.origin===base&&/^\/[\w.-]+$/.test(u.pathname)){
     if(u.pathname==='/data.json')return r.fulfill({json:[{id:'duanju9/XiaoGitPlus',title:'小Git书',desc:'GitHub 阅读器',stars:1,topics:[],imgs:[]},{id:'DemoTeam/ChartKit',title:'ChartKit',desc:'测试用图表组件',stars:20,topics:[],imgs:[]}]});
     const csp=policies[u.pathname==='/diagram-worker.js'?0:u.pathname==='/translator-worker.js'?1:2];
     return r.fulfill({path:dir+'/assets'+u.pathname,headers:{'Content-Security-Policy':csp}});
   }
   if(u.hostname==='raw.githubusercontent.com'&&u.pathname.endsWith('README.md'))return r.fulfill({body:u.pathname.includes('ChartKit')?
     '# ChartKit\nA component library for React.\n\n[![Try online](https://img.shields.io/test)](https://play.example.org/chart?utm_source=readme) · [Docs][guide] · [npm](https://www.npmjs.com/package/chartkit)\n\n[guide]: https://docs.example.org/start\n\n```bash\nnpm install chartkit\n```\n\n```md\n[Live demo](https://should-not-appear.example)\n```':
     '# 小Git书\n打开文档，手机在本地加载离线模型并翻译英文。',headers:{'Access-Control-Allow-Origin':'*'}});
   if(u.hostname==='api.github.com'&&u.pathname.endsWith('/git/trees/HEAD'))return r.fulfill({json:{tree:['ARCHITECTURE.md','api/main.py','package.json'].map(path=>({path,type:'blob'}))},headers:{'Access-Control-Allow-Origin':'*'}});
   if(u.hostname==='raw.githubusercontent.com'){
     const file=u.pathname.split('/HEAD/')[1];
     const body={'ARCHITECTURE.md':'# Architecture\nOffline translation pipeline.','api/main.py':'def translate_document(text):\n    return local_engine(text)','package.json':'{"name":"reader"}'}[file];
     return r.fulfill({status:body?200:404,body:body||'',headers:{'Access-Control-Allow-Origin':'*'}});
   }
   if(u.hostname==='api.github.com')return r.fulfill({json:{items:[],private:false},headers:{'Access-Control-Allow-Origin':'*'}});
   if(/^https:\/\/opengraph\.githubassets\.com\/1\/(?:duanju9\/XiaoGitPlus|DemoTeam\/ChartKit)$/.test(u.href)){
     const req=r.request(),headers=await req.allHeaders();
     if(req.method()==='GET' && req.resourceType()==='image' && !headers.authorization && !headers.cookie && !headers.referer)
       return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="60"><rect width="96" height="60" fill="#c6d7fb"/></svg>'});
   }
   if(r.request().resourceType()==='image'&&(u.hostname.endsWith('githubusercontent.com')||/^https:\/\/github.com\/(duanju9|DemoTeam)\.png/.test(u.href)))return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg"/>'});
   denied.push(u.origin);return r.abort();
 });
 await page.addInitScript(()=>{
   localStorage.xgit=JSON.stringify({ack:1,reading:'original',budget:1000000});
   const encode=t=>btoa(unescape(encodeURIComponent(JSON.stringify(t))));
   window.calls=[];window.stops=[];window.archived=[];
   // Observe the exact archive boundary, without unlocking or contacting a real sync account.
   let init,enabled=true;
   Object.defineProperty(window,'xgitSyncInit',{get:()=>init,set(fn){
     init=options=>({...fn(options),archive(repos,q,a){archived.push({repos:[...repos],q,a});return false;}});
   }});
   window.reply=(id,{text='普通回答成功',finish,tokens,status=200}={})=>xgitReply(id,status,encode({
     choices:[{message:{content:text},finish_reason:finish}],usage:{total_tokens:tokens}}));
   window.XGitBridge={has:()=>enabled,saved:()=>false,clear:()=>{enabled=false;},configure:()=>{enabled=true;return '';},
     cancelChat:id=>stops.push(id),github:(id)=>queueMicrotask(()=>xgitReply(id,200,encode({status:200,data:{login:''}}))),
     request(id,action,base,body){
       if(action==='directory')return queueMicrotask(()=>xgitReply(id,200,encode({items:[]})));
       calls.push({id,action,base,body:JSON.parse(body)});
       if(action==='chat'){
         const fixture=window.nextReply;delete window.nextReply;
         if(!fixture?.hold)queueMicrotask(()=>reply(id,fixture));
       }
     }};
   window.emit=(text,id=calls.at(-1).id)=>{
     const b=new TextEncoder().encode(text);
     for(let i=0;i<b.length;i+=7)xgitChunk(id,btoa(String.fromCharCode(...b.slice(i,i+7))));
   };
   window.delta=t=>emit('data: '+JSON.stringify({choices:[{index:0,delta:{content:t}}]})+'\r\n\r\n');
   window.endChoice=reason=>emit('data: '+JSON.stringify({choices:[{delta:{},finish_reason:reason}]})+'\n\n');
   window.done=tokens=>emit('data: '+JSON.stringify({choices:[],usage:{total_tokens:tokens}})+'\n\ndata: [DONE]\n\n');
 });
 const click=s=>page.locator(s).first().click();
 const send=async q=>{const n=await page.evaluate(()=>calls.length);await page.fill('#labInput',q);await click('#labSend');await page.waitForFunction(n=>calls.length>n,n);};
 const idle=()=>page.waitForFunction(()=>!document.querySelector('#labSend').disabled);
 const count=()=>page.evaluate(()=>calls.length);
 const last=()=>page.evaluate(()=>calls.at(-1));
 const log=()=>page.evaluate(()=>JSON.parse(localStorage.xgit).logs.at(-1));
 const archives=()=>page.evaluate(()=>archived.length);
 const ordinary=fixture=>page.evaluate(value=>{window.nextReply=value;},fixture);
 const resume=async()=>{
   const n=await count();await click('#labResume');await page.waitForFunction(n=>calls.length>n,n);
   assert.equal(await count(),n+1);return last();
 };
 await page.goto(base+'/index.html');await page.waitForSelector('article');
 await page.evaluate(()=>xgitLab.ask('duanju9/XiaoGitPlus'));
 await page.selectOption('#labDepth','normal');await click('#labQuick button:nth-child(2)');
 assert.match(await page.inputValue('#labInput'),/图/);
 await send('画图解释一下，离线翻译是怎么工作的？');
 const first=await page.evaluate(()=>calls[0]);assert.equal(first.action,'chatStream');assert.equal(first.body.stream,true);assert.match(first.body.messages[0].content,/mermaid/);
 assert.equal(first.body.max_tokens,8000);assert.deepEqual(first.body.thinking,{type:'disabled'});assert.equal(first.body.stream_options.include_usage,true);
 assert.equal(await page.isDisabled('#labLimit'),true);
 await page.evaluate(()=>{emit(': keep-alive\n\ndata: {"choices":[{"delta":{"reasoning_content":"PRIVATE"}}]}\n\n');delta('**翻译在手机上完成**，不需要把文档发给翻译网站。\n\n')});
 await page.waitForSelector('.xg-writing strong');assert.equal(await page.locator('.lab-refs').count(),0);
 await page.evaluate(()=>delta('```mermaid\nflowchart TD\n  A[打开项目文档] --> B{检查语言}\n'));
 await page.waitForSelector('.xg-drawing');
 await page.evaluate(()=>delta('  B -->|英文| C[加载离线模型]\n  B -->|中文| D[保留原文]\n  C --> E[显示双语对照]\n```\n'));
 await page.waitForSelector('.xg-preview img').catch(async e=>{console.log(await page.innerText('#labChat'),errors,denied);throw e;});
 await page.evaluate(()=>{delta('\n首次翻译要加载模型，之后可以继续阅读。[1]');emit('data: {"choices":[],"usage":{"total_tokens":87}}\n\ndata: [DONE]\n\n');});await idle();
 assert.doesNotMatch(await page.innerText('#labChat'),/PRIVATE/);assert.equal(await page.locator('.lab-refs').count(),1);
 await page.evaluate(()=>document.querySelector('.lab-user').scrollIntoView({block:'start'}));
 await page.screenshot({path:dir+'/diagram.png'});
 await click('.xg-tools button:nth-of-type(2)');assert.match(await page.innerText('.xg-diagram pre'),/flowchart/);
 await click('.xg-tools button');await click('.xg-preview img');await page.waitForSelector('#xgZoom');
 await click('#xgZoom button:nth-of-type(3)');assert.match(await page.innerText('#xgZoom'),/140%/);await page.evaluate(()=>xgitBack());
 await send('追问一次');await page.evaluate(()=>delta('这是中断的回答'));await click('#labStop');await idle();
 await page.evaluate(()=>{delta('不能出现的内容');emit('data: [DONE]\n\n')});assert.doesNotMatch(await page.innerText('#labChat'),/不能出现/);
 assert.equal(await page.locator('.xg-interrupted').count(),1);
 await send('下一次');assert.ok(await page.evaluate(()=>!JSON.stringify(calls.at(-1)).includes('中断的回答')));
 await page.evaluate(()=>{emit(JSON.stringify({choices:[{message:{content:'服务端直接返回 JSON'}}]}));xgitReply(calls.at(-1).id,200,'')});await idle();
 assert.match(await page.innerText('#labChat'),/直接返回 JSON/);
 await send('异常中断');await page.evaluate(()=>{delta('只收到半条');xgitReply(calls.at(-1).id,200,'')});await idle();assert.match(await page.innerText('#labStatus'),/中断/);
  await click('#labStream');await send('普通模式');await idle();assert.equal(await page.evaluate(()=>calls.at(-1).body.stream),undefined);
  assert.match(await page.innerText('#labChat'),/普通回答成功/);
  await page.locator('[data-save-answer]').last().click();
  await page.waitForSelector('#xg-knowledge[open]');
  assert.match(await page.inputValue('#xg-knowledge [aria-label="正文"]'),/普通回答成功/);
  assert.equal(await page.evaluate(()=>localStorage.getItem('xgit.knowledge.v1')),null);
  await page.getByRole('button',{name:'保存笔记',exact:true}).click();
  await page.selectOption('#xg-knowledge [aria-label="筛选来源"]','问答');
  assert.match(await page.innerText('#xg-knowledge'),/普通回答成功/);
  await page.evaluate(()=>xgitBack());assert.equal(await page.locator('#research[open]').count(),1);
  console.log('PASS: only completed answers open an explicit local-only note draft, tag search and Android back');
  const beforePartial=await archives(),beforeNotes=await page.locator('[data-save-answer]').count();
  await ordinary({text:'未完成的普通正文',finish:'length'});await send('普通模式截断测试');await idle();
  assert.equal((await last()).body.max_tokens,8000);assert.equal(await page.isVisible('#labResume'),true);
  assert.match(await page.innerText('#labStatus'),/未加入追问或同步/);assert.match(await page.innerText('#labChat'),/未完成的普通正文/);
  assert.match((await log()).task,/估算/);assert.ok((await log()).tokens>0);
  await ordinary({text:'绝不能保留的过滤内容',finish:'content_filter'});await send('普通模式过滤测试');await idle();
  assert.equal(await page.isVisible('#labResume'),false);assert.match(await page.innerText('#labStatus'),/未加入追问或同步/);
  assert.doesNotMatch(await page.innerText('#labChat'),/绝不能保留/);
  assert.doesNotMatch(JSON.stringify(await last()),/未完成的普通正文|普通模式截断测试/);
  assert.equal(await archives(),beforePartial);assert.equal(await page.locator('[data-save-answer]').count(),beforeNotes);
  await send('普通重试');await idle();
  assert.doesNotMatch(JSON.stringify(await last()),/绝不能保留|未完成的普通正文|普通模式(截断|过滤)测试/);
  console.log('PASS: JSON length keeps the draft only, editing discards continuation, filtering and missing token usage guarded');
 await page.evaluate(()=>{const box=document.createElement('div');document.querySelector('#labChat').append(box);xgitDiagrams.paint(box,'```mermaid\nflowchart TD\nA[hello] --> B[test]\nclick A "https://invalid.example"\n```\n\n```mermaid\nsequenceDiagram\n  用户->>手机: 查看项目\n  手机-->>用户: 显示文档\n```',false);});
 await page.waitForSelector('.xg-diagram button[disabled]:text("未绘制")');await page.waitForFunction(()=>document.querySelectorAll('.xg-preview img').length===2);
 assert.equal(await page.locator('.xg-diagram svg,.xg-diagram iframe').count(),0);
 await click('#labReset');await page.selectOption('#labDepth','auto');await click('#labStream');
 const finish=async()=>{await page.evaluate(()=>{delta('文档翻译 [1]');emit('data: [DONE]\n\n');});await idle();};
 const materials=async()=>page.evaluate(()=>{const str=calls.at(-1).body.messages[1].content;return JSON.parse(str.slice(str.indexOf('[')));});
 const checkFull=async()=>{
   const [s]=await materials();
   assert.ok(s.files.some(f=>f.path==='ARCHITECTURE.md'&&f.text.includes('Offline translation pipeline')),`missing architecture: ${JSON.stringify(s)}`);
   assert.ok(s.files.some(f=>f.path==='api/main.py'&&f.text.includes('translate_document')));
   assert.ok(s.directories.includes('api'));assert.ok(JSON.stringify(s).length<=17500);
 };
 await send('这个项目的架构和源码是怎样的？');await checkFull();await finish();
 await send('有什么作用可以干什么？');await checkFull();await finish();
 assert.match(await page.locator('.lab-refs').last().innerText(),/ARCHITECTURE.md/);
 await send('能举个具体例子吗？');await checkFull();await finish();
 await page.selectOption('#labDepth','normal');await send('仅按介绍解释');assert.equal((await materials())[0].files.length,0);await finish();
 await page.selectOption('#labDepth','auto');await click('#labReset');await send('有什么作用可以干什么？');assert.equal((await materials())[0].files.length,0);await finish();
  await click('#labClose');await click('article[data-id="DemoTeam/ChartKit"] .art');await click('[data-act="explain"]');
 await page.waitForSelector('#explanation .xg-entries a[data-kind=try]');await page.waitForFunction(()=>!document.querySelector('[data-act="explain"]').disabled);
 const explanation=await page.evaluate(()=>calls.at(-1).body.messages.at(-1).content);
 assert.equal((await last()).body.max_tokens,3000);
 for(const phrase of ['不能当作独立应用','component library for React','npm install chartkit','https://play.example.org/chart'])assert.ok(explanation.includes(phrase),phrase);
 await page.evaluate(()=>{document.querySelector('dialog').close();xgitReader.open('DemoTeam/ChartKit');});
 await page.waitForSelector('#xgit-reader .xg-entries a[data-kind=try]');await page.evaluate(()=>{xgitReader.close();xgitLab.ask('DemoTeam/ChartKit')});
 await send('能直接用吗？有试用入口吗？');
 const [lib]=await materials();assert.deepEqual(lib.links.map(l=>l.type),['try','docs','pkg']);assert.deepEqual(lib.usageExamples,['npm install chartkit']);
 assert.equal(lib.links[0].url,'https://play.example.org/chart');assert.ok(JSON.stringify(lib).length<=4500);
 assert.match(await page.evaluate(()=>calls.at(-1).body.messages[0].content),/不能当作独立应用/);
 await page.evaluate(()=>{delta('**可以在线试用，但它本身不是独立应用。** [1]\n\nChartKit 是给 React 开发者用的图表组件库。比如你要给网站加一张销售趋势图，可以把它接入现有页面，不用从零画图。\n\n想先看效果，点下方「在线试用」。开发接入可看「使用文档」，安装包在「[依赖包](https://unverified.example/)」。');emit('data: [DONE]\n\n');});await idle();
 assert.equal(await page.locator('#labChat a[href*="unverified.example"]').count(),0);
 assert.equal(await page.locator('#labChat .xg-entries a').count(),3);
 await page.evaluate(()=>document.querySelector('.lab-user').scrollIntoView({block:'start'}));await page.screenshot({path:dir+'/entries.png'});
 const cases=await page.evaluate(()=>xgitEntries.entries('[Live demo](https://youtu.be/123) [试用](https://login:bad@demo.example.org/) [试用](javascript:alert) [试用](https://localhost/x) [在线体验](https://example.org/login) [Demo](https://example.org/?token=bad) [安装](./docs/INSTALL.md) [Demo](https://github.com/test/repo/tree/main/examples) [官网](https://example.org/)','test/repo'));
 assert.deepEqual(cases.map(x=>x.type),['site','install','sample','video']);
  assert.equal(cases[1].url,'https://github.com/test/repo/blob/HEAD/docs/INSTALL.md');
  console.log('PASS: AI 解读 + README + Q&A, library vs hosted demo, labels, installation evidence, no unsolicited site visits or invented links');
  await click('#labReset');await page.selectOption('#labDepth','normal');await click('#labAdd summary');
  await page.fill('#labRepos','duanju9/XiaoGitPlus');await click('#labImport');
  assert.equal(await page.locator('#labItems button').count(),2);
  await page.selectOption('#labLimit','16000');
  const beforeCompare=await archives(),n=await count(),question='两种工具分别怎么用？';
  const start='**比较结果**\n\n```txt\n',middle='  续写示例\n',end='```\n\n完整结论 [1]、[2]';
  await send(question);const compare=await last();assert.equal(compare.body.max_tokens,16000);
  assert.equal(compare.action,'chatStream');assert.equal((await materials()).length,2);
  await page.evaluate(s=>{delta(s);endChoice('length');},start);
  assert.equal(await page.isDisabled('#labSend'),true); // still awaiting the usage frame
  await page.evaluate(()=>done(301));await idle();assert.equal(await count(),n+1);
  assert.match(await page.innerText('#labCost'),/额外收费/);assert.match(await page.innerText('#labStatus'),/输出上限/);
  assert.equal((await log()).tokens,301);assert.match((await log()).task,/技术路线对比/);
  assert.equal(await archives(),beforeCompare);assert.equal(await page.locator('.lab-refs,[data-save-answer]').count(),0);
  assert.doesNotMatch(await page.evaluate(()=>localStorage.xgit),/比较结果|两种工具分别怎么用/);
  await page.selectOption('#labLimit','3000');const again=await resume();
  assert.equal(again.body.max_tokens,3000);assert.deepEqual(again.body.messages.slice(0,-2),compare.body.messages);
  assert.deepEqual(again.body.messages.at(-2),{role:'assistant',content:start});assert.match(again.body.messages.at(-1).content,/断点/);
  await page.evaluate(()=>delta('已取消的片段'));await click('#labStop');await idle();
  await page.evaluate(()=>{delta('迟到的消息');done(5);});
  assert.doesNotMatch(await page.innerText('#labChat'),/已取消的片段|迟到的消息/);
  assert.deepEqual((await resume()).body,again.body);
  await page.evaluate(()=>{delta('断网片段');xgitReply(calls.at(-1).id,0,'');});await idle();
  assert.match(await page.innerText('#labStatus'),/未合并/);assert.doesNotMatch(await page.innerText('#labChat'),/断网片段/);
  assert.deepEqual((await resume()).body,again.body);
  await page.evaluate(s=>{delta(s);endChoice('length');done(302);},middle);await idle();
  assert.equal((await log()).tokens,302);assert.equal(await archives(),beforeCompare);
  assert.equal(await page.locator('#labChat .lab-answer').count(),1);assert.equal(await page.locator('[data-save-answer]').count(),0);
  await click('#labStream');await ordinary({text:end,finish:'stop',tokens:303});const final=await resume();await idle();
  assert.equal(final.action,'chat');assert.equal(final.body.max_tokens,3000);assert.equal(final.body.messages.at(-2).content,start+middle);
  assert.equal((await log()).tokens,303);assert.match((await log()).task,/技术路线对比.*续答/);
  assert.equal(await archives(),beforeCompare+1);
  assert.deepEqual(await page.evaluate(()=>archived.at(-1)),{repos:['DemoTeam/ChartKit','duanju9/XiaoGitPlus'],q:question,a:start+middle+end});
  for(const selector of ['.lab-user','.lab-answer','.lab-refs','[data-save-answer]'])assert.equal(await page.locator(selector).count(),1);
  assert.equal(await page.locator('.xg-interrupted').count(),0);assert.equal(await page.isVisible('#labResume'),false);
  await click('[data-save-answer]');assert.ok((await page.inputValue('#xg-knowledge [aria-label="正文"]')).endsWith(start+middle+end));
  await click('#xg-knowledge .xg-head button:last-child');await send('再问一句');await idle();
  assert.deepEqual((await last()).body.messages.slice(2,-1),[{role:'user',content:question},{role:'assistant',content:start+middle+end}]);
  console.log('PASS: 16k → 3k comparison, delayed SSE usage, stop and disconnect rollback, two explicit continuations, one complete note/turn/archive');

  await click('#labReset');await page.selectOption('#labLimit','8000');
  const long='完整开头'+'摘录'.repeat(2500)+'普通模式断点';
  await ordinary({text:long,finish:'length',tokens:304});await send('普通转流式');await idle();
  await click('#labStream');const shortTail=await resume();
  assert.equal(shortTail.body.messages.at(-2).content,long.slice(-4000));
  await page.evaluate(()=>{
    emit(JSON.stringify({choices:[{message:{content:'，JSON 续答'},finish_reason:'length'}],usage:{total_tokens:305}}));
    xgitReply(calls.at(-1).id,200,'');
  });await idle();assert.equal((await log()).tokens,305);assert.equal(await page.locator('.lab-refs').count(),0);
  await resume();await page.evaluate(()=>{delta('，流式结尾');endChoice('stop');xgitReply(calls.at(-1).id,200,'');});await idle();
  assert.equal(await page.evaluate(()=>archived.at(-1).a),long+'，JSON 续答，流式结尾');
  await send('核对追问上下文');const history=(await last()).body.messages.at(-2).content;
  assert.ok(history.length<=1600);assert.match(history,/^完整开头.*流式结尾$/s);
  await page.evaluate(()=>{delta('已被过滤的输出');endChoice('content_filter');done(306);});await idle();
  assert.doesNotMatch(await page.innerText('#labChat'),/已被过滤/);assert.equal(await page.isVisible('#labResume'),false);
  await send('无正文时不能续答');await page.evaluate(()=>{endChoice('length');done(307);});await idle();
  assert.equal((await log()).tokens,307);assert.match(await page.innerText('#labStatus'),/未返回正文/);
  assert.equal(await page.isVisible('#labResume'),false);
  console.log('PASS: bounded continuation tail and history, JSON fallback length, clean EOF, filtered and empty output');

  await click('#labReset');await click('#labStream');const beforeLong=await archives();
  await ordinary({text:'正文'.repeat(10000)+'保留长答末尾',finish:'stop',tokens:308});await send('超长归档边界');await idle();
  assert.equal(await archives(),beforeLong);assert.match(await page.innerText('#labChat'),/保留长答末尾/);
  assert.match(await page.innerText('#labChat'),/未加入加密问答同步/);assert.match(await page.innerText('.lab-refs'),/精简/);
  await click('[data-save-answer]');assert.ok((await page.inputValue('#xg-knowledge [aria-label="正文"]')).endsWith('保留长答末尾'));
  await click('#xg-knowledge .xg-head button:last-child');await click('#labReset');
  await ordinary({hold:true});await send('普通模式等待取消');const held=await last();await click('#labStop');await idle();
  await page.evaluate(id=>reply(id,{text:'停止后返回的普通答案'}),held.id);assert.equal(await page.innerText('#labChat'),'');
  assert.equal(await archives(),beforeLong);
  const pause=async()=>{
    await ordinary({text:'仅在当前范围可见',finish:'length',tokens:309});await send('暂存问题');await idle();
    assert.equal(await page.isVisible('#labResume'),true);
  };
  const cleared=async()=>{assert.equal(await page.innerText('#labChat'),'');assert.equal(await page.isVisible('#labResume'),false);};
  await pause();await click('#labItems button');await cleared();
  await pause();await page.selectOption('#labDepth','auto');assert.equal(await page.isVisible('#labResume'),false);
  await click('#labReset');await pause();await page.evaluate(()=>window.dispatchEvent(new Event('xgit-account-changed')));await cleared();
  const reopen=()=>page.evaluate(()=>xgitLab.ask('duanju9/XiaoGitPlus'));
  await pause();await click('#labSetup');await page.fill('#key','only-mock-replacement');await click('[data-act=applyBottom]');await reopen();await cleared();
  await pause();await click('#labSetup');await click('#forgetKey');await reopen();await cleared();
  await click('#labSetup');await page.fill('#url','https://mock.example.org/v1');await page.fill('#model','test-model');
  await page.fill('#key','only-mock-custom');await click('[data-act=applyBottom]');await reopen();
  await page.selectOption('#labLimit','16000');await ordinary({status:422});const rejected=await count();
  await send('不支持该上限');await idle();assert.equal(await count(),rejected+1);assert.match(await page.innerText('#labStatus'),/兼容/);
  await page.selectOption('#labLimit','3000');await ordinary({text:'预算用尽前的片段',finish:'length',tokens:1000000});
  await send('兼容模式');await idle();const compat=await last();
  assert.equal(compat.body.model,'test-model');assert.equal(compat.base,'https://mock.example.org/v1');assert.equal(compat.body.max_tokens,3000);
  assert.ok(!('thinking' in compat.body)&&!('stream_options' in compat.body));
  assert.doesNotMatch(JSON.stringify(compat),/only-mock|仅在当前范围可见|暂存问题/);
  const spent=await count();await click('#labResume');await idle();assert.equal(await count(),spent);
  assert.match(await page.innerText('#labStatus'),/预算/);assert.equal(await archives(),beforeLong);
  console.log('PASS: no silent 20k archive/note truncation, late ordinary answer ignored, scope/key/account invalidation, custom refusal without retry, budget checked per continuation');
  assert.deepEqual(errors,[]);assert.deepEqual(denied,[]);
 console.log('PASS: architecture → purpose → example, original document and code excerpts, directory & links, explicit README-only, reset');
 console.log('PASS: early SSE, UTF-8/CRLF, hidden reasoning, JSON fallback, stop, truncation, no partial history, local diagram & sequence, zoom, code, unsafe directive rejected');
}finally{await browser.close();}
