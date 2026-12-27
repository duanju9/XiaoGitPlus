// Run with `node android/discovery-test.mjs`. Only synthetic projects and jsdom storage.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {JSDOM} = createRequire(import.meta.url)('jsdom');
const script = readFileSync(new URL('../public/discovery.js', import.meta.url), 'utf8');
const key = 'xgit.discovery.v1';
const dom = new JSDOM('<div id="detail"></div><div id="settings"></div><div id="other"></div>', {
  url: 'https://discovery.test/', runScripts: 'outside-only',
});
const w = dom.window;
const $ = selector => w.document.querySelector(selector);
const detail = $('#detail'), settings = $('#settings'), other = $('#other');
const button = (host, label) => {
  const found = [...host.querySelectorAll('button')].find(b => b.textContent === label);
  assert.ok(found, `Missing ${label}`);
  return found;
};
const choose = tag => {
  const select = detail.querySelector('select');
  select.value = tag;
  select.dispatchEvent(new w.Event('change', {bubbles: true}));
};
const first = Object.freeze({id: 'Alpha/one', topics: ['audio', 'Audio', 'tools', '<img src=x>', '__proto__'], stars: 300});
const batch = Object.freeze([first, {id: 'alpha/two'}, {id: 'beta/one'}, {id: 'ALPHA/three'}, {id: 'gamma/one'}, {id: 'delta/one'}]);
const ids = rows => Array.from(rows, x => x.id);
let enabled = false, stopped = false, reads = 0, requests = 0, bubbled = 0, refreshes = 0, full = false;
const messages = [];
const legacy = '{"personal":true,"save":["fake/example"]}';
const storage = {
  getItem(k) { reads++; return w.localStorage.getItem(k); },
  setItem(k, v) { if (full) throw Error('quota'); w.localStorage.setItem(k, v); },
  removeItem(k) { if (full) throw Error('denied'); w.localStorage.removeItem(k); },
};
const create = (store = storage) => w.xgitDiscovery.create({
  storage: store, stopped: () => stopped, enabled: () => enabled,
  refresh: () => refreshes++, toast: text => messages.push(text),
});
const saved = () => w.localStorage.getItem(key);

