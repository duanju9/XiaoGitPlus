(() => {
  const modal = document.createElement('dialog');
  modal.id='ghLogin'; modal.setAttribute('aria-label','连接 GitHub 账号');
  document.body.append(modal);
  const $ = s => modal.querySelector(s);
  const messages = {
    0:'无法确认网络响应，请刷新核实后再操作', 400:'请求无效，请检查 Client ID 并启用 Device Flow',
    401:'请连接 GitHub 账号，或重新授权',403:'访问被拒绝，请检查授权范围和仓库权限',
    404:'未找到内容或无权访问',409:'账号或内容已变化，请刷新',413:'内容过大，请到 GitHub 阅读',
    422:'GitHub 未接受内容，请检查输入和仓库规则',423:'暂时无法使用 Android 密钥库，请解锁设备后重试。',
    429:'GitHub 请求已达限额，请稍后重试',507:'无法更新本机登录凭据，请检查设备存储后重试。',
  };
  function error(status, message) { return Object.assign(Error(message || messages[status] || `GitHub 返回 ${status}`),{status}); }
  let profile=null, session='', revision=0, attempt=0, timer, starting, initialized=false, unknown=false, expired=false;
  let reads=new AbortController(),checking,denied=false,retaining=false;
  const checked=new Map(),quota=new Map();
  const native = () => window.xgitMobile?.github;
  const canKeep = () => !!native() && !window.xgitDesktop;
  async function invoke(action, data) {
    const result = await native()(action,data);
    if (!(result.status>=200 && result.status<300)) throw error(result.status);
    if(action==='api' && data.path.startsWith('/user/starred/') && result.status!==204)throw error(502);
    return result.data;
  }
  function setProfile(p,failed=false,restored=false) {
    reads.abort(); reads=new AbortController(); checked.clear(); quota.clear(); unknown=failed; expired=denied=retaining=false;checking=null;
    revision++; profile = p?.login ? { login:p.login,saved:p.saved===true,avatar_url:`https://github.com/${p.login}.png?size=80` } : null;
    document.querySelector('#ghHome')?.classList.toggle('signed-in',!!profile);
    window.dispatchEvent(Object.assign(new Event('xgit-account-changed'),{restored}));
    updateChannel();
  }
  const repoPattern = /^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/;
  // Read-only public REST transport, separate from Star/Issue/GraphQL and Gist.
  // A failed native session lookup is not evidence that the user signed out.
  const requiresApi=()=>!!profile || unknown;
  const channel=()=>denied?'GitHub 未接受当前授权':unknown?'GitHub 登录状态未确认':expired?'GitHub 官方 API · 登录待核验':profile?'GitHub 官方 API · 已登录':'GitHub 公开访问 · 未登录';
  function updateChannel(){
    const label=document.querySelector('#githubChannel');if(label)label.textContent=channel();
    for(const el of document.querySelectorAll('#xgit-reader [data-github-channel]'))el.textContent=channel();
    const kept=profile?.saved;
    for(const el of document.querySelectorAll('[data-github-retention]'))el.textContent=!canKeep()||unknown||!profile?'':
      kept?'已在此设备加密保存':'仅本次 · 可在管理账号中开启保持登录';
    if($('#ghName'))$('#ghName').textContent=(profile?'@'+profile.login+' · ':'')+channel();
    if($('#ghState'))$('#ghState').textContent=unknown&&denied?'请使用原账号重新授权。授权成功前不会替换本机凭据。':
      unknown?'暂时无法读取已保存的登录。请解锁设备后点「检查登录」。':
      !canKeep()?'仅在本次运行有效。':kept?'已在此设备加密保存，重启应用后可恢复。GitHub 授权过期或被撤销后仍需重新授权。':
      expired?'仅本次登录。请先核验或重新授权，再开启保持登录。':
      '仅本次登录。系统回收应用或重启后需重新登录。可用 Android 密钥库加密保存当前登录，无需再次授权。';
    const retain=$('#ghRetain');
    if(retain){
      retain.hidden=!profile||unknown;
      retain.textContent=kept?'改为仅本次登录':'在此设备保持登录';
      retain.disabled=retaining||!!checking||(!kept&&expired);
    }
    for(const action of ['#ghCheck','#ghReconnect'])if($(action))$(action).disabled=retaining||!!checking;
  }
  function readError(status,bucket='core') {
    if (status===401 && denied) return 'GitHub 未接受当前授权（401），令牌可能已过期或被撤销。请重新授权，无需先退出账号。';
    if (unknown && status===401) return '暂时读不到已保存的 GitHub 登录。点「重新读取」重试，或在设置中检查登录。';
    if (status===401) return profile?'GitHub 拒绝了本次读取（401）。点「重新读取」核验当前账号，或在设置中检查登录。':'GitHub 拒绝了未登录的读取请求（401）。可重试或连接 GitHub 账号。';
    if (status===403) return 'GitHub 拒绝访问（403），请检查仓库权限或稍后再试。';
    if (status===429) {
      const until=quota.get(bucket)?.until;
      const when=until>Date.now()?new Date(until).toLocaleTimeString('zh-CN',{hour12:false})+' 后':'稍后';
      return `GitHub ${profile?'登录账号':'未登录'}${bucket==='search'?'搜索':''}请求已达限额（429），请${when}再试。`;
    }
    return messages[status] || `GitHub 返回 ${status}`;
  }
  const apiRoot='https://api.github.com', rawRoot='https://raw.githubusercontent.com/';
  const repoName=/^[a-z0-9][a-z0-9-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i;
  const publicRepo=r=>r?.private===false && (r.visibility===undefined || r.visibility==='public') && typeof r.full_name==='string' && repoName.test(r.full_name) &&
    (!r.owner || r.owner.login?.toLowerCase()===r.full_name.split('/')[0].toLowerCase()) && (!r.name || r.name.toLowerCase()===r.full_name.split('/')[1].toLowerCase());
  function safePart(s,ref=false,branch=false) {
    const text=decodeURIComponent(s);
    return text.length>0 && text.length<=255 && !/[\\%?#\p{Cc}\p{Cf}\p{Cs}]/u.test(text) &&
      (branch || !text.includes('/')) && text.split('/').every(v=>v && v!=='.' && v!=='..' &&
        (!ref || !/^\.|\.$|\.lock$|[\s~^:*\[]|\.\.|@\{/i.test(v))) && encodeURIComponent(text)===s;
  }
  function readRoute(url) {
    if(typeof url!=='string' || url.length>8300 || /[\s\\#]/u.test(url))throw error(400);
    const raw=url.startsWith(rawRoot);
    let path;
    if(raw){
      const m=url.slice(rawRoot.length).match(/^([^/]+\/[^/]+)\/(HEAD|[\da-fA-F]{40})\/(.+)$/);
      if(!m)throw error(400);
      path=`/repos/${m[1]}/contents/${m[3]}?ref=${m[2]}`;
    } else if(url.startsWith(apiRoot+'/'))path=url.slice(apiRoot.length);
    else throw error(403);
    if(path.length>8192)throw error(400);
    if(/^\/search\/users\?per_page=10&q=(?![A-Za-z0-9-]*--)[A-Za-z0-9][A-Za-z0-9-]{0,37}[A-Za-z0-9]%20in%3Alogin$/.test(path))
      return {path,bucket:'search',authors:true,raw:false};
    const search=path.match(/^\/search\/repositories\?per_page=24&page=(?:[1-9]|[1-3]\d|40)(?:&sort=(?:stars|updated))?&q=([^&]+)$/);
    if(search){
      const q=decodeURIComponent(search[1]);
      if(!/^.{1,240} archived:false is:public$/.test(q) || !q.slice(0,-' archived:false is:public'.length).trim() || /[\p{Cc}\p{Cf}]/u.test(q) || encodeURIComponent(q)!==search[1])throw error(400);
      return {path,bucket:'search',raw};
    }
    if(/^\/repositories\/[1-9]\d{0,15}$/.test(path))return {path,bucket:'core',raw};
    const parts=path.match(/^\/repos\/([^/]+\/[^/?]+)(\/.*)?$/), repo=parts?.[1], sub=parts?.[2]||'';
    if(!parts || !repoName.test(repo))throw error(400);
    const file=sub.match(/^\/contents(?:\/(.*))?\?ref=(?:HEAD|[\da-fA-F]{40})$/);
    const ref=sub.match(/^\/git\/(?:matching-refs\/(?:heads|tags)|ref\/heads)\/(.+)$/);
    const branch=sub.match(/^\/branches\/(.+)$/);
    const valid=file ? (file[1]?file[1].split('/').every(s=>safePart(s)):!raw) :
      ref ? ref[1]!=='%40' && decodeURIComponent(ref[1]).length<=255 && ref[1].split('/').every(s=>safePart(s,true)) : branch ? branch[1]!=='%40' && safePart(branch[1],true,true) :
      !sub || /^\/(?:readme(?:\?ref=[a-f\d]{40})?|git\/trees\/HEAD\?recursive=1|releases(?:\?per_page=30|\/[1-9]\d{0,15})|git\/tags\/[a-f\d]{40}|commits\/[a-f\d]{7,40}|compare\/[a-f\d]{40}\.\.\.[a-f\d]{40})$/i.test(sub) ||
      /^\/(?:branches\?|forks\?sort=newest&)per_page=30&page=[1-9]\d{0,5}$/.test(sub);
    if(!valid || raw && !file)throw error(403);
    return {path,bucket:'core',raw,repo,sub};
  }
  const pick=(obj,keys)=>Object.fromEntries(keys.split(' ').filter(k=>['string','number','boolean'].includes(typeof obj?.[k]) || obj?.[k]===null).map(k=>[k,obj[k]]));
  function repoView(data,links=false) {
    const copy=pick(data,'id name full_name private visibility fork archived disabled description language default_branch homepage stargazers_count created_at updated_at pushed_at');
    if(data.owner)copy.owner=pick(data.owner,'login');
    if(data.license)copy.license=pick(data.license,'spdx_id');
    if(Array.isArray(data.topics))copy.topics=data.topics.filter(x=>typeof x==='string');
    if(links)for(const key of ['parent','source'])if(publicRepo(data[key]))copy[key]=repoView(data[key]);
    return copy;
  }
  const visible=x=>x && typeof x==='object' && (x.private===undefined || x.private===false) && (x.visibility===undefined || x.visibility==='public');
  function authorRows(data) {
    if(!visible(data) || !Array.isArray(data.items) || data.items.length>10)throw error(502);
    return data.items.filter(x=>visible(x) && typeof x.login==='string' && /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(x.login) &&
      !x.login.includes('--') && ['User','Organization'].includes(x.type)).map(({login,type})=>({login,type}));
  }
  // Opt-in only. Use the same narrow URL for guests, browser PATs and both
  // native transports. Profile metadata, email and avatars are not needed.
  async function searchAuthors(term,{signal}={}) {
    if(typeof term!=='string' || !/^[a-z0-9][a-z0-9-]{0,37}[a-z0-9]$/i.test(term) || term.includes('--') || /\bsk-[\w-]{12}/i.test(term))throw error(400);
    const url=apiRoot+'/search/users?per_page=10&q='+term+'%20in%3Alogin';
    if(!initialized)await init();
    const stamp=revision;
    const res=await githubFetch(url,{signal,method:'GET',redirect:'error',referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store',headers:{Accept:'application/vnd.github+json'}});
    if(res.redirected || res.url && res.url!==url)throw error(403);
    if(res.status!==200){
      const code=res.status===403 && (res.headers.get('x-ratelimit-remaining')==='0' || res.headers.has('retry-after'))?429:res.status;
      throw error(code,readError(code,'search'));
    }
    if(Number(res.headers.get('content-length'))>262144)throw error(413);
    const rows=authorRows(await res.json());
    if(signal?.aborted)throw new DOMException('已停止','AbortError');
    if(stamp!==revision)throw error(409);
    return rows;
  }
  function publicResult(route,data) {
    const {repo,sub,bucket,path,raw}=route;
    if(raw)return typeof data==='string'?data:null;
    if(!visible(data))return null;
    if(route.authors)return {items:authorRows(data)};
    if(bucket==='search')return Array.isArray(data?.items)?{items:data.items.filter(publicRepo).map(x=>repoView(x))}:null;
    if(!sub){
      if(!publicRepo(data) || (repo?data.full_name.toLowerCase()!==repo.toLowerCase():String(data.id)!==path.split('/')[2]))return null;
      return repoView(data,true);
    }
    const release=x=>({...pick(x,'id tag_name name body published_at draft prerelease'),...(Array.isArray(x.assets)?{assets:x.assets.filter(visible).map(a=>pick(a,'name state browser_download_url'))}:{})});
    const file=x=>pick(x,'type name path encoding content size sha');
    if(sub.startsWith('/forks?'))return Array.isArray(data)?data.filter(publicRepo).map(x=>repoView(x,true)):null;
    if(sub.startsWith('/releases?'))return Array.isArray(data)?data.filter(x=>visible(x)&&x.draft===false).map(release):null;
    if(sub.startsWith('/releases/'))return data.draft===false && sub==='/releases/'+data.id?release(data):null;
    if(sub.startsWith('/contents') || sub.startsWith('/readme'))return Array.isArray(data)?data.filter(visible).map(file):file(data);
    // For refs and commits discard resource URLs, signatures, e-mail and user objects.
    const commit=x=>({...pick(x,'sha'),...(x?.commit?{commit:{...pick(x.commit,'message'),tree:pick(x.commit.tree,'sha'),author:pick(x.commit.author,'name'),committer:pick(x.commit.committer,'date')}}:{})});
    if(sub.startsWith('/compare/'))return {...pick(data,'status ahead_by behind_by truncated files_truncated'),base_commit:commit(data.base_commit),merge_base_commit:commit(data.merge_base_commit),
      ...(Array.isArray(data.commits)?{commits:data.commits.filter(visible).map(commit)}:{}),
      ...(Array.isArray(data.files)?{files:data.files.filter(visible).map(x=>pick(x,'filename previous_filename status truncated patch additions deletions'))}:{})};
    if(sub.startsWith('/commits/'))return commit(data);
    if(sub.startsWith('/git/trees/'))return Array.isArray(data.tree)?{...pick(data,'truncated'),tree:data.tree.filter(visible).map(x=>pick(x,'type mode path size sha'))}:null;
    const view=sub.startsWith('/branches')?x=>({...pick(x,'name'),commit:commit(x.commit)}):x=>({...pick(x,'sha ref'),object:pick(x.object,'type sha')});
    return Array.isArray(data)?data.filter(visible).map(view):view(data);
  }
  const fields={remaining:'x-ratelimit-remaining',reset:'x-ratelimit-reset',retryAfter:'retry-after'};
  // Web and iOS keep the PAT only in this closure. Never send it to a raw URL,
  // a proxy, a user-supplied host, a redirect, or a content download URL.
  async function webGet(route,signal,stamp) {
    const {repo,sub,path,raw}=route;
    if(!session)throw error(401);
    if(repo && !sub)checked.delete(repo.toLowerCase());
    if(sub && !(checked.get(repo.toLowerCase())>Date.now())){
      const gate=await webGet(readRoute(apiRoot+'/repos/'+repo),signal,stamp);
      if(gate.status!==200)return {...gate,location:undefined};
      if(Number(gate.remaining)===0 || gate.retryAfter!=null)return {...gate,status:429,data:false};
    }
    if(signal.aborted || revision!==stamp)throw error(409);
    const r=await fetch(apiRoot+path,{method:'GET',signal,redirect:'manual',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',
      headers:{Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json',Authorization:'Bearer '+session}});
    const out={status:r.type==='opaqueredirect'?301:r.status};
    for(const [key,name] of Object.entries(fields))if(r.headers.has(name))out[key]=r.headers.get(name);
    if(out.retryAfter && !/^\d+$/.test(out.retryAfter)){
      const wait=Math.ceil((Date.parse(out.retryAfter)-Date.now())/1000);
      if(wait>0)out.retryAfter=wait;else delete out.retryAfter;
    }
    if(r.headers.has('link'))out.more=/;\s*rel="?next\b/i.test(r.headers.get('link'));
    if(r.redirected || r.url && ![apiRoot+path,new URL(apiRoot+path).href].includes(r.url))throw error(403);
    if(out.status!==200){
      await r.body?.cancel();
      if(!sub && route.bucket==='core')out.location=r.headers.get('location');
      return out;
    }
    if(raw && /^application\/(?:vnd\.github\+)?json\b/i.test(r.headers.get('content-type')||'')){await r.body?.cancel();return {...out,status:502};}
    const max=raw?1048576:5000000;
    if(!r.body || Number(r.headers.get('content-length'))>max){await r.body?.cancel();return {...out,status:413};}
    const stream=r.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
    let size=0,text='';
    try {
      for(;;){
        const {done,value}=await stream.read();if(done)break;
        if((size+=value.byteLength)>max)return {...out,status:413};
        text+=decoder.decode(value,{stream:true});
      }
      text+=decoder.decode();
    } finally {await stream.cancel().catch(()=>{});}
    if(signal.aborted || revision!==stamp)throw error(409);
    out.data=raw?text:JSON.parse(text);
    if(!sub && repo){
      if(!publicResult(route,out.data))return {...out,status:404,data:false};
      if(checked.size>=64)checked.delete(checked.keys().next().value);
      checked.set(repo.toLowerCase(),Date.now()+20000);
    }
    return out;
  }
  function reply(route,result) {
    const {bucket,raw}=route;
    let status=Number(result?.status);
    if(!Number.isInteger(status) || status<200 || status>599)throw error(0);
    const headers=new Headers({'content-type':raw?'text/plain; charset=utf-8':'application/json'});
    for(const [key,name] of Object.entries(fields))if(/^\d{1,12}$/.test(String(result[key])))headers.set(name,String(result[key]));
    if(status===403 && (headers.get('x-ratelimit-remaining')==='0' || headers.has('retry-after')))status=429;
    if(typeof result.more==='boolean')headers.set('link',result.more?'<#>; rel="next"':'<#>; rel="last"');
    if(typeof result.location==='string' && !route.sub && bucket==='core' && [301,302,307,308].includes(status)){
      const target=result.location.replace(/^https:\/\/api\.github\.com(?=\/)/,'');
      if(/^\/repositories\/[1-9]\d{0,15}$/.test(target) || target.startsWith('/repos/') && repoName.test(target.slice(7)))headers.set('location',target);
    }
    if (status===401){expired=true;updateChannel();}
    const exhausted=status===429 || headers.get('x-ratelimit-remaining')==='0';
    if(exhausted){
      const when=headers.has('retry-after')?Date.now()+Number(result.retryAfter)*1000:Number(result.reset)*1000;
      const until=when>Date.now() && when<Date.now()+86400000?when:Date.now()+60000;
      quota.set(bucket,{until:Math.max(until,quota.get(bucket)?.until||0)});
    }
    const data=status===200?publicResult(route,result.data):null;
    if(status===200 && data==null)status=404;
    if(status!==200 && status<300)status=502;
    return new Response(status!==200?null:raw?data:JSON.stringify(data),{headers,status});
  }
  async function githubFetch(url,options={}) {
    if(!initialized)await init();
    const {signal}=options;
    if(signal?.aborted)throw new DOMException('已停止','AbortError');
    if(unknown)throw error(401,readError(401));
    if(!profile){
      const stamp=revision;
      const response=await fetch(url,options);
      if(stamp!==revision){response.body?.cancel().catch(()=>{});throw error(409);}
      return response;
    }
    if((options.method||'GET')!=='GET' || options.body!=null)throw error(403);
    let route;
    try {route=readRoute(url);} catch(e){throw error(e.status||400);}
    if(expired)return new Response(null,{status:401});
    const until=quota.get(route.bucket)?.until;
    if(until>Date.now())return new Response(null,{status:429,headers:{'retry-after':String(Math.ceil((until-Date.now())/1000))}});
    const stamp=revision, life=reads.signal, ctrl=new AbortController();
    const stop=()=>ctrl.abort();
    signal?.addEventListener('abort',stop,{once:true});life.addEventListener('abort',stop,{once:true});
    try {
      const interrupted=new Promise((_,reject)=>ctrl.signal.addEventListener('abort',()=>reject(new DOMException('已停止','AbortError')),{once:true}));
      const job=native()?native()('publicGet',{as:profile.login,path:route.path,raw:route.raw}):webGet(route,ctrl.signal,stamp);
      const result=await Promise.race([job,interrupted]);
      if(revision!==stamp || ctrl.signal.aborted)throw error(409);
      return reply(route,result);
    } catch(e) {
      if(revision!==stamp || life.aborted)throw error(409);
      if(signal?.aborted)throw new DOMException('已停止','AbortError');
      throw error(e.status||0,readError(e.status||0));
    } finally {
      signal?.removeEventListener('abort',stop);life.removeEventListener('abort',stop);
    }
  }
  async function http(path, method='GET', body, token=session) {
    const stamp=revision,life=reads.signal;
    // A failed Star/Issue request is never replayed, nor does it log the
    // account out. Ignore late failures from before a login check.
    const failure=status=>{
      if(status!==401 || path==='/user')return error(status);
      if(stamp!==revision || life.aborted)return error(409);
      if(!profile)return error(status);
      expired=true;updateChannel();
      return error(401,denied?readError(401):'GitHub 拒绝了本次请求（401）。请在账号管理中点「检查登录」。');
    };
    let data;
    if (native() && profile) {
      data = await invoke('api',{path,method,body,as:profile.login}).catch(e=>{throw e.status===401?failure(401):e;});
    } else {
      if (profile && !token) throw error(401,readError(401));
      const headers={Accept:'application/vnd.github+json'};
      if (token) headers.Authorization = 'Bearer '+token;
      if (body) headers['Content-Type']='application/json';
      const r=await fetch('https://api.github.com'+path,{method,body:body?JSON.stringify(body):undefined,headers,
        credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(20000)}).catch(()=>{throw error(0)});
      if(!r.ok) throw failure(r.headers.get('X-RateLimit-Remaining')==='0'?429:r.status);
      if(path.startsWith('/user/starred/') && r.status!==204)throw error(502);
      if(path==='/user' && (r.status!==200 || r.redirected || r.url && r.url!==apiRoot+path))throw error(502);
      data=r.status===204 ? true : await r.json();
    }
    if (stamp!==revision) throw error(409);
    return data;
  }
  // Explicit recovery only. A normal read never retries an authorization
  // failure. Verifying the existing identity must not lock sync or erase drafts.
  function recheck(){
    if(!initialized)return init().then(recheck);
    if(checking)return checking;
    if(retaining)return Promise.reject(error(409,'正在更新本机登录设置，请稍后核验。'));
    if(!requiresApi())return Promise.reject(error(409,'当前未登录 GitHub。'));
    const stamp=revision,old=profile?.login,restoring=unknown;
    const verify=async()=>{
      try {
        let expected=old;
        if(restoring && native()){
          // The first lookup may have lost its bridge reply, or the keystore
          // may have been unavailable. Only the latter can restore as "".
          try {expected=(await invoke('current'))?.login;if(!expected)throw error(409);}
          catch(e){if(e.status!==401)throw e;expected='';}
        }
        if(stamp!==revision || (!native() && !session))throw error(409);
        const p=native()?await invoke('recheck',{as:expected}):await http('/user');
        if(stamp!==revision || typeof p?.login!=='string' || !/^[a-z\d][a-z\d-]{0,38}$/i.test(p.login) ||
           expected && p.login.toLowerCase()!==expected.toLowerCase())throw error(409);
        if(restoring)setProfile(p,false,true);
        else {
          reads.abort();reads=new AbortController();checked.clear();expired=denied=false;
          if(native() && typeof p.saved==='boolean')profile.saved=p.saved;
        }
        updateChannel();return profile;
      } catch(e){
        if(stamp!==revision)throw error(409);
        const code=e?.status||0;
        if(code===401){expired=denied=true;updateChannel();}
        const reason={0:'网络或服务暂不可用，未能核验登录。请稍后再试。',409:'无法核对原账号，未切换账号。请检查登录。',
          423:'仍无法读取已保存的登录。请解锁设备后重试，原凭据已保留。',502:'未能核对 GitHub 返回的账号，请稍后再试。'}[code];
        throw error(code,reason||readError(code));
      }
    };
    const task=verify().finally(()=>{if(checking===task){checking=null;updateChannel();}});
    checking=task;updateChannel();return task;
  }
  async function request(path,{method='GET',body,repoId,onStarTarget}={}) {
    if(!initialized)await init();
    if(unknown)throw error(401,readError(401));
    if (path.includes('..') || path.includes('/./') || !/^\/[\w./-]+(?:\?[\w=&]+)?$/.test(path)) throw error(400);
    const stamp=revision, route=path.split('?')[0];
    const star=route.match(/^\/user\/starred\/([\w-]+\/[\w.-]+)$/);
    const match=route.match(/^\/repos\/([\w-]+\/[\w.-]+)(\/.*)?$/);
    const graphql=route==='/graphql' && method==='POST';
    const vars=body?.variables;
    if (graphql && (!/^query Reader(Discussions|Discussion|Replies)\b/.test(body.query.trim()) || /\b(mutation|subscription)\b/.test(body.query))) throw error(403);
    const repo = graphql ? `${vars.owner}/${vars.name}` : match?.[1] || star?.[1];
    if (repo && (!repoPattern.test(repo) || repo.endsWith('/.'))) throw error(400);
    if (!repo && !(method==='GET' && /^\/(user\/(starred|following)|users\/[\w-]+\/(received_events|events)\/public)$/.test(route))) throw error(403);
    if (!profile && (method!=='GET' || route.startsWith('/user/'))) throw error(401);
    if (match && method==='GET' && match[2] && !/^\/(readme|releases|git\/trees\/HEAD|issues(?:\/\d+(?:\/comments)?|\/comments\/\d+)?)$/.test(match[2])) throw error(403);
    if (repo && profile) {
      // A 404 on the repository proof is NOT a negative Star verdict.
      const meta=await http('/repos/'+repo).catch(e=>{if(star && e.status===404)throw error(403,'找不到公开仓库，无法核对 Star');throw e;});
      if(meta.private!==false || (meta.visibility && meta.visibility!=='public') || meta.full_name?.toLowerCase()!==repo.toLowerCase()) throw error(403,'只支持公开仓库');
      if(star){
        // Old local cards can have a name but no numeric ID. Bind even a
        // negative Star response (404) to the repository checked here.
        if(!Number.isSafeInteger(meta.id)||meta.id<=0)throw error(409,'未能核实仓库编号，请重新搜索后核对');
        if((method!=='GET'||repoId!=null) && meta.id!==repoId)throw error(409,'仓库身份已变化，请重新搜索后核对');
        if(method==='GET' && revision===stamp)onStarTarget?.(meta.id);
      }
      if (method==='GET' && match && !match[2]) return meta;
    }
    if (method!=='GET' && !graphql) {
      if (path!==route) throw error(403);
      if (star && ['PUT','DELETE'].includes(method)) body=undefined;
      else if (match && ((method==='POST' && /^\/issues(?:\/\d+\/comments)?$/.test(match[2])) ||
          (method==='PATCH' && /^\/issues\/(?:comments\/)?\d+$/.test(match[2])))) {
        if (method==='PATCH') {
          const prev=await http(route);
          if(prev.pull_request || prev.user?.login?.toLowerCase()!==profile.login.toLowerCase()) throw error(403,'只能编辑自己发表的 Issue 或评论');
        }
        body={body:String(body.body??''),...(!match[2].includes('comments')?{title:String(body.title||'').trim()}:{})};
      } else throw error(403);
    }
    if (revision!==stamp) throw error(409);
    const data=await http(path,method,body);
    if(star && data!==true)throw error(502,'无法确认 GitHub Star 状态');
    if (graphql && data.data?.repository?.isPrivate) throw error(403);
    if (route==='/user/starred') {
      if(!Array.isArray(data))throw error(502);
      const items=data.filter(publicRepo); items.hasNextPage=data.length===20; return items;
    }
    return data;
  }
  let clock, wake;
  function abort() { clearTimeout(timer); clearInterval(clock); wake=null; attempt++; }
  window.addEventListener('xgit-foreground',()=>wake?.());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake?.();});
  function dismiss() { abort(); modal.close(); modal.replaceChildren(); }
  function status(text,verified=false) {
    const msg=$('#ghMsg');if(!msg)return;
    msg.textContent=text;msg.classList.toggle('verified',verified);
  }
  async function changeRetention(){
    if(!canKeep()||!profile||unknown||retaining||checking||(!profile.saved&&expired))return;
    const stamp=revision,as=profile.login,remember=!profile.saved;
    retaining=true;updateChannel();
    status(remember?'正在核验原账号并加密保存…':'正在移除设备上保存的登录…');
    try {
      const result=await invoke('retain',{as,remember});
      if(stamp!==revision)return;
      if(result?.login!==as || result.saved!==remember)throw error(409);
      // Same identity, same token: don't reset drafts, sync, quotas or reads.
      profile.saved=remember;
      if($('#ghRetain'))status(remember?'已开启保持登录。':expired?'已移除保存的凭据，仍需核验或重新授权。':'已移除保存的凭据，本次仍保持登录。',true);
    } catch(e){
      if(stamp!==revision)return;
      const code=e?.status||0;
      if(code===401&&remember)expired=denied=true;
      if($('#ghRetain'))status(!code?'未能确认保存结果，请点「检查登录」核对。':
        code===409?'无法核对原账号或保存状态，请点「检查登录」核对。':readError(code));
    } finally {if(stamp===revision){retaining=false;updateChannel();}}
  }
  function done(p) {setProfile(p);dismiss();}
  async function login(device) {
    abort(); const seq=attempt, remember=canKeep()&&!!$('#ghKeep')?.checked;
    const button=$('#ghConnect'); button.disabled=true;
    if($('#ghCode')) {$('#ghCode').hidden=true;$('#ghCode b').textContent='';$('#ghKeep').disabled=true;$('#ghClient').disabled=true;}
    function failed(message) {
      if(seq!==attempt)return;
      abort();
      if(device) {
        invoke('cancel').catch(()=>{});
        $('#ghCode').hidden=true;$('#ghCode b').textContent='';
        button.textContent='重新获取设备码';
      }
      if($('#ghKeep')) {$('#ghKeep').disabled=false;$('#ghClient').disabled=false;}
      button.hidden=false;button.disabled=false;status(message);
    }
    try {
      status('正在连接 GitHub…');
      if (!device) {
        const token=$('#ghToken').value.trim(); $('#ghToken').value='';
        if (!/^[A-Za-z0-9_.-]{12,512}$/.test(token)) throw error(401,'请填写 GitHub 个人访问令牌，不是登录密码');
        const result=native()?await invoke('token',{token,remember}):await http('/user','GET',undefined,token);
        if(seq!==attempt)return;
        if(!result?.login)throw error(401);
        if(profile && result.login.toLowerCase()!==profile.login.toLowerCase())throw error(409,'不是原账号，未替换登录。');
        if(!native()) session=token;
        return done(result);
      }
      const client=$('#ghClient').value.trim();
      const auth=await invoke('begin',modal.dataset.gist==='yes'?{client,gist:true,as:profile?.login||''}:{client});
      if(seq!==attempt)return;
      let delay=Math.max(5,auth.interval)*1000;
      const expiry=Date.now()+auth.expires_in*1000;
      const ticket=auth.ticket;
      let next=Date.now()+delay, polling=false, activating=false;
      button.hidden=true;
      $('#ghCode').hidden=false; $('#ghCode b').textContent=auth.user_code;
      $('#ghOptions').open=false;
      const tick=()=>{
        if(seq!==attempt)return;
        const remaining=Math.max(0,Math.ceil((expiry-Date.now())/1000));
        $('#ghTime').textContent=`有效期剩余 ${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;
        if(!remaining&&!polling)failed('设备码已过期。请重新获取，只使用最新的一组。');
      };
      async function activate(copy,open) {
        if(activating||seq!==attempt)return;
        activating=true;
        try {
          const r=await invoke('activate',{ticket,copy,open});
          if(seq!==attempt)return;
          status(copy&&!r.copied?'未能自动复制。请手动复制上方短码，再打开官网。':
            open&&!r.opened?'未能打开浏览器。请在浏览器中访问 https://github.com/login/device。':
            (r.copied?'已复制 8 位设备码。':'')+'在 GitHub 第一个格子粘贴，核对权限后授权，再切回这里。');
        }catch {if(seq===attempt)status('请手动复制上方短码，前往 github.com/login/device。');}
        finally{activating=false;}
      }
      $('#ghCopy').onclick=()=>activate(true,false);
      $('#ghVisit').onclick=()=>activate(false,true);
      $('#ghRenew').onclick=()=>{if(!polling&&!activating)login(true);};
      const poll=async()=>{
        if(seq!==attempt||polling)return;
        clearTimeout(timer);
        if(Date.now()>=expiry)return failed('设备码已过期，请重新获取。');
        if(Date.now()<next){timer=setTimeout(poll,next-Date.now());return;}
        polling=true;$('#ghRenew').disabled=true;
        try {
          const p=await invoke('poll',{remember,ticket});
          if(seq!==attempt)return;
          if(p.login)return done(p);
          if(p.error==='slow_down')delay+=5000;
          else if(p.error==='access_denied')return failed('你已取消 GitHub 授权。');
          else if(p.error!=='authorization_pending')return failed('设备码无效或已过期，请重新获取。');
        }catch(e){
          if(seq!==attempt)return;
          if(e.status===507 || e.status!==0&&e.status!==429&&!(e.status>=500))return failed(e.message);
          delay=Math.min(60000,delay+5000);status('暂时无法确认授权，稍后自动重查，请勿重复授权。');
        }finally{polling=false;}
        if(seq!==attempt)return;
        $('#ghRenew').disabled=false;next=Date.now()+delay;timer=setTimeout(poll,delay);
      };
      wake=()=>{tick();poll();}; tick(); clock=setInterval(tick,1000);timer=setTimeout(poll,delay);
      status('正在复制设备码并打开 GitHub 官网…');
      await activate(true,true);
    } catch(e){failed(e.message);}
  }
  function open(quick=false,save=false,gist=false,renew=false) {
    if(modal.open)return;
    if(native()&&!initialized)return init().then(()=>open(quick,save,gist,renew));
    const device=!!native(),manage=requiresApi()&&!gist&&!renew;
    modal.dataset.gist=gist?'yes':'no';
    modal.innerHTML=`<div class="gh-top row"><strong>GitHub 账号</strong><button class="push pill" id="ghDismiss">关闭</button></div>
      <div class="gh-body">${manage ? `<h3 id="ghName"></h3><p id="ghState"></p>
      ${canKeep()?'<button id="ghRetain" class="primary" hidden></button>':''}
      <small>检查登录只核验原账号，不会退出或改用游客模式。</small>
      <button id="ghCheck" class="primary">检查登录</button><p id="ghMsg" role="status"></p>
      <div class="row wrap"><button id="ghReconnect" class="pill">重新授权</button><button id="ghLogout" class="pill">退出并移除凭据</button></div>
      <p>退出只清除本机凭据。如需撤销授权，请前往 GitHub 设置。</p><a href="https://github.com/settings/applications" target="_blank" rel="noopener noreferrer">管理 GitHub 授权 ↗</a>` : `
      <p>登录后，搜索、版本比较、文档和资料核验等使用 GitHub 官方 API 和账号额度。授权失效或限流不会改用未登录请求。只读公开仓库；本机收藏不会自动加星。凭据只发送至 GitHub，不提供给 AI。</p>
      ${device?`<div class="row"><button id="useDevice" class="pill">官网授权</button><button id="usePat" class="pill">个人令牌</button></div>
      <section id="ghDevice"><p>自动复制设备码并打开 GitHub 官网。在第一个格子粘贴短码，确认授权后切回小Git书。</p>
      <small>请求 public_repo（含公开仓库写权限）和 read:discussion。请核对应用及账号，勿向他人提供设备码。</small>
      <div id="ghCode" hidden><b></b><span id="ghTime"></span><div class="row wrap"><button id="ghCopy" class="pill">复制短码</button><button id="ghVisit" class="pill">打开官网</button><button id="ghRenew" class="pill">换新码</button></div></div>
      <details id="ghOptions"><summary>高级：使用自己的 OAuth 应用</summary><input id="ghClient" placeholder="选填 Client ID，留空使用内置应用" autocomplete="off" autocapitalize="off" spellcheck="false"><small>自定义应用需启用 Device Flow，不要填 Client Secret。</small></details></section>`:''}
      <section id="ghPat" ${device?'hidden':''}><p>仅在此处填 GitHub 访问令牌，勿填账号密码或 AI 密钥。按需授予最小权限：账号 Starring 读写、公开仓库 Issues 读写、Discussions 读取。细粒度令牌对他人仓库的操作可能受限。</p>
      <a href="https://github.com/settings/tokens?type=beta" target="_blank" rel="noopener noreferrer">在 GitHub 创建个人令牌 ↗</a>
      <input type="password" id="ghToken" placeholder="GitHub 访问令牌" autocomplete="off"></section>
      ${device?'<label><input id="ghKeep" type="checkbox"> 在此设备保持登录</label>':'<small>网页仅在本次页面使用，刷新后需要重连。</small>'}
      ${canKeep()?'<small>勾选后用 Android 密钥库加密保存，重启后可恢复。未勾选时，系统回收应用后需重新登录。</small>':''}
      <button class="primary" id="ghConnect">${device?'一键登录 GitHub':'连接账号'}</button><p role="status" id="ghMsg"></p>`}</div>`;
    modal.showModal();
    if(window.xgitDesktop&&$('#ghKeep')){
      const label=$('#ghKeep').parentElement;label.style.display='none';
      label.insertAdjacentHTML('afterend','<small>Windows 仅在本次运行中保持登录，退出程序后请重新连接。</small>');
    }
    $('#ghDismiss').onclick=cancel;
    if(manage){
      updateChannel();
      if(denied)status(readError(401));
      else if(expired)status('上次请求未获授权，请先点「检查登录」。');
      if($('#ghRetain'))$('#ghRetain').onclick=changeRetention;
      const check=$('#ghCheck'),again=$('#ghReconnect');
      check.onclick=async()=>{
        status('正在向 GitHub 核验原账号…');
        try {
          const p=await recheck();
          if(check.isConnected)status('已核验 @'+p.login+'，可以重新读取。',true);
        }catch(e){if(check.isConnected)status(e.message);}
      };
      again.onclick=()=>{dismiss();open(false,false,false,true);};
      $('#ghLogout').onclick=async()=>{try{await clear();dismiss();}catch(e){status(e.message);}};
    }else{
      if(renew){
        $('.gh-top strong').textContent='重新授权 GitHub';
        if($('#ghKeep'))$('#ghKeep').checked=!!profile?.saved;
        status('请使用原 GitHub 账号。授权成功后才替换本机凭据。');
      }
      if(gist){
        $('.gh-top strong').textContent='授权加密同步';
        $('#ghDevice small').textContent='额外请求 gist（允许读写账号下的所有 Gist）。小Git书只读写本账号专用的加密同步文件，另保留 public_repo 和 read:discussion 权限。请确认官网账号，勿分享短码。';
        $('#ghKeep').checked=!!profile?.saved;$('#ghConnect').textContent='前往 GitHub 授权';
        $('#usePat').hidden=true;$('#useDevice').hidden=true;
      }
      if(device) for(const choice of ['usePat','useDevice']) $('#'+choice).onclick=()=>{
        abort();invoke('cancel').catch(()=>{});const pat=choice==='usePat';
        $('#ghDevice').hidden=pat;$('#ghPat').hidden=!pat;$('#ghCode').hidden=true;
        $('#ghCode b').textContent='';$('#ghKeep').disabled=false;$('#ghClient').disabled=false;
        $('#ghToken').value='';$('#ghConnect').hidden=false;$('#ghConnect').textContent=pat?'连接账号':'一键登录 GitHub';$('#ghConnect').disabled=false;status('');
      };
      $('#ghConnect').onclick=()=>login($('#ghPat').hidden);
      if(device&&quick===true){$('#ghKeep').checked=canKeep()&&save===true;login(true);}
    }
  }
  function cancel(){ if($('#ghConnect')&&native())invoke('cancel').catch(()=>{}); dismiss(); }
  modal.onclick=e=>{e.stopPropagation();if(e.target===modal)cancel();};
  modal.oncancel=e=>{e.preventDefault();cancel();};
  async function clear(){ abort();session='';if(native())await invoke('logout');setProfile(null); }
  function init(){
    return starting ||= (async()=>{
      const stamp=revision;
      if(native())try{
        const p=await invoke('current');
        const invalid=typeof p?.login!=='string' || (!p.login&&!!p.saved);
        if(stamp===revision)setProfile(invalid?null:p,invalid);
      }catch{if(stamp===revision)setProfile(null,true);}
      initialized=true;
    })();
  }
  window.xgitAccount=Object.freeze({user:()=>profile,request,githubFetch,searchAuthors,requiresApi,readError,epoch:()=>revision,channel,recheck,
    needsCheck:()=>unknown||expired,renew:()=>open(false,false,false,true),
    open,syncLogin:()=>open(false,false,true),clear,init,back(){if(!modal.open)return false;cancel();return true;}});
})();
