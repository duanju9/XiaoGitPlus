// From the site root: node android/peers-test.mjs. No network, accounts or model.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
globalThis.window = {};
globalThis.fetch = () => assert.fail('peer suggestions must stay local');
await import('../public/relations.js');
const {find, suggest, peers} = window.xgitRelations;
const projects = JSON.parse(readFileSync(new URL('../public/data.json', import.meta.url), 'utf8'));
const byId = id => projects.find(x => x.id === id);
const ids = rows => rows.map(x => x.id);
const queries = x => suggest(x).map(s => s.query);
const blank = {id:'demo/blank'};
const file = byId('localsend/localsend'), markdown = byId('microsoft/markitdown');
const skills = byId('anthropics/skills'), agents = byId('flyhero/antumi');
for (const [card, expected] of [
  [file, 'file transfer'], [markdown, 'document to markdown'], [skills, 'agent skills'],
  [agents, 'agent orchestration'], [byId('openai/codex'), 'coding agent'],
  [byId('openai/openai-agents-python'), 'agent framework'], [byId('vercel-labs/agent-browser'), 'browser automation'],
  [{...blank, desc:'A clipboard manager for Linux'}, 'clipboard manager'],
  [{...blank, topics:['music-player']}, 'music player'],
]) assert.equal(queries(card)[0], expected, card.id);
assert.ok(queries(file).includes('topic:file-sharing'));
assert.ok(queries(markdown).includes('pdf to markdown'));
assert.deepEqual(ids(peers(file, {projects:[{id:'demo/send', desc:'Share files between devices'}, {id:'demo/share', desc:'局域网文件共享'}]})), ['demo/send','demo/share']);
const weak = {...blank, lang:'Python', topics:['ai','python','ai-agents','open-source','github','web','self-hosted','android','cli','skills']};
const tainted = {...weak, title:'音乐播放器', zh:'密码管理', note:'文件传输', model:'Agent skills', readme:'OCR',
  topics:[...weak.topics,'sk-fake-credential','github_pat_ABC','private-brief','owner/project','stars:>99','音乐播放',null,{}],
  desc:'ghp_aSecret123 token=abc github_pat_foo https://bad.invalid/music-player xyz@company.example'};
for (const c of [null, {}, {id:'bad/link/path'}, weak, tainted, {...file, private:true}, {...file, hidden:true},
  {...file, visibility:'internal'}, {...blank, desc:'Not a Claude Code skill'}, {...blank, desc:'A game that helps develop soft skills'}]) {
  assert.deepEqual(suggest(c), []);
}
const mixed = {...tainted, desc:'文档转换为 Markdown。' + tainted.desc, topics:['PDF','pdf','markdown','ocr','agent-skills',...tainted.topics]};
assert.doesNotMatch(JSON.stringify(suggest(mixed)), /Secret|abc|company|github_pat|credential|brief|owner|@|https|密码|音乐|stars:/i);
for (const card of [...projects, mixed]) {
  const out = suggest(card);
  assert.equal(out.length, new Set(queries(card)).size);
  assert.ok(out.length <= 3);
  for (const {query,why} of out) {
    assert.match(query, /^(?:topic:[a-z][a-z0-9-]{1,39}|[a-z][a-z0-9]*(?: [a-z0-9]+){0,3})$/);
    assert.ok(query.length <= 48 && why.includes('公开'));
  }
}

