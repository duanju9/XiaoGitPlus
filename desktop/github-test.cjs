'use strict';
// Run: node desktop/github-test.cjs. Every transport and browser operation is mocked.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createGitHub}=require('./github.cjs');
const api='https://api.github.com',oauth='https://github.com/login';
const token='test-only-token-1234',deviceCode='internal-device-secret';
const profile={login:'alice',id:123,email:'not-for-the-renderer',plan:{name:'private'}};
const meta={private:false,visibility:'public',full_name:'alice/demo',permissions:{admin:true}};
const desc='XiaoGit encrypted sync v1',device='b0'.repeat(16),filename=`xiaogit-sync-v1-${device}.txt`;
const sealed='XGS1.AAAAAAAAAAAAAAAAAAAAAA==.AAAAAAAAAAAAAAAA.'+'a+/3'.repeat(50000);
const other={id:'abba',description:'unrelated',public:false,files:{'notes.txt':{raw_url:'https://example.invalid/secret'}}};
function replica(content=sealed){return {id:'abc123',description:desc,public:false,owner:{id:123},files:{[filename]:{filename,truncated:false,size:content.length,content}}};}
function fixture(){
  const steps=[],activations=[],seen=[],failures=[];
  const transport=async(url,init)=>{
    try{
      const s=steps.shift();assert.ok(s,'unexpected request '+url);
      const path=(s.oauth?oauth:api)+s.path;
      assert.equal(url,path);assert.equal(init.method,s.method||'GET');
      assert.equal(init.redirect,s.public?'manual':'error');assert.equal(init.credentials,'omit');assert.equal(init.cache,'no-store');
      assert.ok(init.signal instanceof AbortSignal);
      assert.equal(init.headers.Authorization,s.oauth?undefined:'Bearer '+(s.token||token));
      assert.equal(init.headers.Cookie,undefined);
      if(s.public){
        assert.equal(Object.hasOwn(init,'body'),false);assert.equal(init.referrerPolicy,'no-referrer');
        assert.deepEqual(Object.keys(init.headers).sort(),['Accept','Authorization','User-Agent']);
        assert.equal(init.headers.Accept,s.raw?'application/vnd.github.raw+json':'application/vnd.github+json');
      }
      seen.push(path);
      const body=init.body?JSON.parse(init.body):undefined;
      assert.deepEqual(body,s.body);
      if(s.wait)await s.wait;
      if(s.fail)throw Error('simulated lost reply '+token);
      const status=s.status||200;
      const payload=s.raw||s.literal?s.result:JSON.stringify(s.result);
      const res=new Response([204,304].includes(status)?null:payload,{status,headers:s.headers});
      if(s.redirected)Object.defineProperty(res,'redirected',{value:true});
      return res;
    }catch(e){if(!String(e.message).startsWith('simulated lost reply'))failures.push(e);throw e;}
  };
  const session=createGitHub({fetch:transport,activate:async args=>{activations.push(args);return {copied:args.copy,opened:args.open,token};}});
  const expect=(path,result,options={})=>steps.push({path,result,...options});
  async function response(action,params={},expected=200){
    const result=await session.handle(action,params);
    if(failures.length)throw failures[0];
    assert.equal(result.status,expected,`${action} status ${result.status}, expected ${expected}`);
    assert.doesNotMatch(JSON.stringify(result),/test-only-token|internal-device-secret|not-for-the-renderer/);
    if(action==='publicGet' && expected!==200)assert.equal(result.data,false);
    return result;
  }
  const call=async(...args)=>(await response(...args)).data;
  const pub=(path,result,options={})=>expect(path,result,{public:true,...options});
  const get=(path,expected=200,options={})=>response('publicGet',{as:'alice',path,raw:false,...options},expected);
  const login=async()=>{expect('/user',profile);assert.deepEqual(await call('token',{token,remember:true}),{login:'alice',saved:false});};
  const done=()=>{assert.deepEqual(failures,[]);assert.deepEqual(steps,[]);};
  return {expect,call,login,session,seen,activations,done,pub,get};
}
async function authorization(){
  const {expect,call,session,activations,done}=fixture();
  const auth={user_code:'ABCD-1234',device_code:deviceCode,verification_uri:oauth+'/device',interval:5,expires_in:999};
  const client_id='Ov23liYFWUIlgQR7LAe3';
  async function begin(gist=false){
    expect('/device/code',auth,{oauth:true,method:'POST',body:{client_id,scope:'public_repo read:discussion'+(gist?' gist':'')}});
    const r=await call('begin',gist?{client:'',gist,as:'alice'}:{client:''});
    assert.deepEqual(r,{user_code:'ABCD-1234',ticket:r.ticket,expires_in:900,interval:5});return r.ticket;
  }
  function poll(result){expect('/oauth/access_token',result,{method:'POST',oauth:true,body:{client_id,device_code:deviceCode,grant_type:'urn:ietf:params:oauth:grant-type:device_code'}});}
  assert.deepEqual(await call('current'),{login:'',saved:false});
  await call('token',{token:'short'},401);await call('begin',{client:'bad/id'},400);
  const stale=await begin();await call('cancel');await call('activate',{ticket:stale,open:true},409);
  const ticket=await begin();await call('poll',{ticket:stale},409);
  assert.deepEqual(await call('activate',{ticket,copy:true,open:true}),{copied:true,opened:true});
  assert.deepEqual(activations,[{code:'ABCD-1234',copy:true,open:true}]);
  for(const error of ['authorization_pending','slow_down']){poll({error});assert.deepEqual(await call('poll',{ticket}),{error});}
  poll({access_token:token});expect('/user',profile);
  assert.deepEqual(await call('poll',{ticket,remember:true}),{login:'alice',saved:false});
  await call('poll',{ticket},409);await call('begin',{gist:true,as:'bob'},401);
  let upgrade=await begin(true);poll({access_token:token});expect('/user',{login:'bob',id:345});
  await call('poll',{ticket:upgrade},409);assert.equal((await call('current')).login,'alice');
  upgrade=await begin(true);poll({access_token:token});expect('/user',{login:'alice',id:345});
  await call('poll',{ticket:upgrade},409);assert.equal((await call('current')).login,'alice');
  upgrade=await begin(true);poll({access_token:token});expect('/user',profile,{headers:{'X-OAuth-Scopes':'public_repo'}});
  await call('poll',{ticket:upgrade},403);await call('cancel');
  upgrade=await begin(true);poll({access_token:token});expect('/user',profile,{headers:{'X-OAuth-Scopes':'public_repo, gist'}});
  assert.deepEqual(await call('poll',{ticket:upgrade}),{login:'alice',saved:false});
  let release;const wait=new Promise(resolve=>release=resolve);expect('/user',profile,{wait});
  const pending=call('token',{token},409);session.clear();release();await pending;
  assert.equal((await call('current')).login,'');await call('logout');done();
}
async function accountApi(){
  const {expect,call,login,done}=fixture();
  const get=(path,expected=200,options={})=>call('api',{path,method:'GET',as:'alice',...options},expected);
  await get('/user/starred',401);await login();await get('/user/starred',401,{as:'bob'});
  for(const path of ['/user','/gists','/repos/alice/demo/contents','/repos/alice/demo/issues?state=private','/user/starred?url=other'])await get(path,403);
  for(const path of ['https://example.invalid','/repos/alice/../user','/repos/%2e%2e/demo'])await get(path,400);
  await get('/user/starred',400,{headers:{Authorization:'not allowed'}});
  const stars='/user/starred?per_page=20&page=1';
  expect(stars,[meta,{private:true,full_name:'user/confidential'},{...meta,visibility:'internal'}]);
  assert.deepEqual(await get(stars),[{full_name:'alice/demo',private:false,visibility:'public'}]);
  expect(stars,[...Array(19).fill(meta),{private:true,full_name:'user/confidential'}]);
  const full=await get(stars);assert.equal(full.length,20);assert.deepEqual(full.at(-1),{private:true});
  expect('/user/following',[profile]);assert.deepEqual(await get('/user/following'),[{login:'alice',id:123}]);
  const event='/users/alice/received_events/public?per_page=20&page=1';
  expect(event,[{public:false,repo:{name:'user/private'}},{public:true,actor:profile,repo:{name:'alice/demo'},type:'WatchEvent'}]);
  assert.equal((await get(event)).length,1);
  const root='/repos/alice/demo';
  expect(root,{...meta,private:true});await get(root+'/readme',403);
  expect(root,{...meta,full_name:'other/project'});await get('/user/starred/alice/demo',403,{method:'DELETE'});
  expect(root,meta);expect(root+'/readme',{type:'file',path:'README.mdx',encoding:'base64',content:'YQ==',download_url:'https://example.invalid'});
  assert.deepEqual(await get(root+'/readme'),{type:'file',path:'README.mdx',encoding:'base64',content:'YQ=='});
  expect(root,meta);expect(root+'/git/trees/HEAD?recursive=1',{tree:[{type:'blob',path:'main.js',url:'unused'}],truncated:false});
  assert.deepEqual((await get(root+'/git/trees/HEAD?recursive=1')).tree,[{type:'blob',path:'main.js'}]);
  expect(root,meta);expect(root+'/releases',[{draft:true,body:'internal'},{draft:false,tag_name:'v1'}]);
  assert.deepEqual(await get(root+'/releases'),[{draft:false,tag_name:'v1'}]);
  for(const method of ['GET','PUT','DELETE']){
    expect(root,meta);expect('/user/starred/alice/demo',null,{method,status:204});
    assert.equal(await get('/user/starred/alice/demo',204,{method}),true);
  }
  const body={title:'Demo',body:'hello'},issue={...body,number:1,id:3,user:profile};
  expect(root,meta);expect(root+'/issues',issue,{method:'POST',body,status:201});
  assert.equal((await get(root+'/issues',201,{method:'POST',body})).number,1);
  await get(root+'/issues',400,{method:'POST',body:{...body,assignees:['alice']}});
  expect(root,meta);expect(root+'/issues/1',{...issue,user:{login:'bob'}});await get(root+'/issues/1',403,{method:'PATCH',body});
  expect(root,meta);expect(root+'/issues/1',issue);expect(root+'/issues/1',issue,{method:'PATCH',body});
  assert.equal((await get(root+'/issues/1',200,{method:'PATCH',body})).title,'Demo');
  const reader=fs.readFileSync(require.resolve('../public/reader.js'),'utf8');
  const queries=[...reader.matchAll(/'(query Reader[^']+)'/g)].map(m=>m[1]);assert.equal(queries.length,3);
  const graph=(query,variables,expected=200)=>get('/graphql',expected,{method:'POST',body:{query,variables}});
  const vars={owner:'alice',name:'demo',after:null};
  await graph('query ReaderDiscussion {viewer{login}}',vars,403);
  await graph(queries[0]+' mutation Wrong {foo}',vars,403);
  await graph(queries[0],{...vars,name:'demo/../fake'},400);
  for(const [i,query] of queries.entries()){
    const variables={...vars,...(i?{number:1}:{}),...(i===2?{parent:'abcd=='}:{})};
    const repository={isPrivate:false};expect(root,meta);expect('/graphql',{data:{repository}},{method:'POST',body:{query,variables}});
    assert.deepEqual(await graph(query,variables),{data:{repository}});
  }
  expect(root,meta);expect('/graphql',{data:{repository:{isPrivate:true}}},{method:'POST',body:{query:queries[0],variables:vars}});
  await graph(queries[0],vars,403);
  expect(root,{}, {status:403,headers:{'X-RateLimit-Remaining':'0'}});await get(root,429);
  expect(root,{}, {status:302,headers:{Location:'https://example.invalid/redirect'}});await get(root,302);
  expect(root,{large:'x'.repeat(2400000)});await get(root,413);done();
}
const root='/repos/alice/demo',sha='abcde12345'.repeat(4),rev='b'.repeat(40);
const search=(page=1,sort='',q='中文 C++ stars:>10')=>`/search/repositories?per_page=24&page=${page}`+
  (sort?'&sort='+sort:'')+'&q='+encodeURIComponent(q+' archived:false is:public');
