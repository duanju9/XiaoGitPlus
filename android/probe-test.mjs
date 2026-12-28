// node android/probe-test.mjs — mock transport installed before import, no DOM or network.
import assert from 'node:assert/strict';

const id = 'Team/My.tool', api = 'https://api.github.com/repos/' + id;
const paths = [api, api + '/readme', api + '/releases?per_page=30'];
const secret = 'DO_NOT_EXPORT', external = 'https://example.invalid/' + secret;
const calls = [], touched = [], queue = [];
globalThis.window = {};
for (const key of ['localStorage', 'sessionStorage', 'xgitMobile', 'xgitResearch', 'xgitReleases']) {
  for (const obj of [window, globalThis]) Object.defineProperty(obj, key, {
    configurable: true, get() { touched.push(key); throw Error(secret); }
  });
}
globalThis.fetch = async (url, options) => {
  calls.push({url, options});
  const reply = queue.shift();
  if (reply instanceof Error) throw reply;
  if (typeof reply === 'function') return reply(options);
  return reply instanceof Response ? reply : Response.json(reply);
};
await import('../public/probe.js');
assert.deepEqual(Object.keys(window), ['xgitProbe']);
const {inspect} = window.xgitProbe;
const chinese = /^[\u4e00-\u9fff。，：、]+$/;
const hidden = e => e instanceof Error && chinese.test(e.message);
const aborted = e => hidden(e) && e.name === 'AbortError';
const tick = () => new Promise(resolve => setImmediate(resolve));
function verify(count) {
  assert.deepEqual(touched, []);
  assert.equal(queue.length, 0);
  assert.deepEqual(calls.map(c => c.url), paths.slice(0, count));
  for (const {options} of calls.splice(0)) {
    assert.ok(options.signal instanceof AbortSignal);
    assert.deepEqual({...options, signal: null}, {method: 'GET', mode: 'cors', credentials: 'omit', redirect: 'error',
      cache: 'no-store', referrerPolicy: 'no-referrer', headers: {Accept: 'application/vnd.github+json'}, signal: null});
  }
}
async function probe(...replies) {
  queue.push(...replies);
  const proof = await inspect(id, {token: secret, branch: secret, url: external});
  verify(replies.length);
  assert.ok(Number.isSafeInteger(proof.checked) && proof.checked <= Date.now());
  assert.ok(proof.warnings.every(s => chinese.test(s)));
  assert.doesNotMatch(JSON.stringify(proof), /DO_NOT_EXPORT/);
  return proof;
}
const status = code => Response.json({message: external}, {status: code});
const headers = (data, headers) => Response.json(data, {headers});
const changed = (data, prop, value) => Object.defineProperty(Response.json(data), prop, {value});
const stream = (...parts) => new Response(new ReadableStream({start(c) {
  for (const part of parts) c.enqueue(Buffer.from(part));
  c.close();
}}), {headers: {'Content-Type': 'application/vnd.github+json; charset=utf-8'}});
const created = '2018-01-02T03:04:05Z', pushed = '2020-02-29T04:05:06.789Z';
const meta = {full_name: id.toLowerCase(), private: false, visibility: 'public', language: 'C++', description: '中文工具',
  stargazers_count: 0, archived: false, created_at: created, pushed_at: pushed, topics: ['audio', 'open-source'],
  parent: {full_name: 'Base/Tool', private: false, url: external}, license: {spdx_id: 'Apache-2.0', url: external},
  homepage: external, owner: {email: secret}, token: secret};
const md = '# 资料 📚\n基于 [上游](https://github.com/Base/Tool)\n![图](https://example.invalid/never)\n';
const doc = {type: 'file', path: 'docs/README.md', encoding: 'base64', size: Buffer.byteLength(md), download_url: external,
  content: Buffer.from(md).toString('base64').replace(/.{60}/g, '$&\n')};
const asset = name => ({name, state: 'uploaded', browser_download_url: external});
const version = {tag_name: 'v1.0', published_at: created, prerelease: false, draft: false, body: secret,
  assets: [asset('app.apk'), {...asset(secret), state: 'new'}]};
const beta = {...version, tag_name: secret, prerelease: true, assets: [asset(secret)]};
const draft = {...beta, prerelease: false, draft: true};

// The metadata identity gate must precede both supplementary requests.
for (const bad of [null, {id}, '', 'a/.', 'a/..', 'x/y/z', '-bad/x', 'x/%2e', 'x/y?x', 'x/y#z', 'x/\\y',
  'a'.repeat(40) + '/x', 'x/' + 'a'.repeat(101), 'x/y\n', external]) await assert.rejects(inspect(bad), hidden);
