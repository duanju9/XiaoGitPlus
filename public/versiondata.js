// Anonymous, user-initiated GitHub evidence. Lists contain identities; a diff
// always belongs to two immutable commits, never to a moving branch name.
(() => {
  'use strict';
  const key = 'xgit.versions.v1', perPage = 30, limit = 1200;
  const sensitive = s => /github_pat_|\bgh[pousr]_|\bsk-[\w-]{12}|eyJ[\w-]{10,}\.|\b(?:token|key|password|passcode|api[-_ ]?key|secret|authorization)\s*[:=]|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(s);
  const idOK = s => typeof s === 'string' && /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?\/(?!\.{1,2}$)[\w.-]{1,100}$/i.test(s) && !sensitive(s);
  const shaOK = s => typeof s === 'string' && /^[a-f\d]{40}$/i.test(s);
  const bad = /[\p{Cc}\p{Cf}\ud800-\udfff]/u;
  const pathOK = s => typeof s === 'string' && s.length > 0 && s.length <= 1024 && !bad.test(s) &&
    !s.includes('\\') && s.split('/').every(p => p && p !== '.' && p !== '..');
  const refOK = s => pathOK(s) && s.length <= 255 && s !== '@' && !sensitive(s) && !/^[-]|[\s~^:?*%#\[]|\.\.|@\{|\.$/.test(s) &&
    s.split('/').every(p => !/^\.|\.$|\.lock$/i.test(p));
  const readerPath = s => pathOK(s) && s.length<=768 && !sensitive(s) && !/[#?%]/.test(s) && s.split('/').every(p=>p.length<=255);
  const targetOK = x => x.path===undefined || x.path==='' ? x.type===undefined || x.type==='tree' :
    readerPath(x.path) && ['tree','blob'].includes(x.type);
  const number = n => Number.isSafeInteger(n) && n >= 0;
  const slug = s => s.toLowerCase();
  const same = (a,b) => idOK(a) && idOK(b) && slug(a) === slug(b);
  const fold = s => String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/gu,' ').trim();
  const text = (s,n=220) => typeof s === 'string' ? s.slice(0,n).replace(/[\p{Cc}\p{Cf}\ud800-\udfff]/gu,' ').trim() : '';
  const date = s => typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(s) &&
    Date.parse(s) <= Date.now() && new Date(s).toISOString().slice(0,19) === s.slice(0,19) ? s : '';
  const recent = s => !!date(s) && Date.now() - Date.parse(s) <= 90 * 86400000;
  const enc = encodeURIComponent;
  const location = x => [slug(x.id),x.ref,x.sha || ''].join('\n');
  const option = (x,sha=x.sha) => ({ref:x.ref, ...(sha ? {sha} : {}), ...(x.type ? {path:x.path || '',type:x.type} : {})});
  const url = (x,sha=x.sha) => {
    const base='https://github.com/'+x.id;
    if (!x.ref && !sha) return base;
    return base+'/'+(x.type === 'blob' ? 'blob' : 'tree')+'/'+[sha || x.ref,x.path].filter(Boolean).join('/').split('/').map(enc).join('/');
  };
  function parseRepo(input) {
    if (typeof input !== 'string' || input.length > 512 || bad.test(input)) return '';
    const value = input.trim().replace(/^https:\/\/github\.com\//i,'').replace(/\/$/,'').replace(/\.git$/i,'');
    if (!idOK(value)) return '';
    if (window.xgitFinder?.parse) {
      const parsed=window.xgitFinder.parse(value);
      return parsed.kind==='repo' && same(parsed.id,value) ? value : '';
    }
    return /^(?:orgs|users|settings|marketplace|topics|search|login|collections|sponsors|features|apps|notifications|issues|pulls|explore|enterprise|security|about|site)\//i.test(value) ? '' : value;
  }
  class Notice extends Error {
    constructor(message,code='invalid') { super(message); this.code = code; }
  }
  function valid(ok,message='返回的公开资料不完整或身份不符，未采纳。') { if (!ok) throw new Notice(message); }
  const errorText = e => e instanceof Notice ? e.message : '未能取得有效资料，请检查网络后重试。';
  const allowed = (o,id) => idOK(id) && !o.stopped?.() && !!o.allowed?.(id);
  function check(o,id) { valid(allowed(o,id),'该项目已屏蔽或不可见，已停止。'); }

  // Explicit local pins and preferences only. No diff, description, search term,
  // request token or release subscription is persisted here.
  function createStore(o) {
    let raw, warning, pins, prefs;
    const {storage} = o;
    function record(x,group) {
      valid(idOK(x?.id) && refOK(x.ref) && (x.sha === undefined || shaOK(x.sha)) &&
        (x.tip === undefined || shaOK(x.tip)) && (group === undefined || idOK(group)) && targetOK(x) &&
        (!x.sha || !shaOK(x.ref) || slug(x.ref)===slug(x.sha)));
      return {id:x.id,...option(x),...(group ? {group} : {}),...(x.tip ? {tip:x.tip} : {})};
    }
    function reload() {
      pins=[]; prefs=[]; warning='';
      try {
        raw=storage.getItem(key);
        if (raw === null) return;
        valid(typeof raw === 'string' && raw.length <= 800000);
        const v=JSON.parse(raw);
        valid(v.v===1 && Array.isArray(v.pins) && v.pins.length<=200 && Array.isArray(v.prefs) && v.prefs.length<=200);
        const p=v.pins.map(x=>record(x)), q=v.prefs.map(x=>{valid(idOK(x.group));return record(x,x.group);});
        valid(new Set(p.map(location)).size===p.length && new Set(q.map(x=>slug(x.group))).size===q.length);
        pins=p; prefs=q;
      } catch { warning='本机版本数据损坏或不可读，已暂停写入。可在设置单独清空。'; }
    }
    function commit(p,q) {
      valid(!o.stopped?.() && !o.readOnly && !warning,warning || '当前不能写入本机版本。');
      valid(p.length<=200 && q.length<=200,'固定版本与首选各限 200 条，请先移除旧记录。');
      const next=JSON.stringify({v:1,pins:p,prefs:q});
      valid(next.length<=800000,'已达本机版本存储上限，请先移除旧记录。');
      try {
        valid(storage.getItem(key)===raw,'另一页面已修改版本，请重新打开后再试。');
        storage.setItem(key,next);
      } catch(e) { if (e instanceof Notice) throw e; throw new Notice('版本未保存，请检查本机存储。'); }
      raw=next; pins=p; prefs=q;
    }
    function pin(x,remove=false) {
      check(o,x.id);
      const next=pins.filter(p=>location(p)!==location(x));
      if (!remove) next.unshift(record(x));
      commit(next,prefs);
    }
    function prefer(group,x) {
      check(o,group);
      const next=prefs.filter(p=>!same(group,p.group));
      if (x) {check(o,x.id);next.unshift(record(x,group));}
      commit(pins,next);
    }
    function clear() { storage.removeItem(key); reload(); }
    reload();
    const visible=x=>allowed(o,x.id) && !o.blocked?.(x.ref) && (!x.path || !o.blocked?.(x.path));
    return {reload,clear,pin,prefer,get warning(){return warning;},
      get pins(){return pins.filter(visible).map(x=>({...x}));},
      get prefs(){return prefs.filter(x=>visible(x)&&allowed(o,x.group)).map(x=>({...x}));},
      preferred(id){return this.prefs.find(x=>same(id,x.group));},
      saved(x){return this.pins.find(p=>location(x)===location(p));}};
  }

  // One serial queue per confirmation. Timing out or cancelling also settles a
  // pending stream read if the browser does not promptly abort its transport.
  function job(budget,signal,progress) {
    valid(Number.isInteger(budget) && budget>0 && budget<=60);
    return {budget,signal,progress,calls:0,done:0,failed:0,started:Date.now(),remaining:null,epoch:globalThis.xgitAccount?.epoch?.()};
  }
  function active(o,run,id) {
    if(run.epoch!==globalThis.xgitAccount?.epoch?.())throw new Notice('GitHub 账号已变化，请重新核对。','cancel');
    if (run.signal?.aborted || o.stopped?.()) throw new Notice('已停止，保留本次已取得的结果。','cancel');
    check(o,id);
  }
  async function request(o,run,id,path,max=300000) {
    active(o,run,id);
    if (run.limited) throw new Notice(run.reason || 'GitHub 请求额度不足，已停止。请稍后再试。','limit');
    if (run.calls>=run.budget || Date.now()-run.started>180000) throw new Notice('本批预算已用完，结果已保留。可按需继续核查。','budget');
    const target='https://api.github.com/repos/'+id+path;
    const ctl=new AbortController(), abort=()=>ctl.abort(), timer=setTimeout(abort,10500);
    run.signal?.addEventListener('abort',abort,{once:true});
    let reader;
    function live() {
      active(o,run,id);
      if (ctl.signal.aborted) throw new Notice('读取超时，请稍后重试。','timeout');
    }
    async function read() {
      live();
      const r=await (globalThis.xgitAccount?.githubFetch || fetch)(target,{credentials:'omit',referrerPolicy:'no-referrer',mode:'cors',redirect:'error',cache:'no-store',
        headers:{Accept:'application/vnd.github+json'},signal:ctl.signal});
      live();
      const get=k=>r.headers.get(k), remaining=get('x-ratelimit-remaining');
      if (remaining!==null && /^\d+$/.test(remaining)) run.remaining=Number(remaining);
      if ([401,403,429].includes(r.status) || get('retry-after')!==null || run.remaining===0) {
        run.limited=true;
        const status=r.status===401?401:(get('retry-after')!==null || run.remaining===0?429:r.status);
        run.reason=globalThis.xgitAccount?.readError?.(status) || 'GitHub 额度不足或访问受限，已停止。请稍后再试。';
      }
      valid(!r.redirected && (!r.url || r.url===target),'请求地址变化，可能已迁移。请核实新仓库身份。');
      if (r.status!==200) {
        if (run.limited) throw new Notice(run.reason,'limit');
        if (r.status===404) throw new Notice('未找到或无权访问。仓库、分支可能已变更，不会自动切换。','missing');
        if (r.status===409 || r.status===422) throw new Notice('无法比较，可能是空仓库、历史重写或没有共同历史。','history');
        throw new Notice(`GitHub 暂不可用（${r.status}），请稍后重试。`,'response');
      }
      valid(/^application\/(?:vnd\.github\+)?json(?:;|$)/i.test(get('content-type') || ''));
      const length=get('content-length'), large='资料超出单次大小限制，未完成核验。';
      valid(length===null || (/^\d+$/.test(length) && Number(length)<=max),large);
      reader=r.body?.getReader(); valid(reader);
      const decoder=new TextDecoder('utf-8',{fatal:true});
      let data='',size=0;
      for (;;) {
        const part=await reader.read(); live();
        if (part.done) break;
        size+=part.value.byteLength; valid(size<=max,large);
        data+=decoder.decode(part.value,{stream:true});
      }
      const link=get('link');
      return {data:JSON.parse(data+decoder.decode()),next:link ? /;\s*rel="?next\b/i.test(link) : null};
    }
    try {
      const interrupted=new Promise((_,reject)=>ctl.signal.addEventListener('abort',reject,{once:true}));
      run.calls++; run.progress?.(run);
      const result=await Promise.race([read(),interrupted]);live();return result;
    } catch(e) {
      live();
      if (e instanceof Notice) throw e;
      if ([401,403,409,429].includes(e.status)) throw new Notice(globalThis.xgitAccount?.readError?.(e.status) || 'GitHub 账号已变化，请重新核对。','limit');
      throw new Notice('网络中断、地址迁移或资料格式异常，请核对后重试。','network');
    } finally {
      clearTimeout(timer);run.signal?.removeEventListener('abort',abort);abort();reader?.cancel().catch(()=>{});
    }
  }
  function publicCard(data) {
    valid(idOK(data?.full_name) && data.private===false && (!data.visibility || data.visibility==='public') &&
      !data.disabled && number(data.id) && data.id && refOK(data.default_branch) && typeof data.fork==='boolean');
    const id=data.full_name, [owner,title]=id.split('/');
    valid((!data.owner || String(data.owner.login).toLowerCase()===slug(owner)) && (!data.name || slug(data.name)===slug(title)));
    return {id,title,repoId:data.id,desc:text(data.description,512),lang:text(data.language,48),branch:data.default_branch,
      topics:Array.isArray(data.topics) ? data.topics.slice(0,20).map(t=>text(t,50)).filter(Boolean) : [],
      fork:data.fork,archived:data.archived===true,createdAt:date(data.created_at),pushedAt:date(data.pushed_at),updatedAt:date(data.updated_at),
      stars:number(data.stargazers_count) ? data.stargazers_count : 0,
      starsUnknown:!number(data.stargazers_count),imgs:[]};
  }
  function commit(data,expected) {
    valid(shaOK(data?.sha) && (!expected || slug(data.sha)===slug(expected)),'返回的提交与指定版本不匹配。');
    const tree=data.commit?.tree?.sha;
    return {sha:slug(data.sha),tree:shaOK(tree) ? slug(tree) : '',at:date(data.commit?.committer?.date),
      author:text(data.commit?.author?.name,72),message:text(data.commit?.message,120)};
  }
  function releaseList(data) {
    valid(Array.isArray(data) && data.length<=perPage);
    const list=[];
    for (const item of data) {
      if (!item || item.draft!==false || typeof item.prerelease!=='boolean' || !refOK(item.tag_name) || !date(item.published_at)) continue;
      const files=Array.isArray(item.assets) ? item.assets.filter(a=>a?.state==='uploaded' && pathOK(a.name) && !a.name.includes('/'))
        .slice(0,50).map(a=>text(a.name,128)) : [];
      list.push({tag:item.tag_name,at:item.published_at,preview:item.prerelease,files});
    }
    return list;
  }

  // GitHub compare is a three-dot diff against the merge base. In a fork that
  // has diverged it is NOT a two-sided comparison. Keep both directions, and
  // don't call a line new to the base if the base also touched that file.
  const norm = s => fold(s).replace(/[\s*_`#~>|\[\]]+/gu,'');
  const docs = /(?:^|\/)(?:readme|summary|changelog|index|guide)(?:\.|$)|\.(?:mdx?|markdown|rst|adoc|txt|org|html?|qmd)$/i;
  const heading = /^\s*(?:#{1,6}\s*\S|<h[1-6]\b|(?:第.{1,12}[章节篇]))/i;
  const mobile = /(?:\.(?:epub|mobi|azw3|fb2)$|(?:^|[\/_\-.])(?:mobile|responsive|ebook|toc|summary)(?:[\/_\-.]|$)|电子书|手机(?:版|阅读|适配)|移动端|目录导航|@media\s*\(|name=["']viewport)/i;
  const chinese = /(?:简体中文|中文简体|简中|zh[-_]?(?:cn|hans)(?:[^a-z]|$))/i;
  const negative = /(?:不支持|无计划|尚未|暂未|暂不|未适配|暂无|不提供|移除|不再|取消|\b(?:no|not|unsupported|deprecated|removed)\b)/i;
  const links = raw => [...raw.matchAll(/\]\(([^)\s]+)|https?:\/\/[^)\s\]<>]+/gi)].map(m=>m[1] || m[0]);
  const installer = /\.(?:apk|ipa|exe|msi|dmg|pkg|deb|rpm|appimage|msix|flatpak|snap)$/i;
  const dependencies = /(?:^|\/)(?:package(?:-lock)?\.json|requirements[^/]*\.txt|go\.(?:mod|sum)|cargo\.(?:toml|lock)|pom\.xml|pyproject\.toml|.*\.gradle(?:\.kts)?|.*\.lock)$/i;
  const dataKinds = [
    [docs,'文档'],[mobile,'手机阅读 / 导航'],[chinese,'简中'],[dependencies,'依赖'],
    [/(?:^|\/)(?:license|licence|copying|notice)(?:\.|$)/i,'许可'],
    [/(?:^|\/)(?:android|ios|windows|macos|linux|desktop|mobile)(?:\/|\.)/i,'平台'],
    [/(?:^|\/)(?:install|setup|dockerfile|requirements|build)(?:[.\/-]|$)/i,'安装 / 构建'],
    [/\.(?:css|scss|less)$/i,'样式'],[/\.(?:js|ts|tsx|jsx|py|java|kt|rs|go|swift|cpp|c|cs)$/i,'代码']
  ];
  function patch(f,budget) {
    valid(pathOK(f?.filename) && ['added','removed','modified','renamed','copied','changed','unchanged'].includes(f.status));
    const name=f.filename, old=pathOK(f.previous_filename)?f.previous_filename:'', lines=[];
    let plus=0,minus=0,a=0,b=0,partial=!!f.truncated || typeof f.patch!=='string' || !f.patch;
    if (f.patch && typeof f.patch==='string') for (const line of f.patch.split('\n')) {
      if (budget.chars<=0 || budget.lines<=0) {partial=true;break;}
      const m=/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
      if (m) {a=Number(m[1]);b=Number(m[2]);continue;}
      if (!line || line.startsWith('\\ No newline')) continue;
      const sign=line[0];
      if (!['+','-',' '].includes(sign)) {partial=true;continue;}
      const at=sign==='-' ? a : b;
      if (sign!=='+') a++;
      if (sign!=='-') b++;
      if (sign==='+') plus++;
      if (sign==='-') minus++;
      const raw=text(line.slice(1),Math.min(380,budget.chars));
      if (line.length>381 || line.length-1>budget.chars) partial=true;
      if (raw) {lines.push({sign,at,raw});budget.chars-=raw.length;budget.lines--;}
    }
    if (!number(f.additions) || !number(f.deletions) || plus!==f.additions || minus!==f.deletions) partial=true;
    const content=s=>lines.filter(l=>l.sign===s).map(l=>norm(l.raw)).join('');
    const format=!partial && f.status==='modified' && plus+minus>0 && content('+')===content('-');
    return {name,old,lines,partial,format,status:f.status,plus:number(f.additions)?f.additions:null,minus:number(f.deletions)?f.deletions:null};
  }
  function delta(data,base,head) {
    const {ahead_by:ahead,behind_by:behind}=data || {};
    valid(number(ahead) && number(behind) && data.status===(ahead ? behind ? 'diverged' : 'ahead' : behind ? 'behind' : 'identical'));
    const start=commit(data.base_commit,base), merge=commit(data.merge_base_commit).sha;
    valid((!behind ? merge===base : !ahead ? merge===head : merge!==base && merge!==head) && (ahead || behind || base===head),
      '未能核对共同历史，无法可靠比较。');
    const list=data.files, changes=[], tags=new Set(), budget={chars:21000,lines:480};
    let pathsIncomplete=!!data.truncated || !!data.files_truncated || !Array.isArray(list) || list.length>=300 || (!!ahead && !list.length);
    if (Array.isArray(list)) {
      let bytes=0;
      for (const f of list.slice(0,300)) {
        const row=patch(f,budget);
        bytes+=row.name.length+row.old.length;
        if (bytes>24000) {pathsIncomplete=true;break;}
        for (const [re,label] of dataKinds) if (re.test(row.name)) tags.add(label);
        if (row.lines.some(l=>/https?:\/\//i.test(l.raw) && l.sign!==' ')) tags.add('链接');
        changes.push(row);
      }
    }
    const end=Array.isArray(data.commits) ? data.commits.find(c=>c?.sha===head) : null;
    const partial=pathsIncomplete || changes.some(f=>f.partial);
    return {start,end:end ? commit(end,head) : null,merge,ahead,behind,changes,tags:[...tags],pathsIncomplete,partial,
      format:!partial && !!changes.length && changes.every(f=>f.format)};
  }
  const sameContent = (base,x) => base.point && x.point && (x.point.sha===base.point.sha ? '同一提交' :
    base.point.tree && base.point.tree===x.point.tree ? '文件树相同' : '');
  const isMatch = (line,q) => !q || fold(line).includes(q);
  function matchFiles(d,q,mode) {
    const result={score:0,proof:[],kind:'',why:''}, seen=new Set();
    const offer=(score,kind,why,f,line,reverse=false)=>{
      if (score>result.score) {result.score=score;result.kind=kind;result.why=why;result.proof=[];seen.clear();}
      if (result.score!==score || !f || result.proof.length>=5 || seen.has(f.name)) return;
      const deleted=f.status==='removed' || line?.sign==='-';
      result.proof.push({file:deleted && f.old || f.name,line,reverse,deleted});seen.add(f.name);
    };
    const other=d.reverse?.changes || [], absent=new Set(other.flatMap(f=>[f.name,f.old]).filter(Boolean));
    const revUnknown=d.behind && (!d.reverse || d.reverse.pathsIncomplete);
    for (const f of d.changes) {
      const both=revUnknown || absent.has(f.name) || absent.has(f.old);
      const feature=(raw)=>mode==='mobile'?mobile.test(raw):mode==='zh'?chinese.test(raw):false;
      const contextual=mode==='mobile' || mode==='zh';
      const fileMatch=isMatch(f.name,q), changed=f.status!=='removed';
      const pathHit=changed && fileMatch && (contextual ? feature(f.name) : mode==='file' || !!q);
      const overlap=both ? '，基准端也改动或尚未核完' : '';
      if (mode==='software') {
        const tag=dataKinds.slice(3).find(([re])=>re.test(f.name))?.[1];
        const line=q && f.lines.find(l=>l.sign!==' ' && isMatch(l.raw,q));
        if (tag && (fileMatch || line)) offer(both?58:90,'software',`${tag}相关文件有变化${overlap}，未验证可用性`,f,line);
        continue;
      }
      if (mode==='links') {
        const old=new Set(f.lines.filter(l=>l.sign!=='+').flatMap(l=>links(l.raw)));
        const line=f.lines.find(l=>l.sign==='+' && isMatch(l.raw,q) && links(l.raw).some(href=>!old.has(href)));
        if (line) offer(both?58:90,'link','新增行含新的链接目标'+overlap+'，未访问链接',f,line);
        continue;
      }
      if (pathHit) offer(both?58:contextual?94:mode==='file'?96:68,'file',
        (f.status==='added'?'新增文件':'变更文件')+(contextual?'有匹配线索':'名命中')+overlap,f);
      if (mode==='file') {
        if (!changed && fileMatch) offer(92,'file','被删除的文件名命中',f);
        else if (!fileMatch && f.old && isMatch(f.old,q)) offer(92,'file','改名前的文件名命中',f);
        continue;
      }
      const original=f.lines.filter(l=>l.sign!=='+');
      const removed=new Set(original.filter(l=>l.sign==='-').map(l=>norm(l.raw)));
      const inherited=q && original.some(l=>isMatch(l.raw,q));
      const editedTitle=original.some(l=>l.sign==='-' && heading.test(l.raw) && isMatch(l.raw,q));
      for (const l of f.lines) {
        if (!isMatch(l.raw,q)) continue;
        if (mode==='mobile' && docs.test(f.name) && l.sign==='+' && f.format && !both)
          offer(76,'format','文档排版有变化，手机适配未实测',f,l);
        if (contextual && ((!feature(l.raw) && !feature(f.name)) || negative.test(l.raw))) continue;
        if (l.sign!=='+') {
          if (q) offer(22,'old','只在原文、上下文或删除行中看到，不能算新增',f,l);
          continue;
        }
        if (f.format || removed.has(norm(l.raw))) {
          if (q || mode==='mobile') offer(mode==='mobile'?76:45,'format','原文已有，命中行仅见排版变化',f,l);
          continue;
        }
        const chapter=docs.test(f.name) && heading.test(l.raw);
        if (both) offer(57,'overlap','相对共同祖先有匹配的新增行'+overlap,f,l);
        else if (contextual) offer(95,'feature',mode==='mobile'?'新增行有手机阅读或导航线索':'新增行标明简中线索',f,l);
        else if (chapter && editedTitle) offer(74,'edit','可能是原章节改名，不计为确定新增',f,l);
        else if (inherited && !chapter) offer(73,'edit','原片段已有关键词，另有文字改动',f,l);
        else if (chapter) offer(100,'chapter','差异新增章节标题'+(inherited?'（原片段也有此词）':''),f,l);
        else if (mode!=='chapter' && docs.test(f.name)) offer(86,'content','文档差异出现新增文字',f,l);
        else if (mode!=='chapter' && q) offer(70,'line','其他文件的新增行命中',f,l);
      }
    }
    if (q) for (const f of other) {
      const line=f.lines.find(l=>l.sign==='+' && isMatch(l.raw,q));
      if (line || isMatch(f.name,q)) offer(30,'missing','基准端独有的变化里命中，不算候选新增',f,line,true);
    }
    return result;
  }
  function rank(x,base,d,query='',mode='content') {
    const q=fold(query), c=x.repo.card, at=x.point?.at || '', identity=x.id.split('/')[0];
    const extra=[x.id,x.ref,c.desc,...(c.topics || [])].join(' ');
    let hit={score:0,kind:'unknown',why:'尚未比对，不能判断内容',proof:[]};
    const set=(score,kind,why)=>{hit={score,kind,why,proof:[]};};
    const equal=sameContent(base,x), light=q && isMatch(extra,q), active=recent(at) && !c.archived;
    if (mode==='owner') {
      if (isMatch(identity,q)) set(100,'owner','仓库所有者命中');
      else set(0,'none','所有者未命中');
    } else if (mode==='install') {
      const found=x.repo.releases?.find(r=>r.files.some(f=>installer.test(f) && isMatch(f,q)));
      if (found) set(found.preview?84:100,'package',`${found.preview?'预发布':'正式发布'} ${found.tag} · `+found.files.find(f=>installer.test(f) && isMatch(f,q))+'（仓库级）');
      else if (x.repo.releases) set(0,'none','本次发布页未见匹配的安装包');
      else set(0,'unknown','尚未查本仓发布附件');
    } else if (equal) set(0,'same',equal+'，不算新增');
    else if (d?.changes) {
      hit=matchFiles(d,q,mode);
      if (!hit.score) {
        if (!d.ahead && d.behind) set(0,'behind','仅落后基准，未见独有提交');
        else if (d.format) set(0,'format','已查文本只见排版变化');
        else if (d.partial || d.pending || d.issue) set(0,'partial','差异不全，仅已查部分未见命中');
        else set(0,'none','已查变更文件名与差异片段未见命中');
      }
    }
    if (!['owner','install'].includes(mode) && !equal && hit.score<40 && light && !['missing','old'].includes(hit.kind)) {
      set(35,'hint','仅名称、简介、主题或分支命中，不算新增');
    }
    if (mode==='recent' && active && (!q || hit.score>=60)) {
      if (!q && d?.ahead && !d.behind && !d.format) set(94,'recent','90 天内有提交，当前快照包含基准历史；不能证明持续跟进');
      else if (!q && d?.behind) set(73,'recent','90 天内有提交，但尚未跟进部分基准更新');
      else if (!q) set(80,'recent','90 天内有提交；不保证持续维护');
      else hit.score+=10;
    }
    const exact=mode==='chapter' ? hit.kind==='chapter' : mode==='file'?hit.kind==='file' :
      mode==='content'?['chapter','content','line'].includes(hit.kind):mode==='recent'?active && hit.score>=60 : hit.score>=60;
    const signal=(light?12:0)+(recent(at || c.pushedAt)?3:0)+(c.archived?-4:0);
    const different=!!(!equal && d && (d.ahead>0 || d.behind>0));
    return {...hit,exact,different,active,equal,signal};
  }

  function explore(o,id,opt={}) {
    check(o,id);
    const locked=opt.sha || (shaOK(opt.ref)?opt.ref:'');
    valid((opt.private===undefined || opt.private===false) && (!opt.visibility || opt.visibility==='public') &&
      (opt.ref===undefined || refOK(opt.ref)) && (opt.sha===undefined || shaOK(opt.sha)) && targetOK(opt) &&
      (opt.tip===undefined || shaOK(opt.tip) && (!locked || slug(locked)===slug(opt.tip))) &&
      (!locked || !shaOK(opt.ref) || slug(locked)===slug(opt.ref)) &&
      (!opt.ref || !o.blocked?.(opt.ref)) && (!opt.path || !o.blocked?.(opt.path)),
      '指定引用或路径无效，不会切回默认分支。');
    const repos=new Map(), ids=new Map(), pages=new Map(), diffs=new Map(), errors=new Map(), missing=new Map();
    const visibleCard=c=>allowed(o,c?.id) && c.private!==true && (!c.visibility || c.visibility==='public') && (!o.check || !!o.check(c));
    const project=o.projects?.().find(x=>same(x.id,id) && visibleCard(x));
    const root={id,card:project || {id,title:id.split('/')[1],desc:'',topics:[],imgs:[]},branches:new Map(),relation:'入口仓库'};
    repos.set(slug(id),root);
    if (number(project?.repoId) && project.repoId) ids.set(project.repoId,root);
    const entry={id,repo:root,ref:opt.ref || opt.sha || (refOK(project?.branch) && project.branch!=='HEAD'?project.branch:''),
      ...(locked ? {sha:slug(locked)} : {}), ...(opt.type ? {path:opt.path || '',type:opt.type} : {})};
    if (entry.sha || shaOK(opt.tip)) entry.point={sha:slug(entry.sha || opt.tip)};
    if (entry.ref && !entry.sha) root.branches.set(entry.ref,entry);
    let nodes=1;
    const visible=x=>!!x && visibleCard(x.repo.card) && allowed(o,x.id) && !x.repo.excluded &&
      !o.blocked?.(x.ref) && (!x.path || !o.blocked?.(x.path));
    function guard(run,repo) {
      active(o,run,id);active(o,run,repo.id);
      valid(repos.get(slug(repo.id))===repo && !repo.excluded && visibleCard(repo.card),'该仓库不可见或身份未核实。');
    }
    function page(kind,repo=root) {
      valid(['branches','forks','network','family','pasted'].includes(kind) && repos.get(slug(repo.id))===repo);
      const key=kind+'\n'+slug(repo.id);
      if (!pages.has(key)) pages.set(key,{kind,key,repo,rows:[],index:0,next:kind!=='pasted',skipped:0});
      return pages.get(key);
    }
    function append(p,x) {
      if (!x || p.rows.includes(x)) return;
      p.rows.push(x);
    }
    function branch(repo,ref=repo.card.branch,point) {
      valid(refOK(ref));
      if (!repo.branches.has(ref)) {
        valid(nodes<limit,'本次已达 1200 个版本上限，可另开该仓继续查看。');
        repo.branches.set(ref,{id:repo.id,repo,ref});nodes++;
      }
      const x=repo.branches.get(ref);
      if (point && !x.point) x.point=point;
      else if (point && x.point.sha!==point.sha) x.moved=point.sha;
      return x;
    }
    function register(c,relation) {
      valid(visibleCard(c),'项目不可见或已被屏蔽。');
      const known=ids.get(c.repoId), named=repos.get(slug(c.id));
      const existing=o.known?.(c.id);
      valid(!existing?.repoId || existing.repoId===c.repoId,'同名仓库的数字身份已变，已停止。');
      valid(!named?.card.repoId || named.card.repoId===c.repoId,'同名仓库的数字身份已变，已停止。');
      if (known && known!==named) return known; // dedupe transfers, never silently redirect a URL
      const repo=named || {id:c.id,card:c,relation,branches:new Map()};
      if (!repo.meta) repo.card=c;
      repos.set(slug(repo.id),repo);ids.set(c.repoId,repo);
      return repo;
    }
    function connection(data) {
      if (!data) return null;
      try {
        const c=publicCard(data);
        return visibleCard(c) ? c : null;
      } catch {return null;}
    }
    const identical=(a,b)=>a && b && (a.repoId && b.repoId ? a.repoId===b.repoId : same(a.id,b.id));
    function related(c,parent,source) {
      if (!root.meta) return '';
      if (identical(c,root.parent)) return '直接上游 · parent';
      if (identical(c,root.source)) return '网络源头 · source';
      if (!c.fork) return '';
      if (identical(parent,root.card)) return '直接 Fork · parent';
      if (identical(source,root.source) || identical(source,root.card) || identical(parent,root.parent)) return '间接同源 · 已核对';
      return '';
    }
    async function inspect(repo,run) {
      guard(run,repo);
      if (repo.meta) return repo;
      const {data}=await request(o,run,repo.id,'');guard(run,repo);
      const c=publicCard(data);
      valid(same(c.id,repo.id) && register(c,repo.relation)===repo,'返回仓库与指定身份不同，请核对迁移信息。');
      repo.parent=c.fork ? connection(data.parent) : null;
      repo.source=c.fork ? connection(data.source) : null;
      if (repo===root && !entry.ref) {entry.ref=c.branch;repo.branches.set(entry.ref,entry);}
      if (repo!==root) {
        const relation=related(c,repo.parent,repo.source);
        if (relation) repo.relation=relation;
        else if (repo.source && (root.source || root.meta && !root.card.fork) && !identical(c,root.source)) {
          repo.excluded=true;throw new Notice('同源信息矛盾，已停止比较。');
        }
      }
      repo.meta=true;return repo;
    }
    async function family(run) {
      const p=page('family');await inspect(root,run);guard(run,root);
      for (const c of [root.parent,root.source]) {
        if (!c || !visibleCard(c) || identical(c,root.card)) continue;
        const repo=register(c,related(c));
        repo.relation=related(c);append(p,branch(repo));
      }
      p.index=1;p.next=false;return p;
    }
    async function paste(input,run) {
      const other=parseRepo(input);valid(other && !same(id,other),'请粘贴其他仓库的 GitHub 主页或 owner/repo，不带参数或子路径。');
      check(o,other);await family(run);guard(run,root);
      const {data}=await request(o,run,other,'');guard(run,root);
      const c=publicCard(data), parent=c.fork && connection(data.parent), source=c.fork && connection(data.source);
      valid(same(c.id,other) && visibleCard(c) && !identical(c,root.card),'未能核对所填公开仓库的身份。');
      const relation=related(c,parent,source);
      if (!relation) return {independent:c};
      const repo=register(c,relation);
      valid(same(repo.id,other),'该数字身份已出现在其他名称下，请核实仓库迁移信息。');
      Object.assign(repo,{meta:true,relation,parent,source,card:c});
      const x=branch(repo);append(page('pasted'),x);return {x};
    }
    async function load(p,run) {
      const {kind,repo}=p;
      guard(run,repo);valid(p===page(kind,repo) && ['branches','forks','network'].includes(kind));
      valid(p.next,'本次列表已无下一页。');
      valid(nodes<limit && p.index<40,'本次已达页数或候选上限，可另开仓库继续。');
      if (!entry.ref) await inspect(root,run);
      const branches=kind==='branches';
      const path=(branches?'/branches?':'/forks?sort=newest&')+'per_page='+perPage+'&page='+(p.index+1);
      const {data,next}=await request(o,run,repo.id,path,1800000);guard(run,repo);
      valid(Array.isArray(data) && data.length<=perPage);
      for (const row of data) {
        if (nodes>=limit) {p.skipped++;continue;}
        try {
          if (branches) {
            append(p,branch(repo,row.name,commit(row.commit)));
          } else {
            const c=publicCard(row);
            if (!c.fork || !visibleCard(c) || same(c.id,id) || identical(c,repo.card) || identical(c,root.card) ||
                (row.parent && !identical(connection(row.parent),repo.card))) {p.skipped++;continue;}
            const node=register(c,kind==='forks'?'Fork 列表 · 父级待核':'上游 Fork 列表 · 间接同源');
            if (node===repo || node===root || p.rows.some(x=>x.repo===node)) continue;
            append(p,branch(node));
          }
        } catch {p.skipped++;}
      }
      if (branches) p.rows.sort((a,b)=>Number(b.ref===repo.card.branch)-Number(a.ref===repo.card.branch));
      p.index++;p.next=next ?? data.length===perPage;
      p.inferred=next===null && p.next;
      return p;
    }
    async function releases(repo,run) {
      guard(run,repo);
      if (repo.releases) return repo.releases;
      const {data}=await request(o,run,repo.id,'/releases?per_page='+perPage,2000000);
      guard(run,repo);
      repo.releases=releaseList(data).filter(r=>!o.blocked?.(r.tag))
        .map(r=>({...r,files:r.files.filter(f=>!sensitive(f) && !o.blocked?.(f))}));
      return repo.releases;
    }
    async function resolve(x,run,full=false) {
      guard(run,x.repo);
      if (!x.ref && x===entry) await inspect(root,run);
      valid(refOK(x.ref));
      if (x.point && (!full || x.point.at)) return x.point;
      const sha=x.point?.sha || x.sha;
      const {data}=await request(o,run,x.id,sha?'/commits/'+sha:'/branches/'+enc(x.ref),1000000);
      guard(run,x.repo);
      if (!sha) valid(data?.name===x.ref,'返回的分支与指定名称不一致，可能已改名。');
      x.point=sha?commit(data,sha):commit(data.commit);
      return x.point;
    }
    const pair=(a,b)=>a.point.sha+'...'+b.point.sha;
    const scope=(a,b)=>location(a)+'\n'+location(b);
    async function direction(a,b,run) {
      guard(run,a.repo);guard(run,b.repo);
      const k=pair(a,b);
      if (!diffs.has(k)) {
        const {data}=await request(o,run,a.id,'/compare/'+k,2300000);
        guard(run,a.repo);guard(run,b.repo);
        const result=delta(data,a.point.sha,b.point.sha), reverse=diffs.get(pair(b,a));
        valid(!reverse || (reverse.merge===result.merge && reverse.ahead===result.behind && reverse.behind===result.ahead),
          '双向历史不一致，无法确认基准端差异。');
        if (diffs.size>=1200) diffs.delete(diffs.keys().next().value);
        diffs.set(k,result);
      }
      const d=diffs.get(k);
      if (d.start.at) a.point=d.start;
      if (d.end?.at) b.point=d.end;
      return d;
    }
    function diff(a,b) {
      const equal=sameContent(a,b);
      if (equal) return {equal,...(a.point.sha===b.point.sha ? {ahead:0,behind:0} : {})};
      if (!a.point || !b.point) return null;
      const d=diffs.get(pair(a,b));
      if (!d) return null;
      const reverse=diffs.get(pair(b,a)), issue=missing.get(pair(a,b));
      return {...d,reverse,issue,pending:!!d.behind && !reverse && !issue};
    }
    const stopError=e=>['cancel','budget','limit','network','timeout','response'].includes(e?.code);
    async function compare(a,b,run) {
      guard(run,a.repo);guard(run,b.repo);
      await resolve(a,run);await resolve(b,run);
      guard(run,a.repo);guard(run,b.repo);
      if (sameContent(a,b)) return diff(a,b);
      const d=await direction(a,b,run);
      if (d.behind) {
        try {await direction(b,a,run);missing.delete(pair(a,b));}
        catch(e) {if (stopError(e)) throw e;missing.set(pair(a,b),errorText(e));}
      }
      return diff(a,b);
    }
    const failure=(base,x,mode)=>errors.get((mode==='install'?'release:':'diff:')+scope(base,x));
    function report(base,x,q,mode) {
      const d=diff(base,x), issue=failure(base,x,mode);
      return {x,d,issue,...rank(x,base,d,q,mode)};
    }
    function queue(base,rows,{mode='content',q='',selected=false,retry=false,count=5}={}) {
      valid(Number.isInteger(count) && count>=1 && count<=30);
      const seen=new Set(), list=[];
      for (const x of rows) {
        if (!visible(x) || (mode!=='install' && location(x)===location(base))) continue;
        if (mode==='install') {
          if (seen.has(x.repo) || x.repo.releases) continue;
          seen.add(x.repo);
        } else {
          const d=diff(base,x);
          if (d && !d.pending && !(d.issue && (selected || retry))) continue;
        }
        if (failure(base,x,mode) && !retry && !selected) continue;
        list.push(x);
      }
      if (!selected) {
        const scores=new Map(list.map(x=>[x,rank(x,base,null,q,mode).signal]));
        list.sort((a,b)=>scores.get(b)-scores.get(a));
      }
      return list.slice(0,count);
    }
    async function batch(base,rows,config,run) {
      guard(run,base.repo);
      const {mode='content'}=config, list=queue(base,rows,config);
      if (list.length && mode!=='install') await resolve(base,run);
      for (const x of list) {
        guard(run,base.repo);guard(run,x.repo);
        const key=(mode==='install'?'release:':'diff:')+scope(base,x);
        try {
          if (mode==='install') await releases(x.repo,run);
          else await compare(base,x,run);
          errors.delete(key);
        } catch(e) {
          if (stopError(e)) throw e;
          errors.set(key,errorText(e));run.failed++;
        }
        run.done++;run.progress?.(run);
        if (run.limited) break;
      }
      return run;
    }
    // Check a saved branch against the last explicitly acknowledged tip. A
    // divergent/missing history never overwrites the old offline reference.
    async function update(saved,run) {
      valid(same(saved.id,id) && !saved.sha && saved.ref===entry.ref && (!saved.tip || shaOK(saved.tip)));
      await resolve(entry,run,true);
      const tip=entry.point.sha, previous=saved.tip;
      if (!previous) return {tip,label:'首次核对，尚无旧提交可比。'};
      if (previous===tip) return {tip,label:'与上次记录同一提交。'};
      const old={...entry,point:{sha:previous}};
      try {
        const d=await direction(old,entry,run);
        return {tip,label:d.behind ? '分支已回退或历史分歧，可能发生强推。旧记录仍保留。' : `分支新增 ${d.ahead} 次提交，内容需另核实。`};
      } catch(e) {
        if (stopError(e)) throw e;
        return {tip,label:'分支已变化，旧历史无法比较，可能发生强推。旧记录仍保留。'};
      }
    }
    return {entry,root,visible,page,pages,load,inspect,family,paste,releases,resolve,compare,diff,report,queue,batch,update,
      known:c=>repos.has(slug(c.id)) || !!c.repoId && ids.has(c.repoId),visibleCard};
  }
  window.xgitVersionData=Object.freeze({key,idOK,shaOK,pathOK,refOK,readerPath,location,option,url,parseRepo,createStore,explore,job,
    perPage,errorText,allowed,same,rank,delta,fold});
})();
