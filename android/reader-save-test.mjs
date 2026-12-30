// node android/reader-save-test.mjs <staged build>. Real reader, chooser and
// storage under Android CSP; all documents, HTTP and account replies are fixtures.
import assert from 'node:assert/strict';
import {fixture} from './suite-fixture.mjs';

const sha='a'.repeat(40), other='Example/Other';
const doc='# Core\n\n[另一个项目](https://github.com/example/other)\n\n'+
  Array.from({length:40},(_,i)=>`## 第 ${i+1} 章\n\n只在浏览器内展示的模拟正文。`).join('\n\n');
const init=()=>{
  if (sessionStorage.readerSeed) return;
  sessionStorage.readerSeed='1';
  localStorage.xgit=JSON.stringify({ack:1,reading:'original',save:[],hide:['Hidden/Guide'],
    extra:{'local/secret':{id:'local/secret',title:'非公开项目',private:true,topics:[],imgs:[]}}});
  localStorage['xgit.resume.v1']=JSON.stringify({enabled:false,revision:0,rows:[]});
};
const route=(r,u)=>{
  const headers={'Access-Control-Allow-Origin':'*'};
  if (u.hostname==='raw.githubusercontent.com') {
    const body=u.pathname.startsWith('/test/core/') ? doc : u.pathname.endsWith('/docs/README.md') ? '# 子目录说明' :
      u.pathname.includes(sha) ? '# 锁定版本\n\n[相关文档](./docs/README.md)' : '# 另一个项目';
    return r.fulfill({body,headers,contentType:'text/plain'});
  }
  if (u.hostname==='api.github.com' && u.pathname.startsWith('/repos/')) {
    const id=u.pathname.slice('/repos/'.length);
    const full_name=id==='example/other' ? other : id==='bad/moved' ? 'elsewhere/reused' : id;
    return r.fulfill({headers,json:{id:78,full_name,private:id==='bad/private',fork:false,
      visibility:id==='bad/internal'?'internal':'public',default_branch:'main',stargazers_count:22,
      description:'外链仓库资料',topics:id==='bad/blocked'?['gambling']:['tools']}});
  }
  return r.fulfill({status:404,headers,body:''});
};

