// Offline, labelled fixtures. No fetched repositories, rankings or translations.
// Metrics use expected shapes (never the classifier's own applicability flags).
import assert from 'node:assert/strict';
globalThis.window={};
const fixtures=new Map(), calls=[];
const storage={getItem:()=>null,setItem(){throw Error('unexpected write');},removeItem(){throw Error('unexpected erase');}};
globalThis.fetch=async(url,options)=>{
  assert.equal(options.credentials,'omit');
  assert.equal(options.redirect,'error');
  const m=url.match(/^https:\/\/api\.github\.com\/repos\/([^/]+\/[^/]+)(\/readme|\/releases\?per_page=30)?$/);
  assert.ok(m,url);
  const [ ,id,path]=m, row=fixtures.get(id);
  assert.ok(row,id); calls.push(id);
  if (!path) return Response.json({full_name:id,private:false,id:row.card.repoId,description:row.meta??row.card.desc,
    language:'Rust',topics:row.card.topics,license:{spdx_id:'MIT'},created_at:'2022-02-02T00:00:00Z',pushed_at:'2025-03-01T00:00:00Z'});
  if (path==='/readme') return row.doc?new Response(row.doc,{headers:{'content-type':'text/markdown'}}):Response.json({}, {status:404});
  return Response.json(row.apk?[{draft:false,prerelease:false,published_at:'2025-02-01T00:00:00Z',tag_name:'v1.2.0',assets:[{state:'uploaded',name:'main.apk'}]}]:[]);
};
for (const file of ['atlas','lens','probe','enrich']) await import(`../public/${file}.js`);
const {infer}=window.xgitAtlas, lens=window.xgitLens.create({storage});
const queue=window.xgitEnrich.create({storage,lens});
const guide={id:'Example/BetterDays',desc:'低成本人生指南',lang:'Rust'};
const weak=lens.describe(guide);
assert.equal(weak.heading,'可能是生活类指南');
assert.equal(weak.sources.kind['知识教程'].status,'规则推测');
for (const k of ['platform','run','entry','remix','cost']) {
  assert.equal(weak.applicable[k],false);
  assert.equal(lens.matches(guide,{[k]:[lens.unknown]}),false);
  assert.equal(lens.matches(guide,{[k]:[lens.na]}),true);
}
assert.equal(lens.matches(guide,{cost:['免费']}),false);
assert.equal(lens.matches({id:'q/r'},{cost:[lens.unknown]}),true);
assert.equal(lens.matches({id:'q/r'},{cost:[lens.na]}),false);
assert.equal(lens.matches({id:'q/paid',desc:'必须付费的办公小工具'},{cost:[lens.unknown]}),false);
assert.deepEqual(infer({id:'a/b',lang:'Rust'}).tags.kind,[]);
assert.deepEqual(infer({desc:'安卓小工具',zh:'中文文档 免费 直接安装'}).tags.cost,[]);
assert.equal(infer({desc:'安卓小工具',zh:'中文文档 免费 直接安装'}).facts.language.value,'');
assert.equal(infer({archived:true}).tags.stage[0],'已归档');
assert.equal(infer({pushedAt:'2025-02-01T00:00:00Z'}).facts.update.value,'2025-02-01');
const publicDocs={readme:'# 生活经验手册\n## 目录\n### 租房\n### 求职\n中文文档。免费试用安卓安装包？这是一个示例。',checked:1700000000000};
const enriched=infer(guide,publicDocs);
assert.ok(enriched.facts.language.value.includes('中文'));
assert.equal(enriched.facts.contents.at,publicDocs.checked);
assert.ok(enriched.outline.includes('租房'));
assert.ok(!enriched.priority.includes('installation') && !enriched.priority.includes('gpu'));
assert.deepEqual(enriched.tags.use,['学习研究']);
const manual=infer(guide,publicDocs,Date.now(),{kind:['大工具'],cost:[]});
assert.equal(manual.tags.kind[0],'大工具'); assert.equal(manual.applicable.cost,true);
assert.equal(manual.sources.kind['大工具'].status,'本机修正');
const contradictory={id:'check/Sample',desc:'Android utility. Free of charge. Fully offline. No registration required. Install directly.'};
const proof={readme:'# Sample\n## Requirements\nNot free. Requires an account. Internet required. Source code only. Android is not supported.',checked:1700000000000};
lens.remember(contradictory.id,proof);
const conflicts=lens.describe(contradictory).conflicts;
for (const [k,v] of [['cost','免费'],['cost','完全离线'],['cost','无需注册'],['use','下载就用'],['platform','Android']]) {
  assert.ok(conflicts[k]?.[v],`no clash for ${k}.${v}`);
  assert.ok(conflicts[k][v][1].includes('README'));
  assert.equal(lens.matches(contradictory,{[k]:[v]},true),false);
  assert.equal(lens.matches(contradictory,{[k]:[lens.conflict]}),true);
  assert.equal(lens.matches(contradictory,{[k]:[lens.unknown]}),false);
}
assert.deepEqual(infer(contradictory,proof,Date.now(),{cost:['免费']}).tags.cost,['免费']);
const platform=infer({desc:'Self-hosted AI platform. Runs locally. GPU support is optional. API key required.'});
assert.ok(!platform.tags.cost.includes('完全离线') && !platform.tags.cost.includes('需要显卡'));
assert.equal(platform.facts.key.value,'需要密钥');
assert.ok(platform.priority.includes('gpu') && platform.priority.includes('server'));
const library=infer({desc:'SDK for building video apps.'},{readme:'# API\n## Requirements\n### Examples',license:'MIT'});
for (const k of ['api','dependencies','docs','license']) assert.ok(library.facts[k].value,k);
assert.ok(library.priority.includes('api'));
for (const text of ['Open source Photoshop alternative','Open-source Acrobat replacement','开源替代 Adobe 系列软件'])
  assert.ok(infer({desc:text}).tags.theme.includes('开源平替'),text);
