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
function metadata(r) { return pick(r,['id','full_name','private','visibility','description','language','stargazers_count','default_branch']); }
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

// publicGet is a separate, read-only capability. Check the original spelling
// before URL parsing can erase traversal, empty segments or duplicate queries.
function repoTarget(path) {
  const repo=path.startsWith('/repos/') && path.slice(7);
  if(matches(REPO,repo))return {repo};
  const id=Number(path.match(/^\/repositories\/([1-9]\d{0,15})$/)?.[1]);
  if(positive(id))return {id};
}
function decoded(s) {
  let value;
  try {value=decodeURIComponent(s);} catch {throw new Failure(400);}
  requireThat(encodeURIComponent(value)===s && !/[\p{Cc}\p{Cf}\p{Cs}]/u.test(value));
  return value;
}
function checkPath(s,ref=false,branch=false) {
  // Only /branches/{branch} encodes an entire slash-containing ref as one component.
  const parts=branch?decoded(s).split('/'):s.split('/').map(decoded);
  requireThat(parts.every(v=>v && v.length<=255 && v!=='.' && v!=='..' && !/[\\/?#%]/.test(v)),403);
  if(ref){
    const name=parts.join('/');
    requireThat(name.length<=255 && name!=='@' && !/[\s~^:*\[]|\.\.|@\{/.test(name) &&
      parts.every(v=>!/^\.|\.$|\.lock$/i.test(v)),403);
  }
}
function publicRoute(p) {
  only(p,['as','path','raw']);
  const {path,raw}=p;
  requireThat(typeof raw==='boolean' && typeof path==='string' && path.length<=8192 && !/[^\x21-\x7e]|[\\#]/.test(path));
  const target=repoTarget(path);
  if(!raw && target)return {kind:'meta',...target};
  if(!raw && /^\/search\/users\?per_page=10&q=[A-Za-z0-9][A-Za-z0-9-]{0,37}[A-Za-z0-9]%20in%3Alogin$/.test(path) && !path.includes('--'))return {kind:'authors'};
  const search=path.match(/^\/search\/repositories\?per_page=24&page=(?:[1-9]|[1-3]\d|40)(?:&sort=(?:stars|updated))?&q=(.+)$/);
  if(!raw && search){
    const q=decoded(search[1]),suffix=' archived:false is:public';
    requireThat(q.endsWith(suffix) && q.slice(0,-suffix.length).trim() && q.length<=240+suffix.length,403);
    return {kind:'search'};
  }
  const main=path.match(/^\/repos\/([^/]+\/[^/?]+)(\/.*)$/);
  requireThat(matches(REPO,main?.[1]),403);
  const [,repo,sub]=main;
  const contents=sub.match(/^\/contents(?:\/([^?]*))?\?ref=(?:HEAD|[a-fA-F0-9]{40})$/);
  if(contents){
    if(contents[1])checkPath(contents[1]);else requireThat(!raw,403);
    return {kind:'contents',repo};
  }
  requireThat(!raw,403);
  if(/^\/branches\?per_page=30&page=[1-9]\d{0,5}$/.test(sub))return {kind:'branches',repo};
  if(/^\/forks\?sort=newest&per_page=30&page=[1-9]\d{0,5}$/.test(sub))return {kind:'forks',repo};
  const ref=sub.match(/^\/(branches|git\/matching-refs\/(?:heads|tags)|git\/ref\/heads)\/(.+)$/);
  if(ref){
    const branch=ref[1]==='branches';
    checkPath(ref[2],true,branch);
    return {kind:branch?'branch':ref[1].startsWith('git/matching-')?'refs':'ref',repo};
  }
  if(/^\/git\/tags\/[a-fA-F0-9]{40}$/.test(sub))return {kind:'ref',repo};
  if(/^\/commits\/[a-fA-F0-9]{7,40}$/.test(sub))return {kind:'commit',repo};
  if(/^\/compare\/[a-fA-F0-9]{40}\.\.\.[a-fA-F0-9]{40}$/.test(sub))return {kind:'compare',repo};
  if(/^\/readme(?:\?ref=[a-fA-F0-9]{40})?$/.test(sub))return {kind:'readme',repo};
  if(sub==='/git/trees/HEAD?recursive=1')return {kind:'tree',repo};
  if(sub==='/releases?per_page=30')return {kind:'releases',repo};
  const id=Number(sub.match(/^\/releases\/([1-9]\d{0,15})$/)?.[1]);
  if(positive(id))return {kind:'release',repo,id};
  throw new Failure(403);
}

// Authenticated JSON can include account permissions, temporary clone tokens,
// signed download links and hidden relatives. Return only the public reader fields.
const visible=v=>record(v) && (v.private===undefined || v.private===false) && (v.visibility===undefined || v.visibility==='public');
function visibleRepo(r) {
  if(!visible(r) || !publicRepo(r))return false;
  const [owner,name]=r.full_name.split('/');
  return (!r.owner || same(r.owner.login,owner)) && (!r.name || same(r.name,name));
}
function repoView(r,relatives=false) {
  const out={...metadata(r),...pick(r,['id','name','archived','disabled','fork','created_at','pushed_at','updated_at','homepage'])};
  if(r.owner)out.owner=pick(r.owner,['login']);
  if(r.license)out.license=pick(r.license,['spdx_id']);
  if(Array.isArray(r.topics))out.topics=r.topics.filter(t=>typeof t==='string');
  if(relatives)for(const key of ['parent','source'])if(visibleRepo(r[key]))out[key]=repoView(r[key]);
  return out;
}
function releaseView(r) {
  const out=pick(r,['id','draft','prerelease','tag_name','name','body','published_at']);
  if(Array.isArray(r.assets))out.assets=r.assets.filter(visible).map(a=>pick(a,['name','state','browser_download_url']));
  return out;
}
function commitView(r) {
  const out=pick(r,['sha']),c=r?.commit;
  if(c)out.commit={...pick(c,['message']),tree:pick(c.tree,['sha']),author:pick(c.author,['name']),committer:pick(c.committer,['date'])};
  return out;
}
function publicData({kind,repo,id},data) {
  const rows=v=>{requireThat(Array.isArray(v),502);return v;};
  const branch=v=>({...pick(v,['name']),commit:commitView(v.commit)});
  const ref=v=>({...pick(v,['ref','sha']),object:pick(v.object,['type','sha'])});
  const file=v=>pick(v,['type','name','path','encoding','content','size','sha']);
  const published=v=>visible(v) && v.draft===false;
  if(Array.isArray(data))requireThat(['forks','releases','branches','refs','contents'].includes(kind),502);
  else {requireThat(record(data),502);requireThat(visible(data),404);}
  switch(kind){
    case 'meta':
      requireThat(visibleRepo(data) && (id?data.id===id:same(data.full_name,repo)),404);
      return repoView(data,true);
    case 'authors':
      requireThat(rows(data.items).length<=10,502);
      return {items:data.items.filter(r=>visible(r)&&matches(/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i,r.login) &&
        !r.login.includes('--') && ['User','Organization'].includes(r.type)).map(r=>pick(r,['login','type']))};
    case 'search':return {items:rows(data.items).filter(visibleRepo).map(r=>repoView(r))};
    case 'forks':return rows(data).filter(visibleRepo).map(r=>repoView(r,true));
    case 'releases':return rows(data).filter(published).map(releaseView);
    case 'release':requireThat(published(data)&&data.id===id,404);return releaseView(data);
    case 'branches':return rows(data).filter(visible).map(branch);
    case 'refs':return rows(data).filter(visible).map(ref);
    case 'contents':if(Array.isArray(data))return data.filter(visible).map(file);return file(data);
    case 'readme':return file(data);
    case 'ref':return ref(data);
    case 'branch':return branch(data);
    case 'commit':return commitView(data);
    case 'compare':{
      const out=pick(data,['ahead_by','behind_by','status','truncated','files_truncated']);
      out.base_commit=commitView(data.base_commit);out.merge_base_commit=commitView(data.merge_base_commit);
      if(Array.isArray(data.commits))out.commits=data.commits.filter(visible).map(commitView);
      if(Array.isArray(data.files))out.files=data.files.filter(visible).map(f=>pick(f,['filename','previous_filename','status','truncated','patch','additions','deletions']));
      return out;
    }
    case 'tree':return {...pick(data,['truncated']),tree:rows(data.tree).filter(visible).map(f=>pick(f,['type','mode','path','size','sha']))};
    default:throw new Failure(403);
  }
}
function publicHeaders(headers) {
  const info={};
  for(const [key,header] of [['remaining','x-ratelimit-remaining'],['reset','x-ratelimit-reset'],['retryAfter','retry-after']]){
    const value=headers.get(header);
    if(matches(/^\d{1,10}$/,value))info[key]=Number(value);
    else if(key==='retryAfter' && matches(/^[A-Za-z]{3}, [\w :]+ GMT$/,value) && Number.isFinite(Date.parse(value)))
      info.retryAfter=Math.max(0,Math.ceil((Date.parse(value)-Date.now())/1000));
  }
  const link=headers.get('link');
  if(link)info.more=/;\s*rel="?next\b/i.test(link);
  return info;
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

async function readBytes(res,limit) {
  requireThat(Number(res.headers.get('content-length'))<=limit,413);
  const chunks=[];let size=0;
  for await (const chunk of res.body) {
    const data=Buffer.from(chunk);size+=data.length;
    requireThat(size<=limit,413);chunks.push(data);
  }
  return Buffer.concat(chunks,size);
}
async function readJson(res) {
  return JSON.parse((await readBytes(res,MAX_RESPONSE)).toString('utf8'));
}

function createGitHub({fetch=globalThis.fetch,activate=async()=>({})}={}) {
  let generation=0,token='',login='',accountId=null,device=null,index=null,syncBusy=false;
  const requests=new Set();
  const proofs=new Map(),pauses=new Map();
  let unauthorized=false,readGeneration=0;
  function reset() {
    generation++;device=null;index=null;
    proofs.clear();pauses.clear();unauthorized=false;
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
  async function publicRequest(gen,path,route,raw=false) {
    valid(gen);
    const epoch=readGeneration;
    if(!token || !login || unauthorized)return {status:401,data:false};
    const bucket=route.kind==='search'||route.kind==='authors'?'search':'core',paused=pauses.get(bucket);
    if(paused?.until>Date.now())return {status:429,data:false,...paused.info,retryAfter:Math.ceil((paused.until-Date.now())/1000)};
    const headers={Authorization:'Bearer '+token,'User-Agent':'XiaoGit-Desktop',
      Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json'};
    const ctrl=new AbortController();requests.add(ctrl);
    const timer=setTimeout(()=>ctrl.abort(),20000);
    let info={};
    try {
      // Manual mode exposes the first HTTP status; never fetch Location or Link.
      const res=await fetch(API+path,{method:'GET',headers,signal:ctrl.signal,credentials:'omit',cache:'no-store',
        referrerPolicy:'no-referrer',redirect:'manual'});
      valid(gen);requireThat(epoch===readGeneration,409);
      requireThat(!res.redirected && (!res.url || res.url===new URL(API+path).href),403);
      info=publicHeaders(res.headers);
      const limited=info.remaining===0 || info.retryAfter!==undefined;
      const status=res.status===403 && limited?429:res.status;
      if(status===401)unauthorized=true;
      if(status===429 || limited){
        const now=Date.now(),reset=(info.reset||0)*1000-now;
        const delay=(info.remaining===0 && reset>0)?Math.max(reset,(info.retryAfter||0)*1000):(info.retryAfter||60)*1000;
        pauses.set(bucket,{until:now+delay,info:pick(info,['remaining','reset'])});
      }
      if(status!==200){
        if(route.kind==='meta' && [301,302,307,308].includes(status)){
          const loc=res.headers.get('location')?.replace(/^https:\/\/api\.github\.com(?=\/)/i,'');
          if(loc && repoTarget(loc))info.location=loc;
        }
        ctrl.abort();
        return {status,data:false,...info};
      }
      // A directory lookup may return a JSON listing even with the raw Accept header.
      if(raw)requireThat(!/^application\/(?:vnd\.github\+)?json\b/i.test(res.headers.get('content-type')||''),502);
      const bytes=await readBytes(res,raw?1024*1024:5000000);
      valid(gen);
      let value;
      try {
        const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
        value=raw?text:JSON.parse(text);
      }catch{throw new Failure(502);}
      return {status,data:raw?value:publicData(route,value),...info};
    }catch(e){
      ctrl.abort();valid(gen);
      return {status:e instanceof Failure?e.status:0,data:false,...info};
    }finally{requests.delete(ctrl);clearTimeout(timer);}
  }
  async function publicGet(gen,p) {
    const route=publicRoute(p);
    if(route.repo){
      const key=route.repo.toLowerCase(),explicit=route.kind==='meta';
      let proof=proofs.get(key);
      // A direct metadata request always revalidates. Concurrent child reads
      // share that check, then retain only its verdict for this login generation.
      if(explicit || !proof || (!proof.pending && proof.until<=Date.now())){
        proof={};proofs.delete(key);
        if(proofs.size>=128)proofs.delete(proofs.keys().next().value);
        proofs.set(key,proof);
        proof.pending=publicRequest(gen,'/repos/'+route.repo,{kind:'meta',repo:route.repo}).then(result=>{
          valid(gen);
          delete proof.pending;
          if(result.status===200)proof.until=Date.now()+25000;
          else if(proofs.get(key)===proof)proofs.delete(key);
          return result;
        });
      }
      if(proof.pending){
        const check=await proof.pending;valid(gen);
        if(explicit || check.status!==200)return check;
        if(check.remaining===0 || check.retryAfter!==undefined)return {...check,status:429,data:false};
      }
      requireThat(proofs.get(key)===proof,409);
    }
    return publicRequest(gen,p.path,route,p.raw);
  }
  async function connect(gen,value,gist=false,expected='') {
    requireThat(matches(/^[a-zA-Z0-9_.-]{12,512}$/,value),401);
    const {data}=await send(gen,'/user','GET',undefined,value,gist);
    valid(gen);requireThat(matches(LOGIN,data?.login),401);
    if(expected && (!same(data.login,expected)||(accountId!==null&&accountId!==data.id))){reset();throw new Failure(409);}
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
    const {data:meta}=await send(gen,'/repos/'+repo).catch(e=>{if(star && e.status===404)throw new Failure(403);throw e;});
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
        case 'recheck':{
          only(p,['as']);requireThat(login && token && p.as===login,409);
          const epoch=readGeneration;
          const {status,data}=await send(gen,'/user');
          valid(gen);requireThat(epoch===readGeneration,409);
          requireThat(status===200 && matches(LOGIN,data?.login),502);
          requireThat(same(login,data.login) && (accountId===null || accountId===data.id),409);
          readGeneration++;proofs.clear();unauthorized=false;return current();
        }
        case 'cancel':reset();return current();
        case 'logout':clear();return current();
        case 'token':only(p,['token','remember']);reset();return await connect(generation,p.token,false,login);
        case 'begin':return await begin(p);
        case 'activate':case 'poll':return await deviceAction(action,p,gen);
        case 'publicGet':{
          requireThat(token&&login&&p.as===login,401);
          const epoch=readGeneration,result=await publicGet(gen,p);valid(gen);requireThat(epoch===readGeneration,409);return result;
        }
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