const profile=p=>p.evaluate(()=>JSON.parse(localStorage.xgit));
const folders=p=>p.evaluate(()=>JSON.parse(localStorage.getItem(xgitFavorites.key)));
const picker='#favoritePanel.fav-picker[open]', save='#xgit-reader[open] .xr-save';
await fixture(async({p,click,calls,nav})=>{
  const button=p.locator(save), sheet=p.locator(picker), detail='.detail .actions [data-act="收藏"]';
  const expectSaved=async yes=>{
    await button.waitFor();assert.equal(await button.getAttribute('aria-pressed'),String(yes));
    assert.equal(await button.innerText(),yes?'已收藏':'收藏仓库');
    assert.equal(await button.getAttribute('aria-haspopup'),'dialog');
  };
  const pick=async id=>{
    await button.click();await sheet.waitFor();
    assert.equal(await sheet.locator('.fav-pick-repo bdi').textContent(),id);
  };
  const stage=async name=>{
    await click(`${picker} [data-new-folder]`);await p.fill('#favName',name);await click(`${picker} [data-create]`);
  };
  const submit=()=>click(`${picker} [data-submit]`);
  const back=async()=>assert.equal(await p.evaluate(()=>xgitBack()),true);
  const lookups=()=>calls.filter(s=>s.startsWith('https://api.github.com/repos/'));
  await click('article .cover');await click('.detail [data-act=ghRead]');await expectSaved(false);
  await p.waitForSelector('.xr-bar .xga-toc');await p.waitForSelector('.xb-save button:enabled');
  assert.match(await p.innerText('.xr-star'),/登录加星/);
  assert.equal(await p.innerText('.xb-save button'),'保存离线');
  await p.emulateMedia({colorScheme:'dark'});await p.waitForSelector('html[data-xg-theme=dark]');
  for (const s of ['.xr-bar','.xr-language',save]) {
    assert.ok(await p.locator(s).evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth+1),s);
  }
  const copy=await p.locator('.xr-copy').elementHandle();
  const top=await p.locator('.xr-scroll').evaluate(el=>{el.scrollTop=920;return el.scrollTop;});
  assert.ok(top>500);
  const stayed=async()=>{
    assert.ok(await copy.evaluate(el=>el.isConnected));
    assert.equal(await p.locator('.xr-scroll').evaluate(el=>el.scrollTop),top);
  };
  await pick('test/core');await stage('放弃草稿');await back();await stayed();
  assert.deepEqual((await profile(p)).save,[]);assert.equal(await folders(p),null);
  await pick('test/core');await stage('练习资料');await stage('回头阅读');
  assert.equal(await sheet.locator('.fav-pick-list :checked').count(),2);
  await submit();await expectSaved(true);await stayed();
  assert.deepEqual((await profile(p)).save,['test/core']);assert.equal((await folders(p)).items['test/core'].groups.length,2);
  assert.equal(await p.getAttribute(detail,'aria-pressed'),'true');
  await pick('test/core');await click('.fav-pick-list label:has-text("回头阅读")');await submit();
  assert.equal((await folders(p)).items['test/core'].groups.length,1);await expectSaved(true);
  await pick('test/core');await click(`${picker} [data-unsave]`);await expectSaved(false);await stayed();
  assert.equal(await p.getAttribute(detail,'aria-pressed'),'false');assert.deepEqual((await profile(p)).save,[]);
  assert.deepEqual(lookups(),[]);assert.deepEqual(await p.evaluate(()=>xgitBookshelf.catalog()),[]);

  // The underlying detail is still test/core. The linked project has not been
  // seen by the app; cancellation must not save a project or its card.
  await click('.xr-copy .xg-md a[href="https://github.com/example/other"]');await expectSaved(false);
  assert.deepEqual(lookups(),[]);await pick(other);await click(`${picker} [data-cancel]`);
  assert.deepEqual((await profile(p)).save,[]);assert.equal((await profile(p)).extra[other],undefined);
  await pick(other);await submit();await expectSaved(true);
  assert.deepEqual(lookups(),['https://api.github.com/repos/example/other']);
  assert.equal((await profile(p)).extra[other].repoId,78);
  assert.equal(await p.getAttribute(detail,'aria-pressed'),'false');await back();await expectSaved(false);
  assert.ok(await copy.evaluate(el=>el.isConnected));await click('.xr-close');await click('.detail [data-act="关闭"]');
  assert.deepEqual((await profile(p)).save,[other]);

  // Case variants, a locked revision and its nested README all share one repo.
  await p.evaluate(sha=>xgitReader.openRef('EXAMPLE/OTHER',{ref:'branch/guide',sha}),sha);await expectSaved(true);
  const nested=`.xr-copy .xg-md a[href$="/${sha}/docs/README.md"]`;
  await click(nested);await p.waitForSelector('.xr-copy h1:text("子目录说明")');await expectSaved(true);
  await pick(other);await click(`${picker} [data-unsave]`);await back();await expectSaved(false);
  await pick(other);await submit();await expectSaved(true);await p.waitForSelector(nested);
  assert.deepEqual((await profile(p)).save,[other]);assert.equal((await profile(p)).extra[other].branch,'main');
  assert.doesNotMatch(JSON.stringify(await profile(p)),/branch\/guide|练习资料|回头阅读|模拟正文/);
  await click('.xr-close');

  for (const id of ['hidden/guide','local/secret']) {
    await p.evaluate(id=>xgitReader.open(id),id);await p.waitForSelector('.xr-error');
    assert.equal(await button.count(),0);await click('.xr-close');
  }
  assert.ok(!calls.some(s=>/hidden\/guide|local\/secret/i.test(s)));
  for (const id of ['bad/private','bad/internal','bad/moved','bad/blocked']) {
    await p.evaluate(id=>xgitReader.open(id),id);await button.click();await p.waitForSelector('.xr-save-notice');
    assert.equal(await sheet.count(),0);await expectSaved(false);await click('.xr-close');
  }
  // A parked-and-restored reader cannot validate a sheet from its previous visit.
  await p.evaluate(()=>xgitReader.open('test/core'));await pick('test/core');
  await p.evaluate(()=>{xgitReader.navigate('https://github.com/example/other');xgitReader.back();});
  await submit();assert.match(await sheet.locator('[role=alert]').innerText(),/变化/);
  await back();await expectSaved(false);await click('.xr-close');
  assert.deepEqual((await profile(p)).save,[other]);await nav('收藏');
  await p.waitForSelector(`article[data-id="${other}"]`);assert.equal(await p.locator('#feed article').count(),1);
  assert.doesNotMatch(decodeURIComponent(calls.join(' ')),/练习资料|回头阅读|放弃草稿/);
  console.log('PASS: reader → folders, cancel/multi/edit/unsave, sticky 320px dark controls, scroll, external repo, pinned/nested README, stale sheet and visibility');
},{init,route,width:320});

