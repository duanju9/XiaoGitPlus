// Run from site/: node android/knowledge-test.mjs. No staged assets, network, bridge or model required.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {JSDOM} = createRequire(new URL('../.android-build/tests/package.json', import.meta.url))('jsdom');
const dom = new JSDOM('<body></body>', {url: 'https://appassets.androidplatform.net/', runScripts: 'outside-only'});
const w = dom.window, d = w.document, key = 'xgit.knowledge.v1';
const errors = [], network = [], visits = [], files = [], clicks = [];
w.addEventListener('error', e => errors.push(e.message));
w.fetch = (...args) => { network.push(args); throw Error('Unexpected network'); };
w.XGitBridge = {request: (...args) => network.push(args)};
d.addEventListener('click', e => clicks.push(e.target.textContent));
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
w.eval(readFileSync(new URL('../public/knowledge.js', import.meta.url), 'utf8'));
const source = [
  {kind:'收藏', id:'team/demo', title:'Lingua', text:'Android translator', at:0, status:'在使用'},
  {kind:'试用', id:'team/voice', title:'Whisper', text:'音频转写', at:1720000000000},
  {kind:'报告', id:'team/llm', title:'Local LLM', text:'隐私优先', at:1720000001000},
  {kind:'离线', id:'team/ocr', title:'<img src=x>', text:'OCR\n![图](https://invalid.invalid/tracker)', at:1720000002000},
  ...Array.from({length:19}, (_, i) => ({kind:'问答', id:'team/qa', title:`问题 ${i}`, text:`答复-${i}.`, at:1720000003000+i}))
];
let stopped = false, quota = false, unreadable = false, failExport = false, all = source;
const storage = {
  getItem(k) { if (unreadable) throw Error(); return w.localStorage.getItem(k); },
  setItem(k, v) { if (quota) throw new w.DOMException('test', 'QuotaExceededError'); w.localStorage.setItem(k, v); },
  removeItem(k) { w.localStorage.removeItem(k); }
};
const kb = w.xgitKnowledge.create({storage, stopped: () => stopped, records: () => all,
  visit: item => visits.push(item), toast: t => errors.push(t),
  saveFile: async (name, text) => { if (failExport) throw Error('raw path / secrets'); files.push({name, text}); }});
