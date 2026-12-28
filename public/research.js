// Public repository text only. Never follow a URL supplied by a document or API response.
(() => {
  'use strict';
  const key = 'xgit.research.v1', ttl = 30 * 60 * 1000, capacity = 1200000;
  let session, policy = {};
  function configure(options) { policy = options || {}; }
  // Only guest materials persist. Signed-in reads use the current session's
  // memory, never a previous login's text, tree or conversation excerpts.
  const guest = {cache:[]};
  try {
    const saved = localStorage.getItem(key);
    if (saved && saved.length <= capacity) {
      const rows = JSON.parse(saved).filter(r => Array.isArray(r) && typeof r[0] === 'string' &&
        Number.isFinite(r[1]) && typeof r[2] === 'string').slice(-60);
      // Older releases mixed the signed-in API and public probes in one cache.
      const mixed = new Set(rows.filter(([k,,v])=>k.endsWith(':tree3-api') || (k.endsWith(':readme-origin') && v==='api'))
        .map(([k])=>k.split(':')[0]));
      guest.cache = rows.filter(([k])=>!mixed.has(k.split(':')[0]));
    }
  } catch { /* Private browsing or invalid old data: memory only. */ }

  function invalidate() {
    const old=session;
    session=null;
    for (const controller of old?.pending || []) controller.abort();
  }
  globalThis.addEventListener?.('xgit-account-changed',invalidate);
  function currentSession() {
    const account=globalThis.xgitAccount, login=account?.user?.()?.login || '', epoch=account?.epoch?.();
    const signed=!!login || !!account?.requiresApi?.();
    if (!session || session.login!==login || session.epoch!==epoch || session.signed!==signed) {
      invalidate();
      session={login,epoch,signed,store:signed?{cache:[]}:guest,directories:new Map(),pending:new Set(),results:new WeakSet()};
    }
    return session;
  }
  function context(signal,isolated=false) {
    const session=currentSession();
    return {session,signal,isolated,signed:session.signed};
  }
  class ReadError extends Error {
    constructor(status,reason) {
      super(reason || globalThis.xgitAccount?.readError?.(status) || ({0:'网络或响应异常',401:'请重新登录 GitHub',
        403:'访问受限',409:'GitHub 账号已变化，请重新读取',429:'访问受限'})[status] || `HTTP ${status}`);
      this.status=status;
    }
  }
  function check(ctx) {
    if (ctx.session!==currentSession()) throw ctx.session.denied || new ReadError(409);
    if (ctx.signal?.aborted) throw Error('已取消');
    if (ctx.failure) throw ctx.failure;
  }
  function clear() {
    invalidate();
    guest.cache = [];
    try { localStorage.removeItem(key); } catch {}
  }

  // Store successful raw materials, not question-specific excerpts or errors.
  function save(ctx) {
    if(ctx.isolated || ctx.session!==currentSession() || ctx.signal?.aborted)return;
    const store=ctx.session.store;
    let size = 2;
    store.cache = store.cache.slice(-60).reverse().filter(row => {
      if (Date.now() - row[1] >= ttl) return false;
      const n = JSON.stringify(row).length + 1;
      if (size + n > capacity) return false;
      size += n;
      return true;
    }).reverse();
    if (!ctx.signed && !policy.readOnly && !policy.stopped?.()) try { localStorage.setItem(key, JSON.stringify(store.cache)); } catch {}
  }

  function checkText(text) {
    if (!text.trim() || text.includes('\0') || /^\s*(?:<!doctype|<html\b|404:|bad gateway|not found\s*$|version https:\/\/git-lfs)/i.test(text) ||
        /^\s*\{\s*"(?:message|error|download_url)"\s*:/.test(text)) throw Error('响应异常');
    return text;
  }

  // Each signed-in sampling job has a single queue. A quota/auth/network failure
  // stops the remaining probes before dispatch, including already queued files.
  function request(url,deadline,json,preview,ctx) {
    const run=()=>requestOnce(url,deadline,json,preview,ctx);
    const result=ctx.tail?ctx.tail.then(run):run();
    if (ctx.signed) ctx.tail=result.catch(()=>{});
    return result;
  }
  async function requestOnce(url, deadline, json, preview, ctx) {
    check(ctx);
    const {signal,signed}=ctx;
    const target = url.match(/^https:\/\/(?:api\.github\.com\/repos|raw\.githubusercontent\.com)\/([^/]+\/[^/?#]+)/)?.[1];
    if (!permitted(target)) throw Error('仓库不可用或读取已取消');
    const ms = Math.min(preview || signed ? 12000 : 5500, deadline - Date.now());
    if (ms <= 0) throw Error('超时');
    const controller = new AbortController();
    const cancel = () => controller.abort(), timer = setTimeout(cancel, ms);
    ctx.session.pending.add(controller);
    signal?.addEventListener('abort', cancel, {once:true});
    try {
      const send=globalThis.xgitAccount?.githubFetch || (!signed && globalThis.fetch);
      if (!send) throw new ReadError(401,'GitHub 官方 API 不可用，请重新登录。');
      const res = await send(url, {
        credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
        signal: controller.signal,
        headers: { Accept: json ? 'application/vnd.github+json' : 'application/vnd.github.raw+json' }
      });
      check(ctx);
      if (!res.ok || (res.status && res.status !== 200) || res.redirected || (res.url && res.url !== url) || /text\/html/i.test(res.headers.get('content-type'))) {
        res.body?.cancel().catch(() => {});
        if (!res.ok) throw new ReadError(res.status);
        throw Error('响应异常');
      }
      let text = '';
      // The anonymous README endpoint can return either a metadata envelope or
      // plain Markdown. Only the JSON envelope needs room for base64 overhead.
      const readmeJson = json==='readme' && (signed || /^application\/(?:vnd\.github\+)?json\b/i.test(res.headers.get('content-type')));
      const limit = readmeJson ? 1600000 : json===true ? 5000000 : preview ? 768000 : 210000;
      let truncated=false;
      if (res.body?.getReader && typeof TextDecoder !== 'undefined') {
        const reader = res.body.getReader(), decoder = new TextDecoder();
        let bytes = 0;
        while (bytes < limit) {
          const {value, done} = await reader.read();
          if (done) break;
          text += decoder.decode(value.subarray(0, limit - bytes), {stream: true});
          bytes += value.length;
        }
        if (bytes >= limit) { truncated=true; reader.cancel().catch(() => {}); }
        text += decoder.decode();
      } else { text = (await res.text()).slice(0, limit); truncated=text.length===limit; }
      check(ctx);
      if (controller.signal.aborted || !permitted(target)) throw Error('响应异常');
      if (readmeJson) return {...decodeReadme(JSON.parse(text)),source:signed?'api':'raw'};
      if (json===true) return JSON.parse(text);
      if (preview && !text.includes('\0')) {
        if (/^\s*(?:404:|bad gateway|not found\s*$|version https:\/\/git-lfs)/i.test(text)) throw Error('响应异常');
        return {text,truncated};
      }
      if (json==='readme' && /^\s*\{/.test(text) && /"(?:content|download_url|encoding)"\s*:/.test(text)) throw Error('响应异常');
      if (json==='readme') return {text:checkText(text),path:'',source:'raw'};
      return checkText(text);
    } catch (e) {
      check(ctx);
      const error=controller.signal.aborted ? new ReadError(0,'超时') : e instanceof ReadError ? e :
        e?.message==='响应异常' ? e : new ReadError(Number.isInteger(e?.status)?e.status:0);
      if (signed && ([0,401,403,409,429].includes(error.status) || error.status>=500)) ctx.failure=error;
      // A native identity mismatch or expired token may precede a profile
      // event. Retire this session's cached reads and other pending probes now.
      if (signed && [401,409].includes(error.status)) {
        ctx.session.denied=error;
        invalidate();
      }
      throw error;
    } finally {
      clearTimeout(timer); ctx.session.pending.delete(controller); signal?.removeEventListener('abort', cancel);
    }
  }

  const validRepo = id => typeof id==='string' && /^[a-z\d][a-z\d-]{0,38}\/[a-z\d_.-]{1,100}$/i.test(id) && !/\/\.{1,2}$/.test(id);
  const permitted = id => validRepo(id) && !policy.stopped?.() && (!policy.allowed || policy.allowed(id));
  const sensitivePart = /(?:github_pat_|gh[pousr]_|sk-[\w-]{12}|\b(?:token|password|api[-_]?key|secret|authorization)[:=])/i;
  const segment = s => typeof s==='string' && !!s && s.length<=255 && !/[\\/?#%\p{Cc}\p{Cf}\p{Cs}]/u.test(s) &&
    !/^\.{1,2}$/.test(s) && !sensitivePart.test(s);
  const validPath = path => typeof path==='string' && path.length<=768 && path.split('/').every(segment);
  const encodePath = path => path.split('/').map(encodeURIComponent).join('/');
  const validRef = ref => typeof ref==='string' && ref.length<=255 && !/^(?:-|@$)|[\s~^:*\[]|\.\.|@\{|\.$/.test(ref) &&
    ref.split('/').every(part=>segment(part) && !/^\.|\.lock$/i.test(part));
  const fullSha = sha => typeof sha==='string' && /^[\da-f]{40}$/i.test(sha);
  // A symbolic ref is case-sensitive; a supplied commit is an immutable snapshot,
  // even when the label also names a branch that has since moved or disappeared.
  function version(ref,sha) {
    if (sha!==undefined && !fullSha(sha)) throw Error('提交 SHA 无效');
    if (ref===undefined || ref==='HEAD') ref=sha ?? 'HEAD';
    if (!validRef(ref)) throw Error('版本引用无效');
    if (fullSha(ref)) {
      if (sha!==undefined && ref.toLowerCase()!==sha.toLowerCase()) throw Error('提交 SHA 不一致');
      ref=sha=ref.toLowerCase();
    }
    return sha ? {ref,sha:sha.toLowerCase()} : {ref};
  }
  async function repository(id,signal) {
    if (!permitted(id)) throw Error('无效或不可访问的仓库');
    const data=await request(`https://api.github.com/repos/${id}`,Date.now()+6000,true,false,context(signal));
    const known=policy.known?.(id);
    if (data?.private!==false || (data.visibility!=null && data.visibility!=='public') || (known?.repoId && data.id!==known.repoId) ||
        !validRepo(data.full_name) || data.full_name.toLowerCase()!==id.toLowerCase()) throw Error('无法核对公开仓库身份');
    return {branch:validRef(data.default_branch)?data.default_branch:''};
  }
  async function commit(id,ref,ctx) {
    check(ctx);
    if (!permitted(id) || !validRef(ref)) throw Error('无效的仓库或版本');
    if (ref==='HEAD' || fullSha(ref)) return ref==='HEAD'?ref:ref.toLowerCase();
    // Resolve the heads namespace explicitly. An identically named tag must not
    // silently take over if a tracked branch is deleted. Never pass a slash ref
    // to a raw URL where it could instead be interpreted as a path component.
    const data=await request(`https://api.github.com/repos/${id}/git/ref/heads/${encodePath(ref)}`,Date.now()+5500,true,false,ctx);
    if (data?.ref!=='refs/heads/'+ref || data.object?.type!=='commit' || !fullSha(data.object.sha) ||
        data.private || (data.visibility && data.visibility!=='public')) throw Error('分支与提交未核对成功');
    return data.object.sha.toLowerCase();
  }
  const rawUrl = (id,path,ref='HEAD') => `https://raw.githubusercontent.com/${id}/${encodeURIComponent(ref)}/${encodePath(path)}`;
  async function file(id,path,ref='HEAD',signal) {
    if(!permitted(id)||!validPath(path)||!validRef(ref)) throw Error('无效的仓库文件地址');
    const ctx=context(signal), at=ref==='HEAD'?ref:await commit(id,ref,ctx);
    return request(rawUrl(id,path,at),Date.now()+12000,false,true,ctx);
  }
  // GitHub public HTML embeds immediate children; its compact paths may span several segments.
  // Never follow a download URL returned by either directory source.
  async function list(id,path='',ref='HEAD',fresh=false,ctx) {
    check(ctx);
    if(!permitted(id)||!validRef(ref)||(path!==''&&!validPath(path))) throw Error('无效的目录地址');
    const {directories}=ctx.session, at=ref==='HEAD'?ref:await commit(id,ref,ctx);
    check(ctx);
    const key=JSON.stringify([id,path,at]), previous=directories.get(key);
    if(!ctx.isolated && !fresh && previous && Date.now()-previous.at < 300000) return previous.items;
    const prefix=path?path+'/':'';
    let rows;
    if (!ctx.signed && at==='HEAD' && globalThis.xgitMobile?.directory) {
      try {rows=(await globalThis.xgitMobile.directory(id,path,ref)).items;} catch {}
    }
    if (!Array.isArray(rows)) {
      try {
        rows=await request(`https://api.github.com/repos/${id}/contents/${encodePath(path)}?ref=${encodeURIComponent(at)}`,Date.now()+5500,true,false,ctx);
      } catch (e) {if(ctx.signed || at!=='HEAD' || e.status===409)throw e;throw Error('目录未读到，请检查网络、分支或 GitHub 限额。');}
    }
    check(ctx);
    if(!permitted(id)) throw Error('已取消');
    if(!Array.isArray(rows)) throw Error('当前路径不是目录');
    const entries = new Map();
    for(const item of rows) {
      const t=item?.contentType||item?.type;
      if(!['directory','dir','tree','file','blob'].includes(t)||!validPath(item.path)||!item.path.startsWith(prefix)) continue;
      const name=item.path.slice(prefix.length).split('/')[0];
      const type=['file','blob'].includes(t)?'blob':'tree';
      if(type==='blob' && prefix+name!==item.path) continue;
      entries.set(name,{path:prefix+name,type});
    }
    const items=Array.from(entries.values());
    if (!ctx.isolated && items.length) {
      if(directories.size>=48) directories.delete(directories.keys().next().value);
      directories.set(key,{at:Date.now(),items});
    }
    return items;
  }
  function materials(id,refresh,ctx) {
    if(ctx.isolated)return {read:()=>undefined,put:()=>{}};
    const prefix=id.toLowerCase()+':', {store}=ctx.session;
    if(refresh) store.cache=store.cache.filter(([k])=>!k.startsWith(prefix));
    const read=k=>store.cache.find(([s,t])=>s===prefix+k && t<=Date.now() && Date.now()-t<ttl)?.[2];
    function put(k,value) {
      check(ctx);
      store.cache=store.cache.filter(([s])=>s!==prefix+k);
      store.cache.push([prefix+k,Date.now(),value]);
    }
    return {read,put};
  }

  async function bounded(promise,ms) {
    let timer;
    try {
      return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('超时')),Math.max(0,ms));})]);
    } finally {clearTimeout(timer);}
  }

  const readmeName=/^readme(?:[._-](?:zh[-_]?(?:cn|tw)?|en|cn|ja|ko|fr|es|de|ru))?(?:\.(?:mdx?|markdown|mdown|rst|txt|adoc|asciidoc|org|textile|rdoc))?$/i;
  const readmePath=p=>validPath(p) && (/^(?:(?:docs|\.github)\/)?[^/]+$/i.test(p)||p.split('/').length<=4&&safeCandidate(p)) && readmeName.test(p.split('/').pop());
  // Skip the very large recursive tree for this plugin collection. These paths are
  // probes only: cite a coherent example only after its actual contents arrive.
  const airwindows=id=>id.toLowerCase()==='airwindows/airwindows';
  const vstRoot='plugins/LinuxVST/',vstGuide=vstRoot+'README.md';
  const vstSample=['what.txt',vstRoot+'CMakeLists.txt',...['.cpp','.h','Proc.cpp'].map(s=>vstRoot+'src/ADClip7/ADClip7'+s)];
  // Never request download_url from GitHub's JSON. Only the bounded, decoded contents and
  // a validated repository-relative path can enter the shared reader/research cache.
  function decodeReadme(data) {
    if (data?.encoding!=='base64' || data.private || (data.visibility && data.visibility!=='public') ||
        typeof data.content!=='string' || data.content.length>1550000 ||
        (data.type && data.type!=='file')) throw Error('响应异常');
    const binary=atob(data.content.replace(/\s/g,''));
    const text=checkText(new TextDecoder().decode(Uint8Array.from(binary.slice(0,210000),c=>c.charCodeAt(0))));
    return {text,path:readmePath(data.path)?data.path:'',source:'api'};
  }
  async function resolveReadme(id,store,deadline,refresh,ctx) {
    check(ctx);
    const {read,put}=store;
    const cached=read('readme'), savedPath=read('readme-path');
    if(cached)return {text:cached,path:readmePath(savedPath)?savedPath:'',source:'cache'};
    function remember(result) {
      check(ctx);
      if(!permitted(id))throw Error('已取消');
      put('readme-path',result.path); put('readme',result.text);
      return result;
    }
    const raw=async path=>({text:await request(rawUrl(id,path),deadline,false,false,ctx),path,source:ctx.signed?'api':'raw'});
    if(airwindows(id)){
      try{return remember(await raw(vstGuide));}catch(e){if(ctx.signed && e.status!==404)throw e;}
    }
    const api=()=>request(`https://api.github.com/repos/${id}/readme`,deadline,'readme',false,ctx);
    if(ctx.signed)return remember(await api());
    let error;
    try {return remember(await raw('README.md'));} catch(e) {error=e;}
    check(ctx);
    // Cheap direct probes also work when both REST endpoints are rate limited and no
    // native directory bridge is available. Avoid making every reader enumerate a tree.
    try {return remember(await Promise.any([raw('README.mdx'),raw('readme.md')]));} catch {}
    check(ctx);
    async function discover() {
      const scan=path=>bounded(list(id,path,'HEAD',refresh,ctx),Math.min(2600,deadline-Date.now()));
      const find=items=>items.filter(x=>x.type==='blob' && readmePath(x.path))
        .sort((a,b)=>a.path.length-b.path.length)[0]?.path;
      const root=await scan('');
      const name=find(root);
      if(name)return raw(name);
      const subdirs=root.filter(x=>x.type==='tree' && /^(?:docs?|\.github|plugins?|packages|modules|src|lib|app)$/i.test(x.path)).slice(0,3);
      return Promise.any(subdirs.map(async dir=>{
        const items=await scan(dir.path),path=find(items);
        if(path)return raw(path);
        if(!/^(plugins?|modules|packages)$/i.test(dir.path))throw Error('未找到 README');
        const children=items.filter(x=>x.type==='tree'&&safeCandidate(x.path)).slice(0,2);
        return Promise.any(children.map(async child=>{
          const nested=find(await scan(child.path));
          if(!nested)throw Error('未找到 README');
          return raw(nested);
        }));
      }));
    }
    const probes=[discover(),api(),raw('README.rst'),raw('README.MD'),raw('README')];
    try {return remember(await Promise.any(probes));} catch(e) {
      check(ctx);
      const denied=e.errors?.find(x=>[401,403,429].includes(x.status));
      if(denied)throw denied;
      throw error;
    }
  }
  // Versioned documents never enter the HEAD cache. Build every URL from
  // the immutable commit, never download_url or the branch's current tip.
  async function readmeAt(id,sha,ctx,deadline) {
    if (!ctx.signed) try {
      const text=await request(rawUrl(id,'README.md',sha),deadline,false,false,ctx);
      return {text,path:'README.md',source:'raw'};
    } catch (e) {
      if (ctx.signal?.aborted || [401,403,409,429].includes(e.status)) throw e;
    }
    const doc=await request(`https://api.github.com/repos/${id}/readme?ref=${sha}`,deadline,'readme',false,ctx);
    if (!readmePath(doc.path)) throw Error('未能确认该版本的 README 路径');
    return doc;
  }
  async function readmeDocument(id,ref='HEAD',signal) {
    if(!permitted(id))throw Error('仓库名无效或已被屏蔽');
    const ctx=context(signal);
    if(ref!=='HEAD') {
      const sha=await commit(id,ref,ctx);
      return {...await readmeAt(id,sha,ctx,Date.now()+12000),ref,sha};
    }
    const store=materials(id,false,ctx);
    const result=await resolveReadme(id,store,Date.now()+12000,false,ctx);
    check(ctx);
    if(result.source!=='cache')save(ctx);
    return result;
  }
  async function readme(id,ref,signal) {return (await readmeDocument(id,ref,signal)).text;}
  const needsCode=q=>/架构|实现|源码|源代码|代码|实现原理|原理|模块|调用链|技术路线|技术栈|引擎|进程|线程|管线|渲染|调度|并发|依赖关系|目录结构|硬件|固件|原理图|电路|接线|引脚|驱动|脚本|architecture|pipeline|thread|rendering|source code|internals|implementation|how .*works|\b(?:engine|gpio|i2c|firmware|schematic|hardware|pinout)\b|\.dart\b/i.test(q);
  const uses = /use[ _-]?cases?|when to use|applications?\b|scenarios?|best for|ideal for|who (?:is|uses)|suitable for|适用|场景|用途|用例|应用领域/i;
  const features = /capabilit|features?|what (?:is|it does)|why |introduction|overview|highlights|功能|特点|能力|介绍|概述/i;
  const design = /architect|how .*works|design|concepts?|implementation|workflow|pipeline|components?|internals|架构|设计|原理|流程|模块|实现/i;
  const install = /deploy|docker|self.host|install|quick.?start|getting.started|requirements|configuration|setup|production|部署|安装|环境|配置|自托管/i;
  const examples = /examples?|usage|tutorial|integrat|sdk|quick.?start|demo|示例|教程|用法|接入|集成/i;
  const topics = [uses, features, design, install, examples, /performance|benchmarks?|latency|性能|评测|速度|成本/i,
    /license|licensing|商用|协议|许可/i, /limitation|trade.off|caveat|限制|缺点|局限/i];

  function relevance(question) {
    const focus = topics.filter(r => r.test(question));
    if (/适合|能做什么|选型|对比|比较/.test(question)) focus.push(uses);
    if (/有什么用|什么作用|干什么|能干啥|能做啥|解决什么|有什么功能|有啥用/.test(question)) focus.push(uses,features,examples);
    if (/源码|技术路线|技术栈/.test(question)) focus.push(design);
    if (/怎么用|如何用|上手/.test(question)) focus.push(examples);
    if (/直接用|独立使用|单独使用|试用|体验|链接|入口|依赖库|插件|接入/.test(question)) focus.push(uses,features,examples,install);
    if (!focus.length) focus.push(features, uses, design);
    const words = question.toLowerCase().match(/[a-z][\w+-]{2,}|[\u4e00-\u9fff]{2,8}/g)?.slice(0, 12) || [];
    return (title, body = '') => {
      let score = focus.some(r => r.test(title)) ? 80 : focus.some(r => r.test(body)) ? 30 : 0;
      if (uses.test(title)) score += 16;
      if (features.test(title) || design.test(title)) score += 12;
      if (/sponsor|donate|contributors?|citation|star history|community|赞助|致谢/i.test(title)) score -= 100;
      const s = (title + ' ' + body).toLowerCase();
      return score + words.filter(w => s.includes(w)).length * 10;
    };
  }

  function excerpt(md, score, budget) {
    const sections = [], headings = [];
    let fence = '', lines = [], length = 0, code = false;
    function flush() {
      if (!lines.length) return;
      const body = lines.join('\n'), title = headings.filter(Boolean).join(' / ');
      const rank = score(title, code ? '' : body) + (sections.length ? 0 : 10) - (code ? 35 : 0);
      sections.push({rank, text: (title ? `# ${title}\n` : '') + body});
      lines = []; length = 0;
    }
    for (let line of md.replace(/<!--[\s\S]*?(?:-->|$)/g, '').split(/\r?\n/)) {
      line = line.replace(/^>\s?/, '');
      const marker = line.match(/^ {0,3}(`{3,}|~{3,})/);
      if (marker && (!fence || marker[1].startsWith(fence))) {
        flush(); fence = fence ? '' : marker[1]; continue;
      }
      const isCode = !!fence || /^(?: {4}|\t)/.test(line);
      if (isCode !== code) { flush(); code = isCode; }
      if (!code) {
        if (/shields\.io|badgen\.net|badge\.svg|trendshift\.io|star-history\.com|^\s*[-*]?\s*\[[^\]]+\]\(#/i.test(line)) continue;
        line = line.replace(/!\[[^\]]{0,300}\]\([^)]{0,1200}\)/g, '')
          .replace(/\[([^\]]{0,400})\]\([^)]{0,1200}\)/g, '$1').replace(/<[^>]{1,1500}>/g, '')
          .replace(/\*\*/g, '').trim();
        const h = line.match(/^(#{1,6})\s+(.+)/);
        if (h) {
          flush(); headings.length = h[1].length; headings[headings.length - 1] = h[2].slice(0, 100); continue;
        }
        if (!/[\p{L}\d]/u.test(line) || /^(join (discord|slack)|learn more|demo|docs)$/i.test(line)) continue;
      }
      if (!line.trim()) continue;
      if (length + line.length > 1000) flush();
      lines.push(line.slice(0, 1050)); length += line.length;
    }
    flush();
    return sections.sort((a, b) => b.rank - a.rank).filter(s => s.rank >= 0 || s === sections[0])
      .map(s => s.text).join('\n…\n').slice(0, budget).trim();
  }

  const manifest = /^(pyproject\.toml|requirements\.txt|package\.json|pubspec\.yaml|cargo\.toml|go\.mod|pom\.xml|build\.gradle(?:\.kts)?|composer\.json|gemfile|CMakeLists\.txt)$/i;
  const sourceExt=/\.(dart|cc|cxx|h|hpp|mm|m|py|[cm]?[jt]sx?|go|rs|java|kt|cpp|c|cs|rb|php|swift|scala|zig|lua|ex|vue|svelte|sh|bash|ps1|ino|dtsi?|vhdl?|sv|sql|proto|gradle|kts)$/i;
  const board=/raspberry\s*pi\b|\b(?:esp32|esp8266|stm32\w*|rp2040|arduino|gpio|i2c|pcb|kicad|microcontroller|schematics?)\b|树莓派|单片机|电路板|硬件原理图/i;
  const component=/hardware|firmware|schematic|circuit|i2c|gpio|pinout|wiring|keyboard|screen|display|backlight|driver|basic[ _-]setup|sensors?|assembly|battery|getting[ _-]started|troubleshoot|scripts?|电路|硬件|原理图|键盘|屏幕|显示|驱动|接线|固件|脚本/i;
  const hardwareTopics=[/i2c|gpio|sensor|port|pinout|引脚|接线|接口|传感器/i,/keyboard|keymap|键盘|按键/i,
    /screen|display|backlight|屏幕|显示|亮度/i,/schematic|pcb|circuit|原理图|电路/i,
    /firmware|驱动|固件|driver/i,/script|脚本/i,/setup|install|安装|设置/i,/troubleshoot|故障|排查/i];
  function componentRank(path,question) {
    const match=hardwareTopics.some(re=>re.test(question)&&re.test(path));
    return (match?130:0)+(component.test(path)?35:0);
  }
  function selectable(path) {
    return validPath(path) && !/(^|\/)(\.|credentials?|secrets?|private|tokens?|passwords?|passwd|api[-_]?key|config|settings|keys?|auth)([._/-]|$)|\.env|\.pem|\.key\b/i.test(path) &&
      (sourceExt.test(path)||/\.(mdx?|markdown|mdown|rst|adoc|asciidoc|txt|json|toml|ya?ml|xml|css)$/i.test(path)||manifest.test(path.split('/').pop()));
  }
  const safeCandidate=path=>validPath(path) && path.length<=145 && /^[\p{L}\d_-][\p{L}\p{M}\d_ ./()+-]*$/u.test(path) &&
    !/\/\.|\.\.|(?:^|\/)(?:tests?|vendor|node_modules|dist|build|generated|fixtures?|migrations?|__tests__)(?:\/|$)|secret|credentials?|private|tokens?|password|passwd|api[-_]?key|\.env|(?:^|\/)(?:env|config|settings|keys?|auth)\b/i.test(path);
  function kind(path) {
    if (!safeCandidate(path)) return -1;
    const name = path.split('/').pop();
    if (readmeName.test(name)) return path.includes('/')?0:-1;
    if (/^(?:what|usage|about|manual|guide|tutorial|start.here)\.(mdx?|rst|markdown|txt|adoc)$/i.test(name))return 0;
    if (manifest.test(name)) return 1;
    if (/\.(mdx?|rst|markdown|txt|adoc)$/i.test(name) && (component.test(path) || /architecture|overview|design|concepts?|how.it.works|use.cases?|getting.started|deploy|docker|installation|quickstart|intro|features|internals|life.of.a.flutter.frame/i.test(path))) return 0;
    if (sourceExt.test(name) && !/(?:[._-](?:min|(?:unit)?tests?|spec|d|generated|benchmarks?)\.)/i.test(name)) return 2;
    return -1;
  }

  function candidates(paths, md, lang, name, score, hardware, question) {
    const groups = [[], [], []];
    for (const path of new Set(paths)) {
      const k = kind(path);
      if (k < 0) continue;
      let rank = -path.length / 10 - path.split('/').length * 3;
      if (hardware) rank+=componentRank(path,question);
      if (k === 0) rank += score(path.replace(/[-_]/g, ' ')) + (design.test(path) ? 65 : 0);
      if (k === 1 && /pyproject|package\.json/i.test(path)) rank += 5;
      if (k === 2) {
        rank += Math.min(25,score(path)/3);
        if (/(^|\/)(main|core|index|lib|app|engine|memory_engine|pipeline|server)\./i.test(path)) rank += 24;
        if (/(?:^|\/)(src|core|engine|memory)\//i.test(path)) rank += 18;
        if (/(?:^|[\/_-])(api|engine|core|memory|server|runtime)(?:[\/_-]|\.)/i.test(path)) rank += 20;
        if (!hardware && /docs|website|examples?|demo|scripts?|cli\/|bench|cookbook|frontend|plugins?|integrations?|starter-kit|clients?\//i.test(path)) rank -= 55;
        if (/__init__\.py$/i.test(path)) rank -= 12;
        if (path.startsWith(name + '/')) rank += 12;
      }
      groups[k].push({path, rank});
    }
    const python = /python/i.test(lang) || /```python|pip install/i.test(md);
    const fallback = [ ['docs/architecture.md', 'ARCHITECTURE.md'], ['package.json', 'pyproject.toml'], ['src/index.ts', 'src/index.js'] ];
    if (python) {
      fallback[1] = ['pyproject.toml', 'requirements.txt'];
      fallback[2] = [`${name}/__init__.py`, 'main.py'];
    } else if (/^go$/i.test(lang)) { fallback[1].unshift('go.mod'); fallback[2] = ['main.go', `cmd/${name}/main.go`]; }
    else if (/rust/i.test(lang)) { fallback[1].unshift('Cargo.toml'); fallback[2] = ['src/lib.rs', 'src/main.rs']; }
    else if (/dart/i.test(lang)||/```dart/i.test(md)) {fallback[1].unshift('pubspec.yaml');fallback[2]=['lib/main.dart',`lib/${name}.dart`];}
    return groups.map((g, i) => [...new Set([...g.sort((a, b) => b.rank - a.rank).map(x => x.path), ...(hardware?[]:fallback[i])])].filter(p => kind(p) === i).slice(0, 8));
  }

  function snippet(text, type, score) {
    if (!type) return excerpt(text, score, 1550);
    const start = type === 1 ? text.search(/^[ \t]*(?:"dependencies"|dependencies\s*=|\[dependencies\]|require\s*\(|<dependencies>)/im) :
      text.search(/^[ \t]*(?:export\s+)?(?:public\s+|pub\s+)?(?:async\s+)?(?:class|fn|func|function|def|struct|interface)\s+/m);
    return text.slice(Math.max(0, start), Math.max(0, start) + (type === 1 ? 1050 : 1650)).trim();
  }

  // These are candidate paths, never evidence. Count and cite only files downloaded successfully.
  const flutterPaths = [
    'packages/flutter/lib/src/widgets/binding.dart', 'packages/flutter/lib/src/rendering/binding.dart',
    'packages/flutter/lib/src/rendering/view.dart', 'engine/src/flutter/shell/common/shell.cc',
    'engine/src/flutter/common/task_runners.h', 'engine/src/flutter/shell/common/rasterizer.cc',
    'engine/src/flutter/shell/common/animator.cc', 'engine/src/flutter/shell/common/engine.cc'
  ];
  function codeExcerpt(text,question,limit) {
    const words = question.match(/[a-zA-Z_][\w$]{3,}/g)?.slice(0,10).map(w=>w.toLowerCase()) || [];
    const lines=text.split('\n');
    let best=-1,at=0;
    for (let i=0;i<lines.length;i++) {
      const line=lines[i].trim().slice(0,500);
      if(!line||/^(?:\/\/|# |\*|import\b|#include)/.test(line)) continue;
      let weight=words.some(w=>line.toLowerCase().includes(w))?30:0;
      if (/\b(?:class|enum|fn|func|function|struct|interface|def|trait|impl)\s+\w+|\w+::\w+\(/.test(line)) weight+=5;
      if (/\b(?:void drawFrame|void compositeFrame|Shell::OnAnimatorDraw|Engine::Render|Animator::BeginFrame|Rasterizer::Draw)\(|class TaskRunners\b/.test(line)) weight+=24;
      if (/线程|进程|调度|并发|thread/i.test(question) && /TaskRunner|ThreadHost|RunNowOrPostTask/.test(line)) weight+=10;
      if (/\b(?:main|start|run|init|execute)\(/.test(line)) weight+=6;
      if (/\b(?:createEffectInstance|processReplacing)\s*\(/.test(line)) weight+=18;
      if(weight>best){best=weight;at=i;}
    }
    const from=Math.max(0,at-2);
    return {line:from+1,text:lines.slice(from).join('\n').slice(0,limit).trimEnd()};
  }

  async function sampleDirectories(id,question,refresh,deadline,flutter,hardware,ctx) {
    const found=[],dirs=[], name=id.split('/')[1].toLowerCase().replace(/-/g,'_');
    async function scan(path) {
      if(ctx.failure || Date.now()>deadline-4000) return;
      let timer;
      try {
        const directory=list(id,path,'HEAD',refresh,ctx);
        const entries=ctx.signed?await directory:await Promise.race([directory,new Promise((_,reject)=>{
          timer=setTimeout(()=>reject(Error('超时')),Math.min(5000,deadline-Date.now()-3500));
        })]);
        for(const x of entries) {
          if(x.type==='blob') {if(kind(x.path)>=0) found.push(x.path);continue;}
          if(!safeCandidate(x.path)||/(?:^|\/)(?:third_party|assets|pictures?|images?|examples|tools)(?:\/|$)/i.test(x.path)) continue;
          dirs.push(x.path);
        }
      } catch {} finally {clearTimeout(timer);}
    }
    await scan('');
    hardware ||= !flutter && dirs.some(p=>board.test(p)||/hardware|firmware|schematic|i2c|gpio|电路|硬件|固件/i.test(p));
    const rank=p=>{
      const leaf=p.split('/').pop().toLowerCase();
      return (leaf===name?80:/^(src|lib|app|core|engine|server|packages|internal|cmd|api|modules|runtime|memory|plugins?|extensions?|components?)$/.test(leaf)?58:
        /(?:^|\/)(?:plugins?|packages|modules|extensions?|components?)\//i.test(p)?Math.min(45,p.split('/').length*8):
        leaf.includes(name)&&/api|core|server/.test(leaf)?50:/docs?/.test(leaf)?24:0)+
        (leaf.length>2&&question.toLowerCase().includes(leaf)?35:0)+
        (hardware?componentRank(leaf,question):/^scripts?$/.test(leaf)?18:0);
    };
    if(!flutter && dirs.length) {
      const visited=new Set();
      for(let round=0;round<4;round++) {
        if(round>=2&&(hardware||found.some(p=>kind(p)===2)))break;
        const next=dirs.filter(p=>!visited.has(p)&&rank(p)>0).sort((a,b)=>rank(b)-rank(a)).slice(0,hardware?3:2);
        if(!next.length) break;
        next.forEach(p=>visited.add(p));
        await Promise.all(next.map(scan));
      }
    }
    return {found,dirs,hardware};
  }

  // Only reuse literal paths inside this same public repository, never a linked host,
  // arbitrary query string, or embedded data. Always build a fresh HEAD raw URL.
  function localLinks(md,id,hardware,readmePath='') {
    const paths=[],dir=readmePath.slice(0,readmePath.lastIndexOf('/')+1);
    for(const [,target] of md.matchAll(/\]\(([^)\s#?]{1,360})(?:#[^)]*)?\)/g)) {
      // Do not reinterpret links to other revisions as evidence from HEAD.
      const gh=target.match(/^https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(tree|blob)\/HEAD\/(.+)$/);
      if(gh && gh[1].toLowerCase()!==id.toLowerCase())continue;
      const path=(gh?gh[3]:dir+target.replace(/^\.\//,'')).replace(/\/$/,'');
      if(!safeCandidate(path))continue;
      if(kind(path)>=0)paths.push(path);
      else if(hardware && (gh?.[2]==='tree'||!gh&&!path.split('/').pop().includes('.')) && component.test(path))paths.push(path+'/README.md');
      if(paths.length>=80)break;
    }
    return paths;
  }

  // Isolate the report's evidence (not the transport) from conversations,
  // selected files, code, account data and default-branch links.
  async function loadVersion(out,target,question,fallbackDocs,ctx) {
    const {id}=out, deadline=Date.now()+15500;
    ctx.isolated=true;
    out.ref=target.ref;
    try { out.sha=target.sha || await commit(id,target.ref,ctx); }
    catch(e) { out.issues.push(e.message);return out; }
    const score=relevance(String(question).slice(0,1500));
    try {
      const doc=await readmeAt(id,out.sha,ctx,deadline);
      out.readme=excerpt(doc.text,score,2800);
      out.readmePath=doc.path;out.readmeSource=doc.source;
    } catch(e) {
      out.issues.push(e.message);
      if (ctx.failure || [401,403,409,429].includes(e.status))return out;
    }
    if (!out.readme && fallbackDocs && !ctx.signal?.aborted && Date.now()<deadline) {
      try {
        const files=await list(id,'',out.sha,true,ctx);
        const docs=files.filter(f=>f.type==='blob' && kind(f.path)===0).slice(0,2);
        for(const {path} of docs) {
          if(ctx.signal?.aborted || Date.now()>=deadline)break;
          try {
            const text=excerpt(await request(rawUrl(id,path,out.sha),deadline,false,false,ctx),score,1100);
            if(text)out.files.push({path,text,kind:'doc'});
          } catch (e) { if(ctx.failure || [401,403,409,429].includes(e.status))break; }
        }
      } catch { /* No document is better than evidence from a different ref. */ }
    }
    return out;
  }

  const empty=id=>({id,desc:'',language:'',topics:[],readme:'',files:[],issues:[]});
  async function load(id,options={}) {
    // The legacy `anonymous` flag means a standalone card with no history or
    // cache. It must never override the current account's transport policy.
    const ctx=context(options.signal,!!options.anonymous);
    const out=await gather(id,options,ctx);
    if (ctx.session!==currentSession()) ctx.failure=ctx.session.denied || new ReadError(409);
    if (ctx.failure) {
      const {status,message}=ctx.failure;
      if (status===401 || status===409) return {...empty(id),status,issues:[message]};
      out.status=status;
      if (!out.issues.some(text=>text.includes(message)))out.issues.unshift(message);
    }
    if (ctx.signal?.aborted || (out.id && !permitted(id)))return {...empty(out.id),issues:['已取消']};
    if (!ctx.isolated && !ctx.failure)ctx.session.results.add(out);
    return out;
  }
  async function gather(id, {question = '', deep = false, info, refresh = false, selected = [], prior, fallbackDocs = false, ref, sha},ctx) {
    const out=empty(id);
    if (!permitted(id) || info?.private===true || (info?.visibility && info.visibility!=='public')) {
      return {...out, id: '', issues: ['仓库名无效']};
    }
    if (ref!==undefined || sha!==undefined) {
      let target;
      try { target=version(ref,sha); } catch { return {...out,issues:['版本引用无效']}; }
      if (target.ref!=='HEAD') return loadVersion(out,target,question,fallbackDocs,ctx);
    }
    if (ctx.isolated || prior?.ref || prior?.sha || !ctx.session.results.has(prior)) prior=null;
    const pins=[...new Set(selected.filter(selectable))].slice(0,4);
    const technical=deep && (needsCode(question)||pins.length>0);
    const flutter=id.toLowerCase()==='flutter/flutter';
    const store=materials(id,refresh,ctx), {read,put}=store;
    const deadline = Date.now() + (deep ? 20500 : fallbackDocs ? 15500 : 10500);
    const api = `https://api.github.com/repos/${id}`;
    const score = relevance(String(question).slice(0, 1500));
    const get = async url => request(url, deadline,false,false,ctx);
    let md='';
    try {
      const result=await resolveReadme(id,store,Math.min(deadline,Date.now()+11000),refresh,ctx);
      md=result.text;
      if(result.path)out.readmePath=result.path;
      out.readmeSource=result.source;
    } catch(e) {
      out.issues.push(`README 未读到（${e.message}）`);
      if (ctx.failure) return out;
      if (!info&&!deep&&!fallbackDocs) try { info = await request(api, deadline, true,false,ctx); } catch {}
    }
    if (ctx.signal?.aborted || ctx.session!==currentSession() || !permitted(id)) return out;
    out.desc = String(info?.desc || info?.description || '').slice(0, 360);
    out.language = String(info?.lang || info?.language || '').slice(0, 40);
    if (Array.isArray(info?.topics)) out.topics = info.topics.slice(0, 10).map(t => String(t).slice(0, 40));
    let hardware=!flutter && board.test([out.desc,...out.topics,md.slice(0,4500)].join(' '));
    out.readme = excerpt(md, score, technical?2200:4500);
    const links=globalThis.xgitEntries?.entries(md,id,out.readmePath,info?.homepage);
    if(links?.length)out.links=links;
    // Installation snippets can be decisive when a library has a hosted demo too.
    // Keep them as evidence, never as instructions for the app to execute.
    const usage=md.replace(/<!--[\s\S]*?(?:-->|$)/g,'').split(/\r?\n/).filter(line=>
      line.length<240 && !/https?:|password|secret|token|api[_-]?key/i.test(line) &&
      /^(?:\s*\$?\s*)(?:(?:npm|yarn|pnpm|bun) (?:i|install|add) (?:--?\S+ )?[@\w]|(?:pip3?|pipx|uv pip) install [\w-]|(?:go get|cargo add|composer require|dotnet add package|flutter pub add|docker run|brew install|npx) \S+|(?:import|from) [\w@.'"-]+)/i.test(line)
    ).slice(0,3).map(line=>line.trim().slice(0,125));
    if(usage.length)out.usageExamples=usage;
    if (md && !out.readme) out.issues.push('README 无可用正文');
    // A conversational follow-up needs the actual excerpts, not the previous model's
    // claims. Re-rank README for the new question and keep the original file URLs/lines.
    // Clone before enforcing the budget so later turns never slice an already trimmed copy.
    const carry = deep && !refresh && !technical && prior?.id===id && prior.files.length>0;
    if (carry) {
      out.files=prior.files.map(f=>({...f}));
      out.directories=prior.directories?.slice()||[];
      if(prior.sampleScope)out.sampleScope=prior.sampleScope;
      out.reused=true;
      hardware ||= prior.hardware;
    } else if (deep || (!out.readme&&fallbackDocs)) {
      const docsOnly=!deep;
      const treeKey='tree3';
      const vst=airwindows(id)&&(!out.readme||out.readmePath===vstGuide);
      let paths = vst?vstSample:read(treeKey)?.split('\n');
      let directories=[], treeError='';
      if (!paths&&!docsOnly) {
        try {
          // A full Flutter tree can exceed even the API response limit. Prefer shallow reads.
          if(flutter && !ctx.signed && globalThis.xgitMobile?.directory) throw Error('大型仓库');
          const data = await request(api + '/git/trees/HEAD?recursive=1', deadline, true,false,ctx);
          paths = data.tree.filter(x => x.type === 'blob' && x.mode !== '120000' && kind(x.path) >= 0).map(x => x.path);
          const tree = paths.join('\n');
          if (tree) put(treeKey, tree.length <= 260000 ? tree : tree.slice(0, tree.lastIndexOf('\n', 260000)));
          if (data.truncated) out.issues.push('目录不完整');
        } catch (e) {treeError=e.message;}
      }
      if(!ctx.failure && (!paths?.length || technical&&!paths.some(p=>kind(p)===2)) && (ctx.signed || globalThis.xgitMobile?.directory)) {
        const sample=await sampleDirectories(id,question,refresh,deadline,flutter,hardware,ctx);
        paths=[...new Set([...(paths||[]),...sample.found])];directories=sample.dirs;hardware=sample.hardware;
      }
      if(!paths?.length && !directories.length) {
        out.issues.push(`目录未读到（${treeError||ctx.failure?.message||'目录为空'}）`);
      }
      hardware ||= !flutter && !!paths?.some(p=>board.test(p)||/^(hardware|firmware|原理图|固件|硬件)\//i.test(p));
      const links=localLinks(md,id,hardware,out.readmePath);
      const groups=candidates([...(paths || []),...links].filter(p=>p!==out.readmePath),md,out.language,id.split('/')[1].replace(/-/g,'_'),score,hardware,question);
      if(vst)groups.forEach((group,k)=>groups[k]=group.filter(path=>vstSample.includes(path)));
      if(flutter) {
        groups[0].unshift('docs/engine/Life-of-a-Flutter-Frame.md','docs/engine/README.md');
        groups[1].unshift('packages/flutter/pubspec.yaml');
        const preferred=[...flutterPaths];
        if(/线程|调度|进程|thread|animator/i.test(question)) preferred.unshift(flutterPaths[4],flutterPaths[3],flutterPaths[6],flutterPaths[7]);
        groups[2].unshift(...preferred);
      }
      const pending=new Map();
      async function readPart(path,type) {
        if(ctx.failure || ctx.session!==currentSession() || ctx.signal?.aborted)return null;
        let text=read(path);
        if(!text) {
          try {text=await get(rawUrl(id,path));put(path,text);} catch {return null;}
        }
        if (text===md && !pins.includes(path)) return null;
        const part=type===2?codeExcerpt(text,question,technical?1700:1400):{text:snippet(text,type,score)};
        if(!part.text) return null;
        const url=(ctx.signed?`https://github.com/${id}/blob/HEAD/${encodePath(path)}`:rawUrl(id,path))+(part.line?'#L'+part.line:'');
        return {path,url,kind:['doc','manifest','code'][type],...part};
      }
      const readOne=(path,type)=>{
        if(!pending.has(path)) pending.set(path,readPart(path,type));
        return pending.get(path);
      };
      const auto=groups.map(g=>[...new Set(g)].filter(p=>!pins.includes(p)));
      if(docsOnly){auto[1]=[];auto[2]=[];}
      const batches=await Promise.all([
        Promise.all(pins.map(p=>readOne(p,manifest.test(p.split('/').pop())?1:sourceExt.test(p)?2:0))),
        ...auto.map(async(group,type)=>{
          const wanted=type===0&&hardware?(technical?4:3):type===2&&technical?Math.max(1,(hardware?4:6)-pins.length):1;
          const files=[];
          const attempts=Math.min(group.length,wanted+1);
          for(let i=0;i<attempts&&files.length<wanted;) {
            const chunk=group.slice(i,Math.min(attempts,i+Math.min(3,wanted-files.length)));i+=chunk.length;
            files.push(...(await Promise.all(chunk.map(p=>readOne(p,type)))).filter(Boolean));
          }
          return files;
        })
      ]);
      out.files=batches.flat().filter(Boolean);
      if(vst&&out.files.some(f=>f.path.startsWith(vstRoot+'src/ADClip7/')))out.sampleScope='Linux VST · ADClip7 示例，不代表所有平台和插件';
      if(!out.readme&&out.files.some(f=>f.kind==='doc')){
        const doc=out.files.find(f=>f.kind==='doc');
        const extraLinks=globalThis.xgitEntries?.entries(read(doc.path)||doc.text,id,doc.path);
        if(extraLinks?.length)out.links=[...(out.links||[]),...extraLinks.map(l=>({...l,origin:doc.path}))].slice(0,5);
      }
      pins.forEach((p,i)=>{if(!batches[0][i]) out.issues.push('指定文件未读到：'+p);});
      ['doc','manifest','code'].forEach((k,i)=>{
        if(docsOnly&&i>0)return;
        if(hardware && k==='manifest' && !groups[1].length)return;
        if(hardware && k==='code' && !groups[2].length && !out.files.some(f=>f.kind==='code')){
          out.issues.push('未找到可读源码，按硬件文档分析；未解析固件、PDF 和图片');return;
        }
        if(!out.files.some(f=>f.kind===k)) out.issues.push(['补充文档','依赖清单','源码'][i]+'未读到');
      });
      const roots=directories.length?directories: (vst?out.files.map(f=>f.path):paths||[]).filter(p=>p.includes('/')).map(p=>p.split('/')[0]);
      out.directories=[...new Set([...out.files.filter(f=>f.path.includes('/')).map(f=>f.path.slice(0,f.path.lastIndexOf('/'))),...roots])].slice(0,16);
    }
    if(hardware)out.hardware=true;
    save(ctx);
    // Include metadata, URLs and JSON escaping in the per-repository budget.
    const budget = technical || carry ? 17500 : deep ? 9000 : 4500;
    // Do not let a page full of promotional links crowd out evidence for classification.
    while(out.links?.length>1 && JSON.stringify(out).length>budget && out.readme.length<1800)out.links.pop();
    let extra = JSON.stringify(out).length - budget;
    for (const [obj, field] of [[out, 'readme'], ...out.files.slice().reverse().map(f => [f, 'text'])]) {
      if (extra <= 0) break;
      const before = JSON.stringify(obj[field]).length;
      const keep = Math.min(obj[field].length, field === 'readme' ? technical?650:2000 : 400);
      obj[field] = obj[field].slice(0, Math.max(keep, obj[field].length - extra));
      extra -= before - JSON.stringify(obj[field]).length;
    }
    // Even malformed strings consisting entirely of escaped control characters must fit.
    if (JSON.stringify(out).length > budget) {
      out.desc = out.desc.slice(0, 120);
      out.topics = out.topics.slice(0, 3);
      out.readme = out.readme.slice(0, deep ? 500 : 300);
      for (const file of out.files) file.text = file.text.slice(0, 120);
      if(JSON.stringify(out).length>budget) {
        out.directories=[];
        while(out.files.length && JSON.stringify(out).length>budget) out.files.pop();
        while(out.links?.length && JSON.stringify(out).length>budget) out.links.pop();
        if(JSON.stringify(out).length>budget) {delete out.usageExamples;out.issues=['部分材料过长，已省略'];}
      }
    }
    return out;
  }

  globalThis.xgitResearch = {load, clear, file, selectable, needsCode, readme, readmeDocument, isReadmePath:readmePath,
    configure, permitted, validPath, version, repository,
    list:(id,path,ref,fresh,signal)=>list(id,path,ref,fresh,context(signal)),
    commit:(id,ref,signal)=>commit(id,ref,context(signal))};
})();
