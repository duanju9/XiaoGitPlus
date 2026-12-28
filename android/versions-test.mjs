// Run from site/: node android/versions-test.mjs. No network or real account.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const sha=n=>n.toString(16).padStart(40,'0');
const main=sha(900), shared=sha(901), ancestor=sha(902), other=sha(903);
const root='seed/book', ref='guide/rent';
const repo=(id,full_name,fork=false)=>({id,full_name,private:false,visibility:'public',default_branch:'main',fork,description:'',stargazers_count:0});
const upstream=repo(700,'up/book',true), source=repo(701,'origin/travel'),
  origin={...repo(702,root,true),parent:upstream,source};
const forks=Array.from({length:200},(_,i)=>({...repo(1001+i,`p${i+1}/book`,true),
  archived:i===19,stargazers_count:i===32?0:5000,description:i===1?'租房说明':i===6?'租房': ''}));
const changed=(filename,patch,status='modified')=>({filename,patch:'@@ -1 +1 @@\n'+patch,status,
  additions:patch.split('\n').filter(l=>l[0]==='+').length,deletions:patch.split('\n').filter(l=>l[0]==='-').length});
const commit=(sha,tree)=>({sha,commit:{tree:{sha:tree || sha},committer:{date:'2025-01-01T00:00:00Z'},author:{name:'Writer'}}});
const delta=(a,b,ahead,behind,files)=>({base_commit:commit(a),merge_base_commit:commit(!behind?a:!ahead?b:ancestor),
  commits:ahead?[commit(b)]:[],ahead_by:ahead,behind_by:behind,status:ahead?behind?'diverged':'ahead':'behind',files});
const answer=(json,status=200,headers={})=>new Response(JSON.stringify(json),{status,headers:{'Content-Type':'application/json',...headers}});
function mock(url,init) {
  assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.equal(init.referrerPolicy,'no-referrer');
  assert.equal(init.headers.Authorization,undefined);assert.ok(init.signal);assert.ok(!url.includes('租房') && !decodeURIComponent(url).includes('租房'));
  const u=new URL(url);assert.equal(u.origin,'https://api.github.com');
  const [,,owner,name,...rest]=u.pathname.split('/'), path=rest.join('/'), id=owner+'/'+name, n=Number(owner.slice(1));
  if (!path) {
    if (id===root) return answer(origin);
    if (id==='alt/renamed') return answer({...repo(600,id,true),source,parent:forks[19]});
    if (id==='sibling/other') return answer({...repo(601,id,true),source,parent:origin});
    if (id==='fake/book') return answer(repo(603,id));
    if (id==='hidden/book') return answer({...repo(604,id,true),private:true,source});
    if (n>0) return answer({...forks[n-1],source,parent:origin});
  }
  if (path==='forks') {
    const i=Number(u.searchParams.get('page'));assert.equal(u.searchParams.get('per_page'),'30');
    if (owner==='origin') return answer([forks[10],origin,repo(630,'independent/book'),{...repo(631,'private/book',true),private:true}]);
    return answer(forks.slice((i-1)*30,i*30),200,i<7?{Link:'<https://not-an-api.invalid/path>; rel="next"'}:{});
  }
  if (path==='branches') return answer(['dev/Tools','main','dev/tools',ref].map((name,i)=>({name,commit:{sha:i===3?main:sha(300+i)}})));
  if (path.startsWith('branches/')) {
    if (id===root) {assert.equal(path,'branches/guide%2Frent');return answer({name:ref,commit:commit(main)});}
    if (n===10) return answer({},404);
    const tip=n===1?main:n===6||n===7?shared:sha(n);
    return answer({name:'main',commit:commit(tip,n===3?main:tip)});
  }
  if (path.startsWith('compare/')) {
    const [a,b]=path.slice(8).split('...');assert.match(a,/^[a-f\d]{40}$/);assert.match(b,/^[a-f\d]{40}$/);
    if (b===sha(2)) return answer(delta(a,b,1,0,[changed('guide.md','-租房步骤\n+**租房步骤**')]));
    if (b===sha(4)) return answer(delta(a,b,0,2,[]));
    if (b===sha(5)) return answer(delta(a,b,3,1,[changed('guide.md','+## 租房分歧')]));
    if (b===main && a===sha(4)) return answer(delta(a,b,2,0,[changed('notes.md','+租房原文')]));
    if (b===main && a===sha(5)) return answer(delta(a,b,1,3,[changed('guide.md','+## 租房分歧')]));
    if (b===sha(8)) return answer(delta(a,b,1,0,[changed('guide.md',' 租房步骤\n+地址修订')]));
    if (b===sha(9)) return answer({...delta(a,b,3,0,[{filename:'guide.md',additions:500,deletions:0,status:'modified'}]),truncated:true});
    if (b===sha(11)) return answer({},422);
    if (b===sha(12)) return answer(delta(a,b,1,0,[changed('reader.epub','+edition','added')]));
    if (b===sha(13)) return answer(delta(a,b,1,0,[changed('zh-CN/guide.md','+简体中文')]));
    if (b===sha(14)) return answer(delta(a,b,1,0,[changed('guide.md','-## 租房清单\n+## 租房事项')]));
    if (b===sha(15)) return answer(delta(a,b,1,0,[changed('package.json','+dependency')]));
    if (b===sha(16)) return answer(delta(a,b,1,0,[changed('guide.md','-[说明](old.md)\n+[说明](new.md)')]));
    if (b===sha(17)) return answer(delta(a,b,1,0,[changed('guide.md','+暂不支持简体中文')]));
    if (b===sha(33)) return answer(delta(a,b,2,0,[changed('guide/new.md','+## 租房清单\n+看房记录和签约步骤','added')]));
    if (a===other && b===main) return answer(delta(a,b,1,2,[changed('forced.md','+new')]));
    return answer(delta(a,b,1,0,[changed('example.md','+日常更新')]));
  }
  if (path.startsWith('releases')) return answer([{tag_name:'v1',draft:false,prerelease:false,published_at:'2025-01-01T00:00:00Z',assets:[{name:'tool.apk',state:'uploaded'}]}]);
  throw Error('unexpected request '+url);
}
const calls=[],window={};let handler=mock;
runInNewContext(readFileSync('public/versiondata.js','utf8'),{window,TextDecoder,AbortController,setTimeout,clearTimeout,
  fetch:(url,init)=>{calls.push(url);return handler(url,init);}});
