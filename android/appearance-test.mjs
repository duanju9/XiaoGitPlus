// From site/: node android/appearance-test.mjs. No build, bridge or network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

const require = createRequire(new URL('../.android-build/tests/package.json', import.meta.url));
const {JSDOM} = require('jsdom');
const asset = name => readFileSync(new URL('../public/' + name, import.meta.url), 'utf8');
const key = 'xgit.appearance.v1';
const settle = () => new Promise(resolve => setImmediate(resolve));

function fixture(seed, storageOverride) {
  const {window: w} = new JSDOM('<div id="settings"></div><dialog id="research"><div class="xg-md"><h2>问答</h2></div></dialog>',
    {url:'https://appassets.androidplatform.net/', runScripts:'outside-only'});
  const d = w.document, root = d.documentElement, $ = s => d.querySelector(s);
  const storage = storageOverride || w.localStorage;
  if (seed !== undefined) storage.setItem(key, seed);
  const system = new w.EventTarget();
  system.matches = true;
  w.matchMedia = query => {
    assert.equal(query, '(prefers-color-scheme: dark)');
    return system;
  };
  const setDark = value => { system.matches = value; system.dispatchEvent(new w.Event('change')); };
  let stopped = false;
  const messages = [];
  w.eval(asset('appearance.js'));
  const api = w.xgitAppearance.create({storage, stopped:() => stopped, toast:t => messages.push(t)});
  api.settings($('#settings'));
  const choose = (field, value) => $(`[data-xga-${field}="${value}"]`).click();
  return {w, d, root, $, storage, api, messages, setDark, choose, stop:() => { stopped = true; }};
}

let saved;
{
  const {w, d, $, root, storage, api, setDark, choose, stop} = fixture();
  try {
    const style = d.createElement('style');
    style.textContent = asset('appearance.css');
    d.head.append(style);
    const palette = [...style.sheet.cssRules].find(rule => rule.selectorText === ':root[data-xg-theme=dark]');
    for (const token of ['bg','ink','muted','line','soft','accent']) assert.ok(palette.style.getPropertyValue('--xg-' + token));
    assert.equal(storage.length, 0);
    assert.ok($('#settings.xg2 [data-xga-theme=system][aria-pressed=true]'));
    assert.equal(root.dataset.xgTheme, 'dark');
    assert.equal(root.dataset.xgLayout, 'normal');
    assert.equal(root.style.getPropertyValue('--xg-reader-size'), '16px');
    setDark(false); assert.equal(root.dataset.xgTheme, 'light');
    choose('theme', 'dark'); setDark(true); setDark(false);
    assert.equal(root.dataset.xgTheme, 'dark');
    choose('theme', 'light'); setDark(true);
    assert.equal(root.dataset.xgTheme, 'light');
    choose('layout', 'compact'); assert.equal(root.dataset.xgLayout, 'compact');
    choose('layout', 'list'); choose('size', 20);
    assert.equal(root.dataset.xgLayout, 'list');
    assert.equal(root.style.getPropertyValue('--xg-reader-size'), '20px');
    saved = storage.getItem(key);
    assert.deepEqual(JSON.parse(saved), {theme:'light', layout:'list', size:20});
    api.settings($('#settings'));
    assert.equal(d.querySelectorAll('#settings [aria-pressed=true]').length, 3);
    assert.equal(storage.length, 1);
    choose('theme', 'system'); assert.equal(root.dataset.xgTheme, 'dark');
    storage.setItem('xgit', 'unrelated');
    stop(); api.clear(); choose('theme', 'light');
    assert.equal(storage.getItem(key), null);
    assert.equal(storage.getItem('xgit'), 'unrelated');
    assert.equal(root.dataset.xgTheme, 'dark');
    assert.equal(root.dataset.xgLayout, 'normal');
    assert.equal(root.style.getPropertyValue('--xg-reader-size'), '16px');
  } finally { w.close(); }
}

for (const bad of ['{', 'null', '{"theme":"purple","layout":[],"size":"400px"}']) {
  const {w, root, storage} = fixture(bad);
  try {
    assert.equal(root.dataset.xgTheme, 'dark');
    assert.equal(root.dataset.xgLayout, 'normal');
    assert.equal(root.style.getPropertyValue('--xg-reader-size'), '16px');
    assert.equal(storage.getItem(key), bad);
  } finally { w.close(); }
}
{
  const denied = () => { throw Error('storage unavailable'); };
  const {w, root, choose, api, messages} = fixture(undefined, {getItem:denied, setItem:denied, removeItem:denied});
  try {
    choose('size', 18);
    assert.equal(root.style.getPropertyValue('--xg-reader-size'), '18px');
    assert.match(messages[0], /仅本次生效/);
    assert.throws(api.clear, /storage unavailable/);
  } finally { w.close(); }
}

