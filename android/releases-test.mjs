// node android/releases-test.mjs — no DOM, real storage, GitHub or account needed.
import assert from 'node:assert/strict';

globalThis.window = {};
await import('../public/releases.js');
const {key, create} = window.xgitReleases;
assert.ok(Object.isFrozen(window.xgitReleases));
assert.equal(key, 'xgit.releases.v1');

const repo = 'Org/Project', official = 'duanju9/XiaoGitPlus';
const row = (id, extra = {}) => ({id, tag_name: `r${id}`, name: `版 ${id}`, draft: false, prerelease: false,
  published_at: new Date(Date.UTC(2026, 0, 1, 0, 0, id)).toISOString(), ...extra});
function android(tag, extra = {}, asset = {}) {
  const name = `XiaoGit-${tag.slice(1)}.apk`;
  return row(42, {tag_name: tag, body: '<b>说明</b>', assets: [{name, state: 'uploaded',
    browser_download_url: `https://github.com/${official}/releases/download/${tag}/${name}`, ...asset}], ...extra});
}
const response = (status, headers = {}) => new Response(null, {status, headers});
function fixture(raw = null) {
  let clock = Date.UTC(2026, 0, 2);
  const queue = [], calls = [], keys = [];
  const storage = {
    raw, full: false,
    getItem(k) { keys.push(k); return this.raw; },
    setItem(k, value) { keys.push(k); if (this.full) throw Error('quota'); this.raw = value; }
  };
  async function fetch(url, options) {
    calls.push({url, options});
    const next = queue.shift();
    if (typeof next === 'function') return next(options);
    if (next instanceof Error) throw next;
    if (next instanceof Response) return next;
    return new Response(JSON.stringify(next));
  }
  const open = () => create(storage, {fetch, now: () => clock});
  return {storage, calls, keys, queue, open, store: open(), tick(ms = 60_000) { clock += ms; }};
}
function hold(f) {
  let release;
  // Deliberately ignore AbortSignal: a late network success must not resurrect anything.
  f.queue.push(() => new Promise(resolve => { release = rows => resolve(new Response(JSON.stringify(rows))); }));
  return rows => release(rows);
}

{
  const f = fixture(), s = f.store;
  assert.equal(s.error, '');
  for (const bad of ['../x', 'x/.', 'x/..', 'x/y?token=foo', 'x/y#z', 'x/%2E', 'x/y/z', 'x\\a/b', null]) {
    await assert.rejects(s.subscribe(bad), /仓库名/);
  }
  await assert.rejects(s.check(repo), /尚未订阅/);
  assert.equal(f.calls.length, 0);
  f.queue.push([row(1, {body: 'private body'}), row(2, {draft: true}), row(3, {prerelease: true}),
    row(4, {name: '<img onerror=bad>'}), row(4)]);
  assert.deepEqual(await Promise.all([s.subscribe(repo), s.subscribe('org/project')]), [true, false]);
  assert.equal(await s.subscribe('ORG/PROJECT'), false);
  assert.equal(f.calls.length, 1);
  const [{url, options}] = f.calls;
  assert.equal(url, `https://api.github.com/repos/${repo}/releases?per_page=30`);
  assert.deepEqual({...options, signal: null}, {method: 'GET', credentials: 'omit', redirect: 'error',
    mode: 'cors', referrerPolicy: 'no-referrer', cache: 'no-store', headers: {Accept: 'application/vnd.github+json'}, signal: null});
  const [baseline] = s.list();
  assert.deepEqual(baseline, {repo, checkedAt: Date.UTC(2026, 0, 2), unread: 0, entries: [
    {id: 4, name: '<img onerror=bad>', tag: 'r4', publishedAt: row(4).published_at, read: true},
    {id: 1, name: '版 1', tag: 'r1', publishedAt: row(1).published_at, read: true}
  ]});
  assert.ok(!f.storage.raw.includes('private body'));
  baseline.entries[0].read = false;
  assert.equal(s.list()[0].unread, 0);
  assert.equal(await s.check(repo), 0);
  assert.equal(await f.open().check(repo), 0);
  assert.equal(f.calls.length, 1);
  f.tick();
  f.queue.push([row(5), row(5), row(6), row(4, {name: '改名'}), row(2)]);
  assert.deepEqual(await Promise.all([s.check('org/project'), s.check(repo)]), [2, 0]);
  assert.equal(s.list()[0].unread, 2);
  assert.equal(s.list()[0].entries[2].name, '改名');
  assert.equal(f.calls.length, 2);
  f.tick();
  const release = hold(f), pending = s.check(repo);
  assert.equal(s.markRead(repo, '5'), true);
  assert.equal(s.markRead(repo, 5), false);
  release([row(7), row(6), row(5)]);
  assert.equal(await pending, 1);
  assert.deepEqual(f.open().list()[0].entries.filter(e => !e.read).map(e => e.id), [7, 6]);
  assert.equal(s.markRead('org/project'), true);
  assert.equal(s.list()[0].unread, 0);
  assert.equal(s.unsubscribe('org/project'), true);
  assert.equal(s.unsubscribe(repo), false);
  assert.deepEqual(f.open().list(), []);
  assert.deepEqual([...new Set(f.keys)], [key]);
}

