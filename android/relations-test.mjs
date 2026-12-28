// Run from the site root: node android/relations-test.mjs. No build or network.
import assert from 'node:assert/strict';
globalThis.window = {};
globalThis.fetch = () => assert.fail('local graph must not fetch');
await import('../public/relations.js');
const {find} = window.xgitRelations;
assert.deepEqual(Object.keys(window), ['xgitRelations']);
const root = Object.freeze({id:'demo/Reader'});
const read = (readme, parent) => find(root, {proof:{readme, parent}});
const link = '[Core](https://github.com/Some-org/core.js)';
const ids = edges => edges.map(e => e.id);

for (const [phrase, kind, direction] of [
  ['This project depends on @.', '依赖', '本项目依赖对方'],
  ['- **Dependencies:** @', '依赖', '本项目依赖对方'],
  ['本项目依赖于@。', '依赖', '本项目依赖对方'],
  ['@ depends on this project.', '依赖', '对方依赖本项目'],
  ['Reader is built on top of @.', '基于', '本项目基于对方'],
  ['本项目基于 @ 二次开发。', '基于', '本项目基于对方'],
  ['Forked from @', '衍生', '本项目衍生自对方'],
  ['This is a fork of @.', '衍生', '本项目衍生自对方'],
  ['与@配套使用。', '配套', '配套使用'],
  ['Works with @.', '配套', '配套使用'],
  ['This is an open-source alternative to @.', '平替', '本项目可作为对方'],
  ['本项目是@的开源平替。', '平替', '本项目可作为对方'],
  ['A plugin for @', '插件', '本项目是对方'],
  ['插件：@', '插件', '对方是本项目'],
  ['This is a lite version of @', '精简版', '本项目是对方'],
  ['精简版：@', '精简版', '对方是本项目'],
  ['本项目是 @ 的移动版', '移动版', '本项目是对方'],
  ['Mobile app: @', '移动版', '对方是本项目'],
  ['同类项目：@', '同类', '同类项目'],
]) {
  const edges = read(phrase.replace('@', link));
  assert.deepEqual(ids(edges), ['Some-org/core.js'], phrase);
  assert.equal(edges[0].kind, kind, phrase);
  assert.equal(edges[0].level, '来源明确');
  assert.ok(edges[0].reason.includes('README') && edges[0].reason.includes(direction), phrase);
}
assert.deepEqual(ids(read('Based on <https://github.com/a/b.git>\r\n依赖：https://github.com/Org/.github/')), ['a/b','Org/.github']);
const parent = read(`Depends on ${link}\nForked from https://github.com/DEMO/reader`, 'some-org/Core.JS');
assert.deepEqual(ids(parent), ['some-org/Core.JS']);
assert.equal(parent[0].kind, '衍生');
assert.equal(parent[0].level, '来源明确');
assert.match(parent[0].reason, /GitHub.*父仓库/);

for (const id of [null, {}, 3, '', 'bad', 'bad/a/b', 'user/..', 'user/.', 'user/foo.git', 'a_/b', '-a/b',
  'a--z/b', 'a-/b', 'a/%2e', 'a/a?b', 'a/a#b', 'a/<b>', 'a/b\n', 'a/中', 'a/b\\c', 'a'.repeat(40) + '/b', 'a/' + 'b'.repeat(101)]) {
  assert.deepEqual(read('', id), []);
  assert.deepEqual(find({id}, {proof:{parent:'real/repo'}}), []);
}
for (const url of [
  'http://github.com/a/b', '//github.com/a/b', 'https://github.com.evil.test/a/b', 'https://evil.test/https://github.com/a/b',
  'https://www.github.com/a/b', 'https://github.com@outside.test/a/b', 'https://outside.test@github.com/a/b',
  'https://github.com:443/a/b', 'https://github。com/a/b', 'https://github.com./a/b', 'https://github.com\\evil/a/b',
  'https://github.com/a/b/../evil', 'https://github.com/a/b/.', 'https://github.com/a/..', 'https://github.com/a/./b',
  'https://github.com/a/b%2f..', 'https://github.com/a/%62', 'https://github.com/a/b\\extra', 'https://github.com/a/b//',
  'https://github.com/a/b#readme', 'https://github.com/a/b?token=secret', 'https://github.com/a/b/issues',
  'https://github.com/a/b/blob/main/readme', 'https://github.com/a/b\u202efoo', 'https://github.com/a/b\t.evil',
  'https://github.com/topics/music', 'https://github.com/sponsors/me', 'https://github.com/orgs/example',
  'https://github.com/a/' + 'z'.repeat(101), 'javascript:alert(1)', 'data:text/html,https://github.com/a/b',
]) {
  assert.deepEqual(read(`Depends on ${url}`), [], url);
  assert.deepEqual(read(`Depends on [Core](${url})`), [], url);
}
for (const phrase of [
  '@', 'See also @', 'Thanks to @', 'Inspired by @', 'A tool using @', 'For example: Based on @',
  'OtherApp depends on @', 'The installer requires @', 'May depend on @', 'It is not based on @',
  'Not a fork of @', 'No longer depends on @', 'Does not work with @', 'Depends on @? No.',
  'Not\nbased on @', '本项目不再依赖@', '本项目不是@的插件', '无需安装@', '项目基于示例：@', '仅作参考：@',
  'This is not\na fork of @', '插件示例：@', '安装示例：\n依赖 @', 'npm install @', 'git clone @',
  '    Based on @', '\tBased on @', '`Based on @`', '> Based on @', '~~Based on @~~',
  '```md\nBased on @\n```', '~~~bash\nDepends on @\n~~~', '<!--\nDepends on @\n-->',
  '<pre>\nBased on @\n</pre>', '## Examples\n### Library\nDepends on @', '## 安装\n依赖 @',
  'This plugin is for [A](https://github.com/a/a), which depends on @', 'Depends on !@',
  'Based on [![badge](https://shields.io/image.svg)](https://github.com/a/b)',
  'Based on [badge](https://github.com/a/b)', 'Based on [wrong/project](https://github.com/a/b)',
  '<a href="https://github.com/a/b">Based on @</a>', 'Based on @ <script>alert(1)</script>',
]) assert.deepEqual(read(phrase.replace('@', link)), [], phrase);
assert.deepEqual(ids(read(`## 安装\n依赖 ${link}\n## 设计\n基于 ${link}`)), ['Some-org/core.js']);

