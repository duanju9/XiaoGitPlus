// Run from site/: node android/intent-test.mjs. No staged APK or network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInContext} from 'node:vm';

const {JSDOM}=createRequire(new URL('../.android-build/tests/package.json',import.meta.url))('jsdom');
const dom=new JSDOM('<body></body>',{url:'https://appassets.androidplatform.net/',runScripts:'outside-only'});
const w=dom.window,d=w.document,errors=[],network=[],actions=[];
w.addEventListener('error',e=>errors.push(e.message));
w.fetch=(...args)=>{network.push(args);throw Error('Unexpected request');};
w.XGitBridge={request:(...args)=>network.push(args)};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
for(const file of ['knowledge.js','assistant.js']){
  runInContext(readFileSync(new URL('../public/'+file,import.meta.url),'utf8'),dom.getInternalVMContext(),{filename:file});
}

const defs={
  kind:{label:'项目类型',options:['小工具','模板成品','框架']},
  field:{label:'应用领域',options:['人工智能','效率']},
  use:{label:'用途',options:['下载就用','部署使用']},
  platform:{label:'目标平台',options:['Android','iOS','Windows','Linux']},
  run:{label:'运行方式',options:['本地离线','Docker']},
  cost:{label:'成本与条件',options:['免费','无需注册','无需密钥','完全离线','需要显卡']},
  theme:{label:'价值专题',options:['AI 改造','老设备复活','开源平替']},
  stage:{label:'成熟度',options:['成熟','已归档']}
};
const cards=[],facts=new Map();
function add(name,desc,tags){
  const project=Object.freeze({id:'team/'+name,desc,topics:['source']});
  cards.push(Object.freeze({...project,topics:'source',project}));facts.set(project,tags);
}
const utility={platform:['Android'],kind:['小工具'],use:['下载就用'],cost:['免费','无需注册']};
add('player','Android music player <img src=x>',utility);
add('translator','English translator',{...utility,cost:[...utility.cost,'完全离线','无需密钥']});
add('partial','Only free',{...utility,cost:['免费']});
add('account','No account',{...utility,cost:['无需注册']});
add('unknown','Free? No registration?',{...utility,cost:[]});
add('source','Source only',{...utility,use:[]});
add('other','音乐管理',{...utility,platform:['iOS']});
add('muted','Must stay hidden',utility);
const ready={kind:['模板成品'],theme:['AI 改造']};
add('plain','中文简介，不代表具备说明',ready);
add('missing','No Chinese docs',ready);
add('starter','含中文文档',ready);
add('framework','Chinese documentation',{...ready,kind:['框架']});
const old={field:['人工智能'],run:['本地离线'],theme:['老设备复活']};
add('cpu','Speech recognition',old);
add('cloud','Cloud only',{...old,run:[]});
add('new','Fast machine',{...old,theme:[]});
add('notai','Calculator',{...old,field:['效率']});
add('paint','Photoshop alternative',{theme:['开源平替']});
add('pdf','Adobe Acrobat alternative',{theme:['开源平替']});
add('word','Office alternative',{theme:['开源平替']});
add('plugin','Adobe plugin',{});
add('infra','Container',{platform:['Linux'],run:['Docker'],stage:['成熟']});
const lens={
  defs,
  describe(project){
    assert.ok(facts.has(project),'use original project, not summary or local flags');
    assert.notEqual(project.id,'team/muted');return {tags:facts.get(project),reasons:{}};
  },
  matches(project,filters){
    const {tags}=this.describe(project);
    return Object.entries(filters).every(([key,values])=>values.some(v=>tags[key]?.includes(v)));
  }
};
const base={search:w.xgitKnowledge.search,stopped:()=>false,allowed:id=>id!=='team/muted',
  snapshot:()=>({cards,saved:['team/plain','team/player','team/muted'],daily:[],notes:['local/unknown'],trials:[],reports:[],subs:[]}),
  run:(...args)=>actions.push(args)};
