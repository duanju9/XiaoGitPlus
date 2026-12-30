// Offline only. The VM and browser each replace fetch; no test uses an account or real API.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';

const source = readFileSync('public/finder.js','utf8');
const win = {}, calls = [];
let reply;
const rest = async (href,opt) => {
  assert.equal(opt.redirect,'manual'); assert.equal(opt.credentials,'omit');
  assert.equal(opt.referrerPolicy,'no-referrer'); assert.ok(opt.signal);
  const u = new URL(href); assert.equal(u.origin,'https://api.github.com');
  const path = u.pathname + u.search; calls.push(path);
  const value = await reply(path);
  return value instanceof Response ? value : Response.json(value);
};
runInNewContext(source,{window:win,fetch:rest,AbortController,setTimeout,clearTimeout,TextDecoder,atob});
const {parse,resolve} = win.xgitFinder;
const target = 'eternity4719/HowToLiveBetter', page = 'https://github.com/' + target;
for (const s of [target,page,page + '.git',target + '.git/',page + '/?from=share#demo',`《低成本人生指南》 ${page}。`,
  `链接：${page}，提取码 123456`, `看 [指南](${page}) ！`, `www.github.com/${target}`]) {
  const parsed = parse(s);
  assert.equal(parsed.kind,'repo',s); assert.equal(parsed.id,target,s); assert.equal(parsed.href,page,s);
  assert.doesNotMatch(JSON.stringify(parsed),/123456|from=share|#demo/);
}
for (const suffix of ['/releases/tag/v1.0','/issues/8','/pull/14','/discussions/2','/tree/Dev','/blob/Dev/README.md','/commit/abcdef1']) {
  const item = parse(page + suffix + '?token=123#L8');
  assert.equal(item.href,page + suffix); assert.equal(item.id,target);
}
for (const term of ['低成本人生指南','HowToLiveBetter','安卓/iOS 通用工具','音乐/视频','Android/iOS photo editor','#code','user:team']) {
  assert.equal(parse(term).kind,'text',term); assert.equal(parse(term).text,term);
}
for (const term of ['@Team-42','作者:Team-42','作者： Team-42','USER:Team-42','https://github.com/Team-42/',
  'github.com/Team-42','https://www.github.com/Team-42']) {
  const item=parse(term,{need:true});
  assert.equal(item.kind,'text',term); assert.equal(item.text,'user:Team-42',term); assert.equal(item.author,'Team-42',term);
}
assert.equal(parse('@0').author,'0'); assert.equal(parse('@'+'z'.repeat(39)).author,'z'.repeat(39));
assert.equal(parse('Team-42').author,undefined); assert.equal(parse('Team-42/Project').kind,'repo');
for (const s of ['',null,12,'https://github.com.evil.org/a/b','https://github.com@evil.test/a/b','https://me:pass@github.com/a/b',
  '@','@-owner','@owner-','@a--b','user:abc/def','user:abc user:other','作者:abc org:other','@a_b','@a.b','@'+'a'.repeat(40),
  'https://github.com/abc?token=pass','https://github.com/abc#files','https://github.com/login','https://github.com/%61bc',
  'https://github.com@evil.test/abc','https://me:pass@github.com/abc','user:sk-syntheticSecret','@abc https://github.com/a/b',
  'https://evil.test/?q=https://github.com/a/b','notgithub.com/a/b','http://github.com/a/b','javascript://github.com/a/b',
  'https://github.com:443/a/b','https://github.com/a/b/..','https://github.com/a/b/../../x/y','https://github.com/a/b/../issues',
  'https://github.com/a/%62','https://github.com/a/b/blob/main/%2E%2E/b','https://github.com/a/b/tree/Dev%252Fother',
  'https://github.com/a/b/blob/d/%2Fetc','https://github.com/a/b/blob/main/dir%5cfile','https://github.com/a/b/tree/a%00b',
  'https://github.com/a/b/unknown/x','https://github.com/a/b/blob/main','https://github.com/search/repositories',
  'https://github.com/settings/tokens','https://github.com/orgs/sample','https://github.com/topics/tools','https://github.com/login/oauth',
  'https://github.com/copilot/chat','https://github.com/a/b/blob/main/%67hp_token','javascript:alert(1)',
  'token=something','ghp_fake_key','这是私密口令：7890','a/..','a/b/c','a/b\u202e','https://github.com/a/b/blob/b/%zz']) {
  assert.equal(parse(s).kind,'invalid',String(s));
}
assert.equal(parse(`${page} ${page.toLowerCase()}?source=z`).kind,'repo');
assert.equal(parse('a/b c/d').items.length,2);
assert.equal(parse(`${page},https://github.com/other/code`).items.length,2);
assert.equal(parse('tools/task-management-board').kind,'repo');
assert.equal(parse(`${page}/tree/Dev ${page}/tree/dev`).items.length,2);
assert.equal(parse(`中文名 ${page}`).suggestion,'中文名');
assert.equal(parse(`中文名 ${page} 密码 1111`).suggestion,undefined);
assert.equal(parse('https://raw.githubusercontent.com/demo/code/refs/heads/dev/doc.md').scope,'heads');
assert.equal(calls.length,0);

const sha = 'a'.repeat(40), other = 'b'.repeat(40);
const ref = (name,hash=sha,type='commit') => ({ref:'refs/' + name,object:{type,sha:hash}});
const base = '/repos/demo/book';
const link = parse('https://github.com/demo/book/blob/Work/fix/notes/%E9%A6%96%E9%A1%B5.md');
reply = path => {
  if (path === base + '/git/matching-refs/heads/Work') return [ref('heads/work'),ref('heads/Work/fix'),ref('heads/Work/fixed')];
  if (path === base + '/git/matching-refs/tags/Work') return [ref('tags/Work',other,'tag')];
  if (path === base + '/git/tags/' + other) return {sha:other,object:{type:'commit',sha:other}};
  if (path === base + '/contents/notes/%E9%A6%96%E9%A1%B5.md?ref=' + sha) return {path:'notes/首页.md',type:'file'};
  if (path === base + '/contents/fix/notes/%E9%A6%96%E9%A1%B5.md?ref=' + other) return {path:'fix/notes/首页.md',type:'file'};
  throw Error('unexpected mock request: ' + path);
};
const choices = await resolve(link,{allowed:id => id === 'demo/book'});
assert.deepEqual(Array.from(choices,x => [x.ref,x.path,x.tip,x.sha]),[
  ['Work/fix','notes/首页.md',sha,undefined],['Work','fix/notes/首页.md',other,other],
]);
assert.equal(calls.length,5);
const block = new AbortController(); block.abort();
await assert.rejects(resolve(link,{signal:block.signal}),/停止/);
await assert.rejects(resolve(link,{allowed:() => false}),/屏蔽/); assert.equal(calls.length,5);
reply = path => path.includes('matching-refs/heads/') ? [ref('heads/Work/fix')] :
  path.includes('matching-refs/tags/') ? [] : {path:'wrong.md',type:'file'};
assert.equal((await resolve(link)).length,0,'wrong path must not open');
const encoded = parse('https://github.com/demo/book/tree/Work%2Ffix');
assert.equal((await resolve(encoded))[0].ref,'Work/fix');
reply = path => path.includes('/tags/') ? [ref('tags/Work/fix',other)] : [ref('heads/Work/fix')];
assert.deepEqual(Array.from(await resolve(encoded),x => x.sha),[sha,other]);
reply = path => path.endsWith('/commits/aaaaaaa') ? {sha} : [];
assert.equal((await resolve(parse('https://github.com/demo/book/commit/aaaaaaa')))[0].sha,sha);
reply = () => Response.json({},{status:429});
await assert.rejects(resolve(encoded),/额度/);
reply = () => Response.json([],{headers:{'Content-Length':'99999999'}});
await assert.rejects(resolve(encoded),/过大/);
console.log('finder: parser, privacy, exact refs, tag collision, path/size/abort guards passed');

const {chromium} = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({args:['--no-zygote','--single-process','--disable-gpu','--disable-dev-shm-usage']});
try {
  const p = await browser.newPage({viewport:{width:320,height:720},locale:'zh-CN',isMobile:true,hasTouch:true});
  const errors = [], outside = [];
  p.setDefaultTimeout(8000);
  p.on('pageerror',e => { errors.push(e.message); console.error(e); });
  const host = 'https://appassets.androidplatform.net';
  const styles = ['style.css','suite.css','appearance.css','finder.css'];
  await p.route('**/*',r => {
    const u = new URL(r.request().url());
    if (u.origin === host && u.pathname === '/') return r.fulfill({contentType:'text/html',
      headers:{'Content-Security-Policy':"default-src 'none'; style-src 'self'; script-src 'self'"},
      body:`<!doctype html><html lang="zh-CN" data-xg-theme="light"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${styles.map(f => `<link rel="stylesheet" href="/${f}">`).join('')}<script src="/finder.js"></script><body><div id="head"></div><div id="cards"></div><div id="settings"></div></body></html>`});
    if (u.origin === host && ['finder.js',...styles].includes(u.pathname.slice(1))) return r.fulfill({path:'public' + u.pathname});
    outside.push(u.href); return r.abort();
  });
  await p.goto(host + '/');
  await p.evaluate(() => {
    const head = document.getElementById('head'), cards = document.getElementById('cards');
    const log = window.log = {rest:[],api:[],run:[],notices:[],draw:[],authors:[]};
    window.db = []; window.hidden = new Set();
    window.item = (id,extra={}) => ({id,title:id.split('/')[1],desc:'',stars:0,branch:'main',topics:[],imgs:[],...extra});
    window.meta = (id,n=900) => ({full_name:id,id:n,private:false,visibility:'public',default_branch:'main'});
    window.respond = path => meta(path.slice('/repos/'.length));
    window.fetch = async (url,opt) => {
      const u = new URL(url), route = u.pathname + u.search;
      log.rest.push([route,opt.credentials,opt.referrerPolicy,opt.redirect]);
      if (u.origin !== 'https://api.github.com' || !opt.signal) throw Error('bad REST request');
      const data = await window.respond(route,opt.signal);
      return data instanceof Response ? data : Response.json(data);
    };
    window.list = () => [];
    window.stopped = false;
    const allowed = id => !hidden.has(id.toLowerCase());
    const known = id => db.find(x => x.id.toLowerCase() === id.toLowerCase());
    window.finder = xgitFinder.create({storage:localStorage,stopped:() => stopped,allowed,known,
      blocked:s => s?.includes('禁用测试'),projects:() => db,
      accept(x) { const existing = known(x.id); if (existing) return Object.assign(existing,x); db.push(x); return x; },
      translate:x => x.cachedTranslation || x.zh || '',toast:m => log.notices.push(m),run:(...args) => log.run.push(args),
      api(path,{signal}) { log.api.push(path); return window.list(new URL(path,location.href).searchParams,signal); },
      searchAuthors(term,{signal}) { log.authors.push([term,!!signal]); return [{login:'octo'+'a'.repeat(35),type:'Organization'}]; },
    });
    window.begin = (value,restoring=false) => {
      head.replaceChildren();
      return finder.start(value,{host:head,restoring,draw(items) {
        cards.replaceChildren(); log.draw = items.map(x => x.id);
        for (const x of items) {
          const article = document.createElement('article'); article.dataset.id = x.id;
          cards.append(article); finder.decorate(article,x);
        }
      }});
    };
  });
  const begin = q => p.evaluate(value => begin(value),q);
  const state = () => p.evaluate(() => finder.state());
  const text = () => p.locator('#head').innerText();
  const click = label => p.getByRole('button',{name:label,exact:true}).first().click();
  const idle = () => p.waitForFunction(() => !finder.state().busy);
  const drawn = () => p.evaluate(() => log.draw);

  await begin('https://evil.example/' + target);
  assert.equal((await state()).kind,'invalid');
  await begin(`${page}?password=bad https://github.com/sample/other#ignored`);
  assert.equal(await p.locator('.xgf-choice').count(),2);
  assert.deepEqual(await p.evaluate(() => [log.rest.length,log.api.length]),[0,0]);
  await click('sample/other');
  assert.deepEqual(await p.evaluate(() => log.run.pop().slice(0,2)),['search','https://github.com/sample/other']);
  await p.evaluate(() => { window.respond = path => ({...meta(path.slice(7)),fork:true,archived:true,
    description:'<img src=x onerror="throw 1"> public text'}); });
  await begin(`低成本人生指南 ${page}.git?secret=tracking#share`);
  assert.equal((await state()).exact,true); assert.match(await text(),/已归档/);
  assert.doesNotMatch(await text(),/tracking|#share/);
  assert.equal(await p.locator('#head img').count(),0);
  assert.deepEqual(await p.evaluate(() => log.rest),[['/repos/' + target,'omit','no-referrer','manual']]);
  assert.equal(await p.locator('#head a').getAttribute('href'),page);
  await click('收藏仓库'); await click('看项目'); await click('分支与维护版');
  assert.deepEqual(await p.evaluate(() => log.run.map(([kind,id]) => [kind,id])),[['save',target],['detail',target],['versions',target]]);
  assert.equal(await p.evaluate(() => localStorage.length),0);
  await click('记住这个中文名');
  assert.equal(await p.locator('[aria-label="本机别名"]').inputValue(),'低成本人生指南');
  await click('确认记住');
  await p.evaluate(() => db.push(item('famous/near',{stars:1e6,desc:'低成本人生指南'})));
  await begin('低 成 本人生指南');
  assert.equal((await drawn())[0],target); assert.equal((await state()).localOnly,true);
  assert.equal(await p.evaluate(() => log.api.length),0);
  assert.doesNotMatch(await p.evaluate(() => JSON.stringify(db)),/本机别名|tracking/);
  await p.evaluate(() => { finder.stop(); finder.settings(document.getElementById('settings')); });
  await p.locator('.xgf-settings summary').click(); await click('改绑');
  await p.locator('[aria-label="改绑仓库"]').fill('famous/near'); await click('确认改绑');
  assert.deepEqual(await p.evaluate(() => finder.aliases('famous/near')),['低成本人生指南']);
  await click('解绑'); assert.deepEqual(await p.evaluate(() => finder.aliases('famous/near')),[]);
  await p.evaluate(() => { document.getElementById('settings').replaceChildren(); db.length = 0; });

  // More than twenty independent sets of identical names, plus a higher-star partial hit and case/ID duplicates.
  const groups = await p.evaluate(async () => {
    const result = [];
    for (let i=0;i<24;i++) {
      db.length = 0;
      const name = 'SameBook' + i;
      window.list = () => [item(`hot${i}/${name}Plus`,{stars:900000}),item(`first${i}/${name}`,{repoId:i+1}),
        item(`second${i}/${name}`,{stars:33}),item(`FIRST${i}/${name}`),item(`renamed${i}/old`,{repoId:i+1})];
      await begin(name);
      result.push([log.draw.join('|'),document.querySelector('article .xgf-why').innerText]);
    }
    return result;
  });
  groups.forEach(([ids,why],i) => {
    assert.equal(ids,`first${i}/SameBook${i}|second${i}/SameBook${i}|hot${i}/SameBook${i}Plus`);
    assert.match(why,/原名完整匹配/); assert.match(why,/同名 2 个/);
  });
  await p.evaluate(() => {
    db.length = 0; hidden.add('blocked/tool');
    db.push(item('translate/book',{cachedTranslation:'離線閱讀工具'}),item('blocked/tool',{desc:'离线阅读工具'}),
      item('private/book',{desc:'离线阅读工具',private:true}),item('guide/howToRead'));
    window.list = () => [];
  });
  await begin('离线阅读工具'); assert.deepEqual(await drawn(),['translate/book']);
  assert.match(await p.locator('.xgf-why').innerText(),/本机译文/);
  await begin('Ｈｏｗ Ｔｏ Ｒｅａｄ'); assert.deepEqual(await drawn(),['guide/howToRead']);
  const count = await p.evaluate(() => log.rest.length);
  await begin('blocked/tool'); assert.match(await text(),/屏蔽/);
  assert.equal(await p.evaluate(() => log.rest.length),count);

  await p.evaluate(() => {
    db.length = 0; log.api.length = 0;
    window.list = s => s.get('page') === '1' ? Array.from({length:24},(_,i) => item(`p${i}/Album`,{
      stars:i,updatedAt:`2023-01-${String(25-i).padStart(2,'0')}`,fetchedAt:1700000000000,
    })) : [item('p0/Album'),item('last/Album')];
  });
  await begin('Album'); assert.equal((await state()).more,true);
  await p.evaluate(() => finder.more()); assert.equal((await drawn()).length,25);
  assert.equal((await state()).more,false);
  await begin('Album'); assert.equal((await drawn()).length,24,'resubmit goes to first page');
  await click('热度'); await idle(); assert.equal((await drawn())[0],'p23/Album');
  await click('最近更新'); await idle(); assert.equal((await drawn())[0],'p0/Album');
  await p.evaluate(() => finder.more(true));
  const paths = await p.evaluate(() => log.api);
  assert.deepEqual(paths.map(path => new URL(path,host).searchParams.get('page')),['1','2','1','1','1','1']);
  assert.equal(paths.filter(path => /fresh=1/.test(path)).length,1); assert.match(paths[0],/sort=best/);
  await p.evaluate(() => { window.list = () => { throw Error('429'); }; return finder.more(true); });
  assert.match((await state()).error,/额度/); assert.equal((await drawn()).length,24);
  await p.evaluate(() => { window.list = () => [item('ok/Album')]; return finder.more(); });
  assert.match(await p.evaluate(() => log.api.at(-1)),/fresh=1/);
  assert.deepEqual(await drawn(),['ok/Album']);
  const localAfterChange = await p.evaluate(async () => {
    const before = log.api.length;
    localStorage.setItem(xgitFinder.key,JSON.stringify({v:1,aliases:[{name:'Album',id:'ok/Album'}]}));
    await finder.more(true);
    localStorage.removeItem(xgitFinder.key);
    return [log.api.length - before,finder.state().localOnly,log.draw[0]];
  });
  assert.deepEqual(localAfterChange,[0,true,'ok/Album'],'respect a new local alias before refresh');
  const cancellation = await p.evaluate(async () => {
    let release, oldSignal;
    window.list = (s,signal) => s.get('q') === 'Late' ? new Promise(resolve => { release = resolve; oldSignal = signal; }) : [item('fast/Fresh')];
    const late = begin('Late'); await begin('Fresh'); release([item('slow/Late')]); await late;
    return [oldSignal.aborted,log.draw,db.some(x => x.id === 'slow/Late')];
  });
  assert.deepEqual(cancellation,[true,['fast/Fresh'],false]);

  await p.evaluate(() => {
    window.list = s => s.get('q').endsWith(' in:readme') ? [item('misleading/first'),item('found/second')] : [];
    log.rest.length = 0;
    window.respond = path => ({type:'file',path:'README.md',encoding:'base64',content:btoa(String.fromCharCode(...new TextEncoder().encode(
      path.includes('/first/') ? '```md\n# 雨天读书\n```\n# Other' : '# 雨天读书\nMore text')))});
  });
  await begin('雨天读书'); await click('查 README'); await idle();
  assert.equal(await p.evaluate(() => log.rest.length),0,'expansion does not silently fetch README bodies');
  await p.getByRole('button',{name:/核对前 2 仓/}).click(); await idle();
  assert.equal((await drawn())[0],'found/second'); assert.equal(await p.evaluate(() => log.rest.length),2);
  assert.match(await p.locator('.xgf-why').first().innerText(),/README 标题完整匹配/);

  await p.evaluate(() => {
    log.rest.length = 0; log.run.length = 0;
    window.respond = path => {
      if (path === '/repos/team/book') return meta('team/book',3001);
      if (path.includes('matching-refs/heads/')) return [{ref:'refs/heads/Feature/X',object:{type:'commit',sha:'c'.repeat(40)}}];
      if (path.includes('matching-refs/tags/')) return [{ref:'refs/tags/Feature',object:{type:'commit',sha:'d'.repeat(40)}}];
      if (path.includes('/contents/')) return {type:'file',path:path.includes('/X/') ? 'X/doc.md' : 'doc.md'};
      return Response.json({},{status:404});
    };
  });
  const exact = 'https://github.com/team/book/blob/Feature/X/doc.md';
  await begin(exact);
  assert.equal(await p.locator('#head .xgf-choice').count(),2);
  assert.doesNotMatch(await text(),/打开指定路径/);
  await p.locator('#head .xgf-choice').first().click(); await click('打开指定路径'); await click('分支与维护版');
  for (const [kind,id,opt] of await p.evaluate(() => log.run)) {
    assert.ok(['read','versions'].includes(kind)); assert.equal(id,'team/book');
    assert.equal(opt.ref,'Feature/X'); assert.equal(opt.path,'doc.md'); assert.equal(opt.tip,'c'.repeat(40));
  }
  await p.evaluate(url => begin(url,true),exact);
  assert.equal((await state()).localOnly,true);
  assert.equal(await p.evaluate(() => log.rest.length),5); assert.match(await text(),/打开指定路径/);
  assert.equal(await p.evaluate(() => document.body.scrollWidth <= innerWidth),true,'320px search overflow');
  await p.evaluate(() => { document.documentElement.dataset.xgTheme='dark'; window.respond = path => path === '/repos/team/book' ? meta('team/book',3001) : []; });
  await begin(exact); assert.match((await state()).error,/未切换/); assert.doesNotMatch(await text(),/打开指定路径/);
  await p.evaluate(() => { window.respond = () => Response.json({},{status:404}); });
  await begin('missing/sample'); assert.match((await state()).error,/未找到或无权访问/);
  await p.evaluate(() => { window.respond = () => ({...meta('private/sample'),private:true}); });
  await begin('private/sample'); assert.match((await state()).error,/未找到或无权访问/); assert.doesNotMatch(await text(),/看项目/);
  await p.evaluate(() => { window.respond = () => meta('wrong/sample',307); });
  await begin('renamed/sample'); assert.match((await state()).error,/无法核实/); assert.doesNotMatch(await text(),/看项目/);
  await p.evaluate(() => { window.respond = path => path === '/repos/old/name' ? new Response(null,{status:301,headers:{location:'https://api.github.com/repositories/307'}}) : meta('newowner/newname',307); });
  await begin('old/name'); assert.match(await text(),/转移到 newowner\/newname/);
  assert.deepEqual(await p.evaluate(() => log.rest.slice(-3).map(x => x[0])),['/repos/old/name','/repositories/307','/repos/newowner/newname']);
  await p.evaluate(() => { window.respond = () => { throw Error('cannot connect: private-details'); }; });
  await begin('team/book'); assert.match((await state()).error,/网络/); assert.doesNotMatch(await text(),/private-details/);
  await p.evaluate(() => { window.respond = () => { throw new DOMException('timed out','TimeoutError'); }; });
  await begin('slow/sample'); assert.match((await state()).error,/超时/);
  await begin('octo'); assert.deepEqual(await p.evaluate(()=>log.authors),[]);
  await click('按作者查'); assert.deepEqual(await p.evaluate(()=>log.run.pop()),['search','user:octo']);
  const reposBefore=await p.evaluate(()=>log.api.length);
  await click('找相近作者'); await idle();
  assert.deepEqual(await p.evaluate(()=>log.authors),[['octo',true]]);
  assert.equal(await p.evaluate(()=>log.api.length),reposBefore);
  assert.equal(await p.evaluate(()=>document.body.scrollWidth<=innerWidth),true,'320px account candidate overflow');
  await p.locator('.xgf-authors button').click();
  assert.deepEqual(await p.evaluate(()=>log.run.pop()),['search','user:octo'+'a'.repeat(35)]);
  await p.evaluate(() => { window.respond = path => meta(path.slice(7),456); });
  await begin('test/final'); await click('记住这个中文名'); await p.locator('[aria-label="本机别名"]').fill('临时别名');
  await p.evaluate(() => localStorage.setItem(xgitFinder.key,'{broken'));
  await click('确认记住'); assert.match(await p.evaluate(() => log.notices.at(-1)),/另一页面/);
  await begin('临时别名'); assert.match(await text(),/无法读取/); assert.equal((await state()).localOnly,true);
  await p.evaluate(() => { finder.stop(); finder.settings(document.getElementById('settings')); });
  await p.locator('.xgf-settings summary').click(); await click('清空所有别名'); await click('确认清空');
  assert.equal(await p.evaluate(() => localStorage.getItem(xgitFinder.key)),null);
  await p.evaluate(() => { window.stopped=true; localStorage.setItem(xgitFinder.key,'stale'); finder.clear(); });
  assert.equal(await p.evaluate(() => localStorage.getItem(xgitFinder.key)),null);
  assert.deepEqual(errors,[]); assert.deepEqual(outside,[]);
  console.log('finder: Chromium offline DOM passed (24 same-name groups, consent, privacy, ranking, paging, retry, README, refs, restoration, redirects, errors)');
} finally { await browser.close(); }
