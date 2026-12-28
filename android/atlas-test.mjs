// Offline regression suite. No DOM, account, remote services or build tree.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

globalThis.window = {};
await import('../public/atlas.js');
const {defs, infer} = window.xgitAtlas;
const axes = 'kind field use audience platform run entry cost stage theme remix agent form client'.split(' ');
assert.deepEqual(Object.keys(defs), axes);
const now = Date.parse('2026-06-01T00:00:00Z');
const when = days => new Date(now - days * 86400000).toISOString();
const release = (tag, days) => ({tag, at:when(days)});
const hits = {}, failures = [];
let checks = 0;
for (const key of axes) {
  hits[key] = new Set();
  assert.match(defs[key].label, /[\u3400-\u9fff]/);
  assert.equal(new Set(defs[key].options).size, defs[key].options.length);
}

function portrait(x, proof) {
  const {tags, reasons} = infer(x, proof, now);
  assert.deepEqual(Object.keys(tags), axes);
  assert.deepEqual(Object.keys(reasons), axes);
  for (const key of axes) {
    assert.deepEqual(Object.keys(reasons[key]), tags[key]);
    for (const tag of tags[key]) {
      assert.ok(defs[key].options.includes(tag), `${key} 未约定选项：${tag}`);
      const why = reasons[key][tag];
      assert.match(why, /[\u3400-\u9fff]/);
      assert.doesNotMatch(why, /[<>\p{Cc}\p{Cf}]|https?:|fake-secret/iu);
      assert.ok(why.length <= 100, why);
      hits[key].add(tag);
    }
  }
  checks++;
  return {tags, reasons};
}

// Report all mismatches together, so one uncertain case can't hide another.
function check(card, yes, no = {}, proof) {
  const x = typeof card === 'string' ? {desc:card} : card;
  const p = portrait(x, proof);
  const note = (key, msg) => failures.push(`${x.id || x.desc || x.zh || 'proof'}: ${key} ${msg}，实际 ${JSON.stringify(p.tags[key])}`);
  for (const [key, wanted] of Object.entries(yes)) {
    if (wanted === '' && p.tags[key].length) note(key, '应为空');
    for (const v of wanted.split('|').filter(Boolean)) {
      if (!p.tags[key].includes(v) || (key === 'kind' && p.tags[key][0] !== v)) note(key, '缺少 ' + v);
    }
  }
  for (const [key, banned] of Object.entries(no)) {
    for (const v of banned.split('|')) if (p.tags[key].includes(v)) note(key, '不应有 ' + v);
  }
  return p;
}

for (const x of [null, undefined, {}, {id:'a/b', title:null, zh:{}, desc:[], lang:'Python', topics:42, stars:999999},
  {id:'test/plain', lang:'Kotlin', branch:'android', homepage:'https://example.org/online', privateNote:'免费'},
  {id:'android/blank', lang:'Swift', topics:['javascript','kotlin','dart','rust','java','swift','typescript']}]) {
  const {tags} = portrait(x, {lang:'HTML', license:'MIT', stars:2000000, readme:null, assets:{}, releases:'bad'});
  assert.deepEqual(Object.values(tags).flat(), []);
}

const apk = {assets:['client-2.0.apk']};
const direct = {platform:'Android', kind:'小工具', cost:'免费|无需注册', use:'下载就用', run:'原生应用'};
check('Small Android file transfer utility. Free of charge. No registration required.', direct, {}, apk);
check('Android, iOS and Windows file sharing app. Free and open source. No account required.',
  {...direct, platform:'Android|iOS|Windows'}, {}, apk);
check('安卓无需注册无需密钥完全离线免费开箱即用的截图小工具',
  {...direct, cost:'免费|无需注册|无需密钥|完全离线', entry:'开箱即用', run:'原生应用|本地离线'}, {}, apk);
check('An Android translation utility, free forever, no login or account required.', direct, {}, apk);
check('Small Android file transfer utility. Build from source.', {kind:'小工具',platform:'Android',field:'效率'}, {use:'下载就用',cost:'免费'});
check('安卓小工具，必须从源码编译，不提供安装包。', {kind:'小工具'}, {use:'下载就用'});
check('An Android utility with prebuilt binaries. Free of charge. No account required.',direct);
check('Open-source file sharing app. MIT licensed.', {kind:'小工具', cost:''}, {}, {license:'MIT'});
check('A free trial of an ad-free, open-source utility. No GPU required. Not available on Android.',
  {kind:'小工具', cost:'', platform:''});
check('Windows only. Not a programming language, not a framework. A tiny CLI tool. No Docker, no web app.',
  {platform:'Windows', kind:'小工具', run:'命令行'}, {run:'Docker|网页应用', platform:'浏览器', use:'部署使用'});
