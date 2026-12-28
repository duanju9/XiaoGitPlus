// Run from site/: node android/horizon-test.mjs. No live account, REST or model.
// Set XG_HORIZON_BROWSER=1 for the additional isolated Chromium viewport pass.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {runInContext} from 'node:vm';

const require = createRequire(new URL('../.android-build/tests/package.json',import.meta.url));
const {JSDOM} = require('jsdom');
const read = file => readFileSync(new URL('../public/'+file,import.meta.url),'utf8');
const scripts = ['atlas.js','lens.js','probe.js','knowledge.js','assistant.js','horizon.js'];
const dom = new JSDOM('<body><div id="settings"></div><div id="detail"></div></body>',{
  runScripts:'outside-only',url:'https://horizon.invalid/'
});
const {window:w} = dom, d = w.document;
const tick = () => new Promise(resolve => setImmediate(resolve));
const errors = [], calls = [], external = [], actions = [], messages = [], accepted = [], hidden = new Set(['local/hidden']);
const $ = selector => d.querySelector(selector);
const find = (name, host = d) => host.querySelector(`[data-horizon="${name}"]`);
function click(name, host = d, label = '') {
  const b = [...host.querySelectorAll(`[data-horizon="${name}"]`)].find(b => !label || b.textContent === label);
  assert.ok(b, `missing control ${name}: ${label}; ${host.textContent?.slice(-350) || ''}`);
  assert.ok(!b.disabled,`disabled ${name}: ${host.textContent?.slice(-350) || ''}`); b.click();
  assert.deepEqual(errors,[]);
}
const change = (label, value, host = d) => {
  const field = host.querySelector(`[aria-label="${label}"]`);
  assert.ok(field,'missing '+label); field.value = value;
  field.dispatchEvent(new w.Event(field.tagName === 'SELECT' ? 'change' : 'input', {bubbles:true}));
};
const rows = group => [...d.querySelectorAll(`[data-group=${group}] [data-repo]`)].map(e => e.dataset.repo);
const ids = list => Array.from(list,x => x.id);
const view = () => $('#horizonSearch');
const status = () => $('.xgh-results [role=status]').textContent;
const card = (name,desc = '',extra = {}) => Object.freeze({id:'sample/'+name,desc,stars:0,topics:[],...extra});
const date = Date.parse('2026-06-08T12:00:00Z');
let now = date, apiReply, fetchReply, personal = false, stopped = false, changed = 0, profileReads = 0, reads = 0;
let liked = [], disliked = [];
w.Date.now = () => now;
w.addEventListener('error', e => errors.push(e.message));
w.HTMLDialogElement.prototype.showModal = function() { this.open = true; };
w.HTMLDialogElement.prototype.close = function() { this.open = false; this.dispatchEvent(new w.Event('close')); };
w.TextDecoder = TextDecoder;
w.fetch = async (url, opts) => {
  external.push({url,opts});
  if (!fetchReply) throw Error('unexpected request');
  return fetchReply(url,opts);
};
for (const name of scripts) runInContext(read(name), dom.getInternalVMContext(),{filename:name});
const storage = {
  getItem(k) { reads++; return w.localStorage.getItem(k); },
  setItem(k,v) { w.localStorage.setItem(k,v); }, removeItem(k) { w.localStorage.removeItem(k); }
};
const lens = w.xgitLens.create({storage:w.localStorage});
const {key,create} = w.xgitHorizon;
const android = '安卓可直接安装且免费免注册的小工具', ai = '适合 AI 改造且优先中文文档的成品';
const old = '旧电脑上的本地 AI', adobe = 'Adobe 软件开源替代品';
const free = card('freecase','安卓小工具。提供 APK 下载。免费。无需注册。',{repoId:7});
const partial = card('partial','安卓小工具。提供 APK 下载。免费。',{repoId:8});
const ios = card('apple','iOS 小工具。直接安装。免费。无需注册。');
const ready = card('ready','开源成品，适合 AI 改造。提供中文文档。');
const english = card('plain','开源成品，适合 AI 改造。No Chinese docs.',{zh:'提供中文文档'});
const slow = card('cpu','旧电脑适用。本地 AI 推理工具。');
const alt = card('photo','Open-source alternative to Photoshop.');
const masked = card('hidden','安卓小工具。免费。',{id:'local/hidden'});
const opts = {
  lens,storage,probe:w.xgitProbe, personal:() => personal, stopped:() => stopped,
  allowed:id => !hidden.has(id.toLowerCase()), blocked:s => s.includes('blockedword'),
  profile:() => { profileReads++; return liked; }, negative:() => disliked,
  projects:() => [free,partial,ios,masked], changed:() => changed++, toast:msg => messages.push(msg),
  run:(...args) => actions.push(args), accept:x => { accepted.push(x.id); return x.id === 'no/display' ? null : x; },
  api:(path,{signal}) => { calls.push({path,signal}); return apiReply(path,signal); }
};
const h = create(opts);
const advance = () => { now += 2000; };
async function submit(items) {
  advance(); apiReply = async () => items;
  click('search',view()); await tick(); assert.deepEqual(errors,[]);
}
try {
  // New means creation, not first sight or a recent push. No star floor.
  const pools = h.pools();
  assert.deepEqual(Array.from(pools,p => p.id),['new7','new30','niche','cross']);
  assert.equal(pools[0].query,'created:>=2026-06-01');
  assert.equal(pools[1].query,'created:>=2026-05-09');
  assert.match(pools[2].query,/stars:<100 pushed:>=/);
  const zero = card('zero','',{createdAt:'2026-06-08T11:59:00Z',pushedAt:'2026-06-08T11:59:00Z'});
  assert.ok(h.poolMatch(zero,'new7')); assert.ok(h.poolMatch(zero,'niche'));
  assert.ok(!h.poolMatch({...zero,stars:100},'niche'));
  for (const createdAt of [undefined,'bad','2026-06-01T11:59:59Z','2026-06-08T12:00:01Z'])
    assert.ok(!h.poolMatch({...zero,createdAt},'new7'));
  assert.ok(!h.poolMatch({...zero,pushedAt:null},'niche'));
  assert.ok(!h.poolMatch({...zero,archived:true},'new30'));
  assert.deepEqual(ids(h.unique([free,{...free,id:'OWNER/renamed'},{...free,id:'Sample/FREECASE',repoId:0},
    {...free,id:'fork/freecase',repoId:11},{...zero,private:true},{id:'a/..'}])),['sample/freecase','fork/freecase']);
  const two = card('second','语音识别 AI'), music = card('music','音频播放器');
  assert.deepEqual(ids(h.poolOrder([slow,two,masked,music,slow],'cross')),[slow.id,music.id,two.id]);
  assert.equal(profileReads,0); assert.equal(reads,0);

  // Full project lens, not an always-true fixture. The same four demands also
  // go through the confirmation sheet and the simulated paged API below.
  const plans = [android,ai,old,adobe].map(q => h.plan({},q));
  for (const [i,x] of [free,ready,slow,alt].entries()) {
    assert.equal(h.match(x,plans[i]).group,'matched', JSON.stringify([plans[i],h.match(x,plans[i])]));
    assert.ok(plans[i].suggestions.length);
    if (w.xgitAssistant.intent) {
      const parts = w.xgitAssistant.intent([android,ai,old,adobe][i],w.xgitKnowledge.search,lens.defs);
      assert.deepEqual(h.plan({},parts),plans[i],'assistant and direct condition routing must agree');
    }
  }
  assert.equal(h.match(partial,plans[0]).group,'missing');
  assert.deepEqual([...h.match(partial,plans[0]).missing],['无需注册']);
  assert.equal(h.match(ios,plans[0]).group,'failed');
  assert.equal(h.match(card('paid','安卓小工具，直接安装，必须付费，必须注册。'),plans[0]).group,'failed');
  assert.notEqual(h.match(card('source','安卓小工具。仅提供源码，免费，无需注册。'),plans[0]).group,'matched');
  assert.notEqual(h.match(card('other','开源项目，免费试用，支持 Android。'),plans[0]).group,'matched');
  const mismatch = card('multi','Android、Windows 小工具。免费。无需注册。');
  lens.remember(mismatch.id,{assets:['win.exe']});
  assert.notEqual(h.match(mismatch,plans[0]).group,'matched','Windows package is not Android evidence');
  for (const os of ['Android','Windows']) {
    const source = '结构缓存 · 核验正式版附件';
    lens.remember(mismatch.id,{cached:true,claims:[['use','下载就用',source,false]],cachedSignals:{['installer'+os]:source}});
    assert.equal(h.match(mismatch,plans[0]).group,os === 'Android' ? 'matched' : 'missing','cached installer: '+os);
  }
  assert.equal(h.match(english,plans[1]).group,'matched'); assert.equal(h.match(english,plans[1]).chinese,false);
  assert.equal(h.match(ready,plans[1]).chinese,true);
  assert.equal(h.match(english,h.plan({},'有中文文档的 AI 改造成品')).group,'missing');
  for (const desc of ['旧电脑上的云端 AI','本地 AI 系统','旧电脑离线计算器'])
    assert.notEqual(h.match(card('counter',desc),plans[2]).group,'matched');
  for (const desc of ['Open source alternative to Office.','Photoshop plugin.', 'Adobe plugin. Open source alternative to Office.'])
    assert.notEqual(h.match(card('counter',desc),plans[3]).group,'matched');
  const book = card('learn','教程资料');
  assert.equal(h.match(book,h.plan({platform:[lens.na]})).group,'matched');
  assert.notEqual(h.match(book,h.plan({platform:[lens.unknown]})).group,'matched');
  const contradictory = card('conflict','安卓小工具。免费。必须付费。');
  assert.equal(h.match(contradictory,h.plan({cost:[lens.conflict]})).group,'matched');
  assert.equal(h.match(contradictory,h.plan({cost:['免费']})).group,'missing');
  assert.notEqual(h.match(free,h.plan({platform:['iOS']},android)).group,'matched','local demand cannot broaden a hard filter');
  assert.equal(h.match(free,h.plan({platform:['iOS','Android'],cost:['免费','无需注册']})).group,'matched');
  assert.equal(h.match(partial,h.plan({cost:['免费','无需注册']})).group,'missing');
  assert.equal(h.match(masked,plans[0]),null);
  for (const bad of ['不要安卓工具','github_pat_example','token fake','https://bad.invalid/','blockedword']) assert.throws(() => h.plan({},bad));
  assert.throws(() => h.plan({private:['note']}));

  // Use real public descriptions: a directory/manager can name the same
  // client and topic as a collection without providing an actual Skill.
  const bundle = card('bundle','A collection of agent skills for Codex. Translation helpers.');
  const single = card('single','A single Claude Code skill for transcription.');
  const links = card('links','A curated list of agent skills for Codex.');
  const manager = card('manager','An agent skills manager for Codex.');
  const samples = [bundle,single,links,manager];
  const packNeed = '给 Codex 用的技能合集';
  const agentCases = [
    ['Agent Skills',[bundle,single]], ['找点 Skill',[bundle,single]], ['找技能包',[bundle]],
    ['Claude Code 的 Skills',[single]], [packNeed,[bundle]],
    ['给智能体用的工具',[bundle,single]], ['Skill 索引',[links]], ['Skill 管理',[manager]]
  ];
  for (const [need,want] of agentCases) {
    const plan = h.plan({},need), parts = w.xgitAssistant.intent(need,w.xgitKnowledge.search,lens.defs);
    assert.deepEqual(plan,h.plan({},parts),need);
    assert.deepEqual(ids(samples.filter(x => h.match(x,plan).group === 'matched')),ids(want),need+' '+JSON.stringify(plan));
    assert.ok(plan.suggestions.some(s => s.startsWith('topic:')),need);
  }
  assert.equal(h.match(bundle,h.plan({},packNeed+' 翻译')).group,'matched');
  assert.equal(h.match(bundle,h.plan({},packNeed+' personal-note')).group,'missing');
  assert.notEqual(h.match(bundle,h.plan({client:['Claude Code']},packNeed)).group,'matched');
  assert.notEqual(h.match(single,h.plan({form:['Skill 合集']},'Agent Skills')).group,'matched');
  assert.deepEqual(Array.from(h.plan({},'MCP server/客户端').clauses[0].values),['MCP 服务端','MCP 客户端']);
  for (const need of ['不要 Codex Skills','MCP server/other','Codex skills github_pat_fake','Agent Skills blockedword'])
    assert.throws(() => h.plan({},need));
  for (const axis of ['kind','agent','form','client']) {
    const options = lens.defs[axis].options;
    for (const label of axis === 'kind' ? options.slice(-5) : options) {
      const plan = h.plan({[axis]:[label]});
      assert.ok(plan.suggestions.some(s => /^topic:[a-z\d-]+$/.test(s)),axis+':'+label);
    }
  }
  for (const client of lens.defs.client.options) {
    const plan = h.plan({client:[client],form:['Skill']},'personal-note');
    assert.equal(plan.suggestions[0],client.toLowerCase()+' skills');
    assert.ok(plan.suggestions.includes('topic:'+client.toLowerCase().replaceAll(' ','-')+'-skills'));
    assert.ok(plan.suggestions.includes('topic:agent-skills'));
    assert.doesNotMatch(JSON.stringify(plan.suggestions),/personal-note/);
  }

  // Previews never send raw intent, arbitrary keywords from history or private
  // text, and a typed edit cannot silently retain the previous hard filters.
  h.extend({stage:['已归档']}); change('公开搜索词','topic:android');
  assert.ok(find('search').disabled); assert.match(view().textContent,/排除归档/);
  h.extend({},android+' personal-note');
  const wordField = () => $('[aria-label="公开搜索词"]');
  assert.equal(wordField().value,'android apk'); assert.doesNotMatch(view().querySelector('code').textContent,/personal-note/);
  for (const invalid of ['https://fake.invalid/','repo:owner/private','user:someone','blockedword','sk-fakefake','github_pat_fake','a@domain','a/repo','x&private=y','api key','token']) {
    change('公开搜索词',invalid); assert.ok(find('search').disabled,invalid);
  }
  change('公开搜索词','topic:android'); change('本机解析需求',android); assert.ok(find('search').disabled);
  click('parse'); change('公开搜索词','android utility');
  change('核验预算','1'); change('候选排序','updated');
  assert.match(view().querySelector('code').textContent,/^android utility archived:false$/);
  assert.match(view().textContent,/本机命中 1 \/ 已载入 3/);
  assert.equal(calls.length+external.length,0); assert.equal(w.localStorage.length,0);
  const exotic = card('odd','<img src=x onerror=alert(1)>');
  await submit([partial,free,ios,masked,{...free,id:'renamed/other'},exotic,{id:'no/display'},
    {id:'bad/..'},{id:'test/private',private:true},{id:'test/internal',visibility:'internal'}]);
  assert.equal(calls.length,1); assert.equal(calls[0].path,'/search?page=1&sort=updated&q=android%20utility');
  assert.equal(external.length,0); assert.equal(view().querySelector('img,script'),null);
  assert.deepEqual(rows('matched'),[free.id]); assert.deepEqual(rows('missing'),[partial.id,exotic.id]); assert.deepEqual(rows('failed'),[ios.id]);
  assert.deepEqual(accepted,[partial.id,free.id,ios.id,exotic.id,'no/display']);
  click('check-missing'); assert.equal(external.length,0);
  assert.match($('.xgh-consent').textContent,/1 仓 \/ 最多 3 次/); click('skip');
  click('check',$('[data-repo="sample/partial"]'));
  fetchReply = url => {
    if (url.endsWith('/readme')) return new Response('使用方法：无需注册。',{headers:{'Content-Type':'text/plain'}});
    if (url.endsWith('/releases?per_page=30')) return Response.json([]);
    return Response.json({id:8,full_name:partial.id,private:false,description:partial.desc});
  };
  click('verify'); await tick(); await tick();
  assert.equal(external.length,3,status());
  for (const {url,opts} of external) {
    assert.match(url,/^https:\/\/api.github.com\/repos\/sample\/partial(?:\/|$)/);
    assert.equal(opts.credentials,'omit'); assert.equal(opts.referrerPolicy,'no-referrer'); assert.equal(opts.redirect,'error');
    assert.equal(opts.headers.Authorization,undefined);
  }
  assert.deepEqual(rows('matched'),[partial.id,free.id]); assert.equal(find('check'),null);
  assert.match(view().textContent,/已达到本次核验预算/);
  apiReply = async () => [free,{...free,repoId:12,id:'fork/freecase'},card('odd')];
  click('next'); await tick(); assert.equal(calls.length,2); assert.match(calls[1].path,/page=2/);
  assert.deepEqual(rows('matched'),[partial.id,free.id,'fork/freecase']); assert.equal(find('next'),null);
  click('detail',$('[data-repo="fork/freecase"]')); assert.deepEqual(actions,[['detail','fork/freecase']]); assert.equal(view(),null);
  assert.equal(w.localStorage.length,0,'search, probe results and request text must not persist');

  for (const [request,fixtures,expected] of [[ai,[english,ready],[ready.id,english.id]],
    [old,[card('c','本地 AI'),slow],[slow.id]], [adobe,[card('d','Open-source alternative to Office.'),alt],[alt.id]]]) {
    const before = calls.length; h.extend({},request); assert.equal(calls.length,before);
    const preview = wordField().value; await submit(fixtures);
    assert.equal(calls.length,before+1); assert.equal(new URL(calls.at(-1).path,'https://fake.invalid').searchParams.get('q'),preview);
    assert.deepEqual(rows('matched'),expected); assert.equal(external.length,3); h.close();
  }
  const beforeSkills = calls.length;
  h.extend({},w.xgitAssistant.intent(packNeed+' personal-note',w.xgitKnowledge.search,lens.defs));
  assert.equal(wordField().value,'codex skills collection');
  assert.match($('.xgh-plan').textContent,/personal-note/);
  assert.doesNotMatch(view().querySelector('code').textContent,/personal-note/);
  change('本机解析需求',packNeed); click('parse'); click('suggest',view(),'topic:codex-skills');
  assert.equal(calls.length,beforeSkills); assert.equal(external.length,3);
  await submit(samples); assert.deepEqual(rows('matched'),[bundle.id]);
  assert.equal(calls.length,beforeSkills+1); assert.equal(calls.at(-1).path,'/search?page=1&sort=best&q=topic%3Acodex-skills');
  assert.equal(w.localStorage.length,0); h.close();
  h.extend({kind:['小工具']}); change('候选范围','new7'); change('核验预算','0');
  await submit([{...free,createdAt:zero.createdAt},card('missingdate','小工具'),card('ancestor','小工具',{createdAt:'2008-02-01T00:00:00Z'})]);
  assert.deepEqual(rows('matched'),[free.id]); assert.deepEqual(rows('missing'),['sample/missingdate']); assert.deepEqual(rows('failed'),['sample/ancestor']);
  assert.match(decodeURIComponent(calls.at(-1).path),/created:>=2026-06-01/); assert.equal(find('check'),null);
  apiReply = async () => { throw Error('offline: private information'); };
  click('next'); await tick(); assert.match(status(),/联网失败.*保留/); assert.doesNotMatch(status(),/private/); assert.deepEqual(rows('matched'),[free.id]);
  for (const [items,re] of [[[],/当前没有/],[[ios],/未满足/],[[exotic],/资料不足/]]) {
    h.extend({},android); await submit(items); assert.match($('.xgh-results').textContent,re);
  }

  // Duplicate taps, stale replies, opt-in checks, cancellation and quotas.
  let finish;
  advance(); h.extend({},android); apiReply = () => new Promise(resolve => { finish = resolve; });
  const start = calls.length, total = accepted.length;
  click('search'); click('search'); assert.equal(calls.length,start+1); click('stop'); await tick();
  assert.ok(calls.at(-1).signal.aborted); assert.match(status(),/已停止/);
  click('next'); assert.match(status(),/冷却/); assert.equal(calls.length,start+1);
  finish([free]); await tick(); assert.equal(accepted.length,total);
  advance(); click('next'); h.extend({},old); finish([free]); await tick(); assert.equal(accepted.length,total);
  const setTimer = w.setTimeout;
  w.setTimeout = (fn,delay) => setTimer(fn,delay === 13000 ? 0 : delay);
  apiReply = () => new Promise(() => {}); click('search'); await new Promise(resolve => setTimer(resolve,0));
  assert.match(status(),/搜索超时/); assert.ok(calls.at(-1).signal.aborted); w.setTimeout = setTimer;
  h.extend({},old);
  const uncertain = [card('u1'),card('u2'),card('u3')];
  await submit(uncertain); click('check-missing');
  fetchReply = () => new Promise(resolve => { finish = resolve; });
  click('verify'); click('stop'); await tick(); assert.equal(external.length,4); assert.ok(external.at(-1).opts.signal.aborted);
  finish(Response.json({private:false,full_name:'sample/u1'})); await tick(); assert.equal(external.length,4);
  click('check-missing'); hidden.add('sample/u1');
  fetchReply = () => new Response(null,{status:429,headers:{'Retry-After':'90'}});
  click('verify'); await tick(); assert.equal(external.length,5); assert.match(external.at(-1).url,/sample\/u2$/);
  assert.match(status(),/访问受限/); assert.deepEqual(rows('missing'),['sample/u2','sample/u3']);
  const count = calls.length; click('next'); assert.match(status(),/冷却/); assert.equal(calls.length,count); h.close();
  assert.equal(reads,0); assert.equal(profileReads,0);

  // Privacy, cold start, evidence, feedback, delegation to the original scorer,
  // deterministic exploration and conflict-safe persistence.
  const settings = $('#settings'), detail = $('#detail');
  const one = card('one','小工具'), other = card('two','小工具'), framework = card('lib','框架');
  h.settings(settings); h.controls(detail,one);
  assert.equal(h.adjust(one),0); assert.equal(h.hint(one),''); assert.equal(reads,0); assert.equal(profileReads,0);
  personal = true; liked = [one,{...one,id:'SAMPLE/ONE'},masked,card('private','小工具',{private:true})]; h.invalidate();
  assert.equal(h.adjust(other),0,'one project is insufficient'); assert.ok(!h.pools().some(p => p.id === 'focus'));
  liked = [one,other]; disliked = [framework,card('lib2','框架')]; h.invalidate();
  assert.ok(h.adjust(one)>0); assert.ok(h.adjust(framework)<0); assert.match(h.hint(other),/本机偏好/);
  assert.ok(h.pools().some(p => p.id === 'focus')); assert.doesNotMatch(JSON.stringify(h.pools()),/sample|小工具|框架/);
  assert.deepEqual(ids(h.poolOrder([framework,other],'focus')),[other.id,framework.id]);
  const pool = Object.freeze(Array.from({length:7},(_,i) => card('feed'+i,'小工具',{stars:i === 6 ? 0 : 1500})));
  assert.equal(h.order(pool)[5],pool[6]); assert.match(h.hint(pool[6]),/探索/);
  click('explore',settings,'不调整'); assert.deepEqual(ids(h.order(pool)),ids(pool));
  click('mode',settings,'只用我选的'); assert.equal(h.adjust(one),0);
  click('vote',detail,'多看'); assert.ok(h.adjust(other)>0); assert.match(h.hint(other),/你选了多看/);
  assert.doesNotMatch(w.localStorage.getItem(key),/sample|hidden|personal-note|readme/);
  const second = create(opts); assert.equal(second.adjust(one),h.adjust(one));
  click('hints',settings,'隐藏推荐理由'); assert.equal(h.hint(other),''); assert.equal(h.showHints(),false);
  click('vote',detail,'少看'); assert.ok(h.adjust(other)<0); click('undo',detail); assert.equal(h.adjust(one),0);
  change('分类推荐偏好','platform:Android',settings); click('vote',settings,'多看'); assert.ok(h.adjust(free)>0); assert.equal(h.adjust(ios),0);
  h.controls(detail,bundle);
  for (const option of ['kind:Agent Skill','agent:给 Agent 用','form:Skill 合集','client:Codex']) {
    change('分类推荐偏好',option,detail); click('vote',detail,'多看');
    assert.ok(h.adjust(bundle)>0,option); assert.equal(h.adjust(framework),0,option);
    const restored = create(opts);
    assert.equal(restored.adjust(bundle),h.adjust(bundle)); assert.ok(restored.adjust(free)>0,'keep prior Android vote');
    assert.doesNotMatch(w.localStorage.getItem(key),/sample|personal-note|Translation/);
    click('undo',detail); assert.equal(h.adjust(bundle),0);
  }
  h.controls(detail,one);
  click('mode',settings,'暂停分类推荐'); assert.equal(h.adjust(free),0); assert.ok(detail.querySelector('details').hidden);
  click('mode',settings,'结合互动'); click('vote',detail,'不作依据'); assert.equal(h.adjust(one),0);
  click('reset',settings); click('confirm-reset',settings); assert.equal(w.localStorage.getItem(key),null); assert.ok(h.adjust(one)>0);
  assert.ok(changed>0);
  const bad = JSON.stringify({v:1,mode:'auto',hints:true,explore:6,votes:[['kind','<img src=x>',1]]});
  w.localStorage.setItem(key,bad); click('mode',settings,'只用我选的');
  assert.match(messages.at(-1),/另一页面/); assert.equal(w.localStorage.getItem(key),bad);
  assert.match(settings.textContent,/损坏/); assert.equal(settings.querySelector('button,img'),null); assert.equal(h.adjust(one),0);
  w.localStorage.removeItem(key); w.dispatchEvent(new w.StorageEvent('storage',{key}));
  assert.ok(h.adjust(one)>0);
  const locked = create({...opts,readOnly:true}); locked.controls(detail,one);
  assert.equal(detail.lastChild.querySelector('button'),null);
  personal = false; h.invalidate(); const lastReads = profileReads;
  assert.equal(h.adjust(free),0); assert.deepEqual(ids(h.order(pool)),ids(pool)); assert.equal(lastReads,profileReads);
  assert.deepEqual(errors,[]); assert.equal(external.length,5); assert.equal(calls.length,count);

  // Login clears the anonymous 90-second pause. Status messages are derived
  // from the account API, not arbitrary remote text or a second transport.
  const signed = [];
  let epoch = 0, serve = () => new Response(null,{status:401});
  w.xgitAccount = {epoch:() => epoch, user:() => ({login:'fixture'}), channel:() => 'GitHub 官方 API · 已登录',
    readError:(code, bucket='core') => `${bucket} 错误 ${code}`,
    githubFetch:async (url,opts) => { signed.push({url,opts}); return serve(); }};
  const changeAccount = () => { epoch++; w.dispatchEvent(new w.Event('xgit-account-changed')); };
  changeAccount(); h.extend({},old);
  assert.match(view().textContent,/GitHub 官方 API · 已登录/);
  assert.match(view().textContent,/身份校验请求另计/);
  await submit(uncertain); click('check-missing');
  assert.doesNotMatch($('.xgh-consent').textContent,/匿名|不带登录凭据/);
  click('verify'); await tick();
  assert.equal(signed.length,1); assert.match(status(),/core 错误 401/);
  changeAccount(); assert.equal(view(),null); h.extend({},old);
  apiReply=async()=>{throw Object.assign(Error('secret network details'),{status:429});};
  click('search'); await tick();
  assert.match(status(),/search 错误 429/); assert.doesNotMatch(status(),/secret network details/);
  changeAccount(); h.extend({},old); await submit(uncertain);
  serve=()=>new Promise(resolve=>{finish=resolve;});
  click('check-missing'); click('verify'); changeAccount();
  assert.ok(signed.at(-1).opts.signal.aborted); assert.equal(view(),null);
  finish(Response.json({private:false,full_name:'sample/u2'})); await tick();
  assert.equal(signed.length,2); assert.equal(external.length,5); assert.deepEqual(errors,[]);
  w.localStorage.setItem(key,bad); w.localStorage.setItem('xgit','legacy'); stopped = true; h.clear();
  assert.equal(w.localStorage.getItem(key),null); assert.equal(w.localStorage.getItem('xgit'),'legacy');
  console.log('PASS: discovery, strict intents, real Skill classification, client/topic previews, budgets, checks, cancellation, quota, local preferences and privacy');
} finally { w.close(); }