const assistant=w.xgitAssistant.create({...base,lens});
const view=()=>d.querySelector('#xgit-assistant');
const buttons=action=>[...view().querySelectorAll(`[data-assist="${action}"]`)];
function click(action,part=''){
  const b=buttons(action).find(el=>el.textContent.includes(part));assert.ok(b,`${action} ${part}`);b.click();
  assert.deepEqual(errors,[]);
}
const text=()=>view().textContent;
const field=label=>view().querySelector(`[aria-label="${label}"]`);
const ids=()=>[...view().querySelectorAll('div.xg-card > strong')].map(e=>e.textContent.replace('team/',''));
const conditions=()=>buttons('condition').map(b=>b.textContent.split(' · ')[1].replace(' ×','')).sort();
function find(query,expected){
  field('本机找项目').value=query;click('find');
  if(expected)assert.deepEqual(ids(),expected,query+' → '+conditions().join(', '));
  assert.doesNotMatch(text(),/team\/muted/);
}
try {
  assistant.open();
  const android='给我找安卓能直接安装、不用注册、免费的实用小工具';
  for(const q of [android,'Find useful small Android utilities I can install directly for free without signing up',
    'Free small Android tools that can be installed directly, no registration required.']){
    find(q,['player','translator']);
    assert.deepEqual(conditions(),['Android','小工具','下载就用','免费','无需注册'].sort());
    assert.match(text(),/分类线索/);assert.equal(buttons('portrait').length,2);
    assert.equal(view().querySelector('img'),null);
  }
  click('condition','免费');assert.deepEqual(ids(),['player','translator','account']);
  click('project');click('back');assert.ok(!conditions().includes('免费'));
  click('condition','无需注册');assert.deepEqual(ids(),['player','translator','partial','account','unknown']);
  find(android+'，完全离线',['translator']);
  find('安卓无需密钥的小工具',['translator']);find('Android tools without an API key',['translator']);
  find('无需密钥 sk-mocktestkey',[]);assert.match(text(),/敏感/);
  find(android+'，翻译',['translator']);
  find('安卓翻译 quasar',[]);assert.match(text(),/本机没有.*尚未联网/);
  click('condition','quasar');assert.deepEqual(ids(),['translator']);
  assert.equal(field('联网搜索词').value,'android translation');
  for(const q of ['给我找适合用 AI 改造的开源成品，最好有中文文档',
    'Find ready-made open-source apps I can customize with AI, preferably with Chinese docs']){
    find(q,['starter','plain','missing']);assert.deepEqual(conditions(),['AI 改造','模板成品','中文文档'].sort());
    assert.match(text(),/未见中文文档线索/);assert.match(text(),/只影响排序/);
  }
  find('AI 改造的开源成品，有中文文档',['starter']);find('有中文文档的 AI 改造成品',['starter']);
  for(const q of ['给我找可以在旧电脑上运行的本地 AI 项目','Find local AI projects that run on older PCs']){
    find(q,['cpu']);assert.deepEqual(conditions(),['本地离线','老设备复活','人工智能'].sort());
  }
  for(const q of ['给我找 Adobe 收费软件的开源替代品','Open-source alternatives to paid Adobe software']){
    find(q,['paint','pdf']);assert.deepEqual(conditions(),['开源平替','Adobe 系列'].sort());
  }
  find('Adobe Photoshop 开源平替',['paint']);find('成熟的 Linux Docker 项目',['infra']);
  find('帮我找之前收藏的音乐工具',['player']);find('帮我找一个音乐工具');
  assert.deepEqual(ids().sort(),['other','player']);
  assert.equal(field('联网搜索词').value,'music');
  for(const q of ['不要安卓工具','不需要显卡的本地 AI','not free Android tools','without GPU']){
    find(q,[]);assert.match(text(),/否定条件/);assert.equal(buttons('condition').length,0);
  }
  find('sk-mocktestkey',[]);assert.match(text(),/敏感/);
  find('https://github.com@outside.example/x/y',[]);assert.match(text(),/公开仓库主页/);
  find('team/muted',[]);assert.match(text(),/屏蔽/);
  find('local/unknown');assert.equal(buttons('portrait').length,0);
  find('安卓翻译',['translator']);assert.deepEqual(actions,[]);click('portrait');
  assert.deepEqual(actions,[['portrait','team/translator']]);
  assistant.open();find('安卓翻译',['translator']);
  field('联网搜索词').value='github_pat_synthetic';click('remote');assert.match(text(),/普通公开关键词/);
  assert.equal(actions.length,1);field('联网搜索词').value='android translation';click('remote');
  assert.deepEqual(actions[1],['search','android translation']);
  // The old summary/alias-only route is still usable when the lens is absent.
  const classic=w.xgitAssistant.create(base);classic.open();find('帮我找一个音乐工具',['player','other']);
  assert.equal(field('联网搜索词').value,'music');assert.equal(buttons('portrait').length,0);
  assert.deepEqual(conditions(),[]);classic.close();
  assert.equal(w.localStorage.length,0);assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
  console.log('PASS: local bilingual intent, stacked costs, keyword narrowing, docs hints, chips, classification and explicit handoff');
} finally {w.close();}