{
  const f = fixture(), s = f.store;
  f.queue.push([], new Error('secret offline detail'), response(304), response(429, {'Retry-After': '120'}), [row(1)]);
  assert.equal(await s.subscribe(repo), true);
  const initial = f.storage.raw;
  f.tick();
  await assert.rejects(s.check(repo), /检查网络/);
  await assert.rejects(s.check(repo), /频繁/);
  f.tick(15_000);
  assert.equal(await s.check(repo), 0);
  f.tick();
  await assert.rejects(s.check(repo), /受限/);
  f.tick();
  await assert.rejects(s.checkApp('1.0.0'), /频繁/);
  assert.equal(f.calls.length, 4);
  assert.equal(f.storage.raw, initial);
  f.tick();
  assert.equal(await s.check(repo), 1);
  assert.equal(s.list()[0].unread, 1);
}

{
  const redirected = new Response('[]');
  Object.defineProperty(redirected, 'redirected', {value: true});
  for (const bad of [response(404), response(304), redirected, new Response('not json'), {message: 'denied'}, [null],
    [row(1, {published_at: null})], [row(2, {tag_name: '\ud800'})], [row(3, {tag_name: '..'})],
    new Response('[]', {headers: {'Content-Length': '2000001'}}),
    new Response(' '.repeat(2_000_000) + '[]')]) {
    const f = fixture();
    f.queue.push(bad);
    await assert.rejects(f.store.subscribe(repo));
    assert.deepEqual(f.store.list(), []);
    assert.equal(f.storage.raw, null);
  }
  const f = fixture(), timer = globalThis.setTimeout;
  let expire;
  f.queue.push(({signal}) => new Promise((_, reject) => signal.addEventListener('abort', reject)));
  try {
    globalThis.setTimeout = (fn, delay) => { assert.equal(delay, 10_000); expire = fn; };
    const request = f.store.subscribe(repo);
    expire();
    await assert.rejects(request, /超时/);
  } finally { globalThis.setTimeout = timer; }
  assert.equal(f.storage.raw, null);
}