check('不支持安卓，不能离线，不是免费软件。无需服务器，不需要显卡。不提供 Docker 部署。',
  {platform:'', run:'', cost:'', use:''});
check('Android is not supported. Windows coming soon. Available on Linux. GPU support is optional.',
  {platform:'Linux', cost:''}, {platform:'Android|Windows'});
check('A paid app. Registration required. API key required. Online only.',
  {entry:'需要配置'}, {cost:'免费|无需注册|无需密钥|完全离线'});
check({desc:'Source code for the web.', lang:'JavaScript', topics:['typescript','react','swift','flutter']},
  {kind:'', platform:'', run:'', cost:''});
check('English guide to compilation.', {platform:'', run:''}, {}, {assets:['source.tar.gz','release.apk.sha256','debug.apk','<script>.exe']});

for (const [desc, kind] of [
  ['An experimental systems programming language written in Rust.', '编程语言'],
  ['A small operating system kernel written in C.', '底座'],
  ['A Python web framework for building APIs.', '框架'],
  ['A component library for the Rust programming language.', '库与组件'],
  ['Self-hosted team management platform with optional plugins.', '平台系统'],
  ['All-in-one video editor and effects suite.', '大工具'],
  ['跨平台的单文件剪贴板小工具，基于前端框架编写的应用', '小工具'],
  ['A browser extension for a video editor.', '插件扩展'],
  ['Pretrained large language model and model weights.', 'AI 模型'],
  ['A dataset for machine learning research.', '数据资源'],
  ['AI 改造的开源成品模板，适合独立开发者。', '模板成品'],
  ['A textbook on embedded firmware and operating systems.', '知识教程'],
  ['Open hardware and firmware for an ESP32 microcontroller.', '硬件固件'],
  ['A community profile readme.', '其他']
]) check(desc, {kind});
check({lang:'Go', desc:'CLI tool for training large language models using a Python framework.'},
  {kind:'小工具', run:'命令行'}, {kind:'编程语言|框架|AI 模型'});
for (const stars of [0, 900000]) {
  check({stars, desc:'A tiny cross-platform file sharing utility.'}, {kind:'小工具', stage:'', platform:''});
  check({stars, desc:'A suite of modular desktop utilities.'}, {kind:'大工具', stage:'', remix:'模块扩展'});
}

check('Android 与 Docker 部署教程，给学生看的编程教材',
  {kind:'知识教程', audience:'学生与教师', use:'学习研究', run:'', platform:'', entry:''});
check('A curated list of design resources and icons.', {kind:'数据资源', use:'获取资源|寻找灵感', audience:'设计师'});
check('租房生活经验与阅读书单', {kind:'知识教程',field:'生活|阅读',platform:'',cost:''});
check('A browser extension for viewing video subtitles.',
  {kind:'插件扩展', platform:'浏览器', run:'浏览器插件', audience:'音视频工作者'}, {run:'网页应用'});
check('VS Code plugin for database developers.', {kind:'插件扩展', field:'数据', audience:'程序员', entry:'面向开发者'}, {run:'浏览器插件'});
check('A JavaScript SDK for the REST API client.',
  {kind:'库与组件', use:'集成使用', platform:'', run:''}, {use:'部署使用'});
check('Dashboard for NAS. Self-hosted web app. Docker Compose. REST API server. Requires a server. GPU required. Pay per request. Paid upgrade.',
  {use:'部署使用', audience:'服务器与 NAS 玩家', platform:'服务器|NAS|浏览器', run:'网页应用|API 服务|Docker',
    entry:'需要部署', cost:'需要服务器|需要显卡|按量付费|付费增强', theme:'自建服务'}, {use:'打开就用'});
check('单片机和树莓派上的开源硬件固件。', {kind:'硬件固件', platform:'单片机|树莓派', audience:'硬件玩家', remix:'底层研发'});
check('无需安装，浏览器里直接使用的在线工具。', {platform:'浏览器', run:'网页应用', use:'打开就用', audience:'普通用户'});
check('个人独立开发的隐私优先本地 AI 工具，旧电脑也能运行。',
  {theme:'一人开发|隐私优先|老设备复活', field:'人工智能|安全', audience:'AI 爱好者', run:'本地离线'}, {cost:'完全离线|免费'});
check('Adobe 软件的开源平替，批量处理办公文档，带实时翻译黑科技。',
  {theme:'开源平替|效率神器|黑科技', field:'办公|效率', audience:'办公人员'});
check('适合独立开发者的 AI 改造开源成品模板，一键部署，替换图标即可。',
  {kind:'模板成品', theme:'AI 改造|一键部署', use:'改造使用', audience:'独立开发者', remix:'直接换皮'});
