// Offline only: the network is replaced before calling the shared search API.
import assert from 'node:assert/strict';
import {github} from '../github.mjs';
const original=globalThis.fetch;
const calls=[];
const repo={full_name:'demo/Case',private:false,id:25,description:'sample',stargazers_count:0,
  default_branch:'live',created_at:'2026-01-01T01:02:03Z',pushed_at:'2026-02-01T01:02:03Z'};
const list=()=>Response.json({items:[repo,{...repo,private:true},{...repo,visibility:'internal'}]});
const query=(q,signal,other={})=>github('/search',new URLSearchParams({q,sort:'best',...other}),undefined,signal);
try {
  globalThis.fetch=(url,opts)=>new Promise((resolve,reject)=>{
    const u=new URL(url);
    assert.equal(u.origin+u.pathname,'https://api.github.com/search/repositories');
    assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');assert.ok(!opts.headers?.Authorization);
    opts.signal.addEventListener('abort',()=>reject(new Error('cancel')),{once:true});
    calls.push({params:u.searchParams,signal:opts.signal,resolve});
  });
  const one=new AbortController(), two=new AbortController();
  const a=query('取消甲',one.signal),b=query('取消甲',two.signal);
  assert.equal(calls.length,1);one.abort();await assert.rejects(a,/停止/);
  assert.ok(!calls[0].signal.aborted);calls[0].resolve(list());const result=await b;
  assert.equal(result.length,1);assert.equal(result[0].repoId,repo.id);assert.equal(result[0].starsUnknown,false);
  assert.equal(result[0].createdAt,repo.created_at);assert.ok(result[0].fetchedAt);
  assert.equal(calls[0].params.has('sort'),false);assert.equal(calls[0].params.get('q'),'取消甲 archived:false');
  result[0].desc='mutated';assert.equal((await query('取消甲'))[0].desc,'sample');assert.equal(calls.length,1);
  const fresh=query('取消甲',null,{fresh:'1'});assert.equal(calls.length,2);calls.at(-1).resolve(list());await fresh;
  const all=new AbortController(), c=query('停止全部',all.signal);all.abort();await assert.rejects(c,/停止/);
  assert.ok(calls.at(-1).signal.aborted);
  const limited=query('重试');calls.at(-1).resolve(new Response(null,{status:403,headers:{'X-RateLimit-Remaining':'0'}}));
  await assert.rejects(limited,/受限/);
  const retry=query('重试');calls.at(-1).resolve(list());await retry;
  for (const sort of ['stars','updated']) {
    const ordered=query('软件',null,{page:'90',sort});const last=calls.at(-1);
    assert.equal(last.params.get('page'),'40');assert.equal(last.params.get('sort'),sort);last.resolve(list());await ordered;
  }
  await assert.rejects(query('过长'.repeat(130)),/太长/);
  console.log('PASS: public search best match, ordering, anonymous GET, fresh, coalescing, independent cancellation, retry and private data exclusion');
} finally {globalThis.fetch=original;}