{
  const f = fixture(), s = f.store;
  const duplicate = android('v7.0.0');
  duplicate.assets.push({...duplicate.assets[0]});
  const invalid = [duplicate, android('v7.0.0-ios.1'), android('v8.1.0-beta'), android('V9.0.0'), android('v9.0'),
    android('v99999999999999999999999.0.0'), android('v9.0.0', {draft: true}), android('v9.0.0', {prerelease: true}),
    android('v9.0.0', {assets: []}), android('v9.0.0', {}, {name: 'XiaoGit-9.0.0-Windows-x64.zip'}),
    android('v9.0.0', {}, {state: 'new'}), android('v9.0.0', {}, {browser_download_url: 'https://evil.invalid/'}),
    android('v9.0.0', {}, {browser_download_url: android('v8.0.0').assets[0].browser_download_url}),
    android('v9.0.0', {}, {browser_download_url: android('v9.0.0').assets[0].browser_download_url + '?next=bad'})];
  f.queue.push([...invalid, android('v1.9.99'), android('v1.10.2'), android('v1.10.1')], invalid);
  const best = await s.checkApp('1.9.99');
  assert.deepEqual(best, {version: '1.10.2', tag: 'v1.10.2', body: '<b>说明</b>', newer: true});
  assert.equal((await s.checkApp('v1.10.2')).newer, false);
  assert.equal((await s.checkApp('2.0.0')).newer, false);
  await assert.rejects(s.checkApp('2.0.0-rc1'), /无效/);
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].url, `https://api.github.com/repos/${official}/releases?per_page=30`);
  assert.equal(f.storage.raw, null);
  f.tick();
  assert.equal(await s.checkApp('1.0.0'), null);
  assert.equal(f.storage.raw, null);
  f.tick();
  f.queue.push([android('v2.0.0')]);
  await Promise.all([s.subscribe(official.toLowerCase()), s.checkApp('1.0.0')]);
  assert.equal(f.calls.length, 3);
  assert.doesNotMatch(f.storage.raw, /https:|apk|说明/);
  assert.equal((await s.checkApp('2.0.1')).newer, false);
  f.tick();
  f.queue.push([android('v2.0.1')]);
  assert.equal((await s.checkApp('2.0.0')).newer, true);
  assert.equal((await s.checkApp('2.0.1')).newer, false);
}

{
  for (const raw of ['{', '{"v":2}', '{"v":1,"repos":[null]}', '{"v":1,"repos":[{"repo":"bad"}]}']) {
    const f = fixture(raw);
    assert.ok(f.store.error);
    assert.deepEqual(f.store.list(), []);
    await assert.rejects(f.store.subscribe(repo), /暂停写入/);
    assert.equal(f.storage.raw, raw);
    f.queue.push([android('v2.0.0')]);
    assert.equal((await f.store.checkApp('1.0.0')).newer, true);
    assert.equal(f.storage.raw, raw);
  }
  assert.ok(create({getItem() { throw Error('blocked'); }}).error);
  const f = fixture(), s = f.store;
  f.storage.full = true;
  f.queue.push([], [row(1)]);
  await assert.rejects(s.subscribe(repo), /未保存/);
  assert.equal(s.error, ''); // Quota failure can be retried without reloading.
  assert.deepEqual(s.list(), []);
  f.storage.full = false;
  await s.subscribe(repo);
  assert.equal(s.error, '');
  f.tick();
  await s.check(repo);
  const old = f.storage.raw;
  f.storage.full = true;
  assert.throws(() => s.markRead(repo), /未保存/);
  assert.throws(() => s.unsubscribe(repo), /未保存/);
  assert.equal(s.list()[0].unread, 1);
  assert.equal(f.storage.raw, old);
  f.storage.full = false;
  f.open().markRead(repo);
  assert.throws(() => s.unsubscribe(repo), /另一页面/);
  assert.match(s.error, /另一页面/);
  assert.equal(f.open().list()[0].unread, 0);
}

{
  const f = fixture(), finishes = [], requests = [];
  for (let i = 0; i < 4; i++) {
    finishes.push(hold(f));
    requests.push(f.store.subscribe(`Org/simultaneous${i}`));
  }
  await assert.rejects(f.store.subscribe(repo), /同时检查/);
  for (const finish of finishes.reverse()) finish([row(1)]);
  await Promise.all(requests);
  assert.equal(f.open().list().length, 4);
}