const hidden={...meta,full_name:'alice/not-for-the-renderer',private:true};
async function publicBoundaries(){
  const {get,call,session,login,seen,done}=fixture();
  await get(root,401);await login();await get(root,401,{as:'bob'});await get(root,401,{as:'ALICE'});
  await call('publicGet',{as:'alice',path:root},400);
  for(const options of [{method:'GET'},{body:null},{url:api+root},{headers:{}},{raw:1},{raw:'false'},{path:null}])await get(root,400,options);
  const invalid=[api+root,'//example.invalid','/user','/gists','/graphql','/repositories/0','/repositories/12?x=1',
    '/search/users?q=abc','/search/users?per_page=10&q=a--b%20in%3Alogin','/search/users?per_page=10&q=abc%20in%3Aemail',
    '/repos/alice/..','/repos/%61lice/demo','/repos/alice/demo?','/repos/alice/../user','/repos/alice//readme',
    ...['/issues','/branches?per_page=31&page=1','/branches?per_page=30&page=0','/branches?per_page=30&page=1&page=2',
      '/forks?sort=stars&per_page=30&page=1','/branches/guide/rent','/branches/guide%2F..%2Frent',
      '/branches/guide%2frent','/branches/guide%252Frent','/branches/main?other','/branches/guide%2F%2Frent',
      '/git/matching-refs/heads/a%2Fb','/git/ref/tags/a','/git/ref/heads//a','/git/tags/abcdef1','/commits/abcdef',
      '/commits/HEAD','/compare/'+sha+'..'+rev,'/contents','/contents/a?ref=main','/contents/a?ref=HEAD&ref='+sha,
      '/readme?ref=HEAD','/git/trees/HEAD','/git/trees/HEAD?recursive=1&x','/releases','/releases/0','/releases/latest',
      '/releases?per_page=30&page=1','/readme#frag','/readme\n'].map(s=>root+s),
    ...['.','..','%2e%2e','%252E%252E','../file','dir//file','dir/','bad%','%GG','%00','%0D%0A','%FF','%ED%A0%80',
      '%5C','a%2Fb','a%3Fb','a%23b','%61','x%252Fy','a\\b','raw file'].map(s=>root+'/contents/'+s+'?ref=HEAD'),
    search(0),search(41),search(1,'bad'),search(1,'','x'.repeat(241)),search(1,'',''),search()+'&q=another',
    search().replace('per_page=24','per_page=30'),search().replace('%20','+'),search().replace('%20is%3Apublic','')];
  for(const path of invalid){
    const r=await session.handle('publicGet',{as:'alice',path,raw:false});
    assert.ok([400,403].includes(r.status)&&r.data===false,'must deny '+path);
  }
  for(const path of [root,search(),'/repositories/42',root+'/readme',root+'/contents?ref=HEAD',root+'/contents/?ref='+sha,
    root+'/branches/main',root+'/releases/1'])await get(path,403,{raw:true});
  await call('api',{as:'alice',path:root+'/branches/main'},403);
  assert.deepEqual(seen,[api+'/user']);done();
}
async function publicRoutes(){
  const {get,pub,login,done}=fixture();await login();
  const authors='/search/users?per_page=10&q=Oc-to%20in%3Alogin';
  pub(authors,{items:[{login:'oc-to',type:'Organization',email:'omit'},{login:'bad/',type:'User'},{login:'bot',type:'Bot'}]});
  assert.deepEqual((await get(authors)).data,{items:[{login:'oc-to',type:'Organization'}]});
  await get(authors,403,{raw:true});
  const card={id:42,name:'demo',private:false,visibility:'public',full_name:'alice/demo',owner:{login:'alice'},
    topics:['tools'],default_branch:'guide/rent',fork:true,license:{spdx_id:'MIT'}};
  const open={...card,owner:profile,permissions:{admin:true},temp_clone_token:token,parent:hidden,source:{...meta,full_name:'bob/demo'}};
  const projected={...card,source:{private:false,visibility:'public',full_name:'bob/demo'}};
  pub('/repositories/42',open);assert.deepEqual((await get('/repositories/42')).data,projected);
  for(const path of [search(),search(40,'updated'),search(2,'stars','a'.repeat(240))]){
    pub(path,{items:[open,hidden,{...meta,visibility:'internal'},{full_name:'bob/demo'}],total_count:4});
    assert.deepEqual((await get(path)).data,{items:[card]});
  }
  pub(root,open,{headers:{'X-RateLimit-Remaining':'4988','X-RateLimit-Reset':'1800000000'}});
  assert.deepEqual(await get(root),{status:200,remaining:4988,reset:1800000000,data:projected});
  const point={sha,commit:{tree:{sha:rev},author:{name:'Jane'},committer:{date:'2026-01-01'},message:'docs'}};
  const branch={name:'guide/rent',commit:point},ref={ref:'refs/heads/guide/rent',object:{type:'commit',sha}};
  const b=root+'/branches?per_page=30&page=1',fork=root+'/forks?sort=newest&per_page=30&page=2';
  pub(b,[branch],{headers:{link:'<https://example.invalid/not-for-the-renderer>; rel="next"'}});
  assert.deepEqual(await get(b),{status:200,more:true,data:[branch]});
  pub(fork,[hidden,open,{...meta,visibility:'internal'}],{headers:{link:'<ignored>; rel="prev"'}});
  assert.deepEqual(await get(fork),{status:200,more:false,data:[projected]});
  const path='教程/第一 章.md',file={path,type:'file',encoding:'base64',content:'YQ==',size:1};
  const contents=root+'/contents/'+path.split('/').map(encodeURIComponent).join('/')+'?ref='+sha;
  const delta={status:'ahead',ahead_by:1,behind_by:0,base_commit:point,merge_base_commit:point,commits:[point],
    files:[{filename:path,status:'modified',patch:'@@\n+a',additions:1,deletions:0}]};
  for(const [suffix,data] of [['/branches/guide%2Frent',branch],['/git/matching-refs/heads/guide/rent',[ref]],
    ['/git/matching-refs/tags/'+encodeURIComponent('测试'),[]],['/git/ref/heads/guide/rent',ref],
    ['/git/tags/'+rev,{sha:rev,object:ref.object}],['/commits/'+sha.slice(0,7),point],['/commits/'+sha,point],
    ['/compare/'+sha+'...'+rev,delta],['/contents?ref=HEAD',[file]],['/contents/?ref='+rev,[file]],
    ['/readme',file],['/readme?ref='+sha,file],['/git/trees/HEAD?recursive=1',{tree:[{type:'blob',path,mode:'100644'}],truncated:false}]]){
    pub(root+suffix,data);assert.deepEqual((await get(root+suffix)).data,data);
  }
  pub(contents,{...file,download_url:token});assert.deepEqual((await get(contents)).data,file);
  pub(contents,'第一章\n',{raw:true});assert.equal((await get(contents,200,{raw:true})).data,'第一章\n');
  const release={id:71,draft:false,prerelease:false,tag_name:'v2.1.1',body:'notes',
    assets:[{name:'app.apk',state:'uploaded',browser_download_url:'https://github.com/alice/demo/releases/download/v2.1.1/app.apk'}]};
  const draft={...release,draft:true,body:token};
  pub(root+'/releases?per_page=30',[draft,hidden,release,{id:1}]);
  assert.deepEqual((await get(root+'/releases?per_page=30')).data,[release]);
  pub(root+'/releases/71',release);assert.deepEqual((await get(root+'/releases/71')).data,release);
  pub(root+'/releases/71',draft);await get(root+'/releases/71',404);
  pub(root+'/releases/72',release);await get(root+'/releases/72',404);done();
}
async function publicSession(){
  const {get,pub,expect,call,login,session,done}=fixture();await login();
  const read=root+'/readme',file={content:'YQ=='};
  for(const fake of [hidden,{...meta,visibility:'internal'},{...meta,full_name:'other/demo'},{...meta,owner:{login:'bob'}}]){
    pub(root,fake);await get(read,404);
  }
  pub('/repositories/12',{...meta,id:13});await get('/repositories/12',404);
  let release;const wait=new Promise(resolve=>release=resolve);
  pub(root,meta,{wait});pub(read,file);pub(read,file);
  const a=get(read),b=get(read);release();await Promise.all([a,b]);
  pub(root,meta);await get(root); // Explicit checks cannot use a previous verdict.
  pub(root,hidden);await get(root,404);
  pub(root,meta);pub(read,file);await get(read);
  const clock=Date.now,now=clock();
  try{Date.now=()=>now+31000;pub(root,meta);pub(read,file);await get(read);}finally{Date.now=clock;}
  const pending=new Promise(resolve=>release=resolve);
  pub(read,{content:token},{wait:pending});const stale=get(read,409);session.clear();release();await stale;
  await get(read,401);
  const bob='test-only-token-bob';expect('/user',{login:'bob',id:77},{token:bob});await call('token',{token:bob});
  await get(read,401);pub(root,hidden,{token:bob});await get(read,404,{as:'bob'});done();
}
async function publicFailures(){
  const {get,pub,login,done,expect,call}=fixture();await login();
  for(const [loc,expected] of [[api+'/repositories/42','/repositories/42'],['/repos/bob/renamed','/repos/bob/renamed'],
    ['https://api.github.com.evil.invalid/repos/a/b'],['https://api.github.com@invalid/repos/a/b'],['//api.github.com/repos/a/b'],
    ['/repos/a/..'],['/repos/a/b/readme'],['/repositories/42?token=x'],['/user']]){
    pub(root,hidden,{status:301,headers:{Location:loc}});assert.equal((await get(root,301)).location,expected);
  }
  pub(root,meta,{redirected:true});await get(root,403);
  pub(root,meta);await get(root);
  const read=root+'/readme',raw=root+'/contents/test.md?ref=HEAD';
  pub(read,hidden,{status:302,headers:{Location:api+'/repositories/12'}});assert.equal((await get(read,302)).location,undefined);
  for(const status of [304,403,404,409,422,503]){pub(read,hidden,{status});await get(read,status);}
  pub(read,null,{fail:true});await get(read,0);
  pub(read,'not json',{literal:true});await get(read,502);
  pub(read,{}, {headers:{'Content-Length':'5000001'}});await get(read,413);
  pub(raw,Buffer.from([0xc3]),{raw:true});await get(raw,502,{raw:true});
  pub(raw,JSON.stringify([hidden]),{raw:true,headers:{'Content-Type':'application/json'}});await get(raw,502,{raw:true});
  pub(raw,Buffer.alloc(1048577),{raw:true});await get(raw,413,{raw:true});
  pub(search(),hidden,{status:403,headers:{'X-RateLimit-Remaining':'0','Retry-After':'20'}});
  assert.deepEqual(await get(search(),429),{status:429,data:false,remaining:0,retryAfter:20});
  await get(search(2),429); // The search bucket cannot exhaust the core bucket.
  pub(root,meta,{headers:{'X-RateLimit-Remaining':'0'}});await get(root);await get(read,429);
  await login();pub(root,meta,{headers:{'Retry-After':'60'}});await get(read,429);await get(read,429);
  await login();pub(root,hidden,{status:429});await get(read,429);await get(root,429);
  await login();pub(root,hidden,{status:401});await get(read,401);await get(search(),401);
  const check=code=>call('recheck',{as:'alice'},code);
  await call('recheck',{as:'bob'},409);await call('recheck',{as:'alice',path:'/gists'},400);
  for(const status of [401,403,429,503]){expect('/user',hidden,{status});await check(status);await get(read,401);}
  expect('/user',{...profile,id:99});await check(409);await get(read,401);
  expect('/user',profile);assert.deepEqual(await check(200),{login:'alice',saved:false});
  pub(root,meta);pub(read,{});await get(read);
  pub(search(),hidden,{status:429});await get(search(),429);
  let release;const wait=new Promise(r=>release=r);
  pub(read,hidden,{status:401,wait});const old=get(read,409);
  expect('/user',profile);await check(200);release();await old;await get(search(),429);
  pub(root,meta);pub(read,{});await get(read);done();
}
async function secretGist(){
  const {expect,call,login,done}=fixture();await login();
  const as='alice',uid='123',id='abc123',base='/gists/'+id,q='/gists?per_page=100&page=1';
  const action=(op,params,status)=>call('sync'+op,{as,...params},status);
  const read=(expected=200)=>action('Read',{uid,id,device},expected);
  const write=(target,content,expected=200)=>action('Write',{uid,id:target,device,content},expected);
  const list=async(records,expected=200)=>{expect('/user',profile);expect(q,records);return action('List',{},expected);};
  const body=content=>({files:{[filename]:{content}}});
  const listed=async()=>{
    assert.deepEqual(await list([other,replica()]),{uid,items:[{device,id}]});
    expect(base,replica());assert.deepEqual(await read(),{id,content:sealed});
  };
  await call('syncList',{as:'bob'},401);expect('/user',profile,{headers:{'x-oauth-scopes':'public_repo'}});await action('List',{},403);
  await write('',sealed,409);assert.deepEqual(await list([other]),{uid,items:[]});
  await action('Read',{uid,id:other.id,device},412);
  expect('/gists',replica(),{method:'POST',status:201,body:{...body(sealed),public:false,description:desc}});
  assert.deepEqual(await write('',sealed),{id,content:sealed});await write('',sealed,409);
  await list([replica()]);await write(id,sealed,412);await write(id,sealed,409);
  const altered=sealed+'AAAA';
  await listed();expect(base,replica());expect(base,replica(altered),{method:'PATCH',body:body(altered)});
  assert.deepEqual(await write(id,altered),{id,content:altered});
  await listed();expect(base,replica(altered));await write(id,sealed,412);await write(id,sealed,409);
  await listed();expect(base,replica());expect(base,replica(),{method:'PATCH',body:body(altered)});
  await write(id,altered,412);await write(id,altered,409);
  await listed();expect(base,replica());expect(base,null,{method:'PATCH',fail:true,body:body(altered)});
  await write(id,altered,0);await write(id,altered,409);
  await listed();await write(id,'plaintext',412);await listed();await write(id,'A'.repeat(500001),413);
  await listed();await write('',sealed,412);
  await list([{...replica(),public:true}],412);
  await list([{...replica(),owner:{id:321}}],412);await list([replica(),{...replica(),id:'abc124'}],412);
  const damaged=replica();damaged.files[filename].truncated=true;await list([damaged],412);
  await list([replica()]);expect(base,replica('not a valid encrypted sync'));await read(412);
  expect('/user',profile);expect(q,[other],{headers:{link:'<https://example.invalid>; rel="next"'}});
  expect('/gists?per_page=100&page=2',[replica()]);assert.equal((await action('List',{})).items[0].device,device);
  await call('logout');await read(401);done();
}
(async()=>{
  await authorization();console.log('PASS GitHub login: activation, scope opt-in, same-account upgrade, cancellation and generation');
  await accountApi();console.log('PASS GitHub API: public data, pagination, three reader queries, ownership and network boundaries');
  await publicBoundaries();await publicRoutes();await publicSession();await publicFailures();
  console.log('PASS publicGet: signed GET allowlist, refs, UTF-8, visibility, quota, no redirect or fallback, generation isolation');
  await secretGist();console.log('PASS Secret Gists: inventory, isolated replicas, create/update, recovery guards, no write replay');
})().catch(e=>{console.error(e);process.exitCode=1;});
