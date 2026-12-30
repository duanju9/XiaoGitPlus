// The staged mobile build, with synthetic repos, a native save stub and no live endpoints.
import {fixture,origin} from './suite-fixture.mjs';
import assert from 'node:assert/strict';
let hold,release;
const marker='报价单拍摄角度X87';
const id='test/core',peer='demo/scan',second='demo/receipt';
const project=(id,repoId,desc)=>({id,repoId,title:id.split('/')[1],lang:'Python',topics:['pdf','markdown'],desc,imgs:[],stars:3000});
const cards=[project(id,121,'Convert documents to Markdown for a local knowledge base.'),project(peer,122,'PDF to Markdown with table extraction and OCR.')];
const records=[...cards,project(second,123,'Document to Markdown via an HTTP service.'),project('demo/fork',124,'PDF to Markdown'),project('demo/archive',125,'PDF to Markdown'),
  project('demo/private',126,'PDF to Markdown'),project('demo/alias',121,'PDF to Markdown'),project('demo/misc',127,'Unrelated <img src="https://bad.invalid/trap">'),project('demo/ignore',128,'PDF to Markdown')]
  .map((x,i)=>({id:x.repoId,full_name:x.id,description:x.desc,topics:x.topics,private:i===5,visibility:i===5?'private':'public',
    fork:i===3,archived:i===4,default_branch:'main',language:x.lang,stargazers_count:10}));
