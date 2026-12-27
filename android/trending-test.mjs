// From repository root: node android/trending-test.mjs [--live] [--build=.android-build/build.XXX]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { github } from '../github.mjs';

const build=process.argv.find(s=>s.startsWith('--build='))?.slice(8);
const source=(file,asset)=>readFileSync(build ? `${build}/assets/${asset}` : file, 'utf8');
const mobile=source('android/mobile.js','mobile.js').split('import("./app.js")')[0].replace(/^import .*;$/m,'');
const shared=source('github.mjs','github.js').replace('export async function','async function');
const url=period=>'https://github.com/trending?since='+period;
const query=period=>new URLSearchParams({since:period});
const row=(id, stars, extra='')=>`<article class="Box-row"><div><input value="private-metadata"></div>
  <h2 class="h3"><a data-hydro-click="private-metadata" href="/${id}"><span>Owner / </span> Repo</a></h2>
  <p>Sample &#x1F4E1; &amp; English &#39;中文&#39; <a href="https://example.org">link</a></p>
  <a href="/${id}/stargazers"><svg><path d="..."/></svg>${stars}</a>${extra}</article>`;
const sample=row('test/first', '123','<span itemprop="programmingLanguage">C++</span><span>11 stars today</span>')+row('test/second','12,000');

function nativeClient(markup, period) {
  const fragment = !build ? markup : execFileSync('java', [
    '-cp', `${build}/classes:${process.env.APK_TOOLS||'../.apk-tools'}/android.jar`, 'android/tests/ReadTrending.java',
  ], {input:markup,encoding:'utf8',maxBuffer:1024*1024});
  if(build)assert.doesNotMatch(fragment,/private-metadata|data-hydro-click|<form|<input|<img|<script/i);
  const page={location:{origin:'https://appassets.androidplatform.net'},document:{addEventListener(){},querySelector:()=>({addEventListener(){}})},
    AbortSignal, URL, URLSearchParams, Response, atob, setTimeout,clearTimeout,
    XGitBridge:{request(id,action,arg,body){
      assert.deepEqual([action,arg,body],['trending',period,'']);
      page.xgitReply(id,200,Buffer.from(fragment).toString('base64'));
    }}};
  page.window=page;
  vm.runInNewContext(`${shared}\n${mobile}`,page);
  return page;
}

const parse=html=>github('/trending',query('daily'),async()=>html);
const result=await parse(sample);
assert.deepEqual(result[0],{id:'test/first',desc:"Sample 📡 & English '中文' link",lang:'C++',stars:123,gain:11,imgs:[],topics:[],branch:'HEAD',title:'first'});
assert.equal(result[1].stars,12000);assert.equal(result[1].gain,null);
const native=nativeClient(sample,'daily');
assert.deepEqual(structuredClone(await native.xgitMobile.trending('daily')),result);
assert.deepEqual(structuredClone(await native.xiaogitStandalone('/trending?since=daily')),result);
for (const bad of ['hourly','daily&other=1','https://example.org','../']) await assert.rejects(native.xgitMobile.trending(bad),/周期/);
for(const broken of ['',sample+sample,row('bad/../id','10'),row('test/first','xxx')]) await assert.rejects(parse(broken),/格式/);
console.log('PASS: trending rank order, entities, counts, malformed data, period validation, native bridge'+(build?', staged Java filter':''));

if (process.argv.includes('--live')) {
  const original=globalThis.fetch;
  for(const period of ['daily','weekly','monthly']){
    let raw;
    globalThis.fetch=async (address,options)=>{
      assert.equal(address,url(period));assert.equal(options.credentials,'omit');assert.equal(options.redirect,'error');
      assert.equal(new Headers(options.headers).has('Authorization'),false);
      const response=await original(address,options);
      raw=await response.clone().text();
      return response;
    };
    let items;
    try {items=await github('/trending',query(period));} finally {globalThis.fetch=original;}
    const reference=[...raw.matchAll(/href="\/([\w.-]+\/[\w.-]+)\/stargazers"/g)].map(m=>m[1]);
    assert.deepEqual(items.map(r=>r.id),reference);
    assert.ok(items.length && items.some(item=>Number.isSafeInteger(item.gain)));
    const app=nativeClient(raw,period);
    assert.deepEqual(structuredClone(await app.xgitMobile.trending(period)),items);
    const first=items[0];
    console.log('PASS live',period,items.length,'rows;',items.filter(x=>x.gain!=null).length,'with gain; #1',first.id,'stars',first.stars,'gain',first.gain);
  }
}