try {
  w.fetch = () => { requests++; throw Error('unexpected network access'); };
  w.document.onclick = w.document.onkeydown = () => bubbled++;
  w.localStorage.setItem('xgit', legacy);
  w.eval(script);
  const api = create();
  api.settings(settings);
  api.controls(detail, first);
  assert.match(settings.textContent, /已关闭/);
  assert.equal(detail.childElementCount, 0);
  assert.equal(api.adjust(first), 0);
  assert.deepEqual([...api.order(batch)], [...batch]);
  assert.equal(reads, 0);

  enabled = true;
  api.settings(settings);
  api.controls(detail, first);
  assert.match(detail.textContent, /下一批.*刷新.*不影响搜索/);
  assert.equal(detail.querySelector('img'), null);
  assert.deepEqual([...detail.querySelectorAll('option')].map(x => x.value), ['audio', 'tools']);
  detail.querySelector('select').dispatchEvent(new w.KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}));
  assert.equal(api.adjust(first), 0);
  assert.notEqual(api.order(batch), batch);
  assert.deepEqual([...api.order(batch)], [...batch]);
  assert.equal(saved(), null);
  assert.equal(refreshes, 0);

  button(detail, '多看').click();
  assert.equal(api.adjust(first), 60);
  assert.equal(api.adjust({topics: [], lang: 'Audio'}), 60);
  assert.equal(create().adjust(first), 60);
  assert.equal(button(detail, '多看').getAttribute('aria-pressed'), 'true');
  assert.doesNotMatch(saved(), /Alpha|img|__proto__/);
  button(detail, '多看').click();
  assert.equal(refreshes, 1);
  choose('tools');
  button(detail, '少看').click();
  assert.equal(api.adjust({topics: ['tools']}), -60);
  assert.equal(api.adjust(first), 0);
  assert.equal(detail.querySelector('select').value, 'tools');
  button(detail, '撤销').click();
  assert.equal(api.adjust(first), 60);
  settings.querySelector('[aria-label="撤销 #audio"]').click();
  assert.equal(api.adjust(first), 0);
  assert.equal(saved(), null);

  button(settings, '偏小众').click();
  const low = {stars: 30}, high = {stars: 30000};
  assert.ok(api.adjust(low) > 0 && api.adjust(high) < 0);
  for (const stars of [-1, Infinity, NaN, null, undefined, '3']) assert.equal(api.adjust({stars}), 0);
  button(settings, '偏热门').click();
  assert.ok(api.adjust(low) < 0 && api.adjust(high) > 0);
  button(settings, '适度').click();
  assert.deepEqual([...api.order(batch)], [batch[0], batch[2], batch[1], batch[4], batch[3], batch[5]]);
  button(settings, '更分散').click();
  assert.deepEqual([...api.order(batch)], [batch[0], batch[2], batch[4], batch[5], batch[1], batch[3]]);
  assert.deepEqual(ids(create().order(batch)), ids(api.order(batch)));
  assert.deepEqual([...api.order([first, first])], [first, first]);
  assert.deepEqual([...api.order([])], []);

  const before = saved(), count = refreshes;
  enabled = false;
  button(detail, '少看').click();
  assert.equal(api.adjust(high), 0);
  assert.deepEqual([...api.order(batch)], [...batch]);
  assert.equal(saved(), before);
  assert.equal(refreshes, count);
  enabled = true;
  full = true;
  button(settings, '偏小众').click();
  assert.match(messages.at(-1), /未保存/);
  assert.equal(saved(), before);
  assert.ok(api.adjust(high) > 0);
  assert.equal(refreshes, count);
  full = false;

  const second = create();
  second.controls(other, first);
  button(settings, '清空推荐微调').click();
  button(settings, '取消').click();
  assert.equal(saved(), before);
  button(settings, '清空推荐微调').click();
  button(other, '多看').click();
  const newer = saved();
  button(settings, '确认清空').click();
  assert.match(messages.at(-1), /另一页面/);
  assert.equal(saved(), newer);
  assert.equal(refreshes, count + 1);
  assert.equal(api.adjust({topics: ['audio']}), 60);
  button(settings, '清空推荐微调').click();
  button(settings, '确认清空').click();
  assert.equal(saved(), null);
  assert.equal(api.adjust(first), 0);
  assert.deepEqual([...api.order(batch)], [...batch]);
  w.dispatchEvent(new w.StorageEvent('storage', {key}));
  assert.equal(second.adjust(first), 0);
  assert.equal(refreshes, count + 2);

  const valid = {v: 1, heat: 1, gap: 3, topics: [['audio', 1]]};
  for (const bad of ['{', 'null', {...valid, v: 2}, {...valid, gap: 9}, {...valid, heat: '1'},
    {...valid, topics: [['audio', 1], ['audio', -1]]}, {...valid, topics: [['<img src=x>', 1]]}]) {
    const text = typeof bad === 'string' ? bad : JSON.stringify(bad);
    w.localStorage.setItem(key, text);
    const damaged = create();
    damaged.settings(other);
    assert.match(other.textContent, /暂停/);
    assert.equal(other.querySelector('button, img'), null);
    assert.equal(damaged.adjust(first), 0);
    assert.deepEqual([...damaged.order(batch)], [...batch]);
    assert.equal(saved(), text);
  }
  assert.equal(create({getItem() { throw Error('denied'); }}).adjust(first), 0);
  stopped = true;
  button(detail, '少看').click();
  assert.equal(refreshes, count + 2);
  api.clear();
  assert.equal(saved(), null);
  assert.equal(w.localStorage.getItem('xgit'), legacy);
  assert.equal(requests, 0);
  assert.equal(bubbled, 0);
  console.log('PASS: local discovery votes, undo, heat, author diversity, privacy, conflicts, corruption and erase');
} finally { w.close(); }
