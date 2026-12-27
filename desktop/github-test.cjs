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
      assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');assert.equal(init.cache,'no-store');
      assert.ok(init.signal instanceof AbortSignal);
      assert.equal(init.headers.Authorization,s.oauth?undefined:'Bearer '+(s.token||token));
      assert.equal(init.headers.Cookie,undefined);
      seen.push(path);
      const body=init.body?JSON.parse(init.body):undefined;
      assert.deepEqual(body,s.body);
      if(s.wait)await s.wait;
      if(s.fail)throw Error('simulated lost reply '+token);
      const status=s.status||200;
      return new Response(status===204?null:JSON.stringify(s.result),{status,headers:s.headers});
    }catch(e){if(!String(e.message).startsWith('simulated lost reply'))failures.push(e);throw e;}
  };
  const session=createGitHub({fetch:transport,activate:async args=>{activations.push(args);return {copied:args.copy,opened:args.open,token};}});
  const expect=(path,result,options={})=>steps.push({path,result,...options});
  async function call(action,params={},expected=200){
    const result=await session.handle(action,params);
    if(failures.length)throw failures[0];
    assert.equal(result.status,expected,`${action} status ${result.status}, expected ${expected}`);
    assert.doesNotMatch(JSON.stringify(result),/test-only-token|internal-device-secret|not-for-the-renderer/);
    return result.data;
  }
  const login=async()=>{expect('/user',profile);assert.deepEqual(await call('token',{token,remember:true}),{login:'alice',saved:false});};
  const done=()=>{assert.deepEqual(failures,[]);assert.deepEqual(steps,[]);};
  return {expect,call,login,session,seen,activations,done};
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
  await secretGist();console.log('PASS Secret Gists: inventory, isolated replicas, create/update, recovery guards, no write replay');
})().catch(e=>{console.error(e);process.exitCode=1;});
