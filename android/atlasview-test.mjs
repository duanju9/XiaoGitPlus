// Staged Android page, fake repository responses only. Exercises the real
// classifier, public probe, assistant, favorites and reset together.
import {fixture,build} from './suite-fixture.mjs';
import assert from 'node:assert/strict';
const headers={'Access-Control-Allow-Origin':'*'};
const init=()=>{
  const extra={};
  const add=(id,title,desc,lang,topics=[])=>{extra[id]={id,title,desc,lang,topics,imgs:[],stars:180};};
  add('sample/MintSend','青柠快传','Small Android file transfer utility. Install directly. Free of charge. No registration required.','Kotlin',['android','file-transfer']);
  add('sample/FileHub','文件中转台','Self-hosted file transfer platform via Docker. Free of charge. Account required.','Go',['self-hosted','file-transfer']);
  add('sample/Browser','轻舟','An application framework for the web','TypeScript');
  add('sample/secret','已屏蔽','Small Android file transfer utility. Free of charge. No registration required.','Kotlin',['file-transfer']);
  for(let i=0;i<25;i++)add('sample/Module'+i,'模块 '+i,'Front-end framework for web applications','JavaScript');
  const save=['sample/MintSend','sample/FileHub','sample/Browser',...Object.keys(extra).slice(4),'sample/secret','test/core'];
  add('sample/Starter','网站模板','适合用 AI 改造的开源成品，有中文文档。','HTML');
  add('sample/TinyAI','本地推理','专为旧电脑优化的本地 AI 小工具。','C++');
  add('sample/Art','图像处理','An open-source alternative to Adobe Photoshop.','Rust');
  add('sample/source','源码','Android utility, free forever, no registration. Source code only.','Kotlin');
  localStorage.xgit=JSON.stringify({ack:1,save,
    hide:['sample/secret'],extra,personal:false,recording:false,reading:'original',prompt:'private-prompt',comments:{'sample/MintSend':['do-not-send']}});
};
const meta='https://api.github.com/repos/sample/MintSend';
const requests=[];
const route=async(r,u)=>{
  if(u.href.startsWith(meta)){
    const req=r.request(),h=await req.allHeaders();
    requests.push([u.href,req.method(),h.authorization,h.cookie,h.referer]);
    const when=n=>new Date(Date.now()-86400000*n).toISOString();
    if(u.href===meta)return r.fulfill({headers,json:{full_name:'sample/MintSend',private:false,visibility:'public',language:'Kotlin',
      license:{spdx_id:'MIT'},archived:false,created_at:when(1111),pushed_at:when(3),parent:{full_name:'upstream/Host',private:false},fork:true}});
    if(u.href.endsWith('/readme'))return r.fulfill({headers,json:{type:'file',encoding:'base64',content:Buffer.from('# MintSend\n\n## Usage\nFully offline. No API key required. Privacy first.\n\nDepends on [Core](https://github.com/engine/core)\n\nWorks with https://github.com/sample/secret\n\n## Build from source\n<img src="https://invalid.example/x"> npm run build\n').toString('base64')}});
    if(u.href.endsWith('/releases?per_page=30'))return r.fulfill({headers,json:[...[2,65,130].map((n,i)=>({draft:false,prerelease:false,tag_name:`v1.0.${3-i}`,published_at:when(n),assets:[{name:'Mint.apk',state:'uploaded'}]})),
      {draft:false,prerelease:true,tag_name:'v2',published_at:when(1),assets:[{name:'bogus.exe',state:'uploaded'}]}]});
  }
  return r.fulfill({headers,json:{items:[]}});
};
await fixture(async({p,click,nav,calls})=>{
  const act=(key,root='')=>click(`${root} [data-atlas="${key}"]`);
  const axis=k=>click(`[data-axis=${k}]`);
  const option=value=>click(`[data-atlas=option][data-choice="${value}"]`);
  const title=()=>p.locator('#atlasPortrait');
  const visible=async name=>p.waitForSelector(`#${name}[open]`);
  const count=()=>p.locator('#feed article').count();
  const fits=async sel=>assert.ok(await p.locator(sel).first().evaluate(e=>e.scrollWidth<=e.clientWidth+1),sel+' overflows');
  const shot=async name=>p.screenshot({path:`${build}/atlas-${name}.png`});
  const send='article[data-id="sample/MintSend"]';
  assert.equal(await p.getAttribute('meta[name=xgit-android]','content'),'2.1.1');
  await click('[data-xgc=filter]');await visible('atlasFilters');assert.equal(await p.locator('[data-atlas=axis]').count(),11);
  await option('框架'); await act('apply');assert.equal(await count(),0);await act('reset');assert.equal(await count(),1);
  assert.equal(requests.length,0);
  await nav('收藏');assert.equal(await count(),24);assert.match(await p.innerText('#favCount'),/29 个/);
  await fits('#top');await shot('cards');
  await act('filters');await option('框架');await act('apply');assert.equal(await count(),24);assert.equal(await p.innerText('#favCount'),'26 个项目');
  await click('[data-fav=batch]');await click('[data-fav=all]');assert.equal(await p.innerText('#favSelected'),'已选 26 / 26');
  await act('reset');assert.equal(await p.innerText('#favSelected'),'已选 0 / 29');await click('[data-fav=batch]');
  await act('filters');await option('小工具');await axis('platform');await option('Android');await axis('cost');await option('免费');await option('无需注册');
  await fits('#atlasFilters');await fits('.xgv-pane');await shot('filter');
  await act('apply');assert.equal(await count(),1);assert.equal(await p.getAttribute('article','data-id'),'sample/MintSend');
  assert.equal(await p.locator('[data-atlas=remove]').count(),4);
  await act('portrait',send);await visible('atlasPortrait');assert.equal(await title().locator('[data-dimension]').count(),11);
  await title().locator('[data-dimension=cost] summary').click();assert.match(await title().innerText(),/免费|无需注册/);
  await act('inspect');assert.equal(requests.length,0);await act('probe');await title().getByText('近期正式版').waitFor();
  assert.deepEqual(requests,[meta,meta+'/readme',meta+'/releases?per_page=30'].map(url=>[url,'GET',undefined,undefined,undefined]));
  assert.match(await title().innerText(),/MIT/);assert.doesNotMatch(await title().textContent(),/bogus|private-prompt|do-not-send/);
  await act('overview');assert.equal(await title().locator('[data-dimension=stage] summary span').innerText(),'成熟');assert.match(await title().innerText(),/完全离线/);
  await fits('#atlasPortrait .xg-body');await shot('overview');
  assert.equal(await title().locator('img').count(),0);
  await act('relations');await fits('#atlasPortrait');await shot('graph');
  assert.match(await title().innerText(),/upstream\/Host/);assert.match(await title().innerText(),/engine\/core/);
  assert.match(await title().innerText(),/sample\/FileHub/);assert.doesNotMatch(await title().innerText(),/sample\/secret/);
  await act('node');await act('back');await act('compare');assert.equal(await p.locator('#labItems button').count(),2);
  assert.equal(await p.inputValue('#labInput'),'');await click('#labClose');assert.equal(requests.length,3);
  await act('portrait',send);await act('edit');await click('[data-atlas=manual][data-choice="大工具"]');await act('save-edit');
  assert.match(await title().innerText(),/本机修正/);assert.ok(await p.evaluate(()=>xgitBack()));await p.waitForFunction(()=>!document.querySelector('#atlasPortrait'));
  assert.equal(await count(),0);await act('reset');assert.match(await p.innerText(send+' [data-atlas=portrait]'),/大工具/);
  const local=await p.evaluate(()=>[localStorage['xgit.lens.v1'],localStorage.xgit,xgitBackup.encode(localStorage,true)]);
  assert.deepEqual(JSON.parse(local[0]),{v:1,rows:[['sample/mintsend',{kind:['大工具']}]]});
  for(const s of local.slice(1))assert.doesNotMatch(s,/大工具|engine\/core|upstream\/Host|Mint\.apk|Fully offline/);
  await p.reload();await p.waitForSelector('article');await nav('收藏');await click(send+' h3');await click('dialog[open] .xgv-full');
  assert.match(await title().innerText(),/大工具/);assert.doesNotMatch(await title().innerText(),/完全离线/);
  await title().locator('.xgv-gaps>summary').click();
  assert.equal(await title().locator('[data-dimension=stage] summary span').innerText(),'未说明');
  await act('edit');await act('undo');await act('close','#atlasPortrait');assert.match(await p.innerText('dialog[open] .xgv-full'),/小工具/);
  await click('[data-act="关闭"]');await click('[data-act=assistant]');
  await p.getByLabel('本机找项目').fill('给我找安卓能直接安装、不用注册、免费的实用小工具');await click('[data-assist=find]');
  const assistant=p.locator('#xgit-assistant');assert.match(await assistant.innerText(),/匹配 1 个/);assert.match(await assistant.innerText(),/sample\/MintSend/);
  assert.equal(await assistant.locator('[data-assist=condition]').count(),5);await shot('assistant');
  for (const [q,id] of [['给我找适合用 AI 改造的开源成品，最好有中文文档','Starter'],['给我找可以在旧电脑上运行的本地 AI 项目','TinyAI'],['给我找 Adobe 收费软件的开源替代品','Art']]) {
    await p.getByLabel('本机找项目').fill(q);await click('[data-assist=find]');
    assert.equal(await assistant.locator('div.xg-card > strong').innerText(),'sample/'+id,q);
  }
  await click('[data-assist=portrait]');await act('sources');await act('close','#atlasPortrait');
  assert.equal(requests.length,3);assert.ok(calls.every(u=>!/invalid\.example|do-not-send|private-prompt|\/engine\/core/.test(u)));
  await p.emulateMedia({colorScheme:'dark'});await p.setViewportSize({width:320,height:720});await fits('#top');
  await act('filters');await axis('theme');await option('隐私优先');await fits('#atlasFilters');await shot('dark');await act('close','#atlasFilters');
  await act('portrait',send);await act('edit');await click('[data-atlas=manual][data-choice="底座"]');await act('save-edit');await act('close','#atlasPortrait');
  await nav('设置');await click('#atlasSettings summary');await act('clear-edits');await act('confirm-clear');
  assert.equal(await p.evaluate(()=>localStorage.getItem('xgit.lens.v1')),null);
  await p.setViewportSize({width:960,height:700});await nav('收藏');await act('filters');await axis('audience');await fits('.xgv-pane');await shot('tablet');
  await act('close','#atlasFilters');
  // A delayed response can't update a different portrait or repopulate proof.
  await p.evaluate(()=>{
    const original=window.fetch;
    window.fetch=(url,opts)=>String(url).endsWith('/repos/sample/MintSend')?new Promise(resolve=>{
      opts.signal.addEventListener('abort',()=>{window.aborted=true;});
      window.late=()=>resolve(Response.json({full_name:'sample/MintSend',private:false,archived:true}));
    }):original(url,opts);
  });
  await act('portrait',send);await act('sources');await act('probe');await act('stop');
  await p.evaluate(()=>window.late());assert.equal(await p.evaluate(()=>window.aborted),true);
  await act('overview');await title().locator('.xgv-gaps>summary').click();
  assert.equal(await title().locator('[data-dimension=stage] summary span').innerText(),'未说明');
  await act('close','#atlasPortrait');
  await p.fill('#query','音乐');await p.press('#query','Enter');await p.waitForSelector('#atlasBar');
  await act('filters');await axis('field');await option('音视频');await act('apply');assert.equal(await count(),1);
  await nav('热榜');await click('[data-act=tab1]');await p.waitForSelector('#atlasBar');assert.equal(await p.locator('[data-atlas=remove]').count(),0);
  console.log('PASS: staged 11-axis filtering, favorite pagination and bulk selection, anonymous evidence, relations, assistant, local overrides and erase, 320/390/tablet');
},{init,route,width:390});
