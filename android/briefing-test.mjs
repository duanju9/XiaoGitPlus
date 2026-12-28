// node android/briefing-test.mjs — jsdom + in-memory responses only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {JSDOM} = createRequire(import.meta.url)('jsdom');
const {window:w} = new JSDOM('', {url:'https://appassets.androidplatform.net/', runScripts:'outside-only'});
w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
w.TextDecoder = TextDecoder;
const now = Date.UTC(2026, 1, 4, 12), day = 86_400_000;
w.Date.now = () => now;
const repo = 'Team/demo', api = `https://api.github.com/repos/${repo}`;
const entry = (id, age, read = false, tag = `v${id}`, name = `正式版 ${id}`) =>
  ({id, name, tag, read, publishedAt:new Date(now - age).toISOString()});
const row = (repo, ...entries) => ({repo, entries, checkedAt:now, unread:entries.filter(e => !e.read).length});
const first = entry(1, 7 * day + 1), second = entry(2, 7 * day, true);
const latest = entry(3, day, false, 'release/v3+1', '<img src=x onerror=alert(1)>');
const data = row(repo, first, latest, entry(4, -1), second);
const meta = {full_name:'team/DEMO', private:false, visibility:'public', archived:true, disabled:true,
  pushed_at:new Date(now - 180 * day).toISOString()};
