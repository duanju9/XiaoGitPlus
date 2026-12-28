// Run from site/: node android/bookshelf-test.mjs <staged Android build directory>
// Only serve staged assets and fixtures. Block even the fixture hosts while reading.
import assert from 'node:assert/strict';
import {navigate} from './ui-nav.mjs';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {chromium} = createRequire(import.meta.url)('playwright');
const dir = process.argv[2], origin = 'https://appassets.androidplatform.net';
const csp = readFileSync('android/MainActivity.java', 'utf8').match(/"default-src 'none'[^"\n]*"/g).map(JSON.parse)[2];
const browser = await chromium.launch({args:['--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process']});
const errors = [], attempts = [], refreshes = [];
const first = '# 初始说明\n\nOnly this public document should be saved.';
const next = '# 更新后的说明\n\n[相对链接](./guide.md) [站外](https://docs.example.org/)\n\n' +
  '![图片](./art.png) ![远程图片](https://raw.githubusercontent.com/team/demo/HEAD/track.png)\n\n' +
  '<img src="https://example.org/pixel" onerror="alert(1)"><button data-act="labAsk">操作</button>\n\n' +
  '[危险链接](javascript:alert(2))\n\n```sh\n' + 'long-command-'.repeat(50) + '\n```\n\n' + '这一段用于测试离线阅读位置。\n\n'.repeat(120);
