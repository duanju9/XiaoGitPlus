// No external requests: evaluate the actual account and search modules in an
// isolated page, with fake credentials and an in-memory transport only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
const {JSDOM}=createRequire(import.meta.url)('jsdom');
const page=(mock,bridge)=>{
  const w=new JSDOM('<body></body>',{runScripts:'outside-only',url:'https://unit.invalid/'}).window;
  Object.assign(w,{TextDecoder,Response,Headers,fetch:mock,xgitMobile:bridge && {github:bridge}});
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.eval(readFileSync('public/account.js','utf8'));
  w.eval(readFileSync('github.mjs','utf8').replace('export async function github','async function github')+'\nwindow.query=github;');
  return w;
};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const root='https://api.github.com',slug='demo/Reader',path='/repos/'+slug,meta=root+path;
const secret='mock-PAT-only-12345', sha='a'.repeat(40), component=encodeURIComponent('读 我.md');
const raw=`https://raw.githubusercontent.com/${slug}/${sha}/${component}`;
const valid={id:1234,full_name:slug,private:false,visibility:'public',default_branch:'main',description:'公开',permissions:{admin:true},temp_clone_token:'hidden'};
const privateRepo={...valid,full_name:'hidden/private',private:true};
const query=(w,q='读书')=>w.query('/search',new URLSearchParams({q,sort:'best'}));
async function login(w){
  w.xgitAccount.open();w.document.getElementById('usePat')?.click();
  w.document.getElementById('ghToken').value=secret;w.document.getElementById('ghConnect').click();
  await tick();assert.ok(w.xgitAccount.user()?.login);assert.ok(!JSON.stringify(w.localStorage).includes(secret));
}
let unauthorized=0;
const deny=()=>{unauthorized++;throw Error('Unexpected network call');};
{
  const w=page(deny),a=w.xgitAccount;await a.init();
  assert.match(a.readError(401),/未登录/);assert.doesNotMatch(a.readError(401),/过期|退出/);
  await assert.rejects(a.recheck(),e=>e.status===409);w.close();
}
{
  let blocked=true;
  const w=page(deny,async(action,data)=>{
    if(action==='current')return {status:401};
    assert.equal(action,'recheck');assert.equal(data.as,'');
    if(blocked)return {status:423};
    return {status:200,data:{login:'reader',saved:true}};
  });
  const a=w.xgitAccount;await a.init();await assert.rejects(a.recheck(),e=>e.status===423);
  assert.ok(a.requiresApi());assert.equal(a.user(),null);assert.match(a.readError(401),/读不到/);
  blocked=false;await a.recheck();assert.equal(a.user().login,'reader');assert.ok(a.user().saved);w.close();
}
{
  const w=page(deny,async()=>{throw Error('bridge offline');}),a=w.xgitAccount;
  await a.init();assert.ok(a.requiresApi());assert.match(a.channel(),/未确认/);
  await assert.rejects(a.githubFetch(meta),e=>e.status===401);await assert.rejects(query(w),e=>e.status===401);w.close();
}
{
  let resume,mode=200,guest=false,delayed,checks=0,verify=200;
  const calls=[],outside=[];
  const important=opts=>{outside.push(opts);if(!guest)return deny();return Response.json({items:[valid]});};
  const w=page((url,opt)=>important({url,opt}),async(action,data)=>{
    const ok=data=>({status:200,data});
    if(action==='current')return new Promise(r=>resume=()=>r(ok({login:'alice'})));
    if(action==='logout')return ok({login:''});
    if(action==='cancel')return ok({});
    if(action==='token')return ok({login:'bob'});
    if(action==='recheck'){
      assert.deepEqual(Object.keys(data),['as']);checks++;
      if(verify==='wait')return new Promise(r=>delayed=r);
      if(verify==='other')return ok({login:'eve'});
      return verify===200?ok({login:data.as}):{status:verify};
    }
    assert.equal(action,'publicGet');assert.ok(!JSON.stringify(data).includes(secret));
    assert.deepEqual(Object.keys(data).sort(),['as','path','raw']);calls.push(data);
    if(mode==='wait')return new Promise(r=>delayed=r);
    if(mode==='fail')throw Error('bridge failure: '+secret);
    if(mode===301)return {status:301,location:'/repositories/1234'};
    if(mode!==200)return {status:mode,data:privateRepo,...(mode===429?{status:403,remaining:0,retryAfter:10}:{})};
    if(data.path.startsWith('/search/'))return ok({items:[valid,privateRepo]});
    if(data.raw)return ok('正文');
    return {...ok(valid),more:true,remaining:24,reset:2000000000};
  });
  const a=w.xgitAccount, ready=a.init(),one=a.githubFetch(meta),two=a.githubFetch(meta);
  assert.equal(calls.length,0);resume();await ready;
  for(const reply of await Promise.all([one,two])){
    assert.equal(reply.headers.get('x-ratelimit-remaining'),'24');assert.match(reply.headers.get('link'),/rel="next"/);
    assert.doesNotMatch(await reply.text(),/permissions|hidden|temp_clone_token/);
  }
  assert.equal((await query(w)).length,1);await query(w);assert.equal(calls.length,3);
  assert.equal(new URL(root+calls.at(-1).path).searchParams.get('q'),'读书 archived:false is:public');
  assert.equal(await (await a.githubFetch(raw)).text(),'正文');assert.equal(calls.at(-1).path,`${path}/contents/${component}?ref=${sha}`);
  assert.equal(calls.at(-1).raw,true);assert.ok(calls.every(c=>c.as==='alice'));
  const before=calls.length;
  for(const value of ['https://malicious.invalid'+path,'https://api.github.com@malicious.invalid'+path,root+'/user',root+'/gists',meta+'/contents/../readme?ref=HEAD',meta+'/branches/%252f',meta+'/branches/%2E%2E',meta+'/readme?ref=main',meta+'/releases?per_page=30&x=y',meta+'/readme#t',raw+'?token=X',raw.replace(sha,'main'),raw.replace(component,'%2F'),root+'/search/repositories?per_page=24&page=1&q=private']){
    await assert.rejects(a.githubFetch(value),e=>[400,403].includes(e.status));
  }
  await assert.rejects(a.githubFetch(meta,{method:'PUT',body:'x'}));assert.equal(calls.length,before);
  mode=301;assert.equal((await a.githubFetch(meta)).headers.get('location'),'/repositories/1234');
  for(mode of [403,409,404,500]){const r=await a.githubFetch(meta);assert.equal(r.status,mode);assert.equal(await r.text(),'');}
  mode='fail';await assert.rejects(a.githubFetch(meta),e=>e.status===0&&!e.message.includes(secret));
  mode='wait';const ctl=new w.AbortController(),read=a.githubFetch(meta,{signal:ctl.signal});ctl.abort();
  await assert.rejects(read,e=>e.name==='AbortError');delayed({status:200,data:valid});
  const stale=a.githubFetch(meta);const dropped=assert.rejects(stale,e=>e.status===409);await a.clear();await dropped;
  delayed({status:200,data:valid});guest=true;await query(w);assert.equal(outside.length,1);assert.equal(outside[0].opt.credentials,'omit');
  assert.ok(!outside[0].opt.headers);assert.ok(!outside[0].url.includes('is%3Apublic'));
  guest=false;mode=200;await login(w);await query(w);assert.equal(calls.at(-1).as,'bob');
  mode=429;const limited=await a.githubFetch(meta);assert.equal(limited.status,429);assert.equal(limited.headers.get('retry-after'),'10');
  const n=calls.length;assert.equal((await a.githubFetch(raw)).status,429);assert.equal(n,calls.length);
  mode=200;await query(w,'未受限搜索');assert.equal(calls.length,n+1);
  mode=401;await assert.rejects(query(w,'待核验'),e=>e.status===401 && /核验/.test(e.message));
  assert.equal((await a.githubFetch(raw)).status,401);assert.equal(calls.length,n+2);assert.equal(outside.length,1);assert.equal(checks,0);
  const stamp=a.epoch();
  for(verify of [403,429,0,503,'other',401]){
    await assert.rejects(a.recheck(),e=>e.status===(verify==='other'?409:verify));
    assert.equal(a.user().login,'bob');assert.equal(a.epoch(),stamp);assert.equal((await a.githubFetch(raw)).status,401);
  }
  assert.match(a.readError(401),/未接受当前授权/);assert.equal(checks,6);verify=200;
  await Promise.all([a.recheck(),a.recheck()]);assert.equal(checks,7);assert.equal(a.epoch(),stamp);
  assert.equal((await a.githubFetch(raw)).status,429);assert.equal(calls.length,n+2);
  mode='wait';const pending=query(w,'迟到');await tick();const late=delayed;const interrupted=assert.rejects(pending,e=>e.status===409);
  await a.recheck();await interrupted;late({status:401});mode=200;await query(w,'已恢复');assert.equal(outside.length,1);
  verify='wait';const obsolete=assert.rejects(a.recheck(),e=>e.status===409);await a.clear();
  delayed({status:200,data:{login:'bob'}});await obsolete;assert.equal(a.user(),null);w.close();
}
{
  const hits=[];let mode='normal';
  const w=page(async(url,options)=>{
    assert.equal(new URL(url).origin,root);assert.equal(options.headers.Authorization,'Bearer '+secret);
    assert.equal(options.method,'GET');assert.equal(options.credentials,'omit');assert.equal(options.cache,'no-store');
    if(url===root+'/user'){
      assert.equal(options.redirect,'error');
      if(mode==='expired')return new Response(secret,{status:401});
      return Response.json({login:mode==='changed'?'somebody-else':'web-reader'});
    }
    assert.equal(options.redirect,'manual');assert.equal(options.referrerPolicy,'no-referrer');hits.push(url);
    if(mode==='redirect')return new Response(null,{status:302,headers:{Location:'https://malicious.invalid/collect'}});
    if(mode==='private')return Response.json({...valid,private:true});
    if(mode==='expired')return new Response(secret,{status:401});
    if(url===meta)return Response.json({...valid,parent:privateRepo});
    if(url.includes('/search/'))return Response.json({items:[valid,privateRepo,{...valid,visibility:'internal'}]});
    if(url.includes('/releases?'))return Response.json([{draft:true,body:'hidden'},{id:55,draft:false,body:'公开'}]);
    if(url.endsWith('/readme'))return Response.json({encoding:'base64',content:btoa('ok'),download_url:'hidden'});
    assert.equal(url,`${meta}/contents/${component}?ref=${sha}`);assert.equal(options.headers.Accept,'application/vnd.github.raw+json');
    return new Response('公开文件');
  });
  const a=w.xgitAccount;await a.init();await login(w);
  assert.equal(await (await a.githubFetch(raw,{headers:{Authorization:'injected'}})).text(),'公开文件');assert.deepEqual(hits,[meta,`${meta}/contents/${component}?ref=${sha}`]);
  assert.equal((await query(w)).length,1);assert.doesNotMatch(await (await a.githubFetch(meta+'/readme')).text(),/hidden/);
  assert.deepEqual(await (await a.githubFetch(meta+'/releases?per_page=30')).json(),[{id:55,draft:false,body:'公开'}]);
  assert.equal(hits.filter(s=>s===meta).length,1);assert.doesNotMatch(await (await a.githubFetch(meta)).text(),/permissions|hidden/);
  mode='private';assert.equal((await a.githubFetch(meta)).status,404);assert.equal((await a.githubFetch(raw)).status,404);assert.equal(hits.at(-1),meta);
  mode='redirect';const redirected=await a.githubFetch(meta);assert.equal(redirected.status,302);assert.equal(redirected.headers.get('location'),null);
  mode='expired';const r=await a.githubFetch(raw);assert.equal(r.status,401);assert.equal(await r.text(),'');
  assert.equal((await a.githubFetch(meta)).status,401);assert.equal(hits.at(-1),meta);
  await assert.rejects(a.recheck(),e=>e.status===401 && !e.message.includes(secret));
  mode='changed';await assert.rejects(a.recheck(),e=>e.status===409);
  mode='normal';await a.recheck();assert.equal((await a.githubFetch(raw)).status,200);
  assert.deepEqual(hits.slice(-2),[meta,`${meta}/contents/${component}?ref=${sha}`]);w.close();
}
assert.equal(unauthorized,0);
console.log('PASS account reads: restoration barrier, Web PAT, native bridge, strict paths, signed raw conversion, private filtering, isolation, logout, abort, 401/403/409/429/500, no guest fallback');