const release = (item, body) => ({id:item.id, tag_name:item.tag, draft:false, prerelease:false, body});
const response = (obj, init) => new Response(JSON.stringify(obj), init);
const flush = () => new Promise(resolve => setImmediate(resolve));
const $ = selector => w.document.querySelector(selector);
const text = () => $('.xg-body').textContent;
const button = label => [...w.document.querySelectorAll('button')].find(b => b.textContent === label);
const click = label => { assert.ok(button(label), label); button(label).click(); };
const select = label => $(`select[aria-label="${label}"]`);
function choose(label, value) {
  const el = select(label);
  el.value = value;
  assert.equal(el.value, value);
  el.dispatchEvent(new w.Event('change', {bubbles:true}));
}
const check = '检查维护状态', compare = '对比发布说明';
const calls = [], queue = [], errors = [], alerts = [];
w.addEventListener('error', e => errors.push(e.message));
w.fetch = async (url, init) => {
  calls.push({url, init});
  if (!queue.length) { errors.push(`unexpected fetch: ${url}`); throw Error(); }
  const item = queue.shift();
  if (item instanceof Error) throw item;
  if (typeof item === 'function') return item();
  return item instanceof Response ? item : response(item);
};
function hold() {
  let resolve;
  queue.push(() => new Promise(done => { resolve = done; })); // Intentionally ignore aborts.
  return value => resolve(response(value));
}
let rows = [], stopped = false;
w.eval(readFileSync(new URL('../public/briefing.js', import.meta.url), 'utf8'));
const create = () => w.xgitBriefing.create({rows:() => rows, stopped:() => stopped, toast:msg => alerts.push(msg)});
const view = create();
try {
  view.open();
  assert.ok($('dialog.xg2[open] .xg-head'));
  assert.match(text(), /还没有订阅/);
  click('关闭');
  assert.equal($('dialog[open]'), null);

  rows = [data, row('team/other', entry(5, 0, true)), row('alice/test', entry(6, 2 * day))];
  const before = JSON.stringify(rows);
  view.open();
  assert.match(text(), /3 个仓库 · 4 条正式版 · 2 条未读/);
  assert.match(text(), /未读重点.*<img.*正式版 6.*已读.*正式版 5.*正式版 2/);
  assert.doesNotMatch(text(), /正式版 [14]/); // Older than a week, or in the future.
  assert.equal($('img'), null);
  click('只看未读');
  assert.doesNotMatch(text(), /正式版 [25]/);
  click('显示全部');
  choose('作者', 'team');
  assert.match(text(), /2 个仓库 · 3 条正式版 · 1 条未读/);
  assert.doesNotMatch(text(), /alice\/test|正式版 6/);
  choose('仓库', repo);
  assert.match(text(), /1 个仓库 · 2 条正式版 · 1 条未读/);
  assert.equal(select('基准版本').value, '2');
  assert.equal(select('目标版本').value, '3');
  const compareURL = () => $('a[href*="/compare/"]')?.href;
  assert.equal(compareURL(), `https://github.com/${repo}/compare/v2...release%2Fv3%2B1`);
  choose('基准版本', '3');
  assert.equal(compareURL(), undefined);
  assert.ok(button(compare).disabled);
  choose('基准版本', '1'); // An older local version remains available for comparison.
  assert.equal(compareURL(), `https://github.com/${repo}/compare/v1...release%2Fv3%2B1`);
  assert.ok([...w.document.links].every(a => a.target === '_blank' && a.rel === 'noopener noreferrer' && a.hasAttribute('data-xr-external')));
  assert.equal(calls.length, 0);

  queue.push(meta);
  click(check); click(check); await flush();
  assert.match(text(), /已归档.*已禁用.*长时间未推送（180 天）/);
  const injected = '<script>bad()</script><img src=https://evil.invalid/>[link](javascript:bad())';
  queue.push(release(first, '相同行\r\n旧功能\n旧功能'), release(latest, ` 相同行 \n${injected}\n新功能`));
  click(compare); await flush();
  assert.deepEqual(calls.map(c => c.url), [api, api + '/releases/1', api + '/releases/3']);
  assert.match(text(), /目标版新增 2 行/);
  assert.match(text(), /仅基准版有 1 行旧功能/);
  assert.ok(text().includes(injected));
  assert.doesNotMatch(text(), /相同行/);
  assert.equal($('script,img,a[href^="javascript:"],a[href*="evil.invalid"]'), null);
  choose('基准版本', '2');
  assert.doesNotMatch(text(), /旧功能|新功能/);
  queue.push(release(second, null), release(latest, null));
  click(compare); await flush();
  assert.match(text(), /都没有发布说明/);
  assert.equal(JSON.stringify(rows), before);

  const redirected = response(meta);
  Object.defineProperty(redirected, 'redirected', {value:true});
  for (const [reply, match] of [
    [{...meta, full_name:'New/name'}, /New\/name.*可能已改名/],
    [new Response(null, {status:404}), /未找到公开仓库.*改名/],
    [redirected, /未跟随重定向/],
    [{...meta, private:true}, /无法确认这是公开仓库/],
    [response(meta, {headers:{'Content-Length':'9999999'}}), /过大/],
    [new Response('x'.repeat(512 * 1024 + 1)), /过大/],
    [new Error('secret network detail'), /读取失败/]
  ]) {
    queue.push(reply);
    click(check); await flush();
    assert.match(text(), match);
    assert.match(text(), /未读重点/);
    assert.doesNotMatch(text(), /secret network detail/);
  }
  for (const wrong of [{id:999}, {draft:true}, {prerelease:true}, {tag_name:'wrong'}, {private:true}]) {
    const n = calls.length;
    queue.push({...release(second, 'bad content'), ...wrong});
    click(compare); await flush();
    assert.match(text(), /正式版信息与本机不符/);
    assert.doesNotMatch(text(), /bad content/);
    assert.equal(calls.length, n + 1); // No second request after a bad first release.
  }
  queue.push(new Response(null, {status:429, headers:{'Retry-After':'120'}}));
  click(check); await flush();
  assert.match(text(), /GitHub 访问受限/);
  const count = calls.length;
  view.close(); view.open(); choose('仓库', repo); click(check); await flush();
  assert.match(text(), /过于频繁/);
  assert.equal(calls.length, count);
  view.close();

  // Switching sessions resets the previous anonymous pause and cancels a
  // two-release comparison before it can send the second request as a new user.
  const signed = [];
  let epoch = 0, serve = () => response(meta), finishSigned;
  w.xgitAccount = {user:() => ({login:'fixture'}), epoch:() => epoch, channel:() => 'GitHub 官方 API · 已登录',
    readError:code => `登录检查 ${code}`, githubFetch:async (url, init) => { signed.push({url, init}); return serve(url); }};
  const changeAccount = () => { epoch++; w.dispatchEvent(new w.Event('xgit-account-changed')); };
  changeAccount(); view.open(); choose('仓库', repo);
  assert.match(text(), /官方 API · 已登录/); assert.doesNotMatch(text(), /匿名/);
  click(check); await flush(); assert.match(text(), /已归档/);
  serve = url => response(url.endsWith('/2') ? release(second, 'base') : release(latest, 'head'));
  click(compare); await flush(); assert.match(text(), /目标版新增 1 行/);
  assert.deepEqual(signed.map(c => c.url), [api, api+'/releases/2', api+'/releases/3']);
  serve = () => new Response(null, {status:401});
  click(compare); await flush(); assert.match(text(), /登录检查 401/);
  serve = () => new Promise(resolve => { finishSigned = resolve; });
  click(compare); changeAccount();
  assert.ok(signed.at(-1).init.signal.aborted);
  finishSigned(response(release(second, 'stale'))); await flush();
  assert.equal($('dialog[open]'), null);
  assert.equal(signed.length, 5); assert.equal(calls.length, count);
  delete w.xgitAccount;

  const live = create();
  for (const cancel of [() => click('取消请求'), () => choose('基准版本', '1'), () => choose('仓库', 'team/other'),
    () => $('dialog').close(), () => live.close()]) {
    live.open(); choose('仓库', repo);
    const finish = hold(), n = calls.length;
    click(compare);
    assert.ok(button(check).disabled);
    cancel();
    assert.ok(calls.at(-1).init.signal.aborted);
    finish(release(second, 'late result')); await flush();
    assert.equal(calls.length, n + 1);
    assert.doesNotMatch(w.document.body.textContent, /late result/);
  }
  live.open(); choose('仓库', repo);
  const timer = w.setTimeout, late = hold();
  let expire;
  try {
    w.setTimeout = (fn, delay) => { assert.equal(delay, 10_000); expire = fn; };
    click(check); expire();
  } finally { w.setTimeout = timer; }
  assert.ok(calls.at(-1).init.signal.aborted);
  late(meta); await flush();
  assert.match(text(), /超时.*本机周报未受影响/);
  assert.doesNotMatch(text(), /已归档/);
  live.close();

  const hostile = ['../x','team/..','team/.','team/x/y','team/%2e','team/x?token=foo','team/x#z','team/x\\y'];
  for (const tag of ['../evil','foo/../../bar','v1...evil','v1%2f..','v1?token=foo','v1#part','a\\b','<img src=x>','\ud800']) {
    rows = [...hostile.map(name => row(name)), row(repo, latest, entry(7, 0, false, tag), {...first, id:'../1'})];
    live.open();
    assert.equal(select('仓库').options.length, 2);
    assert.equal(select('目标版本').options.length, 2);
    assert.equal(compareURL(), undefined);
    assert.equal($('img'), null);
    assert.deepEqual([...w.document.links].map(a => a.href), [`https://github.com/${repo}/releases/tag/release%2Fv3%2B1`]);
  }
  const done = hold(), n = calls.length;
  click(compare); stopped = true; done(release(latest, 'ignore')); await flush();
  assert.equal(calls.length, n + 1);
  assert.ok(calls.at(-1).init.signal.aborted);
  live.close(); live.open();
  assert.equal($('dialog[open]'), null);
  for (const {url, init} of calls) {
    assert.match(url, /^https:\/\/api\.github\.com\/repos\/Team\/demo(?:\/releases\/[1-3])?$/);
    assert.deepEqual(JSON.parse(JSON.stringify({...init, signal:null})), {method:'GET', mode:'cors', credentials:'omit',
      redirect:'error', cache:'no-store', referrerPolicy:'no-referrer', headers:{Accept:'application/vnd.github+json'}, signal:null});
  }
  assert.deepEqual(queue, []);
  assert.deepEqual(errors, []);
  assert.deepEqual(alerts, []);
  assert.equal(w.localStorage.length + w.sessionStorage.length, 0);
  console.log('PASS: local weekly briefing, owner/repo filters, signed and public health/notes, safe links, bounds, cancellation and stale replies');
} finally { w.close(); }