const original = structuredClone(projects);
assert.deepEqual(ids(peers(skills, {projects})).sort(), ['openai/skills','vercel-labs/agent-skills']);
assert.ok(peers(skills, {projects}).every(x=>x.kind==='同形态' && x.level==='待核实'));
assert.deepEqual(peers(byId('openai/codex'), {projects:[agents,byId('imhuso/mira'),byId('vercel-labs/agent-skills')]}), []);
const workbenches = ids(peers(agents,{projects}));
assert.ok(workbenches.includes('imhuso/mira') && workbenches.includes('stablyai/orca'));
assert.ok(!workbenches.includes('openai/codex') && !workbenches.includes('openai/skills'));
assert.deepEqual(projects, original);
const choices = [
  {id:'docs/library', lang:'Python', desc:'Library for PDF to Markdown', topics:['pdf','markdown']},
  {id:'docs/tool', lang:'Rust', desc:'将文档批量转成 Markdown 的工具'},
  {id:'docs/opposite', lang:'Python', desc:'Markdown to PDF converter', topics:['markdown','pdf']},
  {id:'docs/manual', desc:'A tutorial for PDF to Markdown'},
  {id:'docs/list', desc:'A curated list of PDF to Markdown tools'},
  {id:'docs/awesome-pdf', desc:'PDF to Markdown'},
  {id:'docs/not', desc:'Does not convert documents to Markdown'},
  {id:'docs/off-topic', desc:'Media player', topics:['ai','python','markdown']},
];
assert.deepEqual(ids(peers(markdown)).slice(0,2),['docling-project/docling','opendatalab/MinerU']);
const generic={...markdown,id:'example/converter'};
const ranked = peers(generic,{projects:choices,focus:'document to markdown'});
assert.deepEqual(ids(ranked), ['docs/tool','docs/library','docs/manual']);
assert.deepEqual(ranked.map(v=>v.kind), ['同任务','不同层','不同层']);
assert.match(ranked[0].reason, /文档转 Markdown.*简介.*待核实/);
assert.match(ranked[1].reason, /#pdf.*开发组件/);
assert.ok(ranked.every(x => !/^(同类|平替)$/.test(x.kind)));
assert.deepEqual(peers(weak, {projects:[{...weak,id:'same/stack'}], focus:'python ai'}), []);
assert.deepEqual(peers(generic, {projects:[file], focus:'file transfer'}), []);
const pending = peers(blank, {projects:[file,markdown,skills], focus:'文件传输'});
assert.deepEqual(ids(pending), [file.id]);
assert.equal(pending[0].level, '待核实');
assert.match(pending[0].reason, /文件传输.*不能判断/);
assert.deepEqual(ids(peers(blank,{projects:[file,skills], focus:'topic:file-sharing'})), [file.id]);
const custom = peers(blank,{projects:[{id:'other/draw', desc:'A pixel art palette tool'}, {id:'other/paint', desc:'A pixel editor'}],focus:'pixel art'});
assert.deepEqual(ids(custom), ['other/draw']);
assert.doesNotMatch(custom[0].reason, /pixel art/i);
assert.deepEqual(ids(peers(blank,{proof:{desc:'剪贴板管理'}, projects:[{id:'app/clip',desc:'Clipboard manager'}]})), ['app/clip']);
assert.equal(peers({...blank,topics:['rendering','modeling']},{projects})[0].level, '待核实');

const readme = `Similar to https://github.com/Other/one
This is an alternative to https://github.com/other/two
Depends on https://github.com/other/dependency
Forked from https://github.com/other/base
Inspired by https://github.com/other/mention
Not an alternative to https://github.com/other/no
Similar to https://github.com/other/bad?token=secret
## Competitors
- Similar to https://github.com/other/rival
### 测试
同类项目：https://github.com/other/rival2
## Examples
Similar to https://github.com/other/example`;
const explicit = peers(blank, {proof:{readme}});
assert.deepEqual(ids(explicit), ['Other/one','other/two']);
assert.ok(explicit.every(x=> x.level.includes('README') && x.reason.includes('待核实')));
assert.deepEqual(ids(peers({id:'immich-app/immich'})), ['photoprism/photoprism']);
assert.equal(peers({id:'lllyasviel/Fooocus'})[0].level,'编辑线索');
assert.deepEqual(peers({id:'ollama/ollama'}), []);
assert.deepEqual(peers({id:'vim/vim'}), []);
assert.ok(find({id:'ollama/ollama'}).some(x=>x.kind === '配套'));
assert.ok(find(blank,{proof:{readme}}).some(x=>x.id === 'other/rival'));
assert.deepEqual(peers({...blank,repoId:1},{proof:{repoId:2,readme}}), []);
assert.deepEqual(peers(blank,{projects:[{id:'Other/one'}],proof:{readme:'Similar to https://github.com/Other/one'},
  describe:()=>({tags:{stage:['已归档']}})}), []);

const source = {...file, repoId:1};
const candidates = [null,{}, {id:'BAD'}, {...file,id:'LOCALSEND/LocalSend'}, {...file,id:'renamed/source',repoId:1},
  {...file,id:'other/one',private:true}, {...file,id:'other/two',archived:true}, {...file,id:'other/base'},
  {...file,id:'other/rival'}, {...file,id:'other/rival2'},
  {...file,id:'other/hidden',repoId:11}, {...file,id:'other/renamed',repoId:11}, {...file,id:'other/private',visibility:'internal'},
  {...file,id:'other/upstream'}, {...file,id:'other/downstream',fork:true}, {...file,id:'other/dependency'},
  {...file,id:'other/reused',repoId:12}, {...file,id:'other/reused',repoId:13},
  {...file,id:'other/safe',repoId:14}, {...file,id:'other/SAFE',repoId:14}, {...file,id:'other/alias',repoId:14},
];
const allowed = id => !id.toLowerCase().includes('hidden');
const params = {projects:candidates, proof:{readme, parent:'other/UPSTREAM'}, allowed, describe(x) {
  assert.ok([1,14].includes(x.repoId));
  return {tags:{kind:[x===source?'小工具':'库与组件']}, reasons:{kind:'private override'}};
}};
const safe = peers(source, params);
assert.deepEqual(ids(safe).map(id=>id.toLowerCase()), ['other/safe']);
assert.equal(safe[0].kind,'不同层');
assert.doesNotMatch(safe[0].reason, /private override/);
for (const item of [null, {id:'bad'}, {...source,private:true}, {...source,visibility:'internal'}, {...source,hidden:true}]) assert.deepEqual(peers(item,params),[]);
assert.deepEqual(peers(source, {...params,allowed:()=>false}), []);
assert.deepEqual(peers(blank,{projects:null,proof:null,focus:null}), []);
let calls=0;
const many = Array.from({length:2000}, (_,i)=>({id:`test/peer-${i}`,desc:'跨平台文件传输工具'}));
const capped = peers(file,{projects:many,describe(){calls++;return {tags:{kind:['小工具']}};}});
assert.equal(capped.length,12);
assert.ok(calls <= 25);
assert.equal(peers(blank,{proof:{readme:many.map(x=>'Similar to https://github.com/'+x.id).join('\n')}}).length,12);
console.log('PASS: local peers, safe suggestions, task and layer evidence, explicit links, focus, identity vetoes and caps');