check('A starter kit for a web app.', {kind:'模板成品', remix:'简单改造'});
check('Self-hosted collaboration platform for enterprise teams.', {kind:'平台系统', audience:'企业与团队', remix:'深度定制'});
check('An experimental desktop app for content creators.', {stage:'实验', audience:'内容创作者'});
check('Local-first AI tool. No API key required. Fully offline. Privacy-first.',
  {cost:'无需密钥|完全离线', run:'本地离线', theme:'隐私优先'}, {theme:'AI 改造|一人开发'});
check('A productivity app', {platform:'Android|iOS|Windows|Linux|macOS', use:'下载就用'}, {},
  {assets:['app.apk','app.ipa','app.MSI','app.AppImage','app.dmg']});

const mature = {
  pushed:when(3), created:when(1200), releases:[release('v1.3',4), release('v1.2',96), release('v1.1',180)],
  readme:'# Installation\n' + 'Usage: run the desktop application, then select files to convert. '.repeat(4)
};
const sample = {id:'org/sample', desc:'A tiny desktop app for converting files.', stars:100};
check(sample, {stage:'成熟', theme:'冷门宝藏'}, {}, mature);
check(sample, {stage:'成长'}, {}, {...mature, created:when(230)});
check(sample, {stage:'已归档'}, {theme:'冷门宝藏'}, {...mature, archived:true});
check(sample, {stage:'萌芽'}, {}, {created:when(12), pushed:when(3), releases:[]});
check(sample, {stage:'长期沉寂'}, {}, {created:when(1500), pushed:when(800)});
check(sample, {}, {stage:'长期沉寂'}, {created:when(1500), pushed:when(800), releases:[release('v1.1',10)]});
check('This project is in maintenance mode.', {stage:'维护'});
check('Work in progress.', {stage:'开发中'});
for (const proof of [{stars:500000}, {readme:'Stable project. Installation and usage.'}, {created:when(1700)},
  {releases:mature.releases}, {pushed:when(3)}, {...mature, releases:[release('v1',1), release('v1',60)]},
  {...mature, releases:[release('v1',1), release('v3',1)]}, {...mature, created:'bad'}, {...mature, pushed:when(-100)}]) {
  check(sample, {}, {stage:'成长|成熟'}, proof);
}

// The primary type answers what a repository IS. Form is multi-valued: a
// larger product can also ship a skill. Neither is an installation guarantee.
check('A Claude Code skill for PDF review.',{kind:'Agent Skill',form:'Skill|单项 Skill',client:'Claude Code',agent:'给 Agent 用',use:'集成使用'},
  {form:'Skill 合集',agent:'Agent 本体|开发 Agent',use:'下载就用',cost:'免费|无需密钥'});
check('A collection of Agent Skills for Codex.',{kind:'Agent Skill',form:'Skill|Skill 合集',client:'Codex'}, {form:'单项 Skill|Skill 索引'});
check('给智能体用的技能合集',{kind:'Agent Skill',form:'Skill 合集',agent:'给 Agent 用'});
check('供 Agent 调用的 Skill',{kind:'Agent Skill',form:'Skill',agent:'给 Agent 用'});
check('Claude Code 技能管理器',{kind:'小工具',form:'Skill 管理',agent:'运行与管理'},{form:'Skill',agent:'给 Agent 用'});
check('A curated list of Claude Code skills and links.',{kind:'数据资源',form:'Skill 索引',agent:'学习与索引'}, {form:'Skill|Skill 合集',agent:'给 Agent 用'});
check('How to create agent skills for Codex: a tutorial',{kind:'知识教程',agent:'学习与索引'}, {form:'Skill',agent:'给 Agent 用'});
check('Agent Skills',{kind:'Agent Skill',form:'Skill'},{form:'单项 Skill|Skill 合集'});
check('A CLI tool that includes an optional Claude Code skill.',{kind:'小工具',form:'Skill',client:'Claude Code'});
check('MCP server for Claude Desktop',{kind:'MCP 服务',form:'MCP 服务端',agent:'给 Agent 用',client:'Claude Desktop'}, {form:'MCP 客户端',agent:'Agent 本体',use:'部署使用'});
check('An MCP client for connecting to MCP servers',{kind:'小工具',form:'MCP 客户端'},{form:'MCP 服务端',agent:'给 Agent 用'});
check('MCP SDK for building servers',{kind:'库与组件',form:'MCP SDK',agent:'开发 Agent'}, {form:'MCP 服务端',agent:'给 Agent 用'});
check('给 Agent 用的工具',{form:'Agent 工具',agent:'给 Agent 用'},{agent:'Agent 本体'});
check('An AI agent framework for building multi-agent systems',{kind:'框架',form:'框架与 SDK',agent:'开发 Agent'},{agent:'Agent 本体|给 Agent 用'});
check('A coding agent for software development',{kind:'AI Agent',agent:'Agent 本体'},{agent:'给 Agent 用|开发 Agent'});
check('Agent memory layer',{form:'记忆与检索',agent:'运行与管理'},{agent:'Agent 本体'});
check('AI Agent evaluation and observability platform',{form:'评测与观测',agent:'开发 Agent'},{agent:'Agent 本体'});
check('Execution sandbox for AI agents',{form:'执行沙箱',agent:'运行与管理'},{agent:'Agent 本体'});
check('A plugin for OpenClaw',{form:'Agent 插件',client:'OpenClaw',agent:'给 Agent 用'});
check('Subagents for Claude Code',{form:'子代理',client:'Claude Code'});
check('Hooks for Claude Code and OpenCode',{form:'Hooks',client:'OpenCode|Claude Code'});
check('System prompt templates',{kind:'提示词与规则',form:'提示词'},{form:'Skill',agent:'Agent 本体'});
check('Cursor rules for React',{form:'指令规则',client:'Cursor',agent:'给 Agent 用'},{form:'Skill'});
check('Dify workflow templates',{kind:'自动化工作流',form:'工作流'},{form:'Skill'});
for (const client of ['Gemini CLI','GitHub Copilot','Windsurf','Cline'])
  check('A skill for '+client, {kind:'Agent Skill',form:'Skill',client});