const dialog = () => d.querySelector('dialog#xg-knowledge.xg2');
const body = () => dialog().querySelector('.xg-body').textContent;
const count = n => assert.equal(dialog().querySelector('[role=status]').textContent, `共 ${n} 条`);
const field = name => dialog().querySelector(`[aria-label="${name}"]`);
const type = (name, value) => {
  const el = field(name);
  assert.ok(el, `missing field ${name}`);
  el.value = value;
  assert.equal(el.value, value);
  el.dispatchEvent(new w.Event(el.tagName === 'SELECT' ? 'change' : 'input', {bubbles:true}));
};
const button = name => [...dialog().querySelectorAll('button')].find(b => !b.hidden && b.textContent === name);
const click = name => {
  const b = button(name);
  assert.ok(b && !b.disabled, `missing or disabled ${name}`);
  b.click();
};
const tick = () => new Promise(r => setImmediate(r));
const pack = (...notes) => JSON.stringify({v:1, notes});
try {
  w.localStorage.xgit = 'sentinel';
  assert.equal(kb.snapshot(), null);
  kb.open('TEAM/DEMO'); count(1);
  assert.match(body(), /不发给 AI/); assert.doesNotMatch(body(), /1970/);
  assert.match(body(), /在使用/); assert.equal(dialog().getAttribute('translate'), 'no');
  click('全部仓库'); count(source.length);
  type('搜索知识库', '麻烦帮我找一下之前收藏过的安卓翻译工具？'); count(1);
  assert.match(body(), /Lingua/);
  type('搜索知识库', '我试过哪些语音转文字的项目'); count(1); assert.match(body(), /Whisper/);
  type('搜索知识库', '本地运行的大语言模型'); count(1); assert.match(body(), /Local LLM/);
  type('搜索知识库', '不存在的关键词 OCR'); count(0); click('试试任一关键词'); count(1);
  click('查看全文'); assert.match(body(), /tracker/); assert.equal(d.querySelector('img,a,script'), null);
  assert.equal(visits.length, 0);
  click('打开来源（可能联网）'); assert.equal(visits[0], source[3]); assert.equal(dialog().open, false);
  kb.open(); type('筛选来源', '问答'); count(19);
  assert.doesNotMatch(body(), /答复-0\./); click('下一页'); assert.match(body(), /答复-0\./);
  click('导出 Markdown'); assert.match(body(), /全部分页/); assert.equal(files.length, 0);
  const markdown = field('Markdown 预览').value;
  assert.ok(field('Markdown 预览').readOnly); assert.match(markdown, /答复-18\./); assert.match(markdown, /答复-0\./);
  assert.doesNotMatch(markdown, /Lingua/); click('取消'); assert.equal(files.length, 0);
  click('导出 Markdown'); failExport = true; click('确认导出'); await tick();
  assert.match(body(), /未能导出/); assert.doesNotMatch(body(), /secrets/); assert.equal(files.length, 0);
  failExport = false; click('确认导出'); assert.equal(button('确认导出').disabled, true); await tick();
  assert.match(body(), /已保存 Markdown/); assert.equal(files.length, 1);
  assert.match(files[0].name, /\.md$/); assert.equal(files[0].text, markdown);
  kb.close(); assert.equal(dialog().textContent, ''); assert.equal(kb.snapshot(), null);

  const secret = '私有草稿\n```\n<img src=x>\n![图片](https://invalid.invalid/pixel)';
  kb.open('team/demo'); click('新建笔记'); assert.equal(field('关联仓库').value, 'team/demo');
  type('标题', '  路线图  '); type('正文', secret); type('分类', '开发/../前端'); click('保存笔记');
  assert.match(body(), /分类用/); assert.equal(kb.snapshot(), null);
  type('分类', '开发 / 网页 / 前端'); type('标签', '#AI，ai  工具、TypeScript');
  quota = true; click('保存笔记'); assert.match(body(), /存储空间/); assert.equal(kb.snapshot(), null);
  assert.equal(field('正文').value, secret); quota = false; click('保存笔记'); count(1);
  const first = kb.list()[0];
  assert.equal(first.title, '路线图'); assert.equal(first.id, 'team/demo'); assert.equal(first.text, secret);
  assert.deepEqual([...first.tags], ['AI','工具','TypeScript']); assert.equal(first.category, '开发/网页/前端');
  assert.equal(w.localStorage.length, 2); assert.doesNotMatch(kb.snapshot(), /Lingua|Whisper/);
  first.tags.pop(); assert.equal(kb.list()[0].tags.length, 3);
  type('笔记分类', '开发/网页'); type('笔记标签', 'typescript'); count(1);
  type('搜索知识库', '人工智能'); count(1); click('查看全文');
  assert.equal(button('打开来源（可能联网）'), undefined); assert.equal(d.querySelector('img,script'), null);
  click('导出这一条'); assert.match(field('Markdown 预览').value, /\n    !\[图片\]/);
  click('取消'); click('编辑'); type('正文', '尚未提交'); click('返回'); click('取消');
  assert.equal(field('正文').value, '尚未提交'); dialog().close(); assert.ok(dialog().open);
  click('放弃修改'); assert.equal(dialog().open, false); assert.equal(kb.list()[0].text, secret);

  kb.open(); type('筛选来源', '笔记'); click('编辑'); type('正文', '已编辑'); click('保存笔记');
  assert.equal(kb.list()[0].uid, first.uid); assert.equal(kb.list()[0].text, '已编辑');
  click('新建笔记'); type('标题', '路线图'); type('关联仓库', 'TEAM/demo'); type('分类', '开发/网页/前端');
  type('正文', '同名稿'); click('保存笔记'); assert.equal(kb.list().length, 1);
  click('保留同名笔记'); assert.equal(kb.list().length, 2);
  click('查看全文'); click('归档'); count(1); type('筛选来源', '归档'); count(1);
  assert.match(body(), /同名稿/); click('查看全文'); click('取消归档'); count(0);
  type('筛选来源', '笔记'); count(2); click('查看全文'); click('删除'); click('取消');
  assert.equal(kb.list().length, 2); click('删除'); click('确认删除'); count(1);
  assert.equal(kb.list()[0].uid, first.uid);

  click('编辑'); type('正文', '并发草稿');
  const remote = {...kb.list()[0], text:'另一页面的正文'};
  storage.setItem(key, pack(remote)); assert.equal(kb.list()[0].text, remote.text);
  click('保存笔记'); assert.match(body(), /未覆盖/); assert.equal(kb.snapshot(), pack(remote));
  click('另存副本'); assert.equal(kb.list().length, 2);
  assert.equal(kb.list().find(n => n.uid === first.uid).text, remote.text);
  click('查看全文'); click('删除'); storage.setItem(key, pack(remote)); click('确认删除');
  assert.match(body(), /未覆盖/); assert.equal(kb.snapshot(), pack(remote)); kb.close();

  const baseline = kb.snapshot(), second = {...remote, uid: (remote.uid[0] === '0' ? '1' : '0') + remote.uid.slice(1)};
  const merged = kb.merge(pack({...remote, text:'不能覆盖'}, second));
  assert.equal(merged.added, 1); assert.equal(merged.conflicts, 1); assert.equal(merged.value, pack(remote, second));
  assert.equal(kb.merge(baseline).conflicts, 0); assert.equal(kb.merge(null).added, 0);
  for (const bad of [undefined, {}, '', 'null', '[1]', '{"v":1,"notes":[],"__proto__":{}}', pack(remote, remote),
    ...[{uid:'../bad'}, {id:'team/..'}, {category:'./fake'}, {category:'C:\\bad'}, {category:'a/%2e%2e'},
      {tags:['x','X']}, {title:' '}, {at:-1}, {extra:true}, {text:'x'.repeat(20001)}].map(p => pack({...second, ...p}))]) {
    assert.throws(() => kb.merge(bad));
  }
  assert.equal(kb.snapshot(), baseline); // Preview must not write.
  const full = pack(...Array.from({length:500}, (_, i) => ({...second, uid:i.toString(16).padStart(32, '0')})));
  storage.setItem(key, full); kb.open(); click('新建笔记'); type('标题', '容量测试'); type('正文', '容量测试');
  click('保存笔记'); assert.match(body(), /容量不足/); assert.equal(kb.snapshot(), full); kb.close();
  storage.setItem(key, '{bad'); kb.open(); assert.ok(button('新建笔记').disabled); count(source.length);
  assert.equal(kb.list().length, 0); assert.throws(() => kb.snapshot()); assert.throws(() => kb.merge(baseline));
  assert.equal(storage.getItem(key), '{bad'); kb.close();
  unreadable = true; kb.open(); assert.ok(button('新建笔记').disabled); kb.close(); unreadable = false;
  storage.setItem(key, baseline);
  all = [{...source[0], text:'大'.repeat(1400000)}]; kb.open(); type('筛选来源', '收藏'); click('导出 Markdown');
  assert.match(body(), /4 MiB/); assert.equal(files.length, 1);
  click('新建笔记'); type('标题', '清除后禁止写入'); type('正文', '禁止写入');
  const staleButton = button('保存笔记'); stopped = true; staleButton.click(); assert.equal(kb.snapshot(), baseline);
  kb.clear(); kb.open(); assert.equal(dialog().open, false); assert.equal(dialog().textContent, '');
  stopped = false; staleButton.click(); assert.equal(kb.snapshot(), null); assert.equal(w.localStorage.xgit, 'sentinel');
  assert.equal(visits.length, 1); assert.equal(files.length, 1); assert.deepEqual(clicks, []);
  assert.deepEqual(network, []); assert.deepEqual(errors, []);
  console.log('PASS: local knowledge search, privacy, notes, conflict-safe edits, migration validation, Markdown preview and cleanup');
} finally { w.close(); }
