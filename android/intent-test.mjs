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
for(const file of ['knowledge.js','assistant.js','finder.js','horizon.js']){
  runInContext(readFileSync(new URL('../public/'+file,import.meta.url),'utf8'),dom.getInternalVMContext(),{filename:file});
}

const defs={
  kind:{label:'项目类型',options:['小工具','模板成品','框架','Agent Skill','MCP 服务','AI Agent','提示词与规则','自动化工作流']},
  agent:{label:'Agent 用途',options:['给 Agent 用','开发 Agent','Agent 本体','运行与管理','学习与索引']},
  form:{label:'AI 形态',options:['Skill','单项 Skill','Skill 合集','Skill 索引','Skill 管理','MCP 服务端','MCP 客户端','MCP SDK','Agent 工具','Agent 插件','子代理','Hooks','提示词','指令规则','工作流','框架与 SDK','记忆与检索','评测与观测','执行沙箱']},
  client:{label:'适配助手',options:['Claude Code','Codex','Cursor','GitHub Copilot','Gemini CLI','OpenCode','OpenClaw','Windsurf','Cline','Claude Desktop']},
  field:{label:'应用领域',options:['人工智能','效率','游戏','生活']},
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
const target={agent:['给 Agent 用']};
add('single','One helper',{...target,kind:['Agent Skill'],form:['Skill','单项 Skill'],client:['Claude Code']});
add('pack','Translation helpers',{...target,kind:['Agent Skill'],form:['Skill','Skill 合集'],client:['Codex'],cost:['免费','无需注册']});
add('embedded','Optional helper',{...target,kind:['小工具'],form:['Skill'],client:['Codex']});
add('links','Agent Skills directory',{kind:['数据资源'],agent:['学习与索引'],form:['Skill 索引']});
add('manage','Agent Skills manager',{kind:['小工具'],agent:['运行与管理'],form:['Skill 管理']});
add('mcp','Connector',{...target,kind:['MCP 服务'],form:['MCP 服务端']});
add('client','Connector client',{form:['MCP 客户端']});
add('builder','Dev kit',{kind:['框架'],agent:['开发 Agent'],form:['框架与 SDK']});
add('body','Autonomous assistant',{kind:['AI Agent'],agent:['Agent 本体']});
add('instructions','Conventions',{form:['指令规则']});
add('prompts','Templates',{form:['提示词']});
add('sub','Helper',{form:['子代理']});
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
const extensions=[];
const assistant=w.xgitAssistant.create({...base,lens,extend:parts=>extensions.push(parts)});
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
  const parse=q=>Array.from(w.xgitAssistant.intent(q,base.search,defs),p=>p.key+':'+p.value);
  for(const axis of ['agent','form','client'])for(const value of defs[axis].options)
    assert.deepEqual(parse(value),[axis+':'+value],value+' must survive re-parsing its chip');
  for(const q of ['给 Agent 用的','给智能体用的工具','Find tools for AI agents']){
    find(q,['single','pack','embedded','mcp']);assert.deepEqual(conditions(),['给 Agent 用']);
  }
  for(const q of ['Agent Skills','Skill','agent-skills','SKILL.md','找点 Skill','帮我找点儿Skills']){
    find(q,['single','pack','embedded']);assert.deepEqual(conditions(),['Skill']);
  }
  find('找技能合集',['pack']);find('找技能包',['pack']);find('找技能索引',['links']);find('找技能管理器',['manage']);
  assert.deepEqual(parse('找点餐 Skill'),['form:Skill','keyword:点餐']);
  for(const q of ['Claude Code 的 Skills','skills for Claude Code','claude-code-skills']){
    find(q,['single']);assert.deepEqual(conditions(),['Claude Code','Skill']);
    assert.match(text(),/分类线索[^。]*单项 Skill/);assert.equal(field('联网搜索词').value,'claude code skills');
  }
  for(const q of ['给 Codex 用的技能合集','Codex skill pack','collection of agent skills for Codex','OpenAI Codex CLI skills collection']){
    find(q,['pack']);assert.deepEqual(conditions(),['Codex','Skill 合集']);
  }
  assert.deepEqual(parse('Codex 知识库 Skills'),['client:Codex','form:Skill','keyword:知识库']);
  assert.deepEqual(parse('管理 Agent Skills'),['form:Skill 管理']);
  assert.deepEqual(parse('Agent toolkit'),['form:框架与 SDK']);
  find('Codex Skills 翻译',['pack']);click('condition','翻译');assert.deepEqual(ids(),['pack','embedded']);
  find('单个 skill',['single']);find('skill索引',['links']);find('awesome-agent-skills',['links']);
  find('Skill 管理器',['manage']);find('MCP server',['mcp']);find('MCP 客户端',['client']);
  find('MCP server/客户端',['mcp','client']);find('MCP server/private',[]);assert.match(text(),/公开仓库主页/);
  for(const q of ['开发 Agent 的框架','frameworks for building AI agents']){
    find(q,['builder']);assert.deepEqual(conditions(),['开发 Agent','框架与 SDK'].sort());
  }
  find('Agent 本体',['body']);find('AGENTS.md',['instructions']);find('提示词',['prompts']);find('sub-agents',['sub']);
  for(const q of ['技能','生活技能','游戏技能','生活技能合集','游戏里用的技能包','职业技能索引','RPG 角色技能管理器',
    'life skills','game skills','GitHub Actions 工作流','GitHub Actions workflows','React hooks',
    'upskill','skillful','webhooks','codexify','CursorPosition','Clineage','AGENTS.mdx','skill.mdx','mcpserverless','Claude Codebase','User-Agent tools','myagent skillsheet'])
    assert.ok(parse(q).every(p=>!/^(?:agent|form|client):|^kind:(?:Agent Skill|MCP 服务|AI Agent|自动化工作流)/.test(p)),q);
  find('给 Codex 用的翻译技能合集，免费免注册 personal-note',[]);
  assert.equal(field('联网搜索词').value,'codex skills collection translation');
  assert.deepEqual(conditions(),['Codex','Skill 合集','翻译','免费','无需注册','personal-note'].sort());
  click('extend');assert.deepEqual(Array.from(extensions[0],p=>p.value).sort(),['Codex','Skill 合集','翻译','免费','无需注册','personal-note'].sort());
  assistant.open();find('personal-note',[]);assert.equal(field('联网搜索词').value,'');
  for(const q of ['不要安卓工具','不需要显卡的本地 AI','not free Android tools','without GPU','不要给 Agent 用的','no Codex skills']){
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
  console.log('PASS: local bilingual intent, Agent purposes, Skill forms, assistant clients, stacked costs, keyword narrowing, chips and private handoff');
} finally {w.close();}
