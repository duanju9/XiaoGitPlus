// Exercise staged assets under the actual Android CSP. All traffic terminates in this test.
import assert from 'node:assert/strict';
import {navigate} from './ui-nav.mjs';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const {chromium} = createRequire(import.meta.url)('playwright');
const dir = process.argv[2], origin = 'https://appassets.androidplatform.net';
const csp = readFileSync('android/MainActivity.java','utf8').match(/"default-src 'none'[^"\n]*"/g).map(JSON.parse)[2];
const browser = await chromium.launch({args:['--disable-dev-shm-usage','--disable-gpu','--no-zygote','--single-process']});
const errors = [], requests = [];
const original = ['team/notes', 'old/retired', 'team/paper', ...Array.from({length:1000}, (_,i) => `demo/repo-${i}`)];
const note = '私人标记 <img src=x> "读完再试"';
const group = '前端 & <库>';
try {
  const p = await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,locale:'zh-CN'});
  p.setDefaultTimeout(9000);
  p.on('pageerror', e => {errors.push(e.message); console.error(e.message);});
  p.on('console', m => {if (/Content Security Policy/i.test(m.text())) errors.push(m.text());});
  await p.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.origin === origin && /^\/[\w.-]+$/.test(u.pathname)) {
      if (u.pathname === '/data.json') return r.fulfill({json:[{id:'team/notes',title:'随手记',desc:'可离线运行的笔记工具',topics:['notes'],stars:325,imgs:[],lang:'Go'}]});
      return r.fulfill({path:dir+'/assets'+u.pathname, headers:{'Content-Security-Policy':csp}});
    }
    requests.push(decodeURIComponent(u.href));
    if (u.hostname === 'api.github.com') return r.fulfill({json:{items:[]},headers:{'Access-Control-Allow-Origin':'*'}});
    if (u.hostname === 'raw.githubusercontent.com') return r.fulfill({body:'# Document\nA public document.',headers:{'Access-Control-Allow-Origin':'*'}});
    return r.fulfill({status:404,body:''});
  });
  await p.addInitScript(ids => {
    if (!sessionStorage.fixture) {
      sessionStorage.fixture = '1';
      localStorage.xgit = JSON.stringify({ack:1, save:ids, pins:['notes'], reading:'original', recording:true,
        extra:{'team/paper':{id:'team/paper',title:'论文阅读',desc:'阅读和整理学术文献',topics:[],stars:18,imgs:[]}},
        comments:{'team/notes':['以前的留言']}});
      localStorage.xgitPage = JSON.stringify({page:'收藏',cat:0,mode:0,morePage:1,q:'',items:['team/paper'],y:0});
    }
    window.mockCalls = [];
    const reply = (id, data) => queueMicrotask(() => xgitReply(id,200,btoa(unescape(encodeURIComponent(JSON.stringify(data))))));
    window.XGitBridge = {has:()=>true, saved:()=>false, clear:()=>{},
      github(id, action, data) {mockCalls.push([action,data]); reply(id,{status:200,data:{login:''}});},
      request(id, action, base, body) {mockCalls.push([action,body]); reply(id,{choices:[{message:{content:'回答'}}],usage:{total_tokens:20}});}};
  }, original);
  const click = s => p.locator(s).first().click();
  const read = () => p.evaluate(() => JSON.parse(localStorage.xgit));
  const privateData = () => p.evaluate(() => JSON.parse(localStorage.getItem(xgitFavorites.key)));
  const query = async (value, count) => {
    await p.fill('#favQuery', value);
    await p.waitForFunction(n => document.querySelector('#favCount')?.textContent === `${n} 个项目`, count);
  };
  const fits = async () => {
    const widths = await p.evaluate(() => [innerWidth, document.documentElement.scrollWidth, ...[...document.querySelectorAll('#favoritePanel[open] .fav-body')].map(x=>x.scrollWidth - x.clientWidth)]);
    assert.ok(widths[1] <= widths[0]+1 && (widths[2] || 0) <= 1, `viewport overflow: ${widths}`);
  };
  const submit = () => click('#favoritePanel [data-submit]');
  const close = () => click('#favoritePanel [data-cancel]');
  await p.goto(origin+'/index.html');
  await p.waitForSelector('#favQuery');
  assert.equal(await p.locator('#feed article').count(),24);
  assert.equal(await p.innerText('#favCount'),'1003 个项目');
  assert.equal(await p.locator('article').first().getAttribute('data-id'), original[0]);
  assert.equal(await p.locator('article[data-id="old/retired"]').count(),1);
  await click('[data-atlas=filters]');await click('[data-atlas=option][data-choice="待核实"]');await click('[data-atlas=apply]');
  assert.equal(await p.innerText('#favCount'),'1002 个项目');
  await click('[data-fav=batch]');await click('[data-fav=all]');assert.equal(await p.innerText('#favSelected'),'已选 1002 / 1002');
  await click('[data-atlas=reset]');assert.equal(await p.innerText('#favSelected'),'已选 0 / 1003');await click('[data-fav=batch]');
  await click('article [data-atlas=portrait]');await click('[data-atlas=edit]');await click('[data-atlas=manual][data-choice="硬件固件"]');
  await click('[data-atlas=save-edit]');await click('#atlasPortrait [data-atlas=close]');
  assert.match(await p.evaluate(()=>localStorage['xgit.lens.v1']),/硬件固件/);
  await fits();
  await click('[data-group=none]');
  await click('[data-fav=manage]');
  await p.fill('#favName','   '); await submit();
  assert.match(await p.innerText('#favoritePanel [role=alert]'), /请输入/);
  await p.fill('#favName','前端'); await submit();
  await p.fill('#favName',' 前端 '); await submit();
  assert.match(await p.innerText('#favoritePanel [role=alert]'), /已存在/);
  await click('[data-rename]'); await p.fill('#favName',group); await submit(); await close();
  await click('[data-fav=batch]');
  await click('[data-fav=all]');
  assert.equal(await p.innerText('#favSelected'),'已选 1003 / 1003');
  await click('.fav-pages button:last-child');
  assert.equal(await p.locator('[data-fav-check]:checked').count(),24);
  await click('[data-fav=add]');
  assert.equal(await p.innerText('#favCount'),'0 个项目');
  await click('#end button');
  await click('[data-fav=batch]'); await click('[data-fav-check]'); await click('[data-fav=remove]');
  await click('[data-group=none]');
  assert.equal(await p.innerText('#favCount'),'1 个项目');
  await click('.fav-card'); await p.fill('#favNote',note); await p.selectOption('#favEditStatus','using');
  await click('.fav-checks input'); await p.fill('#favName','工作'); await click('[data-create]');
  await fits(); await p.screenshot({path:dir+'/favorite-edit.png'}); await submit();
  assert.equal((await privateData()).items['team/notes'].groups.length,2);
  await click('#end button'); await query('私人标记',1);
  assert.equal(await p.innerText('.fav-note'),note);
  assert.equal(await p.locator('.fav-note img, .fav-groups 库').count(),0);
  await p.selectOption('#favStatus','parked'); await click('#end button');
  await query('学术文献',1); assert.equal(await p.locator('article').getAttribute('data-id'), 'team/paper');
  await query('OLD/RETIRED',1); await p.waitForSelector('article[data-id="old/retired"]');
  await query('',1003); await p.selectOption('#favStatus','using');
  await p.evaluate(() => {scrollTo(0,0); window.dispatchEvent(new Event('pagehide'));});
  await p.screenshot({path:dir+'/favorites.png'});
  assert.doesNotMatch(await p.evaluate(()=>localStorage.xgit+' '+localStorage.xgitPage),/私人标记|前端|工作/);
  assert.deepEqual((await read()).save, original);
  await p.reload(); await p.waitForSelector('.fav-note');
  assert.equal(await p.inputValue('#favQuery'), '');
  assert.equal(await p.innerText('#favCount'),'1003 个项目');
  await click('article h3'); assert.equal(await p.innerText('#notes'), '以前的留言');
  await click('.scroll [data-act=editFavorite]'); await p.fill('#favNote','未提交的修改'); await p.evaluate(()=>xgitBack());
  await p.waitForSelector('.detail'); assert.equal((await privateData()).items['team/notes'].note,note);
  await click('.actions [data-act="收藏"]');assert.deepEqual((await read()).save,original);
  await click('#favoritePanel [data-unsave]');assert.equal((await read()).save.includes(original[0]),false);
  await click('.actions [data-act="收藏"]');assert.equal(await p.locator('.fav-pick-list :checked').count(),2);
  await submit();await click('[data-act="关闭"]');
  await p.waitForSelector('.fav-note'); assert.equal(await p.innerText('.fav-note'),note);
  await click('[data-fav=manage]'); await click('[data-delete]'); await submit(); await close();
  assert.deepEqual((await read()).save, original);
  assert.equal((await privateData()).items['team/notes'].groups.length,1);
  await click('[data-act=savedAsk]'); assert.equal(await p.locator('[data-add-repo]').count(),40);
  await click('[data-add-repo="team/notes"]'); await p.fill('#labInput','介绍'); await click('#labSend');
  await p.waitForSelector('.lab-answer'); await click('#labClose');
  const calls = await p.evaluate(()=>window.mockCalls);
  assert.deepEqual(calls.map(x=>x[0]), ['current','chat']);
  assert.doesNotMatch(JSON.stringify([requests,calls]),/私人标记|前端|工作|以前的留言|硬件固件|xgit\.lens/);
  await p.emulateMedia({colorScheme:'dark'});
  for (const width of [320,390,768,1280]) {
    await p.setViewportSize({width,height:780});
    await fits();
    if (width===390) await p.screenshot({path:dir+'/favorites-dark.png'});
  }
  await click('[data-act=tab1]'); assert.equal(await p.innerText('.topic [data-act=topic]'),'#notes');
  await navigate(p,'设置'); await click('#clearData'); await click('#confirmErase');
  await p.waitForSelector('#notice[open]');
  assert.equal(await p.evaluate(()=>localStorage.getItem('xgit.favorites.v1')),null);
  assert.equal(await p.evaluate(()=>localStorage.getItem('xgit.lens.v1')),null);
  assert.equal(await p.evaluate(()=>localStorage.getItem('xgit')),null);
  // A broken previous profile must not be silently replaced after re-opening.
  await p.evaluate(()=>{localStorage.xgit='{"save":null}';localStorage.xgitPage='previous snapshot';});
  await p.reload();await click('#enterApp');await p.waitForSelector('main [role=alert]');
  await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  assert.deepEqual(await p.evaluate(()=>[localStorage.xgit,localStorage.xgitPage]),['{"save":null}','previous snapshot']);
  assert.deepEqual(errors,[]);
  console.log('PASS: staged shelf with 1003 favorites / 24 cards, migration, batch across pages, modal, privacy, restore, tags, ask, erase, narrow/dark/tablet');
} finally {await browser.close();}