// Signed-in material and unknown repo checks must use the same official-only
// transport. Hold a metadata reply while switching documents and after logout.
const signed=()=>{
  // Pin the discovery feed's otherwise random startup page. No other search,
  // anonymous fallback, per-repo Star action or write is allowed by this fixture.
  sessionStorage.xgitNextPage='1';
  const home='/search/repositories?per_page=24&page=1&sort=stars&q=stars%3A%3E2000%20archived%3Afalse%20is%3Apublic';
  window.reads=[];window.unexpected=[];
  window.XGitBridge={has:()=>false,saved:()=>false,clear:()=>{},github(i,op,body){
    const v=JSON.parse(body), send=(data,status=200)=>queueMicrotask(()=>xgitReply(i,200,btoa(JSON.stringify({data,status}))));
    if (op==='current' || (op==='recheck' && v.as==='demo-reader')) return send({login:'demo-reader'});
    if (op==='logout') return send({login:''});
    if (op==='api' && v.method==='GET' && v.as==='demo-reader' && v.path==='/user/starred?per_page=20&page=1') return send([]);
    if (op==='publicGet' && v.as==='demo-reader' && v.path===home && !v.raw) return send({items:[]});
    if (op!=='publicGet' || v.as!=='demo-reader' || !v.path.startsWith('/repos/demo/')) {
      unexpected.push([op,v.path]);return send(null,403);
    }
    reads.push(v.path);
    if (v.path.includes('/readme?ref=')) return send({type:'file',path:'README.md',encoding:'base64',content:btoa('# Official')});
    const full_name=v.path.slice(7);
    const finish=()=>send({full_name,id:75,private:false,visibility:'public',default_branch:'main',fork:false});
    if (full_name==='demo/late') {window.release=finish;return;}
    if (full_name==='demo/expired') return send(null,401);
    finish();
  }};
};
await fixture(async({p,calls,click})=>{
  const open=async id=>{
    await p.evaluate(([id,sha])=>xgitReader.openRef(id,{ref:'work',sha}),[id,sha]);await p.waitForSelector(save);
  };
  const pending=async()=>{
    await open('demo/late');await click(save);await p.waitForFunction(()=>!!window.release);
    assert.ok(await p.isDisabled(save));
  };
  const finish=()=>p.evaluate(()=>{release();delete window.release;return new Promise(requestAnimationFrame);});
  await pending();await open('demo/official');await finish();assert.equal(await p.locator(picker).count(),0);
  await click(save);await p.waitForSelector(picker);
  assert.equal(await p.textContent(`${picker} bdi`),'demo/official');await click(`${picker} [data-submit]`);
  assert.equal(await p.getAttribute(save,'aria-pressed'),'true');
  await open('demo/expired');await click(save);await p.waitForSelector('.xr-save-notice');
  assert.equal(await p.locator(picker).count(),0);assert.equal(await p.evaluate(()=>xgitAccount.needsCheck()),true);
  await p.evaluate(()=>xgitAccount.recheck());await pending();
  await p.evaluate(()=>xgitAccount.clear());await finish();
  assert.equal(await p.locator(`${picker},${save}`).count(),0);
  assert.deepEqual(await p.evaluate(()=>reads),['late','official','expired','late'].flatMap(id=>[
    `/repos/demo/${id}/readme?ref=${sha}`,`/repos/demo/${id}`]));
  assert.deepEqual(await p.evaluate(()=>unexpected),[]);
  assert.ok(!calls.some(s=>/^https:\/\/(?:raw\.githubusercontent\.com|api\.github\.com)\//.test(s)));
  assert.deepEqual((await profile(p)).save,['demo/official','test/core']);
  console.log('PASS: signed reader uses bounded publicGet, rejects late metadata and 401 without guest fallback or GitHub writes');
},{init:signed,route:r=>r.abort()});