const stopped = new AbortController();
stopped.abort(Error(secret));
await assert.rejects(inspect(id, {signal: stopped.signal}), aborted);
verify(0);
for (const bad of [new Error(external), null, [], {}, ...[401, 403, 404, 429, 500].map(status),
  new Response(null, {status: 304}), Response.json(meta, {status: 206}), changed(meta, 'url', external),
  changed(meta, 'redirected', true), headers(meta, {'content-type': 'text/html'}), headers(meta, {'content-length': '128001'}),
  stream(JSON.stringify(meta), ' '.repeat(128_000)), stream(JSON.stringify(meta), [0xc3]), stream('{'),
  ...[{full_name: 'other/item'}, {private: true}, {private: undefined}, {private: 'false'}, {disabled: true},
    {visibility: 'internal'}, {visibility: null}].map(change => ({...meta, ...change}))]) {
  queue.push(bad);
  await assert.rejects(inspect(id), hidden);
  verify(1);
}

{
  const bytes = Buffer.from(JSON.stringify(meta)), split = bytes.indexOf('中文') + 1;
  const recent = {...version, tag_name: 'app/v2', published_at: pushed, assets: [asset('app.apk'), asset('app.dmg')]};
  const {checked, ...proof} = await probe(stream(bytes.subarray(0, split), bytes.subarray(split)), doc,
    headers([version, beta, draft, recent], {Link: `<${external}>; rel="next"`}));
  assert.deepEqual(proof, {desc: '中文工具', lang: 'C++', topics: meta.topics, stars: 0, archived: false, created, pushed,
    license: 'Apache-2.0', parent: 'Base/Tool', readme: md, assets: ['app.apk', 'app.dmg'],
    releases: [{tag: 'app/v2', at: pushed}, {tag: 'v1.0', at: created}], warnings: []});
  for (const type of ['text/plain', 'text/markdown; charset=UTF-8', 'application/vnd.github.raw+json']) {
    assert.equal((await probe(meta, new Response(md, {headers: {'content-type': type}}), [version])).readme, md);
  }
  const partial = await probe({...meta, parent: {...meta.parent, private: true}, archived: 'false', stargazers_count: -1,
    license: {spdx_id: 'NOASSERTION'}, created_at: '2023-02-29T12:00:00Z', pushed_at: '9999-01-01T00:00:00Z',
    topics: ['some', {}], description: {}, language: external}, status(404), [beta, draft]);
  assert.deepEqual(Object.keys(partial).sort(), ['assets', 'checked', 'releases', 'warnings']);
  assert.deepEqual(partial.assets, []);
  assert.deepEqual(partial.releases, []);
  assert.match(partial.warnings[0], /未找到项目说明/);
  assert.match(partial.warnings[1], /最近一页未见正式版/);
  const inaccessible = await probe(meta, status(500), status(404));
  assert.equal(inaccessible.warnings.length, 2);
  assert.doesNotMatch(inaccessible.warnings.join(''), /未见正式版|未找到项目说明/);
  assert.ok(!('releases' in inaccessible || 'assets' in inaccessible || 'readme' in inaccessible));
}

// Neither truncated valid prefixes nor malformed later rows are usable evidence.
for (const bad of [new Error(secret), status(500), changed(doc, 'url', api), changed(doc, 'redirected', true),
  headers(doc, {'content-type': 'application/jsonp'}), headers(doc, {'content-length': '320001'}),
  new Response(JSON.stringify(doc)), new Response('<html>error'), new Response('x'.repeat(210_001)),
  stream(JSON.stringify(doc), ' '.repeat(320_000)), ...[{type: 'symlink'}, {encoding: 'none'}, {size: 0},
    {content: '****'}, {content: 'YQ==', size: 2}, {content: '/w==', size: 1}, {content: 'AA==', size: 1},
    {content: 'YQ=='.repeat(3)}, {private: true}, {full_name: 'Other/Tool'}].map(change => ({...doc, ...change}))]) {
  const proof = await probe(meta, bad, [version]);
  assert.ok(!('readme' in proof));
  assert.equal(proof.releases.length, 1);
  assert.equal(proof.warnings.length, 1);
}
for (const bad of [new Error(secret), status(404), changed([version], 'url', external),
  headers([version], {'content-type': 'text/html'}), headers([version], {'content-length': '2000001'}),
  stream(JSON.stringify([version]), ' '.repeat(2_000_000)), {}, Array(31).fill(beta), [version, null], [version, version],
  ...[{draft: null}, {prerelease: 0}, {private: true}, {published_at: '2023-02-30T02:00:00Z'}, {tag_name: '..'},
    {assets: {}}, {assets: [asset('../fake.apk')]}, {assets: [asset(external)]}]
    .map(change => [version, {...version, tag_name: 'another', ...change}])]) {
  const proof = await probe(meta, doc, bad);
  assert.equal(proof.readme, md);
  assert.ok(!('releases' in proof || 'assets' in proof));
  assert.equal(proof.warnings.length, 1);
  assert.doesNotMatch(proof.warnings[0], /未见正式版/);
}

