// Offline: node android/author-match-test.mjs. No browser, APK, account or network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInContext} from 'node:vm';

const {JSDOM}=createRequire(new URL('../.android-build/tests/package.json',import.meta.url))('jsdom');
const dom=new JSDOM('<body><header></header><main></main></body>',{url:'https://appassets.androidplatform.net/',runScripts:'outside-only'});
const w=dom.window,d=w.document,host=d.querySelector('header'),cards=d.querySelector('main');
const db=[],hidden=new Set(),calls=[],accounts=[],actions=[],errors=[],accepted=[];
let list=()=>[],people=()=>[],epoch=1,shown=[];
w.fetch=()=>{errors.push('unexpected fetch');throw Error('network forbidden');};
w.addEventListener('error',e=>errors.push(e.message));
w.xgitAccount={epoch:()=>epoch};
runInContext(readFileSync(new URL('../public/finder.js',import.meta.url),'utf8'),dom.getInternalVMContext());
const {parse,create,key}=w.xgitFinder;
const item=(id,fields={})=>({id,title:id.split('/')[1],desc:'',stars:0,topics:[],...fields});
const known=id=>db.find(x=>x.id.toLowerCase()===id.toLowerCase());
const finder=create({
  storage:w.localStorage,known,projects:()=>db,curated:x=>!!x.curated,
  allowed:id=>!hidden.has(id.toLowerCase()),blocked:s=>/redacted/i.test(s),
  accept(x){accepted.push(x.id);const old=known(x.id);if(old)return Object.assign(old,x);db.push(x);return x;},
  run:(...args)=>actions.push(args),
  api(path,{signal}){
    const u=new URL(path,w.location.href),params=Object.fromEntries(u.searchParams);
    if(u.pathname!=='/search'||!signal)errors.push('unexpected search route');
    calls.push(params);return list(params,signal);
  },
  searchAuthors(term,{signal}){accounts.push({term,signal});return people(term,signal);},
});
const alias=(name,id)=>w.localStorage.setItem(key,JSON.stringify({v:1,aliases:[{name,id}]}));
function begin(text,restoring=false){
  host.replaceChildren();
  return finder.start(text,{host,restoring,draw(items){
    shown=Array.from(items,x=>x.id);cards.replaceChildren();
    for(const x of items){const el=d.createElement('article');cards.append(el);finder.decorate(el,x);}
  }});
}
const why=id=>cards.children[shown.indexOf(id)]?.querySelector('.xgf-why')?.textContent || '';
const button=name=>[...host.querySelectorAll('button')].find(b=>b.textContent===name);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function click(name){
  const b=button(name);assert.ok(b&&!b.disabled,'missing button: '+name);b.click();await tick();
  assert.equal(finder.state().busy,false);
}
try {
  for(const value of ['user:abc','@abc','作者:abc','作者： abc','https://github.com/abc/','github.com/abc']){
    assert.deepEqual({...parse(value,{need:true})},{kind:'text',text:'user:abc',author:'abc'});
  }
  for(const value of ['@','@@abc','作者:ab/c','user:-abc','user:a--b','@abc-','@abc.d','@ghp_mock',
    'user:abc stars:>0','@abc\u202e','作者:sk-syntheticSecret','user:redacted','@'+'a'.repeat(40),
    'https://github.com/settings','https://github.com/abc?token=secret','https://github.com/abc#x',
    'https://me:pass@github.com/abc','http://github.com/abc','https://notgithub.com/abc']){
    await begin(value);assert.equal(finder.state().kind,'invalid',value);
  }
  assert.equal(calls.length+accounts.length,0);

  // Verify owner before accepting anything or collapsing numeric identities.
  hidden.add('abc/hidden');
  db.push(item('abc/Seed',{stars:2,curated:true}),item('ABC/Zero'),item('abc/Bound',{repoId:8,stars:1}),
    item('abc-evil/Local'),item('other/abc'),item('abc/hidden'),item('abc/Private',{private:true}));
  list=()=>[item('abc-evil/Tool',{repoId:33}),item('other/abc'),item('abc/Hidden'),
    item('abc/Forged',{owner:{login:'abc-evil'}}),item('abc/Bad',{full_name:'other/Bad'}),
    item('abc/Inner',{visibility:'internal'}),item('abc/Secret',{private:true}),item('abc/Old',{archived:true}),item('abc/Word',{desc:'redacted'}),
    item('abc/Bound',{repoId:9}),item('AbC/Tool',{repoId:33,stars:3,owner:{login:'abc'}}),item('abc/tool',{repoId:33})];
  await begin('user:abc');
  assert.deepEqual(calls,[{q:'user:abc',page:'1',sort:'stars'}]);
  assert.deepEqual(accepted,['AbC/Tool']);assert.equal(known('abc/Bound').repoId,8);
  assert.deepEqual(shown,['AbC/Tool','abc/Seed','abc/Bound','ABC/Zero']);
  assert.equal(host.querySelector('h2').textContent,'abc 的项目');assert.equal(finder.state().exact,false);
  assert.match(why('AbC/Tool'),/作者账号完整匹配/);assert.match(host.textContent,/公开、未归档/);assert.ok(!button('查 README'));
  await begin('https://github.com/abc/',true);
  assert.equal(calls.length,1);assert.equal(shown.length,4);assert.equal(finder.state().localOnly,true);
  list=({page})=>page==='1'?Array.from({length:24},(_,i)=>item('org-42/p'+i)):[item('Org-42/Last'),item('org-420/Wrong')];
  await begin('作者：Org-42');assert.equal(calls.at(-1).q,'user:Org-42');assert.equal(shown.length,24);
  assert.equal(accounts.length,0);assert.equal(finder.state().more,true);
  let release;
  people=()=>new Promise(resolve=>{release=resolve;});
  button('找相近作者').click();assert.equal(accounts.at(-1).term,'Org-42');
  await click('停止');assert.ok(accounts.at(-1).signal.aborted);release([{login:'org-420',type:'User'}]);await tick();
  assert.ok(!host.querySelector('.xgf-authors'));assert.equal(finder.state().more,true);
  people=()=>{throw Error('429 never-display-this');};await click('找相近作者');
  assert.match(host.textContent,/额度/);assert.doesNotMatch(host.textContent,/never-display-this/);
  assert.equal(finder.state().error,'');await finder.more();assert.equal(calls.at(-1).page,'2');
  assert.equal(shown.length,25);assert.ok(shown.includes('Org-42/Last'));

  // Exact, case-insensitive names outrank even very popular partial/typo hits.
  db.length=0;list=()=>[];
  db.push(item('seed/Mira',{curated:true}),item('Mira/Book',{stars:300}),item('other/Mi-ra',{stars:400}),
    item('Mirage/Chart',{stars:500}),item('other/QuantumMiraCore',{stars:600}),item('odd/Other',{desc:'Mira'}),
    item('typo/Mria',{stars:900000}),item('hidden/Mria',{private:true}),item('muted/Mria',{desc:'redacted'}));
  await begin('mIrA');
  assert.deepEqual(shown,['seed/Mira','Mira/Book','other/Mi-ra','Mirage/Chart','other/QuantumMiraCore','odd/Other','typo/Mria']);
  assert.match(why('Mirage/Chart'),/作者账号前缀/);assert.match(why('other/QuantumMiraCore'),/原名部分/);
  assert.match(why('typo/Mria'),/近似匹配/);await click('热度');assert.equal(shown[0],'seed/Mira');
  list=()=>[item('Octo-Cat/ZephyrKit')];await begin('ZephyrKit');list=()=>[];
  const mark=calls.length;
  for(const text of ['ZephryKit','ZephyrKt','ZepphyrKit','ZephyrKut','ＺＥＰＨＹＲ_Kit','OctcoAt','octo cat']){
    await begin(text);assert.deepEqual(shown,['Octo-Cat/ZephyrKit'],text);assert.match(why(shown[0]),/近似匹配/);
  }
  await begin('to-ca');assert.match(why('Octo-Cat/ZephyrKit'),/作者账号部分/);
  assert.ok(calls.slice(mark).every(x=>!/ZephyrKit|Octo-Cat|user:/i.test(x.q)),'must not expand with local identities');
  db.length=0;db.push(item('vendor/Cat'),item('vendor/Tool2'),item('owner/Other',{desc:'ZephyrKit'}));
  alias('LocalWord','owner/Other');
  for(const text of ['cut','tool3','ZephyrKut','LocalWrod']){await begin(text);assert.deepEqual(shown,[],text);}
  const before=calls.length;await begin('LocalWord');assert.deepEqual(shown,['owner/Other']);
  for(const text of ['@LocalWord','user:Local-Word','作者:localword','https://github.com/LocalWord']){
    await begin(text);assert.deepEqual(shown,[]);assert.equal(finder.state().localOnly,true);
    assert.equal(calls.length,before);assert.ok(!button('按作者查')&&!button('找相近作者'));
  }
  alias('作者Example','owner/Other');await begin('作者：Example');assert.equal(calls.length,before);
  alias('LocalWord','owner/Other');

  // The directory and repository lookups require two separate user actions.
  const count=accounts.length;
  for(const q of ['1','two words','项目名','ab_cd','ab-','a'.repeat(40)]){await begin(q);assert.ok(!button('找相近作者'));}
  await begin('Ace');assert.equal(accounts.length,count);await click('按作者查');
  assert.deepEqual(actions.pop(),['search','user:Ace']);
  people=()=>[{login:'Ace-Team',type:'Organization'},{login:'ace-team',type:'User'},{login:'Ace9',type:'User'},
    {login:'Ace-LocalWord',type:'User'},{login:'ace-redacted',type:'User'},{login:'Ace/other',type:'User'},
    {login:'AceBot',type:'Bot'},{login:'AceLab',type:'User',private:true},{login:'<img>',type:'User'},null];
  const limit=calls.length;await click('找相近作者');
  assert.equal(accounts.at(-1).term,'Ace');assert.ok(accounts.at(-1).signal);
  assert.deepEqual([...host.querySelectorAll('.xgf-authors button')].map(b=>b.textContent),['@Ace-Team · 组织','@Ace9 · 个人']);
  assert.equal(actions.length,0);assert.equal(calls.length,limit);assert.ok(!host.querySelector('img'));
  await click('@Ace-Team · 组织');assert.deepEqual(actions.pop(),['search','user:Ace-Team']);
  alias('Ace9','owner/Other');await click('@Ace9 · 个人');assert.equal(actions.length,0);
  people=()=>new Promise(resolve=>{release=resolve;});button('找相近作者').click();
  await begin('Another');assert.ok(accounts.at(-1).signal.aborted);release([{login:'Ace42',type:'User'}]);await tick();
  assert.doesNotMatch(host.textContent,/Ace42/);
  button('找相近作者').click();epoch++;release([{login:'Another42',type:'User'}]);await tick();
  assert.doesNotMatch(host.textContent,/Another42/);assert.match(host.textContent,/账号已变化/);
  const last=accounts.length;alias('Another','owner/Other');await click('找相近作者');
  assert.equal(accounts.length,last);assert.ok(finder.state().localOnly);
  assert.deepEqual(errors,[]);assert.equal(w.localStorage.length,1);
  console.log('PASS: exact owners, pagination, alias/privacy guards, local typo ranking, opt-in accounts, cancellation and epoch');
} finally {finder.stop();w.close();}