const ollama = {id:'Ollama/OLLAMA'};
const curated = find(ollama);
assert.ok(ids(curated).includes('open-webui/open-webui'));
assert.ok(curated.every(e => e.level === '编辑线索' && e.kind === '配套'));
assert.equal(find({id:'huggingface/lerobot'})[0].kind, '依赖');
assert.equal(find({id:'lllyasviel/Fooocus'})[0].kind, '平替');
assert.equal(find({id:'PrismarineJS/mineflayer'})[0].kind, '插件');
const upgraded = find(ollama, {proof:{readme:'Works with https://github.com/Open-WebUI/open-webui'}});
assert.equal(upgraded[0].level, '来源明确');
assert.equal(upgraded.length, curated.length);

const player = {id:'org/music', topics:['music-player','music','open-source'], lang:'Kotlin'};
const projects = [
  {...player, id:'ORG/MUSIC'}, {...player, id:'org/hidden'}, {...player, id:'org/../bad'},
  {...player, id:'org/private', private:true}, {...player, id:'org/internal', visibility:'internal'},
  {id:'other/shared', desc:'Audio player', topics:['music','music-player','<script>']},
  {id:'other/SHARED', desc:'音乐播放器'}, {id:'other/zh', title:'一款轻量音乐播放器'},
  {id:'other/unrelated', lang:'Kotlin', topics:['android','open-source','music','music']},
  {id:'other/library', topics:['music-player','music']}, {id:'other/unknown', topics:[null,{},'bad<svg>']}, null,
];
const before = structuredClone({player, projects});
const allowed = id => !/hidden|open-webui/i.test(id);
const describe = card => {
  assert.ok(allowed(card.id) && !card.private && !card.visibility);
  return {tags:{kind:[card.id === 'other/library' ? '库与组件' : '小工具'], field:['音视频'], use:['下载就用']},
    reasons:{kind:{小工具:'not-for-display'}}};
};
const local = find(player, {projects, describe, allowed, proof:{parent:'ORG/HIDDEN', readme:'Depends on https://github.com/org/HIDDEN'}});
assert.deepEqual(ids(local), ['other/shared','other/zh']);
assert.ok(local.every(e => e.kind === '同类' && e.level === '相似候选' && e.reason.includes('音乐播放')));
assert.match(local[0].reason, /#music/);
assert.doesNotMatch(JSON.stringify(local), /https?:|script|not-for-display|[<>]/i);
assert.deepEqual({player, projects}, before);
assert.ok(find(ollama, {allowed}).every(e => allowed(e.id)));
assert.deepEqual(find(player, {projects, allowed:() => false, proof:{parent:'org/up'}}), []);
assert.deepEqual(find({id:'org/private', private:true}, {projects}), []);
assert.deepEqual(find(undefined), []);
assert.deepEqual(find(root, {proof:null, projects:null}), []);
assert.deepEqual(find(root, {projects}), []);
const weak = {lang:'Python', topics:['python','ai','android','open-source','command-line','web-app']};
assert.deepEqual(find({...root,...weak}, {describe, projects:[{id:'org/other', ...weak}]}), []);
const similar = [{id:'org/peer', topics:['rag','vector-search']}];
assert.deepEqual(ids(find(root, {proof:{topics:['RAG','vector-search']}, projects:similar})), ['org/peer']);
assert.deepEqual(find({...root, topics:['vector-search']}, {projects:similar}), []);
assert.deepEqual(ids(find({...root, topics:['vector-search']}, {projects:similar, describe})), ['org/peer']);

const many = Array.from({length:2000}, (_,i) => ({id:`test/peer-${i}`, topics:player.topics}));
let calls = 0;
const bounded = find(player, {projects:many, describe:card => {calls++; return describe(card);}});
assert.equal(bounded.length, 4);
assert.ok(calls <= 25);
const full = read(many.map(p => 'Requires https://github.com/' + p.id).join('\n'), 'org/parent');
assert.equal(full.length, 12);
assert.equal(full[0].id, 'org/parent');
const partial = '\nBased on https://github.com/o/repo';
assert.deepEqual(read('x'.repeat(96000 - partial.length) + partial + '/issues'), []);
console.log('PASS: local project graph, directional README and parent, strict URLs, editorial hints, bounded candidates and blocking');