const d=window.xgitVersionData, job=(n=60,signal)=>d.job(n,signal);
let stopped=false,raw=null;
const opts={allowed:id=>id!=='blocked/book',stopped:()=>stopped,check:c=>c.private!==true,
  storage:{getItem:()=>raw,setItem:(k,s)=>{assert.equal(k,d.key);raw=s;},removeItem:()=>{raw=null;}},
  projects:()=>[{id:root,branch:'main',repoId:origin.id}]};
const create=()=>d.explore(opts,root,{ref,path:'docs/guide.md',type:'blob'});
const s=create(), base=s.entry, p=s.page('forks');
assert.equal(calls.length,0);assert.equal(base.ref,ref);
assert.equal(d.url(base),'https://github.com/seed/book/blob/guide/rent/docs/guide.md');
assert.equal(d.location(base)===d.location({...base,ref:'Guide/rent'}),false);
const tree=d.explore(opts,root,{ref,type:'tree',path:'',tip:main}).entry;
assert.equal(d.option(tree).type,'tree');assert.equal(d.option(tree).path,'');assert.equal(tree.point.sha,main);
assert.throws(()=>d.explore(opts,root,{ref:main,sha:shared}));
assert.throws(()=>d.explore(opts,root,{ref,type:'blob',path:''}));
assert.throws(()=>d.explore(opts,root,{ref:'token=never-send'}));
assert.equal(d.explore(opts,root,{ref:main}).entry.sha,main);
for(const bad of ['a/../x','foo.lock','a\\b','a%\u0000','bad name','.dot','a//b','@{ref','\ud800']) assert.equal(d.refOK(bad),false);
for(const bad of ['https://evil.github.com/a/b','https://user@github.com/a/b','https://github.com/a/b?token=xxx','orgs/abc','a%2fb/c','x/..']) assert.equal(d.parseRepo(bad),'');
assert.throws(()=>d.explore(opts,root,{ref:'bad ref'}));
assert.throws(()=>d.explore(opts,root,{private:true,ref}));
assert.throws(()=>d.explore(opts,'blocked/book'));
await s.load(p,job());assert.equal(calls.length,1);assert.equal(p.rows.length,30);assert.equal(p.next,true);assert.equal(p.rows[19].repo.card.archived,true);
const config={q:'租房',mode:'chapter',count:30};
const first=job();await s.batch(base,p.rows,config,first);
const report=(i,mode='chapter',q='租房')=>s.report(base,p.rows[i-1],q,mode);
assert.equal(first.failed,2);assert.ok(!p.rows.some((_,i)=>report(i+1).exact));
assert.equal(report(1).equal,'同一提交');assert.equal(report(3).equal,'文件树相同');
assert.equal(report(2).kind,'format');assert.equal(report(4).kind,'missing');assert.equal(report(4).d.behind,2);
assert.equal(report(5).kind,'overlap');assert.equal(report(5).d.reverse.behind,3);
assert.equal(report(7).kind,'hint');assert.equal(report(8).kind,'old');
assert.equal(report(9).d.partial,true);assert.match(report(10).issue,/无权/);assert.match(report(11).issue,/历史/);
assert.equal(report(12,'mobile','').exact,true);assert.equal(report(13,'zh','').exact,true);
assert.equal(report(2,'mobile','').kind,'format');assert.equal(report(14).exact,false);
assert.equal(report(15,'software','dependency').exact,true);assert.equal(report(16,'links','说明').exact,true);
assert.equal(report(17,'zh','').exact,false);
assert.equal(calls.filter(x=>x.endsWith('...'+shared)).length,1);
assert.equal(s.queue(base,p.rows,config).length,0);
await s.load(p,job());assert.equal(p.index,2);assert.equal(p.rows.length,60);
await s.batch(base,p.rows,config,job());
const best=p.rows.map(x=>s.report(base,x,'租房','chapter')).sort((a,b)=>b.score-a.score)[0];
assert.equal(best.x.id,'p33/book');assert.equal(best.x.repo.card.stars,0);assert.equal(best.kind,'chapter');
assert.equal(best.proof[0].file,'guide/new.md');assert.equal(best.proof[0].line.raw,'## 租房清单');
assert.equal(report(33,'file','new.md').exact,true);
while(p.next) {assert.ok(p.index<8);await s.load(p,job());}
assert.equal(p.index,7);assert.equal(p.rows.length,200);
assert.equal(new Set(p.rows.map(x=>x.repo.card.repoId)).size,200);
assert.equal(calls.some(url=>url.includes('invalid')),false);
await s.batch(base,[p.rows[74]],{mode:'install'},job());assert.equal(report(75,'install','').kind,'package');
const child=s.page('branches',best.x.repo);await s.load(child,job());
assert.equal(child.rows[0].ref,'main');assert.ok(child.rows.some(x=>x.ref==='dev/tools') && child.rows.some(x=>x.ref==='dev/Tools'));
assert.equal(child.rows[1].id,best.x.id);assert.equal(base.ref,ref);
const family=await s.family(job());assert.equal(family.rows.length,2);
assert.equal(family.rows[0].id,'up/book');assert.equal(family.rows[1].id,'origin/travel');
const network=s.page('network',family.rows[1].repo);await s.load(network,job());assert.equal(network.rows.length,1);
assert.equal((await s.paste('fake/book',job())).independent.id,'fake/book');assert.equal(s.page('pasted').rows.length,0);
await assert.rejects(s.paste('hidden/book',job()));await assert.rejects(s.paste('blocked/book',job()));
assert.equal((await s.paste('https://github.com/alt/renamed.git',job())).x.repo.relation,'间接同源 · 已核对');
assert.equal((await s.paste('sibling/other',job())).x.repo.relation,'直接 Fork · parent');
await s.inspect(best.x.repo,job());assert.match(best.x.repo.relation,/直接/);
assert.match((await create().update({id:root,ref,tip:other},job())).label,/强推/);
const bounded=job(1);await assert.rejects(s.batch(base,p.rows.slice(60),config,bounded),/预算/);assert.equal(bounded.calls,1);
const ctl=new AbortController(), cancelling=job(12,ctl.signal), before=calls.length;
handler=()=>{ctl.abort();return new Promise(()=>{});};
await assert.rejects(s.batch(base,p.rows.slice(70),config,cancelling),/停止/);assert.equal(calls.length,before+1);
assert.equal(report(33).exact,true);
handler=()=>answer({},429);const limited=job();await assert.rejects(s.batch(base,p.rows.slice(70),config,limited),/额度/);assert.equal(limited.calls,1);
handler=()=>answer({name:'wrong',commit:commit(main)});await assert.rejects(create().resolve(create().entry,job()));
const changedRef=create();await assert.rejects(changedRef.resolve(changedRef.entry,job()),/分支/);
handler=()=>answer({},404);const deleted=create();await assert.rejects(deleted.resolve(deleted.entry,job()),/无权/);assert.equal(deleted.entry.ref,ref);
handler=()=>answer({},200,{'Content-Length':'9999999'});const large=create();await assert.rejects(large.resolve(large.entry,job()),/限制/);
const duplicate=create(), pages=duplicate.page('forks');
handler=()=>answer([forks[0]],200,{Link:'<https://invalid.invalid>; rel="next"'});await duplicate.load(pages,job());
handler=()=>answer([{...forks[0],full_name:'renamed/fork'},forks[1],forks[1]]);await duplicate.load(pages,job());
assert.equal(pages.rows.length,2);assert.equal(pages.rows[0].id,'p1/book');
handler=()=>answer([]);assert.equal((await duplicate.load(duplicate.page('branches'),job())).rows.length,0);
handler=mock;
const store=d.createStore(opts), firstPin={id:root,ref,tip:main}, locked={id:best.x.id,ref:'main',sha:sha(33)};
store.pin(firstPin);store.pin({...firstPin,sha:main});store.prefer(root,locked);
assert.equal(store.pins.length,2);assert.equal(store.preferred('Seed/Book').id,'p33/book');assert.equal(store.preferred(root).sha,sha(33));
assert.equal(d.createStore(opts).pins.length,2);assert.ok(!raw.includes('租房'));
assert.throws(()=>store.pin({id:'blocked/book',ref:'x'}));assert.throws(()=>store.pin({...locked,sha:'invalid'}));
raw+=' ';assert.throws(()=>store.pin(firstPin),/另一页面/);
raw='bad';store.reload();assert.ok(store.warning);assert.throws(()=>store.pin(firstPin));
stopped=true;store.clear();assert.equal(raw,null);assert.equal(store.warning,'');
console.log('versions: 200 synthetic forks / 7 pages; anonymous checks, SHA reuse, divergent evidence, 0★ p33 on page 2, limits, cancellation and storage passed');