if (process.env.XG_HORIZON_BROWSER === '1') {
  const {chromium} = require('playwright');
  const browser = await chromium.launch({args:['--no-zygote','--single-process','--disable-gpu','--disable-dev-shm-usage']});
  try {
    const p = await browser.newPage({viewport:{width:320,height:740},isMobile:true,hasTouch:true});
    const faults = [], origin = 'https://horizon.invalid';
    const styles = ['style.css','suite.css','appearance.css','horizon.css'];
    const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
      styles.map(file => `<link rel="stylesheet" href="/${file}">`).join('')+'<body><div id="test"></div>'+
      scripts.map(file => `<script src="/${file}"></script>`).join('');
    p.on('pageerror',e => faults.push(e.message));
    await p.route('**/*',r => {
      const u = new URL(r.request().url()), file = u.pathname.slice(1);
      if (u.origin !== origin) { faults.push(u.origin); return r.abort(); }
      if (!file) return r.fulfill({body:html,contentType:'text/html; charset=utf-8',headers:{'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'"}});
      if (![...styles,...scripts].includes(file)) return r.abort();
      return r.fulfill({body:read(file),contentType:(file.endsWith('js') ? 'text/javascript' : 'text/css')+'; charset=utf-8'});
    });
    await p.goto(origin+'/');
    assert.deepEqual(faults,[]);
    await p.evaluate(() => {
      const lens = window.xgitLens.create({storage:localStorage});
      window.subject = window.xgitHorizon.create({lens,storage:localStorage,personal:() => true,
        api:async () => [{id:'sample/'+'a'.repeat(100),desc:'开源成品，适合 AI 改造。提供中文文档。'}]});
      window.subject.settings(document.querySelector('#test'));
      window.subject.extend({},'适合 AI 改造且优先中文文档的成品');
    });
    const measure = async () => {
      for (const width of [320,360,390,430,768]) {
        await p.setViewportSize({width,height:740});
        const overflow = await p.evaluate(dark => {
          document.documentElement.dataset.xgTheme = dark ? 'dark' : 'light';
          return [...document.querySelectorAll('#horizonSearch, #horizonSearch .xg-body, #horizonSettings, #horizonSearch button')]
            .filter(el => el.offsetWidth && (el.scrollWidth>el.clientWidth+1 || el.tagName === 'BUTTON' && el.offsetHeight<44)).map(el => {
              const outside = [...el.querySelectorAll('*')].filter(n => n.getBoundingClientRect().right > el.getBoundingClientRect().right+1);
              return `${el.outerHTML.slice(0,95)} scroll/client=${el.scrollWidth}/${el.clientWidth}; ${outside.slice(0,3).map(n => n.outerHTML.slice(0,68))}`;
            });
        },width === 320 || width === 430);
        assert.deepEqual(overflow,[],`${width}px: ${overflow.join(' ')}`);
      }
    };
    await p.click('.xgh-budget summary'); await measure();
    await p.click('[data-horizon=search]'); await p.waitForSelector('[data-group=matched] [data-repo]'); await measure();
    await p.click('[data-horizon=close]'); await p.click('#horizonSettings summary'); await measure();
    assert.deepEqual(faults,[]); console.log('PASS: offline Chromium 320/360/390/430/768px, CSP, dark mode and 44px controls');
  } finally { await browser.close(); }
}
