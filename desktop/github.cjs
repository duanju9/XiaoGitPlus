'use strict';

// Main-process only. No cookie jar, redirects, files, caller-provided headers or URLs.
const {createHash} = require('node:crypto');
const API = 'https://api.github.com';
const OAUTH = 'https://github.com/login';
const CLIENT = 'Ov23liYFWUIlgQR7LAe3';
const LOGIN = /^[a-z0-9][a-z0-9-]{0,38}$/i;
const REPO = /^[a-z0-9][a-z0-9-]{0,38}\/(?!\.{1,2}$)[a-z0-9_.-]{1,100}$/i;
const DEVICE = /^[0-9a-f]{32}$/;
const GIST = /^[0-9a-f]{1,64}$/;
const DESCRIPTION = 'XiaoGit encrypted sync v1';
const PREFIX = 'xiaogit-sync-v1-';
const MAX_CONTENT = 500000;
const MAX_RESPONSE = 2400000;
const record = v => !!v && typeof v === 'object' && !Array.isArray(v);
const matches = (r,v) => typeof v === 'string' && r.test(v);
const positive = n => Number.isSafeInteger(n) && n > 0;
const same = (a,b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
const ok = data => ({status:200,data});
class Failure extends Error {
  constructor(status) { super(); this.status=status; }
}
function requireThat(test, status=400) { if (!test) throw new Failure(status); }
function only(obj, keys) {
  requireThat(record(obj) && Object.keys(obj).every(k=>keys.includes(k)));
}
function pick(obj, keys) {
  const out={};
  for (const key of keys) if (obj && Object.hasOwn(obj,key) && (obj[key]===null || ['string','number','boolean'].includes(typeof obj[key]))) out[key]=obj[key];
  return out;
}
function person(user) { return pick(user,['login','id','avatar_url']); }
function publicRepo(r) {
  return r?.private===false && (!r.visibility || r.visibility==='public') && matches(REPO,r.full_name);
}
function metadata(r) { return pick(r,['full_name','private','visibility','description','language','stargazers_count','default_branch']); }
function issue(r) {
  const out=pick(r,['id','number','title','body','state','comments','created_at','updated_at','issue_url']);
  out.user=person(r.user);
  if (r.pull_request) out.pull_request=true;
  return out;
}
function publicEvent(r) {
  const payload=pick(r.payload,['ref']);
  for (const key of ['issue','discussion','pull_request','release']) {
    const v=r.payload?.[key];
    if (v) payload[key]={...pick(v,['number','title','tag_name']),pull_request:!!v.pull_request};
  }
  return {...pick(r,['type','created_at','public']),actor:person(r.actor),repo:{name:r.repo.name},payload};
}

// Exact documents shipped in public/reader.js. A query name alone is not an allowlist.
const queries = [
  'query ReaderDiscussions($owner:String!,$name:String!,$after:String){repository(owner:$owner,name:$name){isPrivate hasDiscussionsEnabled discussions(first:20,after:$after,orderBy:{field:UPDATED_AT,direction:DESC}){pageInfo{hasNextPage endCursor} nodes{number title updatedAt author{login} category{name} comments{totalCount}}}}}',
  'query ReaderDiscussion($owner:String!,$name:String!,$number:Int!,$after:String){repository(owner:$owner,name:$name){isPrivate discussion(number:$number){number title body createdAt author{login} comments(first:20,after:$after){pageInfo{hasNextPage endCursor} edges{cursor node{id body createdAt author{login} replies(first:5){pageInfo{hasNextPage endCursor} nodes{body createdAt author{login}}}}}}}}}',
  'query ReaderReplies($owner:String!,$name:String!,$number:Int!,$parent:String,$after:String){repository(owner:$owner,name:$name){isPrivate discussion(number:$number){comments(first:1,after:$parent){nodes{id replies(first:20,after:$after){pageInfo{hasNextPage endCursor} nodes{body createdAt author{login}}}}}}}}',
];
function graphInput(body) {
  only(body,['query','variables']);
  const kind=queries.indexOf(body.query),v=body.variables;
  requireThat(kind>=0,403);
  only(v,['owner','name','after',...(kind?['number']:[]),...(kind===2?['parent']:[])]);
  requireThat(matches(LOGIN,v.owner) && matches(/^[\w.-]{1,100}$/,v.name) && (!kind || (positive(v.number)&&v.number<=2147483647)));
  for (const cursor of [v.parent,v.after]) requireThat(cursor==null || matches(/^[\w+/=-]{1,1024}$/,cursor));
  return `${v.owner}/${v.name}`;
}
function pageQuery(q,state=false) {
  requireThat(!q || /^(?:state=all(?:&|$))?(?:per_page=20&page=[1-9]\d{0,5})?$/.test(q),403);
  requireThat(!q.includes('state=') || state,403);
}

function canonical64(s,length) {
  const buf=Buffer.from(s,'base64');
  return (length?buf.length===length:buf.length>=16) && buf.toString('base64')===s;
}
function envelope(s) {
  requireThat(typeof s==='string',412);
  requireThat(s.length<=MAX_CONTENT,413);
  requireThat(s.startsWith('XGS1.') && s[29]==='.' && s[46]==='.' && canonical64(s.slice(5,29),16) && canonical64(s.slice(30,46),12) && canonical64(s.slice(47)),412);
  return s;
}
function identify(g,uid,listing) {
  requireThat(record(g?.files) && (!Object.hasOwn(g,'truncated')||g.truncated===false),412);
  const names=Object.keys(g.files);
  if (listing && !same(String(g.description||'').trim(),DESCRIPTION) && !names.some(n=>n.toLowerCase().startsWith(PREFIX))) return null;
  const name=names[0];
  requireThat(g.description===DESCRIPTION && g.public===false && positive(g.owner?.id) && String(g.owner.id)===uid && names.length===1 && /^xiaogit-sync-v1-[0-9a-f]{32}\.txt$/.test(name),412);
  const f=g.files[name];
  requireThat(f?.filename===name && (!Object.hasOwn(f,'truncated')||f.truncated===false) && positive(f.size),412);
  requireThat(f.size<=MAX_CONTENT,413);
  return name.slice(PREFIX.length,-4);
}
function checked(g,uid,id,device) {
  requireThat(matches(GIST,id) && g?.id===id && identify(g,uid,false)===device,412);
  const file=g.files[PREFIX+device+'.txt'],content=envelope(file.content);
  requireThat(file.truncated===false && file.size===content.length,412);
  return content;
}
const digest = s => createHash('sha256').update(s).digest('hex');

async function readJson(res) {
  requireThat(Number(res.headers.get('content-length'))<=MAX_RESPONSE,413);
  const chunks=[];let size=0;
  for await (const chunk of res.body) {
    const data=Buffer.from(chunk);size+=data.length;
    requireThat(size<=MAX_RESPONSE,413);chunks.push(data);
  }
  return JSON.parse(Buffer.concat(chunks,size).toString('utf8'));
}

function createGitHub({fetch=globalThis.fetch,activate=async()=>({})}={}) {
  let generation=0,token='',login='',accountId=null,device=null,index=null,syncBusy=false;
  const requests=new Set();
  function reset() {
    generation++;device=null;index=null;
    for (const ctrl of requests) ctrl.abort();
    requests.clear();
  }
  function clear(){reset();token='';login='';accountId=null;}
  const current=()=>ok({login,saved:false});
  const valid=gen=>requireThat(gen===generation,409);
  async function send(gen,path,method='GET',body,auth=token,gist=false) {
    valid(gen);
    const oauth=path==='/device/code'||path==='/oauth/access_token';
    const headers={Accept:'application/json','User-Agent':'XiaoGit-Desktop'};
    if (!oauth && auth) headers.Authorization='Bearer '+auth;
    let raw;
    if (body!==undefined) {
      raw=JSON.stringify(body);requireThat(Buffer.byteLength(raw)<=600000,413);
      headers['Content-Type']='application/json';
    } else if(method==='PUT') raw='';
    const ctrl=new AbortController();requests.add(ctrl);
    const timer=setTimeout(()=>ctrl.abort(),20000);
    try {
      const res=await fetch((oauth?OAUTH:API)+path,{method,body:raw,headers,signal:ctrl.signal,credentials:'omit',cache:'no-store',redirect:'error'});
      valid(gen);
      if (!res.ok || res.redirected) {
        await res.body?.cancel?.();
        throw new Failure(res.redirected?403:res.headers.get('x-ratelimit-remaining')==='0'?429:res.status);
      }
      if (gist) {
        const scopes=res.headers.get('x-oauth-scopes');
        requireThat(scopes===null||scopes.split(/[,\s]+/).includes('gist'),403);
        requireThat(res.status===(method==='POST'?201:200),412);
      }
      const data=res.status===204?true:await readJson(res);
      valid(gen);
      return {status:res.status,data,link:res.headers.get('link')};
    } catch(e) {
      ctrl.abort();valid(gen);throw e;
    } finally {requests.delete(ctrl);clearTimeout(timer);}
  }
  async function connect(gen,value,gist=false,expected='') {
    requireThat(matches(/^[a-zA-Z0-9_.-]{12,512}$/,value),401);
    const {data}=await send(gen,'/user','GET',undefined,value,gist);
    valid(gen);requireThat(matches(LOGIN,data?.login),401);
    if(gist && expected && (!same(data.login,expected)||(accountId!==null&&accountId!==data.id))){reset();throw new Failure(409);}
    reset();token=value;login=data.login;accountId=positive(data.id)?data.id:null;
    return current();
  }
  async function begin(p){
    only(p,['client','gist','as']);
    const gist=p.gist===true;
    if(gist)requireThat((p.as??'')===login,401);
    const client=(typeof p.client==='string'?p.client.trim():'')||CLIENT;
    requireThat(matches(/^[a-zA-Z0-9]{8,100}$/,client));
    reset();const gen=generation;
    const {data}=await send(gen,'/device/code','POST',{client_id:client,scope:'public_repo read:discussion'+(gist?' gist':'')},'');
    valid(gen);
    requireThat(data?.verification_uri===OAUTH+'/device' && matches(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/,data.user_code) && matches(/^[\w.-]{1,512}$/,data.device_code));
    const ttl=Math.min(900,data.expires_in??900);requireThat(positive(ttl));
    device={client,gist,expected:login,code:data.device_code,visible:data.user_code,until:Date.now()+ttl*1000,polling:false};
    return ok({user_code:device.visible,ticket:gen,expires_in:ttl,interval:positive(data.interval)?data.interval:5});
  }
  async function deviceAction(action,p,gen){
    const d=device;
    requireThat(d&&gen===p.ticket&&Date.now()<d.until,409);
    if(action==='activate'){
      only(p,['ticket','copy','open']);
      const result=await activate({code:d.visible,copy:p.copy===true,open:p.open===true});
      valid(gen);return ok({copied:!!result?.copied,opened:!!result?.opened});
    }
    only(p,['ticket','remember']);requireThat(!d.polling,409);d.polling=true;
    try {
      const {data}=await send(gen,'/oauth/access_token','POST',{client_id:d.client,device_code:d.code,grant_type:'urn:ietf:params:oauth:grant-type:device_code'},'');
      valid(gen);requireThat(Date.now()<d.until,409);
      if (data?.access_token) return await connect(gen,data.access_token,d.gist,d.expected);
      const error=['authorization_pending','slow_down','expired_token','access_denied','incorrect_device_code'].includes(data?.error)?data.error:'unknown';
      if (!['authorization_pending','slow_down'].includes(error))reset();
      return ok({error});
    } finally {d.polling=false;}
  }
  async function api(gen,p){
    only(p,['as','path','method','body']);
    const {path,method='GET',body}=p;
    requireThat(typeof path==='string' && path.length<=600 && /^\/[\w./-]+(?:\?[\w=&]+)?$/.test(path) && !path.includes('..') && !path.includes('/./'));
    const [route,q='']=path.split('?');
    if(method==='GET' && (/^\/user\/(?:starred|following)$/.test(route)||/^\/users\/[\w-]{1,39}\/(?:received_events|events)\/public$/.test(route))){
      pageQuery(q);
      const {data}=await send(gen,path);requireThat(Array.isArray(data),412);
      if(route==='/user/starred'){
        const visible=data.filter(publicRepo).map(metadata);
        // account.js infers the next page from the original page size, then drops
        // private entries. Preserve only the count, never their names or fields.
        if(data.length===20)while(visible.length<20)visible.push({private:true});
        return ok(visible);
      }
      if(route==='/user/following')return ok(data.filter(v=>matches(LOGIN,v?.login)).map(person));
      return ok(data.filter(v=>v?.public===true&&matches(REPO,v.repo?.name)).map(publicEvent));
    }
    const graph=method==='POST' && path==='/graphql';
    const star=route.match(/^\/user\/starred\/([\w-]+\/[\w.-]+)$/);
    const main=route.match(/^\/repos\/([\w-]+\/[\w.-]+)(\/.*)?$/);
    const repo=graph?graphInput(body):star?.[1]||main?.[1],sub=main?.[2]||'';
    requireThat(matches(REPO,repo),403);
    const list=/^\/(?:releases|issues(?:\/[1-9]\d{0,9}\/comments)?)$/.test(sub);
    const single=/^\/issues\/(?:comments\/)?[1-9]\d{0,15}$/.test(sub);
    if(star)requireThat(!q&&['GET','PUT','DELETE'].includes(method),403);
    else if(!graph){
      if(method==='GET'){
        if(list)pageQuery(q,sub==='/issues');
        else if(sub==='/git/trees/HEAD')requireThat(q==='recursive=1'||!q,403);
        else requireThat(!q&&(!sub||sub==='/readme'||single),403);
      }else{
        requireThat(!q&&((method==='POST'&&/^\/issues(?:\/[1-9]\d{0,9}\/comments)?$/.test(sub))||(method==='PATCH'&&single)),403);
        const comment=sub.includes('/comments');
        only(body,comment?['body']:['body','title']);
        requireThat(typeof body.body==='string'&&body.body.length<=65536&&(!comment||body.body.trim()));
        if(!comment)requireThat(typeof body.title==='string'&&body.title.trim()&&body.title.length<=256);
      }
    }
    // Never trust the renderer to have checked repository visibility or ownership.
    const {data:meta}=await send(gen,'/repos/'+repo);
    requireThat(publicRepo(meta)&&same(meta.full_name,repo),403);
    if(graph){
      const {data}=await send(gen,path,method,{query:body.query,variables:body.variables});
      requireThat(data?.data?.repository?.isPrivate===false&&!data.errors?.length,403);
      return ok({data:{repository:data.data.repository}});
    }
    if(star){const {status}=await send(gen,path,method);return {status,data:true};}
    if(!sub)return ok(metadata(meta));
    if(method==='PATCH'){
      const {data:old}=await send(gen,path);
      requireThat(!old?.pull_request && same(old?.user?.login,login),403);
      const target=Number(sub.split('/').pop());
      requireThat(sub.includes('/comments/')?old.id===target:old.number===target,409);
    }
    const {status,data}=await send(gen,path,method,method==='GET'?undefined:body);
    if(sub==='/readme')return ok(pick(data,['path','type','encoding','content','name','size']));
    if(sub==='/git/trees/HEAD'){
      requireThat(Array.isArray(data?.tree),412);
      return ok({tree:data.tree.map(x=>pick(x,['type','mode','path','size'])),truncated:!!data.truncated});
    }
    if(sub==='/releases')return ok(data.filter(r=>r?.draft===false).map(r=>pick(r,['draft','prerelease','tag_name','name','body','published_at'])));
    if(list&&method==='GET')return ok(data.map(issue));
    return {status,data:issue(data)};
  }
  async function sync(gen,action,p){
    requireThat(!syncBusy,409);syncBusy=true;
    const request=(path,method='GET',body)=>send(gen,path,method,body,token,true);
    try {
      if(action==='syncList'){
        only(p,['as']);index=null;
        const {data:me}=await request('/user');requireThat(same(me?.login,login)&&positive(me?.id)&&(accountId===null||me.id===accountId),409);
        const uid=String(me.id),devices=new Map(),seen=new Set(),items=[];
        for(let page=1;page<=5;page++){
          const {data,link}=await request(`/gists?per_page=100&page=${page}`);
          requireThat(Array.isArray(data)&&data.length<=100,412);
          for(const g of data){
            requireThat(matches(GIST,g?.id)&&!seen.has(g.id),412);seen.add(g.id);
            const device=identify(g,uid,true);if(!device)continue;
            requireThat(!devices.has(device),412);devices.set(device,g.id);items.push({device,id:g.id});
          }
          if(link?!/\brel="?next\b/i.test(link):data.length<100)break;
          requireThat(page<5,413);
        }
        valid(gen);index={uid,devices,read:new Map()};return ok({uid,items});
      }
      const write=action==='syncWrite',idx=index;
      if(write)index=null; // Consume authorization before touching the network, even on failure.
      only(p,write?['as','uid','device','id','content']:['as','uid','device','id']);
      const {uid,device,id,content}=p;
      requireThat(idx&&idx.uid===uid,409);
      requireThat(matches(DEVICE,device)&&(matches(GIST,id)||(write&&id==='')));
      requireThat(id?idx.devices.get(device)===id:!idx.devices.has(device),412);
      if(write){envelope(content);requireThat(idx.read.size===idx.devices.size,412);}
      if(id){
        const {data}=await request('/gists/'+id);
        const previous=checked(data,uid,id,device),hash=digest(previous);
        if(!write){idx.read.set(device,hash);return ok({id,content:previous});}
        requireThat(idx.read.get(device)===hash,412);
      }
      const body={files:{[PREFIX+device+'.txt']:{content}}};
      if(!id)Object.assign(body,{public:false,description:DESCRIPTION});
      const {data}=await request(id?'/gists/'+id:'/gists',id?'PATCH':'POST',body);
      const savedId=id||data?.id;
      requireThat(checked(data,uid,savedId,device)===content,412);
      return ok({id:savedId,content});
    }finally{syncBusy=false;}
  }
  async function handle(action,params={}) {
    try {
      requireThat(record(params));
      // Keep an immutable-by-ownership copy across await boundaries (including tests).
      const p=structuredClone(params);
      requireThat(Buffer.byteLength(JSON.stringify(p))<=600000,413);
      const gen=generation;
      switch(action){
        case 'current':return current();
        case 'cancel':reset();return current();
        case 'logout':clear();return current();
        case 'token':only(p,['token','remember']);reset();return await connect(generation,p.token);
        case 'begin':return await begin(p);
        case 'activate':case 'poll':return await deviceAction(action,p,gen);
        case 'api':case 'syncList':case 'syncRead':case 'syncWrite':{
          requireThat(token&&login&&p.as===login,401);
          const result=await (action==='api'?api(gen,p):sync(gen,action,p));valid(gen);return result;
        }
        default:throw new Failure(403);
      }
    }catch(e){return {status:e instanceof Failure?e.status:0,data:false};}
  }
  return Object.freeze({handle,clear});
}

module.exports={createGitHub};