// A successful final quota unit still counts: keep it but issue no further GET.
const last = data => headers(data, {'X-RateLimit-Remaining': '0'});
assert.match((await probe(last(meta))).warnings[0], /访问受限/);
assert.equal((await probe(meta, last(doc))).readme, md);
for (const limited of [status(403), status(429), Response.json({}, {status: 503, headers: {'Retry-After': '120'}})]) {
  const proof = await probe(meta, limited);
  assert.match(proof.warnings[0], /访问受限/);
  assert.ok(!('releases' in proof || 'readme' in proof));
}

// Ignore cancellation in the mock itself: no late response may start a new
// request, leak the caller's abort reason, or return even partial evidence.
for (const prefix of [[], [meta], [meta, doc]]) {
  const controller = new AbortController();
  let finish;
  queue.push(...prefix, () => new Promise(resolve => { finish = resolve; }));
  const pending = inspect(id, {signal: controller.signal});
  await tick();
  controller.abort(Error(external));
  await assert.rejects(pending, aborted);
  assert.ok(calls.at(-1).options.signal.aborted);
  finish(Response.json([meta, doc, [version]][prefix.length]));
  await tick();
  verify(prefix.length + 1);
}
{
  const controller = new AbortController();
  let canceled = false;
  queue.push(meta, new Response(new ReadableStream({cancel() { canceled = true; }}), {headers: {'content-type': 'application/json'}}));
  const pending = inspect(id, {signal: controller.signal});
  await tick();
  controller.abort();
  await assert.rejects(pending, aborted);
  assert.ok(canceled);
  verify(2);
}
{
  const timer = globalThis.setTimeout, now = Date.now;
  let expire;
  try {
    queue.push(() => new Promise(() => {}));
    globalThis.setTimeout = fn => { expire = fn; return 0; };
    const pending = inspect(id);
    expire();
    await assert.rejects(pending, /超时/);
    verify(1);
    globalThis.setTimeout = timer;
    // A suspended tab can resume after its deadline before a timer runs.
    queue.push(meta, () => { Date.now = () => now() + 21_000; return Response.json(doc); });
    await assert.rejects(inspect(id), /超时/);
    verify(2);
  } finally { globalThis.setTimeout = timer; Date.now = now; }
}
// A signed probe may only use the shared reader. Network failures, denied
// metadata and an exhausted optional request never retry anonymously.
{
  const mock = globalThis.fetch;
  let epoch = 1, anonymous = 0;
  globalThis.fetch = async () => { anonymous++; throw Error(secret); };
  globalThis.xgitAccount = {user:() => ({login:'fixture'}), epoch:() => epoch, githubFetch:mock,
    readError:code => `读取失败 ${code}`, get request() { touched.push('request'); throw Error(secret); }};
  assert.equal((await probe(meta, doc, [version])).readme, md);
  for (const code of [401,403,409,429]) {
    queue.push(status(code));
    await assert.rejects(inspect(id), e => e.message === `读取失败 ${code}`);
    verify(1);
  }
  queue.push(meta, Object.assign(Error(secret), {status:401}));
  const partial = await inspect(id);
  verify(2);
  assert.deepEqual(partial.warnings, ['项目说明：读取失败 401']);
  queue.push(Error(secret));
  await assert.rejects(inspect(id), hidden); verify(1);
  queue.push(() => { epoch++; return Response.json(meta); });
  await assert.rejects(inspect(id), aborted); verify(1);
  assert.equal(anonymous, 0);
  delete globalThis.xgitAccount; globalThis.fetch = mock;
}
console.log('PASS: signed and public probes, identity, bounded evidence, quota stops, partial results, timeout and cancellation');