const init=()=>{
  const store=JSON.parse(localStorage.xgit);store.hide=['demo/ignore'];store.budget=1000000;localStorage.xgit=JSON.stringify(store);
  window.documents=[];window.chats=[];window.keyEnabled=false;
  const encode=data=>btoa(unescape(encodeURIComponent(JSON.stringify(data))));
  Object.assign(window.XGitBridge,{
    has:()=>keyEnabled,configure(){keyEnabled=true;return '';},document(ticket,name,text){documents.push({name,text});},
    request(id,action,base,body){
      if(action==='directory')return queueMicrotask(()=>xgitReply(id,200,encode({items:[]})));
      if(action!=='chat')throw Error('unexpected native action');
      chats.push(JSON.parse(body));queueMicrotask(()=>xgitReply(id,200,encode({choices:[{message:{content:'## 示例稿\n\n本次横评 [1] [2]。\n\n![外链](https://bad.invalid/leak) <script>alert(1)</script>'},finish_reason:'stop'}],usage:{total_tokens:350}})));
    }
  });
};
const route=async(r,u)=>{
  const headers={'Access-Control-Allow-Origin':'*'},json=data=>r.fulfill({json:data,headers});
  if(u.hostname==='api.github.com'){
    if(u.pathname==='/search/repositories'){
      if(u.searchParams.get('q')?.startsWith('later')){
        hold?.();await new Promise(resolve=>release=resolve);
        return json({items:[{...records[1],full_name:'demo/late',id:555}]});
      }
      return json({items:records});
    }
    if(u.pathname.endsWith('/git/trees/HEAD'))return json({tree:['api/main.py','package.json','skills/ocr/SKILL.md'].map(path=>({path,type:'blob'}))});
    const match=records.find(x=>u.pathname==='/repos/'+x.full_name);if(match)return json(match);
  }
  if(u.hostname==='raw.githubusercontent.com'){
    const file=u.pathname.split('/HEAD/')[1];
    const text={'README.md':'# Document converter\nConvert documents to Markdown using an offline application.\n\n![image](https://bad.invalid/pixel)',
      'api/main.py':'def convert_file(path):\n    return read(path)', 'package.json':'{"dependencies":{"table-parse":"1"}}',
      'skills/ocr/SKILL.md':'---\nname: invoice-reader\ndescription: Extract the invoice table.\n---\nOnly PDF input.'}[file];
    return r.fulfill({headers,status:text?200:404,body:text||''});
  }
  return r.abort();
};
await fixture(async({p,click,calls,nav})=>{
  await p.route(origin+'/data.json',r=>r.fulfill({json:cards}));await p.reload();await nav('收藏');
  const main='article[data-id="test/core"]',root='#xgit-creator',act=name=>click(`${root} [data-xcr="${name}"]`);
  const draft=()=>p.inputValue(root+' textarea[aria-label="Markdown 原文"]');
  const term=root+' input[aria-label="公开用途关键词"]';
  const actions=()=>calls.filter(f=>/api\.github\.com\/(?:search|repos)|raw\.githubusercontent/.test(f));
  const shot=async name=>{
    const ok=await p.locator(root).evaluate(n=>[n,...n.querySelectorAll('.xg-body,.xcr-foot')].every(el=>el.scrollWidth<=el.clientWidth+1));assert.ok(ok,'mobile overflow: '+name);
    if(process.env.XG_CREATOR_SHOTS)await p.screenshot({path:process.env.XG_CREATOR_SHOTS+'/'+name+'.png'});
  };
  const back=async()=>assert.equal(await p.evaluate(()=>xgitBack()),true);
  await click(main+' h3');const before=actions().length;await click('.detail [data-act=creator]');
  await p.waitForSelector(root);await shot('peers');assert.equal(await p.inputValue(term),'document to markdown');
  assert.match(await p.innerText(root+' .xcr-peer'),/文档转 Markdown/);assert.equal(actions().length,before);
  for(const bad of ['ghp_fake_token','user:demo','https://example.org','password=bad','  ']){await p.fill(term,bad);await act('search');}
  assert.equal(actions().length,before);
  await p.fill(term,'document to markdown');await act('search');await p.waitForSelector('[data-repo="demo/receipt"].xcr-peer');
  assert.equal(actions().length,before+1);assert.equal(new URL(actions().at(-1)).searchParams.get('q'),'document to markdown archived:false');
  for(const key of ['test/core','demo/alias','demo/archive','demo/private','demo/fork','demo/ignore'])assert.equal(await p.locator(root+` [data-repo="${key}"]`).count(),0);
  await click('[data-repo="demo/scan"] [data-xcr=pick]');await click('[data-repo="demo/receipt"] [data-xcr=pick]');
  const manual=async name=>{const selector=root+' .xcr-manual input';if(!await p.isVisible(selector))await click(root+' .xcr-manual:first-of-type > summary');await p.fill(selector,name);await act('add');};
  await manual('DEMO/scan');assert.equal(await p.locator('[data-xcr=remove]').count(),2);
  await manual('https://github.com/demo/new');await manual('demo/fifth');assert.equal(await p.locator('[data-xcr=remove]').count(),3);
  await p.locator('[data-xcr=remove]').last().click();await act('next');
  assert.equal(await p.getAttribute('[data-xcr=compare]','aria-pressed'),'true');
  await p.fill('[aria-label="选题角度"]',marker);await shot('compare');await act('draft');
  const paper=await draft();assert.match(paper,/技术路线/);assert.match(paper,/\[3\] \[demo\/receipt\]/);assert.ok(paper.includes(marker));
  assert.equal(actions().length,before+1);await shot('materials');await act('export');
  assert.equal(await p.evaluate(()=>documents[0]?.text),paper);await back();
  await act('readme');await p.waitForFunction(()=>document.querySelector('#xgit-creator [role=status]').textContent.includes('读到 3/3'));
  await act('draft');assert.match(await draft(),/blob\/HEAD\/README.md/);await back();
  await act('deep');await p.waitForSelector('#xgit-creator[aria-busy="false"]');await act('draft');
  assert.match(await draft(),/api\/main.py/);assert.match(await draft(),/convert_file/);
  assert.ok(calls.every(u=>!decodeURIComponent(u).includes(marker)&&!u.includes('bad.invalid')));
  await act('note');await p.waitForSelector('dialog.xg2:not(#xgit-creator)[open] textarea');
  assert.ok((await p.inputValue('dialog.xg2:not(#xgit-creator)[open] textarea')).includes(marker));await back();await back();
  await act('ask');await p.waitForSelector('#research[open]');assert.equal(await p.locator('#labItems button').count(),3);
  assert.ok((await p.inputValue('#labInput')).includes(marker));assert.equal(await p.inputValue('#labDepth'),'deep');
  assert.equal(await p.evaluate(()=>chats.length),0);await click('#labCheck');await p.waitForSelector('[data-creator-evidence]');
  const count=actions().length;await click('[data-creator-evidence]');await act('draft');assert.match(await draft(),/api\/main.py/);
  assert.equal(actions().length,count);await act('close');
  await p.fill('#labInput','上次未发送的私稿');await click('#labCreator');await act('ask');await act('close');assert.equal(await p.inputValue('#labInput'),'上次未发送的私稿');
  await click('#labCreator');await act('ask');await act('replace');assert.doesNotMatch(await p.inputValue('#labInput'),/上次未发送/);
  await p.evaluate(()=>keyEnabled=true);assert.equal(await p.evaluate(()=>chats.length),0);await click('#labSend');
  await p.waitForSelector('[data-creator-export]');assert.equal(await p.evaluate(()=>chats.length),1);
  assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(chats)),/上次未发送|not-for-export|拍摄角度/);
  await click('[data-creator-export]');assert.match(await draft(),/示例稿[\s\S]*来源目录[\s\S]*\[3\] \[demo\/receipt\]/);
  assert.doesNotMatch(await draft(),/\]\(https:\/\/bad|<script>|上次未发送|not-for-export/);assert.equal(await p.locator('#creatorDraft img,#creatorDraft script,#creatorDraft a').count(),0);
  await act('close');await click('#labClose');await click('.detail [data-act="关闭"]');
  await p.emulateMedia({colorScheme:'dark'});await p.setViewportSize({width:320,height:640});await nav('发现');
  await click(main+' [data-xgc=actions]');await click('#xgcSheet [data-xgc=creator]');await act('next');await act('skill');
  await p.fill('[aria-label="主仓 Skill 路径"]','../outside/SKILL.md');const n=actions().length;await act('deep');assert.equal(actions().length,n);
  await p.fill('[aria-label="主仓 Skill 路径"]','skills/ocr/SKILL.md');await act('deep');await p.waitForSelector('#xgit-creator[aria-busy="false"]');await shot('skill');
  await act('draft');assert.match(await draft(),/invoice-reader/);await act('ask');await act('replace');assert.match(await p.innerText('#labFiles'),/skills\/ocr\/SKILL.md/);
  const prepared=await p.inputValue('#labInput');
  await p.evaluate(()=>keyEnabled=false);await click('#labSetup');
  await p.fill('#key','local-mode-fixture');await click('[data-act=applyBottom]');
  await p.waitForFunction(()=>keyEnabled);await click('#returnCreatorDraft');
  assert.equal(await p.inputValue('#labInput'),prepared);
  assert.equal(await p.inputValue('#labDepth'),'deep');assert.match(await p.innerText('#labFiles'),/skills\/ocr\/SKILL.md/);
  assert.equal(await p.locator('#labChat > *,#labEvidence > *').count(),0);
  assert.equal(await p.evaluate(()=>chats.length),1);await click('#labCreator');
  for(const i of [1,2]){
    const started=new Promise(resolve=>hold=resolve);await p.fill(term,'later '+i);await act('search');await started;
    if(i===1)await act('stop');else await p.evaluate(()=>window.dispatchEvent(new Event('xgit-account-changed')));
    release();if(i===1){await p.waitForSelector('#xgit-creator[aria-busy="false"]');assert.equal(await p.locator('[data-repo="demo/late"].xcr-peer').count(),0);}
  }
  assert.equal(await p.locator(root).count(),0);assert.ok(!calls.some(url=>url.includes('bad.invalid')));
  assert.ok(!await p.evaluate(marker=>JSON.stringify(localStorage).includes(marker),marker));
},{route,init,width:360});
console.log('PASS: creator local peers, explicit search, selection limits, evidence, drafting, Markdown, notes, Skill path, manual AI, cancellation and account isolation');