const {w, d, $, root, storage} = fixture(saved);
try {
  assert.equal(root.dataset.xgTheme, 'light');
  assert.equal(root.dataset.xgLayout, 'list');
  assert.ok($('[data-xga-size="20"][aria-pressed=true]'));
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; };
  w.markdownit = require('markdown-it');
  w.DOMPurify = require('dompurify')(w);
  let finish;
  w.xgitResearch = {
    readmeDocument: () => new Promise(resolve => { finish = resolve; }),
    file: async () => ({text:'## 文件说明'}),
  };
  w.eval(asset('format.js'));
  w.eval(asset('reader.js'));
  const change = (toc, value) => {
    toc.value = String(value);
    toc.dispatchEvent(new w.Event('change', {bubbles:true}));
    assert.equal(toc.selectedIndex, 0);
  };
  const repo = 'team/demo';
  const text = '# Installation\n\n![图](./logo.png)\n\n```js\n## not a heading\n```\n\n' +
    '<details><summary>查看</summary><h3>步骤 &lt;button&gt;</h3></details>\n\n## Installation';
  w.xgitReader.open(repo);
  await settle();
  assert.equal($('.xga-nav'), null);
  finish({text, path:'README.md'});
  await settle();
  const scroll = $('.xr-scroll'), copy = $('.xr-copy'), toc = $('.xr-bar .xga-toc');
  assert.equal(copy.innerHTML, w.xgitMarkdown(text, {repo, images:true, path:'README.md'}));
  assert.equal(toc.options.length, 4);
  assert.match(toc.options[2].textContent, /步骤 <button>/);
  assert.equal(toc.querySelector('button,img,a'), null);
  assert.equal(d.querySelectorAll('img').length, 1);
  assert.equal($('#research .xga-nav, .xr-scroll .xga-nav'), null);
  const third = copy.querySelector('h3');
  scroll.getBoundingClientRect = () => ({top:48});
  third.getBoundingClientRect = () => ({top:500});
  change(toc, 2);
  assert.ok(copy.querySelector('details').open);
  assert.equal(scroll.scrollTop, 440);
  $('.xr-bar .xga-top').click(); assert.equal(scroll.scrollTop, 0);

  // Simulate a late immersive translation. No observer rebuilding on each span.
  scroll.dataset.xbi = 'zh';
  copy.querySelector('h1').innerHTML = '<span class="xbi-en">Installation</span>' +
    '<span class="xbi-zh">安装<span class="xbi-links">重复链接</span></span>';
  await settle();
  assert.equal($('.xga-toc'), toc);
  const before = copy.innerHTML;
  toc.dispatchEvent(new w.Event('focus'));
  assert.equal(toc.options[1].textContent, '1. 安装');
  scroll.dataset.xbi = 'original'; toc.dispatchEvent(new w.Event('focus'));
  assert.equal(toc.options[1].textContent, '1. Installation');
  assert.equal(copy.innerHTML, before);
  assert.ok(w.xgitReader.navigate('https://github.com/team/demo/blob/HEAD/guide.md'));
  await settle();
  assert.match($('.xga-toc').options[1].textContent, /文件说明/);
  w.xgitReader.back(); await settle();
  assert.equal(d.querySelectorAll('.xga-nav').length, 1);
  assert.equal($('.xr-copy'), copy);
  assert.equal(copy.innerHTML, before);
  w.xgitReader.close(); await settle();
  assert.equal($('.xga-nav'), null);

  // Shelf layout replaces its direct scroll children after the IndexedDB read.
  const shelf = d.createElement('dialog');
  shelf.id = 'bookshelf-dialog';
  shelf.innerHTML = '<div class="xb-bar"><strong>离线副本</strong><button>关闭</button></div><div class="xb-scroll">正在读取…</div>';
  d.body.append(shelf); shelf.showModal(); await settle();
  const book = $('.xb-scroll');
  const checkpoint = () => {};
  book.onscroll = checkpoint;
  book.scrollTop = 150;
  book.innerHTML = '<div class="xb-copy">' + w.xgitMarkdown('## 标题\n\n'.repeat(102)) + '</div>';
  const original = book.innerHTML;
  await settle();
  const index = $('.xb-bar .xga-toc');
  assert.equal(book.scrollTop, 150);
  assert.equal(index.options.length, 102);
  change(index, 'next'); assert.match(index.options[2].textContent, /101\. 标题/);
  change(index, 'prev');
  book.querySelector('h2').getBoundingClientRect = () => ({top:300});
  change(index, 1); assert.equal(book.scrollTop, 438);
  $('.xb-bar .xga-top').click(); assert.equal(book.scrollTop, 0);
  assert.equal(book.innerHTML, original);
  assert.equal(book.onscroll, checkpoint);
  book.innerHTML = '<div class="xb-copy"><div class="xb-plain">无标题文档</div></div>';
  await settle();
  assert.equal($('.xga-toc'), null); assert.ok($('.xga-top'));
  book.replaceChildren(); await settle();
  assert.equal($('.xga-nav'), null);
  assert.equal(storage.length, 1);
  assert.equal(storage.getItem(key), saved);
  console.log('PASS: appearance, storage, system changes, erase, live reader, translated headings, document navigation and offline shelf');
} finally { w.close(); }