const guide = '# 分支手册\n\n[下一节](./more.md)';
const tip='a'.repeat(40);
let update = next, offline = false;
try {
  const p = await browser.newPage({viewport:{width:320,height:720}, isMobile:true, hasTouch:true, locale:'zh-CN'});
  p.setDefaultTimeout(10000);
  p.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  p.on('console', m => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
  p.on('request', r => { if (offline) attempts.push(r.url()); });
  await p.context().route('**/*', r => {
    const u = new URL(r.request().url());
    if (offline) return r.abort();
    if (u.origin === origin && /^\/[\w.-]+$/.test(u.pathname)) {
      if (u.pathname === '/data.json') return r.fulfill({json:[{id:'team/demo',title:'示例项目',desc:'文档',topics:[],stars:25,imgs:[]}]});
      return r.fulfill({path:dir+'/assets'+u.pathname, headers:{'Content-Security-Policy':csp}});
    }
    const headers = {'Access-Control-Allow-Origin':'*'};
    if(u.hostname==='api.github.com') {
      const paths={
        '/repos/team/demo':{id:77,full_name:'team/demo',private:false,default_branch:'main'},
        '/repos/team/demo/git/matching-refs/heads/v2':[{ref:'refs/heads/v2',object:{type:'commit',sha:tip}}],
        '/repos/team/demo/git/matching-refs/tags/v2':[],
        ['/repos/team/demo/contents/manual/start.mdx?ref='+tip]:{path:'manual/start.mdx',type:'file'},
      };
      if(paths[u.pathname+u.search])return r.fulfill({headers,json:paths[u.pathname+u.search]});
    }
    if (u.href === 'https://api.github.com/repos/team/demo/readme') return r.fulfill({headers, json:{
      type:'file', path:'docs/ReadMe.md', encoding:'base64', content:Buffer.from(first).toString('base64'),
      download_url:'https://outside.example/never-use'
    }});
    if (u.hostname === 'raw.githubusercontent.com') {
      if (u.pathname === '/team/demo/HEAD/docs/ReadMe.md') {
        refreshes.push(r.request().headers());
        if (update !== null) return r.fulfill({headers, body:update});
      }
      if (['/team/demo/'+tip+'/manual/start.mdx','/team/demo/HEAD/.env.md'].includes(u.pathname)) return r.fulfill({headers, body:guide});
    }
    return r.fulfill({headers, status:404, body:''});
  });
  await p.addInitScript(() => {
    if (!sessionStorage.fixture) {
      sessionStorage.fixture = '1';
      localStorage.xgit = JSON.stringify({ack:1, reading:'original', recording:true, restore:true, save:[]});
      localStorage.xgitPage = JSON.stringify({page:'收藏', cat:0, mode:0, morePage:1, q:'', items:[], y:0});
    }
    window.calls = [];
    const reply = (id, data) => queueMicrotask(() => xgitReply(id,200,btoa(JSON.stringify(data))));
    window.XGitBridge = {has:()=>false, saved:()=>false, clear:()=>{},
      github(id, action) { calls.push(action); reply(id,{status:200,data:{login:''}}); },
      request(id, action) { calls.push(action); reply(id,{items:[]}); }};
  });
  const state = () => p.evaluate(async () => {
    const get = req => new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
    });
    const db = await get(indexedDB.open('xgit-bookshelf'));
    const tx = db.transaction(['books','texts']);
    const result = await Promise.all(['books','texts'].map(name => get(tx.objectStore(name).getAll())));
    db.close();
    return result;
  });
  const save = p.locator('#xgit-reader .xb-save button:enabled');
  const status = () => p.innerText('#xgit-reader .xb-save [role=status]');
  const submit = async () => { await save.click(); await save.waitFor(); };
  const close = () => p.click('.xr-close');
  const entry = '[data-act=bookshelf]';
  const shelf = p.locator('#bookshelf-dialog[open]');
  const readme = shelf.locator('.xb-read').filter({hasText:'docs/ReadMe.md'});
  const back = async () => {
    assert.equal(await p.evaluate(() => xgitBack()), true);
    await shelf.waitFor({state:'hidden'});
  };
  const fits = () => shelf.locator('.xb-scroll').evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.closest('dialog').offsetWidth <= innerWidth);

  await p.goto(origin+'/index.html');
  await p.click(entry); await shelf.getByText('还没有离线副本').waitFor(); await back();
  await p.evaluate(() => xgitReader.open('team/demo'));
  assert.equal(await save.innerText(), '保存离线');
  assert.deepEqual(await state(), [[],[]]);
  await submit();
  assert.equal(await save.innerText(), '联网更新');
  assert.match(await status(), /离线副本.*\d.*保存/);
  assert.equal(refreshes.length, 0);
  const [[book], [text]] = await state();
  assert.equal(text, first); assert.equal(book.path, 'docs/ReadMe.md');
  assert.doesNotMatch(JSON.stringify(book), /download_url|outside.example|content/);
  await submit();
  assert.equal(refreshes.length, 1); assert.equal(refreshes[0].authorization, undefined);
  const updated = await state();
  assert.ok(updated[0][0].savedAt > book.savedAt); assert.deepEqual(updated[1], [next]);
  for (update of [null, 'x'.repeat(200001), 'sk-'+'x'.repeat(40)]) {
    await submit(); assert.match(await status(), /原副本未改动/); assert.deepEqual(await state(), updated);
  }
  // Simulate a full shelf in the index without allocating 20 MiB of extra bodies.
  const reserve = bytes => p.evaluate(bytes => new Promise((resolve, reject) => {
    const open = indexedDB.open('xgit-bookshelf');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('books', 'readwrite'), books = tx.objectStore('books');
      if (bytes) books.put({id:'reservation', bytes}); else books.delete('reservation');
      tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error);
      open.result.close();
    };
  }), bytes);
  await reserve(20 * 1024 * 1024 - updated[0][0].bytes);
  update = next + 'x';
  await submit(); assert.match(await status(), /书架已满/);
  await reserve(0); assert.deepEqual(await state(), updated);
  // Fail the body write *after* the index write was queued. Both must roll back.
  update = '# 不应写入';
  await p.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name !== 'texts') return put.apply(this, args);
      IDBObjectStore.prototype.put = put;
      throw new DOMException('test quota', 'QuotaExceededError');
    };
  });
  await submit(); assert.match(await status(), /原副本未改动/); assert.deepEqual(await state(), updated);
  await close();
  await p.evaluate(() => xgitReader.navigate('https://github.com/team/demo/blob/HEAD/.env.md'));
  await p.waitForSelector('.xr-copy'); assert.equal(await p.locator('.xb-save').count(), 0); await close();
  await p.evaluate(() => xgitReader.navigate('https://github.com/team/demo/blob/v2/manual/start.mdx'));
  await submit(); await close();
  assert.equal((await state())[0].length, 2);
  assert.doesNotMatch(await p.evaluate(() => localStorage.xgit+' '+localStorage.xgitPage), /初始说明|更新后的说明|分支手册|ReadMe\.md/);
  assert.ok((await p.evaluate(() => calls)).every(a => ['current','directory'].includes(a)));

  await p.reload(); await p.waitForSelector(entry);
  const before = await p.evaluate(() => calls);
  offline = true;
  await p.context().setOffline(true);
  await p.click(entry); await readme.waitFor();
  assert.ok(await fits());
  await p.screenshot({path:dir+'/bookshelf.png'});
  await readme.click(); await shelf.locator('.xb-copy h1').waitFor();
  assert.equal(await shelf.locator('h1').innerText(), '更新后的说明');
  assert.match(await shelf.innerText(), /非实时内容/);
  assert.equal(await shelf.locator('img,script,iframe,video,.xb-copy button,[data-act]').count(), 0);
  assert.deepEqual(await shelf.locator('a[data-xr-external][target=_blank][rel~="noopener"][rel~="noreferrer"]').evaluateAll(nodes => nodes.map(n=>n.href)),
    ['https://github.com/team/demo/blob/HEAD/docs/guide.md','https://docs.example.org/']);
  assert.equal(await shelf.locator('a').count(), 2);
  await p.emulateMedia({colorScheme:'dark'}); assert.ok(await fits());
  await p.screenshot({path:dir+'/bookshelf-dark.png'});
  await shelf.locator('.xb-scroll').evaluate(node => new Promise(resolve => {
    node.addEventListener('scroll', () => resolve(), {once:true});
    node.scrollTop = (node.scrollHeight - node.clientHeight) * .42;
  }));
  await back();
  await p.click(entry); await readme.getByText(/已读 42%/).waitFor(); await readme.click();
  await shelf.locator('.xb-copy').waitFor();
  const progress = await shelf.locator('.xb-scroll').evaluate(n => n.scrollTop / (n.scrollHeight - n.clientHeight));
  assert.ok(Math.abs(progress - .42) < .01);
  await shelf.getByText('‹ 书架').click();
  const card = shelf.locator('.xb-item').filter({hasText:'manual/start.mdx'});
  await card.locator('.xb-read').click();
  assert.equal(await shelf.locator('a').getAttribute('href'), 'https://github.com/team/demo/blob/'+tip+'/manual/more.md');
  await shelf.getByText('‹ 书架').click();
  await card.getByText('删除',{exact:true}).click(); await card.getByText('取消').click();
  assert.equal((await state())[0].length, 2);
  await card.getByText('删除',{exact:true}).click(); await card.getByText('确认删除').click();
  await card.waitFor({state:'hidden'}); await readme.waitFor();
  assert.deepEqual((await state())[1], [next]);
  await back();
  assert.deepEqual(attempts, []); assert.deepEqual(await p.evaluate(() => calls), before);
  offline = false;
  await p.context().setOffline(false);

  // A network response delivered after erase cannot recreate the deleted copy.
  await p.evaluate(() => xgitReader.open('team/demo'));
  assert.equal(await save.innerText(), '联网更新');
  await p.evaluate(async () => {
    const file = xgitResearch.file;
    let finish;
    xgitResearch.file = () => new Promise(resolve => { finish = resolve; });
    const pending = document.querySelector('.xb-save button').onclick();
    await xgitBookshelf.clear();
    finish({text:'late response'});
    await pending;
    xgitResearch.file = file;
    xgitReader.close();
  });
  assert.deepEqual(await state(), [[],[]]);
  await p.evaluate(() => xgitReader.open('team/demo')); await submit(); await close();
  assert.deepEqual((await state())[1], [first]);
  await navigate(p,'设置'); await p.click('#clearData'); await p.click('#confirmErase');
  await p.waitForSelector('#notice[open]');
  assert.deepEqual(await state(), [[],[]]); assert.deepEqual(errors, []);
  console.log('PASS: manual README/Markdown copies, exact-path refresh, quota rollback, offline links, progress, delete, Android back and erase');
} finally { await browser.close(); }