{
  const f = fixture(), s = f.store;
  const finish = hold(f), initial = s.subscribe(repo);
  assert.equal(s.unsubscribe(repo), true);
  f.queue.push([row(2)]);
  await s.subscribe(repo);
  finish([row(1)]);
  await assert.rejects(initial);
  assert.equal(s.list()[0].entries[0].id, 2);
  f.tick();
  const finishCheck = hold(f), oldCheck = s.check(repo);
  assert.equal(s.unsubscribe(repo), true);
  finishCheck([row(3)]);
  await assert.rejects(oldCheck);
  assert.deepEqual(f.open().list(), []);
  const finishAgain = hold(f), again = s.subscribe(repo);
  s.stop();
  f.storage.raw = null;
  assert.ok(f.calls.at(-1).options.signal.aborted);
  finishAgain([row(4)]);
  await assert.rejects(again, /停止/);
  await assert.rejects(s.checkApp('1.0.0'), /停止/);
  assert.equal(f.storage.raw, null);
}

{
  const f = fixture(), s = f.store, page = Array.from({length: 30}, (_, i) => row(i + 1));
  for (let i = 0; i < 20; i++) {
    f.queue.push(page);
    await s.subscribe(`Org/r${i}`);
    assert.ok(s.list().every(r => r.entries.length > 0 && r.entries.length <= 30));
  }
  await assert.rejects(s.subscribe(repo), /20/);
  assert.equal(f.calls.length, 20);
  assert.equal(f.open().list().flatMap(r => r.entries).length, 300);
  f.tick();
  f.queue.push(page);
  assert.equal(await s.check('Org/r0'), 0); // No false unread after history eviction.
  for (let i = 1; i < 20; i++) {
    f.queue.push([row(31)]);
    assert.equal(await s.check(`Org/r${i}`), 1);
  }
  await assert.rejects(s.checkApp('1.0.0'), /频繁/);
  assert.equal(f.calls.length, 40);
  assert.equal(f.open().list().flatMap(r => r.entries).length, 300);
  f.tick(3_600_000);
  f.queue.push([]);
  assert.equal(await s.checkApp('1.0.0'), null);
}

// The app updater and subscriptions share a session-scoped transport, not
// an anonymous fallback or another login's in-flight or rate-limit state.
{
  globalThis.window = Object.assign(new EventTarget(), window);
  const f = fixture(), s = f.store, signed = [];
  f.queue.push(response(429, {'Retry-After':'180'}));
  await assert.rejects(s.subscribe(repo), /受限/);
  let epoch = 0, serve, finish;
  globalThis.xgitAccount = {epoch:() => epoch, user:() => ({login:'fixture'}), readError:code => `登录读取 ${code}`,
    githubFetch:async (url, options) => { signed.push({url, options}); return serve(); }};
  const change = () => { epoch++; window.dispatchEvent(new Event('xgit-account-changed')); };
  for (const code of [401,403,409,429]) {
    change(); serve = () => response(code);
    await assert.rejects(s.subscribe(repo), e => e.status === code && e.message === `登录读取 ${code}`);
  }
  change(); serve = () => { throw Error('private network details'); };
  await assert.rejects(s.subscribe(repo), /检查网络/);
  change(); serve = () => new Promise(resolve => { finish = resolve; });
  const stale = s.subscribe(repo);
  change(); assert.ok(signed.at(-1).options.signal.aborted);
  serve = () => Response.json([row(2)]);
  assert.equal(await s.subscribe(repo), true);
  finish(Response.json([row(1)]));
  await assert.rejects(stale, /取消/);
  assert.equal(s.list()[0].entries[0].id, 2);
  serve = () => Response.json([android('v3.0.0')]);
  assert.equal((await s.checkApp('2.1.1')).newer, true);
  assert.equal(signed.at(-1).url, `https://api.github.com/repos/${official}/releases?per_page=30`);
  change(); serve = () => Response.json([]);
  assert.equal(await s.checkApp('2.1.1'), null);
  assert.equal(f.calls.length, 1); assert.equal(signed.length, 9);
  assert.doesNotMatch(f.storage.raw, /fixture|private network details/);
  s.stop(); delete globalThis.xgitAccount;
}
console.log('PASS: signed and public release inbox, baseline, reads, history limits, cancellation, storage, throttling and Android channel');