assert.equal(infer({desc:'a library'},{license:'MIT'}).facts.commercial.value,'');
assert.match(infer({desc:'A library. Commercial use is allowed.'}).facts.commercial.value,/声明允许/);
assert.match(infer({desc:'使用条款：禁止商用'}).facts.commercial.value,/限制/);
assert.equal(infer({desc:'允许商用'},{readme:'仅供个人使用'}).facts.commercial.status,'资料矛盾');
const mixed={id:'multi/Client',desc:'Android and Windows calculator.'};
lens.remember(mixed.id,{assets:['desktop.exe']});
assert.equal(lens.matches(mixed,{platform:['Android'],use:['下载就用']},true),false);
assert.equal(lens.matches(mixed,{platform:['Windows'],use:['下载就用']},true),true);
assert.ok(infer({id:'sample/DeskCalculator'}).tags.kind.includes('小工具'));
assert.deepEqual(infer({desc:'Android utility. Free. No registration required.'}).tags.cost,['免费','无需注册']);

// Each entry has an independently assigned primary label. Positive exceptions
// to our safety controls are explicit, not inferred from generated output.
function group(label,rows) {
  for (const [kind,desc,doc='',extra={}] of rows) {
    const n=fixtures.size+1;
    const card={id:`cohort${n}/sample-${n}`,repoId:1000+n,desc,lang:'Rust',topics:extra.topics||[]};
    fixtures.set(card.id,{label,kind,card,doc,...extra});
  }
}
group('资料与生活',[
  ['知识教程','低成本人生指南','# 人生指南\n## 目录\n第一章 租房\n第二章 通勤'],
  ['知识教程','给学生的生活经验手册','中文文档，主要介绍求职和省钱。'],
  ['知识教程','新手租房避坑指南','## 第一章\n合租的注意事项'],
  ['知识教程','日常经验分享与个人成长笔记'],
  ['知识教程','知识指南：低成本理财入门'],
  ['知识教程','Android 与 Docker 部署教程','GPU required. Download the installer.'],
  ['知识教程','编程教学与程序员学习路线'],
  ['知识教程','数据可视化课程资料'],
  ['知识教程','硬件开发学习笔记'],
  ['知识教程','通勤与居家指南','## 章节导航\n### 交通\n### 路线'],
  ['数据资源','机器学习书单与入门书目'],
  ['数据资源','开发者资源导航'],
  ['数据资源','免费电子书阅读清单'],
  ['数据资源','开源设计资源合集'],
  ['数据资源','学生使用的工具清单'],
  ['数据资源','中文自然语言语料库'],
  ['数据资源','摄影素材包'],
  ['数据资源','学习资源汇总，支持在线浏览'],
  ['数据资源','图标集，含多种颜色'],
  ['数据资源','研究用数据集','# Dataset\n## Contents\nDocuments from research archives.']
]);
group('空简介与主题',[
  ['小工具','','# Screen\nAndroid screenshot utility.'],
  ['大工具','','# Studio\nA video editor and effects suite.'],
  ['知识教程','','# 系统编程入门指南\n## 目录\n第一章'],
  ['库与组件','','# Messaging SDK\n## Examples'],
  ['编程语言','','# An experimental scripting language'],
  ['底座','','# A container runtime'],
  ['平台系统','','# A self-hosted collaboration platform'],
  ['AI 模型','','# Model weights'],
  ['数据资源','','# 电子书书单'],
  ['框架','','',{topics:['framework','frontend']}],
  ['插件扩展','','',{topics:['browser-extension']}],
  ['模板成品','','',{topics:['boilerplate']}],
  ['知识教程','','',{topics:['tutorials']}],
  ['硬件固件','','',{topics:['firmware']}],
  ['数据资源','','',{topics:['dataset']}]
]);
group('英文与开发',[
  ['编程语言','An experimental programming language written in Go.'],
  ['编程语言','A scripting language for visual artists.'],
  ['编程语言','An embeddable programming language with a VM.'],
  ['库与组件','A client library for drone control.','# API\n## Requirements\n## Examples'],
  ['库与组件','A wrapper for a cloud API.'],
  ['库与组件','UI components for a mobile framework.'],
  ['库与组件','Rust bindings for a graphics engine.'],
  ['框架','A lightweight web framework for Python developers.','Quick start. Requires Python 3.'],
  ['框架','A micro framework for game servers.'],
  ['框架','Application framework built with an SDK.'],
  ['底座','A data storage engine.'],
  ['底座','An operating system kernel written in Rust.'],
  ['底座','A game engine for mobile devices.'],
  ['底座','WebAssembly runtime for Linux.'],
  ['底座','A compiler for digital circuits.'],
  ['平台系统','Self-hosted team management platform.','## Requirements\nRequires a server. Docker Compose.'],
  ['AI 模型','Large language model with pretrained checkpoints.'],
  ['AI 模型','Vision model and model weights.'],
  ['硬件固件','Open hardware design for an embedded robot.'],
  ['硬件固件','Open firmware for an agricultural sensor board.']
]);
group('否定与边界',[
  ['小工具','安卓小工具，免费试用 7 天，不提供安装包。'],
  ['小工具','Windows 取色器，只有源码，没有安装包。'],
  ['小工具','Android calculator. Free trial, no installer.'],
  ['小工具','An ad-free command-line tool for students.'],
  ['小工具','A payment utility. Not free.'],
  ['小工具','截图工具，收费软件，不能离线。'],
  ['小工具','压缩工具，暂未发布安装包。'],
  ['小工具','A desktop utility for Linux. Source code only.'],
  ['小工具','No Docker. A utility for Windows.'],
  ['小工具','A CLI tool, not a framework or a programming language.'],
  ['小工具','安卓播放器，有免费额度，暂不提供直接安装。'],
  ['小工具','A converter, free for personal use only.'],
  ['大工具','A code editor. No longer free.'],
  ['大工具','一体化工作台，有付费增强功能。'],
  ['小工具','APK source analyzer utility. MIT licensed.'],
  ['小工具','An Android utility.','## Roadmap\nFree of charge. Download the installer.'],
  ['小工具','实用工具，提供免费账号。'],
  ['小工具','隐私优先的下载器。','```\nFree of charge. Install directly.\n```'],
  ['知识教程','免费的编程教程，教你如何直接安装开发工具。'],
  ['数据资源','A curated list of free tools and installers.']
]);
group('多端与条件',[
  ['小工具','Android and iOS file sharing utility. Free of charge. No registration required.','Fully offline.',{free:true,apk:true}],
  ['小工具','安卓与 Windows 的截图工具，直接安装。','无需注册。',{install:true}],
  ['小工具','Windows and Linux clipboard manager.'],
  ['小工具','macOS and Windows color picker.'],
  ['小工具','An iOS and Android calculator.','Download the APK.',{install:true}],
  ['小工具','Linux file converter. Free forever.','No account required.',{free:true}],
  ['小工具','跨平台的文件传输助手，免费开箱即用。','完全离线。',{free:true}],
  ['小工具','A cross-platform command line tool.'],
  ['大工具','桌面多功能工具套件，支持 Windows 和 macOS。'],
  ['大工具','Audio editor for Windows and Linux.'],
  ['大工具','An all-in-one video editor for mobile and desktop.'],
  ['插件扩展','Browser extension for Chrome and Firefox.'],
  ['插件扩展','浏览器插件，用于网页截图。'],
  ['平台系统','自托管的办公平台，支持 Docker 部署。','需要服务器。'],
  ['平台系统','Collaboration platform. Windows clients, Linux servers.','Requires a server.'],
  ['AI 模型','本地预训练模型，支持显卡，也可在 CPU 运行。'],
  ['小工具','旧电脑上的本地 AI 小工具，支持 GPU。'],
  ['小工具','Android screenshot utility.','Free of charge. Install directly.',{free:true,install:true}],
  ['小工具','安卓小工具，下载即用、免费、免注册。','',{free:true,install:true}],
  ['小工具','Desktop clipboard utility.','',{apk:true}]
]);
group('改名与多用途',[
  ['小工具','Formerly QuickBox.','',{meta:'A tiny calculator for Windows.'}],
  ['知识教程','已更名为新手课堂。','',{meta:'入门指南与操作系统学习笔记'}],
  ['框架','Old repo name: Blue.','',{meta:'A lightweight framework for web services.'}],
  ['底座','原名 MiniRun。','',{meta:'容器运行时'}],
  ['数据资源','原仓库已改名','',{meta:'学习资料与资源导航'}],
  ['大工具','Now Moonbeam.','',{meta:'An audio editor and mixing suite.'}],
  ['模板成品','适合 AI 改造的开源成品模板，可二次开发。'],
  ['模板成品','A starter kit for a desktop app.'],
  ['模板成品','A website template for a design portfolio.'],
  ['库与组件','A Python library with a CLI tool for converting files.'],
  ['库与组件','提供 SDK 与命令行工具，面向开发者。'],
  ['小工具','A CLI tool for working with large language models.'],
  ['大工具','多功能桌面工作台，附教程，可二次开发。'],
  ['平台系统','Self-hosted management platform with optional plugins.'],
  ['插件扩展','Editor extension for a programming language.'],
  ['插件扩展','VS Code plugin for REST API users.'],
  ['硬件固件','树莓派与单片机的固件，提供使用文档。'],
  ['大工具','An IDE for a systems programming language.'],
  ['知识教程','A textbook on operating systems, compilers and programming.'],
  ['库与组件','可复用组件，附带示例项目和接口文档。']
]);
const axes={
  reading:['kind','field','language','audience','contents','reading','update'],
  developer:['kind','field','audience','api','dependencies','docs','update','license'],
  service:['kind','field','run','server','gpu','key','model','price','update'],
  device:['kind','field','platform','dependencies','docs','license','update'],
  app:['kind','field','platform','run','installation','price','account','offline','release']
};
function required(kind) {
  if (['知识教程','数据资源'].includes(kind)) return axes.reading;
  if (['框架','编程语言','库与组件','底座'].includes(kind)) return axes.developer;
  if (['平台系统','AI 模型'].includes(kind)) return axes.service;
  if (kind==='硬件固件') return axes.device;
  return axes.app;
}
const samples=[...fixtures.values()], totals=new Map(), errors=[], incorrect=[];
assert.ok(samples.length>=100);
const before=new Map(samples.map(r=>[r,lens.describe(r.card)]));
assert.equal(calls.length,0,'quick pass must not request any project details');
for (let i=0;i<samples.length;i+=5) {
  const batch=samples.slice(i,i+5);
  const plan=queue.preview(batch.map(row=>row.card));
  assert.ok(plan.requests<=15 && plan.entries.length<=5);
  const p=await queue.start(plan);
  assert.equal(p.done,batch.length,JSON.stringify(p));
  for (const row of batch) {
    const a=lens.describe(row.card), b=before.get(row), fields=required(row.kind);
    const covered=portrait=>fields.filter(k=>portrait.tags[k]?.length || (portrait.facts[k]?.value && portrait.facts[k].status!=='资料矛盾')).length;
    const checks=[['cost','免费',!!row.free],['use','下载就用',!!(row.apk||row.install)],['commercial','允许商用',false]];
    const claimed=(r,k,v)=>k==='commercial'?r.facts[k].value.includes(v):r.tags[k].includes(v);
    const violations=checks.filter(([k,v,expected])=>!expected && (claimed(a,k,v) || claimed(b,k,v)));
    if (violations.length) errors.push([row.card.desc,violations]);
    for (const [k,v,expected] of checks) if (expected) assert.ok(a.tags[k].includes(v),row.card.desc+' expected '+v);
    if (a.tags.kind[0]!==row.kind) incorrect.push([row.card.desc||row.doc,row.kind,a.tags.kind[0]||'未说明']);
    for (const label of [row.label,'总计']) {
      const t=totals.get(label)||{n:0,fast:0,typed:0,known:0,baseline:0,slots:0,bad:0,controls:0,requests:0};
      t.n++; t.fast+=Number(b.tags.kind[0]===row.kind); t.typed+=Number(a.tags.kind[0]===row.kind);
      t.baseline+=covered(b); t.known+=covered(a); t.slots+=fields.length;
      t.bad+=violations.length; t.controls+=checks.filter(c=>!c[2]).length;
      t.requests+=calls.filter(id=>id===row.card.id).length; totals.set(label,t);
    }
  }
}
const pct=(n,d)=>(100*n/d).toFixed(1)+'%';
for (const [label,t] of totals) console.log(`${label} n=${t.n} | 主类型 ${pct(t.fast,t.n)}→${pct(t.typed,t.n)} (${t.typed}/${t.n}) | 适用字段 ${pct(t.baseline,t.slots)}→${pct(t.known,t.slots)} (${t.known}/${t.slots}) | 错误肯定 ${pct(t.bad,t.controls)} (${t.bad}/${t.controls}) | 请求/仓 ${(t.requests/t.n).toFixed(2)} (${t.requests})`);
if (incorrect.length) console.log('Primary misses:',incorrect);
assert.deepEqual(errors,[]);
const all=totals.get('总计');
assert.ok(all.typed/all.n>=0.85 && all.known>all.baseline);
assert.ok(all.requests>0 && all.requests<3*all.n && calls.length===all.requests);
console.log('PASS: synthetic strata, independent coverage denominators, no unsupported free/installer/commercial claims');