const builtIn = JSON.parse(readFileSync(new URL('../public/data.json', import.meta.url), 'utf8'));
const examples = new Map([
  ['localsend/localsend','小工具'], ['microsoft/PowerToys','大工具'], ['microsoft/markitdown','小工具'],
  ['blender/blender','大工具'], ['immich-app/immich','平台系统'], ['airwindows/airwindows','插件扩展'],
  ['AtsushiSakai/PythonRobotics','知识教程'], ['ZitaoTech/Hackberry-Pi_Zero','硬件固件'],
  ['PrismarineJS/mineflayer','库与组件'], ['Comfy-Org/ComfyUI','大工具'],
  ['anthropics/skills','Agent Skill'], ['openai/skills','Agent Skill'], ['vercel-labs/agent-skills','Agent Skill'],
  ['travisvn/awesome-claude-skills','数据资源'], ['github/github-mcp-server','MCP 服务'],
  ['openai/codex','AI Agent'], ['openai/openai-agents-python','库与组件'], ['vercel-labs/agent-browser','小工具']
]);
let typed = 0;
const coverage = Object.fromEntries(axes.map(key => [key, 0]));
for (const x of builtIn) {
  const p = check(x, examples.has(x.id) ? {kind:examples.get(x.id)} : {});
  examples.delete(x.id);
  if (p.tags.kind.length) typed++;
  for (const key of axes) coverage[key] += Number(!!p.tags[key].length);
  if (x.id === 'localsend/localsend') {
    assert.match(p.reasons.kind['小工具'], /本地编辑/);
    assert.ok(!p.tags.cost.includes('免费'));
    assert.ok(p.tags.theme.includes('开源平替'));
  }
  if (x.id === 'CodeEditApp/CodeEdit') assert.deepEqual(p.tags.platform, ['macOS']);
}
assert.equal(examples.size, 0);
assert.ok(typed >= builtIn.length * 0.9);
const dirty = Object.freeze({id:'__proto__', desc:'<img src=x onerror=fake-secret>免费' + 'a'.repeat(100000),
  topics:Object.freeze([{},1,null, ...Array(50000).fill('x')]), lang:1, cat:{}, stars:Infinity});
const proof = Object.freeze({readme:'https://bad.example/fake-secret\n' + '<'.repeat(250000), desc:42,
  releases:[null,{}, {tag:{},at:NaN}], assets:[null,'path/fake.apk',{},'bad\u0000.apk.sha1'], archived:'yes'});
const start = performance.now();
const first = portrait(dirty, proof);
assert.deepEqual(portrait(dirty, proof), first);
assert.ok(!first.tags.stage.length && !first.tags.platform.length);
assert.ok(performance.now() - start < 8000, 'bounded dirty-input check');
const missing = axes.flatMap(k => defs[k].options.filter(v => !hits[k].has(v)).map(v => `${k}.${v}`));
console.log(`Atlas: ${checks} portraits; built-in coverage (${builtIn.length}):`, coverage);
assert.deepEqual(failures, []);
assert.deepEqual(missing, []);
console.log('PASS: offline Atlas, all dimensions/options, evidence, negation, lifecycle, scope, assets, malformed inputs');
