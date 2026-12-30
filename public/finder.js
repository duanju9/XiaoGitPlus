// Repository identity, public search and private aliases deliberately have separate data paths.
(() => {
  'use strict';
  const key = 'xgit.finder.v1', web = 'https://github.com/', apiRoot = 'https://api.github.com';
  const invisible = /[\p{Cc}\p{Cf}\p{Cs}]/u;
  const reserved = /^(?:about|account|actions|apps|articles|assets|auth|blog|business|codespaces|collections|contact|copilot|customer-stories|dashboard|discussions|education|enterprise|enterprises|events|explore|features|gist|github-apps|github-copilot|git-guides|help|home|integrations|issues|join|login|logout|marketplace|new|notifications|oauth|orgs|organizations|password_reset|pricing|projects|pulls|readme|repositories|resources|search|security|sessions?|settings|signup|site|solutions|sponsors|stars|topics|trending|users|watching)$/i;
  const repoPattern = /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\/(?!\.{1,2}$)[\w.-]{1,100}$/i;
  const validId = id => typeof id === 'string' && repoPattern.test(id) && !reserved.test(id.split('/')[0]);
  const number = n => Number.isSafeInteger(n) && n > 0;
  const same = (a,b) => typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
  const sha40 = s => typeof s === 'string' && /^[0-9a-f]{40}$/i.test(s);
  const validPart = s => typeof s === 'string' && !!s && s !== '.' && s !== '..' && s.length <= 255 &&
    !/[\\/?#%]/.test(s) && !invisible.test(s);
  const validRef = ref => typeof ref === 'string' && ref.length <= 255 && ref !== '@' && !/\.\.|@\{|[\s~^:*\[]/.test(ref) &&
    ref.split('/').every(s => validPart(s) && !/^\.|\.$|\.lock$/i.test(s));
  const pathEncode = path => path.split('/').map(encodeURIComponent).join('/');
  const sensitive = s => /(?:github_pat_|\bgh[pousr]_|\bsk-[\w-]{12}|eyJ[\w-]{10,}\.|\bBearer\s+\S+|\b(?:token|key|password|passcode|api[-_ ]?key|secret|authorization)\s*[:=]|(?:口令|提取码|密码|验证码|密钥)\s*[:：=]?\s*[a-z0-9]{3}|[\w.+-]+@[\w.-]+\.[a-z]{2,})/i.test(s);
  const validLogin = s => typeof s === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i.test(s) &&
    !s.includes('--') && !reserved.test(s) && !sensitive(s);
  const invalid = (message='请使用可信的 GitHub 公开仓库链接或 owner/repo。未联网。') => ({kind:'invalid',message});
  function trimPunctuation(s) {
    s = s.replace(/[.,;:!，。…、；：！？”’》】）>]+$/u,'');
    for (const [open,close] of [['(',')'],['[',']']]) {
      let excess = s.split(close).length - s.split(open).length;
      while (excess-- > 0 && s.endsWith(close)) s = s.slice(0,-1);
    }
    return s;
  }
  // Inspect original segments before URL normalization can erase traversal, escapes or credentials.
  function address(input, shorthand=false) {
    if (/(?:^|\/)\.{1,2}(?:\/|$)/.test(input.split(/[?#]/,1)[0])) return;
    const raw = trimPunctuation(input.split(/[?#]/,1)[0]).replace(/\/$/,'');
    const host = !shorthand && /^(?:https:\/\/)?((?:www\.)?github\.com|raw\.githubusercontent\.com)\//i.exec(raw);
    if ((!shorthand && !host) || raw.length > 4096 || /[\\\s]/.test(raw) || invisible.test(raw) || sensitive(raw)) return;
    const [owner,name,...rest] = raw.slice(host ? host[0].length : 0).split('/');
    const id = `${owner}/${(name || '').replace(/\.git$/i,'')}`;
    if (!validId(id) || !name || rest.length > 64 || (shorthand && rest.length)) return;
    const item = {kind:'repo',id,href:web + id};
    if (host && /^raw\./i.test(host[1])) rest.unshift('blob');
    if (!rest.length) return item;
    const section = rest.shift();
    const file = ['tree','blob','raw'].includes(section);
    const encoded = [section];
    let scope = '';
    if (file && rest[0] === 'refs' && ['heads','tags'].includes(rest[1])) {
      scope = rest[1]; encoded.push(...rest.splice(0,2));
    }
    const parts = [];
    try {
      for (const segment of rest) {
        const part = decodeURIComponent(segment);
        // A slash escaped *inside the ref slot* explicitly binds its segments into a single ref.
        if (sensitive(part) || !(file && !parts.length ? validRef(part) : validPart(part))) return;
        parts.push(part); encoded.push(encodeURIComponent(part));
      }
    } catch { return; }
    if (file) {
      if (!parts.length || (section !== 'tree' && parts.length < 2)) return;
      item.type = section === 'tree' ? 'tree' : 'blob';
      item.parts = parts;
      if (scope) item.scope = scope;
    } else if (section === 'commit') {
      if (parts.length !== 1 || !/^[0-9a-f]{7,40}$/i.test(parts[0])) return;
      Object.assign(item,{type:'tree',scope:'sha',parts});
    } else if (!/^(?:issues|pull|pulls|releases|discussions|wiki|actions|commits|branches|tags|compare|projects|milestones|labels|forks|stargazers|watchers|network|graphs|pulse|security|packages|readme(?:\.md)?)$/i.test(section)) return;
    item.href += '/' + encoded.join('/');
    return item;
  }
  function suggestion(s) {
    if (sensitive(s) || invisible.test(s.trim()) || /[?=#@/\\]/.test(s)) return '';
    const text = s.trim().replace(/^(?:分享|推荐|项目|仓库|链接|看看)[：:\s]+/u,'').replace(/^[【《“「\[]|[】》」”\]，。:：\s]+$/gu,'');
    return /^[\p{Script=Han}· ]{2,32}$/u.test(text) ? text : '';
  }
  function parse(value,{need=false}={}) {
    if (typeof value !== 'string' || value.length > 8192) return invalid('输入过长或格式错误，请单独粘贴公开地址。');
    const s = value.trim().replace(/[,;](?=(?:https?:\/\/|(?:www\.)?github\.com\/|raw\.githubusercontent\.com\/))/gi,' ');
    if (!s || invisible.test(s.replace(/[\r\n\t]/g,''))) return invalid();
    // Keep the text result contract for search snapshots and other consumers.
    // Only a whole, unadorned profile URL is an author; never salvage a login
    // from a malformed command, credentials, a nested URL or a repository path.
    const marker = /^(?:[@＠]|(?:作者|user) *[:：] *)/i.exec(s);
    const profile = /^(?:https:\/\/)?(?:www\.)?github\.com\/([^/?#\s]+)\/?$/i.exec(s);
    if (marker || profile) {
      const author = marker ? s.slice(marker[0].length) : profile[1];
      if (!validLogin(author)) return invalid('请填写完整的 GitHub 个人或组织账号，例如 @octocat，不含空格、链接参数或筛选条件。未联网。');
      return {kind:'text',text:'user:' + author,author};
    }
    const matches = [...s.matchAll(/(?:https?:\/\/|(?:www\.)?github\.com\/|raw\.githubusercontent\.com\/)[^\s<>"‘’“”，、。；：！？【】（）《》…]*/giu)];
    const items = new Map();
    const add = x => items.set(x.id.toLowerCase() + x.href.slice(web.length + x.id.length),x);
    if (matches.length) {
      if (matches.length > 12) return invalid('一次最多识别 12 个链接，请分批粘贴。');
      for (const match of matches) {
        if (match.index && /[a-z0-9_@./%\\=-]/i.test(s[match.index-1])) return invalid();
        const x = address(match[0]);
        if (!x) return invalid();
        add(x);
      }
      if (matches.length === 1) {
        const m = matches[0], note = suggestion(s.slice(0,m.index) + s.slice(m.index+m[0].length));
        if (note) items.values().next().value.suggestion = note;
      }
    } else {
      const pieces = s.split(/[\s,，、;；]+/).filter(Boolean);
      if (pieces.length && pieces.length <= 12 && pieces.every(t => !!address(t,true))) {
        for (const t of pieces) add(address(t,true));
      } else {
        if (s.length > (need?4096:240)) return invalid(need?'探索需求请缩短至 4,096 个字符以内。':'关键词请缩短至 240 个字符以内。');
        if (sensitive(s) || /(?:[a-z][\w+.-]*:\/|github[.。]|\bwww\.|[\w.-]+\.[a-z]{2,}\/|\\|%[a-f\d]{2}|[?&][^\s=]*=|\/\/|^[a-z0-9_-]+\/[^\s\p{Script=Han}]*$)/iu.test(s) ||
            /[\r\n\t]|^(?:javascript|mailto|data|file|tel):/i.test(s)) return invalid();
        return {kind:'text',text:s};
      }
    }
    return items.size === 1 ? items.values().next().value : {kind:'multiple',items:[...items.values()]};
  }

  const denied = '该项目已被屏蔽或不在可见范围。';
  const badData = 'GitHub 返回的资料不完整，暂时无法核实。';
  const notFound = '未找到或无权访问。请核对仓库名及公开状态。';
  const moved = '地址可能已变更，无法核实新身份。请从 GitHub 核对后粘贴新链接。';
  const limitHit = 'GitHub 请求额度受限，请稍后再试。';
  const slow = '请求超时，请检查网络后重试。';
  class Problem extends Error {
    constructor(message,status=0,location='') {
      super(message); this.status = status; this.location = location;
    }
  }
  function explain(e) {
    if (e instanceof Problem) return e.message;
    if ([401,403,409,429].includes(e?.status) && globalThis.xgitAccount?.readError) return globalThis.xgitAccount.readError(e.status,'search');
    if (e?.name === 'TimeoutError' || /超时|timed? ?out/i.test(e?.message)) return slow;
    if (/\b(?:403|429)\b|限流|额度|rate limit/i.test(e?.message)) return limitHit;
    if (/\b422\b/.test(e?.message)) return 'GitHub 不支持这个条件，请减少关键词后再查。';
    if (/\b5\d\d\b/.test(e?.message)) return 'GitHub 暂时无法返回数据，请稍后再试。';
    return '网络不可用或 GitHub 暂时无法连接，请稍后重试。';
  }
  function checkSession(ctx) {
    if (ctx.signal?.aborted) throw new Problem('已停止查找。');
    if (ctx.epoch!==undefined && ctx.epoch!==globalThis.xgitAccount?.epoch?.()) throw new Problem('GitHub 账号已变化，请重新查找。',409);
  }
  function check(id,ctx) {
    checkSession(ctx);
    if (!validId(id) || (ctx.allowed && !ctx.allowed(id))) throw new Problem(denied);
  }
  // All callers supply constructed REST paths, never a pasted URL or a Location header.
  async function request(id,path,ctx,{limit=512*1024,accept='application/vnd.github+json'}={}) {
    check(id,ctx);
    const ctrl = new AbortController(), stop = () => ctrl.abort();
    const timeout = setTimeout(stop,12000);
    ctx.signal?.addEventListener('abort',stop,{once:true});
    try {
      const response = await (globalThis.xgitAccount?.githubFetch || fetch)(apiRoot + path,{
        credentials:'omit',referrerPolicy:'no-referrer',redirect:'manual',cache:'no-store',
        headers:{Accept:accept},signal:ctrl.signal,
      });
      check(id,ctx);
      const status = response.status;
      if (response.redirected || response.type === 'opaqueredirect' || [301,302,307,308].includes(status)) {
        throw new Problem(moved,301,response.redirected ? '' : response.headers.get('location') || '');
      }
      if ([401,403,409,429].includes(status) && globalThis.xgitAccount?.requiresApi?.()) throw new Problem(globalThis.xgitAccount.readError(status),status);
      if (status === 404 || status === 401 || status === 410) throw new Problem(notFound,status);
      if (status === 429 || (status === 403 && (response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after')))) throw new Problem(limitHit,429);
      if (status === 403) throw new Problem('GitHub 拒绝访问或请求额度受限，请稍后重试。',403);
      if (status !== 200) throw new Problem('GitHub 暂时无法核实（' + status + '）。',status);
      const format = response.headers.get('content-type') || '';
      if (!/^application\/(?:[\w.-]+\+)?json\b/i.test(format) || !response.body) throw new Problem(badData);
      if (Number(response.headers.get('content-length')) > limit) throw new Problem('资料过大，未完成核对。');
      const stream = response.body.getReader(), decoder = new TextDecoder();
      let body = '', size = 0;
      for (;;) {
        const {value,done} = await stream.read();
        if (done) break;
        if ((size += value.byteLength) > limit) throw new Problem('资料过大，未完成核对。');
        body += decoder.decode(value,{stream:true});
      }
      check(id,ctx);
      try { return JSON.parse(body + decoder.decode()); } catch { throw new Problem(badData); }
    } catch (err) {
      if (ctx.signal?.aborted) throw new Problem('已停止查找。');
      if (ctrl.signal.aborted) throw new Problem(slow);
      throw err instanceof Problem ? err : new Problem(explain(err));
    } finally {
      clearTimeout(timeout); ctrl.abort(); ctx.signal?.removeEventListener('abort',stop);
    }
  }
  function publicMeta(x,ctx) {
    if (x?.private !== false || (x.visibility && x.visibility !== 'public')) throw new Problem(notFound,404);
    if (!number(x.id) || !validId(x.full_name) || (x.owner && !same(x.owner.login,x.full_name.split('/')[0])) ||
        (x.name && !same(x.name,x.full_name.split('/')[1])) || (x.default_branch && !validRef(x.default_branch))) throw new Problem(badData);
    check(x.full_name,ctx);
    return x;
  }
  const mismatch = '仓库编号与本机记录不符，名称可能已被重新使用。请先向作者核对。';
  async function metadata(id,knownId,ctx) {
    let info, redirect = false, byNumber = false;
    try { info = await request(id,'/repos/' + id,ctx); }
    catch (e) {
      if (e.status !== 301) throw e;
      redirect = true;
      // Browser manual redirects can be opaque. An independently known numeric ID works even then.
      const loc = e.location.replace(/^https:\/\/api\.github\.com(?=\/)/i,'');
      const name = loc.match(/^\/repos\/(.+)$/)?.[1];
      const numeric = Number(loc.match(/^\/repositories\/(\d+)$/)?.[1]);
      if (validId(name)) {
        info = publicMeta(await request(name,'/repos/' + name,ctx),ctx);
        if (!same(name,info.full_name)) throw new Problem(moved);
      } else {
        const n = loc ? numeric : knownId;
        if (!number(n) || (knownId && n !== knownId)) throw new Problem(moved);
        info = await request(id,'/repositories/' + n,ctx);
        if (info?.id !== n) throw new Problem(moved);
        byNumber = true;
      }
    }
    publicMeta(info,ctx);
    if (knownId && knownId !== info.id) throw new Problem(mismatch);
    if (same(id,info.full_name) && !redirect) return info;
    if (!redirect && !knownId) throw new Problem(moved);
    const target = info.full_name;
    const proof = publicMeta(await request(target,byNumber ? '/repos/' + target : '/repositories/' + info.id,ctx),ctx);
    if (!same(proof.full_name,target) || proof.id !== info.id) throw new Problem(moved);
    check(id,ctx);
    return proof;
  }
  function card(info) {
    return {
      id:info.full_name,repoId:info.id,title:info.full_name.split('/')[1],fetchedAt:Date.now(),
      branch:info.default_branch || 'HEAD',archived:info.archived === true,fork:info.fork === true,
      stars:number(info.stargazers_count) ? info.stargazers_count : 0,
      starsUnknown:!(number(info.stargazers_count) || info.stargazers_count===0),
      lang:typeof info.language === 'string' ? info.language.slice(0,80) : '',
      topics:Array.isArray(info.topics) ? info.topics.filter(t => typeof t === 'string').slice(0,100) : [],
      desc:typeof info.description === 'string' ? info.description.slice(0,2000) : '',imgs:[],
      homepage:typeof info.homepage === 'string' && info.homepage.length <= 350 ? info.homepage : '',
      createdAt:info.created_at,pushedAt:info.pushed_at,updatedAt:info.updated_at,
    };
  }

  function refChoices(link,branch) {
    const {type,parts,scope} = link;
    if (!['tree','blob'].includes(type) || !Array.isArray(parts) || !parts.length || parts.length > 64 ||
        !validRef(parts[0]) || !parts.slice(1).every(validPart) || ![undefined,'heads','tags','sha'].includes(scope)) throw new Problem('引用或路径格式无效。');
    const result = [];
    for (let i = 1; i <= parts.length - (type === 'blob' ? 1 : 0); i++) {
      const path = parts.slice(i).join('/'), ref = parts.slice(0,i).join('/');
      if (!validRef(ref)) break;
      if (ref === 'HEAD' && !scope) {
        if (!validRef(branch) || branch === 'HEAD') throw new Problem('无法确定 HEAD 指向哪个分支。');
        return [{ref:branch,path,type,scope:'heads'}];
      }
      result.push({ref,path,type,scope});
      if (parts[0].includes('/') || scope === 'sha') break;
    }
    if (!result.length) throw new Problem('引用或路径格式无效。');
    return result;
  }
  // Resolve real ref names, not guesses based on the first slash. Tag and branch can coincide.
  async function matching(choices,family,get) {
    const prefix = 'refs/' + family + '/';
    let entries;
    try { entries = await get('/git/matching-refs/' + family + '/' + pathEncode(choices[0].ref)); }
    catch (err) {
      if (err.status !== 404) throw err;
      if (family !== 'heads') return [];
      if (choices.length > 8) throw new Problem('路径较深，无法逐项核对。请从「分支与维护版」选择引用。');
      // Some GitHub gateways do not expose matching-refs. A branch response must echo its exact name.
      entries = [];
      for (const {ref} of choices) {
        try {
          const b = await get('/branches/' + encodeURIComponent(ref));
          if (b?.name !== ref || !sha40(b.commit?.sha)) throw new Problem(badData);
          entries.push({ref:prefix + ref,object:{type:'commit',sha:b.commit.sha}});
        } catch (e) { if (e.status !== 404) throw e; }
      }
    }
    if (!Array.isArray(entries)) throw new Problem(badData);
    const result = [];
    for (const choice of choices) {
      const hits = entries.filter(e => e?.ref === prefix + choice.ref);
      if (!hits.length) continue;
      if (hits.length !== 1 || result.length >= 6) throw new Problem('同名引用过多，无法安全区分。');
      let obj = hits[0].object;
      for (let depth = 0; family === 'tags' && obj?.type === 'tag' && depth < 3; depth++) {
        if (!sha40(obj.sha)) throw new Problem(badData);
        const tag = await get('/git/tags/' + obj.sha);
        if (tag?.sha !== obj.sha) throw new Problem(badData);
        obj = tag.object;
      }
      if (obj?.type !== 'commit' || !sha40(obj.sha)) throw new Problem(badData);
      result.push({...choice,tip:obj.sha,scope:family,label:family === 'tags' ? '标签' : '分支'});
    }
    return result;
  }
  function matchesPath(data,choice) {
    const {type,path} = choice;
    if (Array.isArray(data)) return type === 'tree' && data.length > 0 && data.every(f =>
      typeof f?.path === 'string' && f.path.startsWith(path + '/') && validPart(f.path.slice(path.length + 1)));
    return data?.path === path && data.type === (type === 'blob' ? 'file' : 'dir');
  }
  async function resolve(link,ctx={}) {
    ctx={epoch:globalThis.xgitAccount?.epoch?.(),...ctx};
    const {id} = link;
    check(id,ctx);
    const choices = refChoices(link,ctx.branch), first = choices[0];
    const get = (part,opt) => request(id,'/repos/' + id + part,ctx,opt);
    const hits = [];
    if (first.scope !== 'sha') {
      for (const family of ['heads','tags']) if (!first.scope || first.scope === family) hits.push(...await matching(choices,family,get));
    }
    if ((!first.scope || first.scope === 'sha') && /^[0-9a-f]{7,40}$/i.test(first.ref)) {
      try {
        const commit = await get('/commits/' + first.ref,{limit:2*1024*1024});
        if (!sha40(commit?.sha) || !commit.sha.toLowerCase().startsWith(first.ref.toLowerCase())) throw new Problem('提交编号不符，不能打开这个版本。');
        if (!hits.some(x => x.tip === commit.sha && x.ref === first.ref)) hits.push({...first,tip:commit.sha,scope:'sha',label:'提交'});
      } catch (e) { if (e.status !== 404 && e.status !== 422) throw e; }
    }
    if (hits.length > 8) throw new Problem('候选引用过多，请从「分支与维护版」选择引用。');
    const verified = [], checks = new Map();
    for (const hit of hits) {
      if (hit.path) {
        const route = '/contents/' + pathEncode(hit.path) + '?ref=' + hit.tip;
        if (!checks.has(route)) {
          try {
            const data = await get(route,{accept:'application/vnd.github.object+json',limit:2*1024*1024});
            checks.set(route,matchesPath(data,hit));
          } catch (e) { if (e.status !== 404) throw e; checks.set(route,false); }
        }
        if (!checks.get(route)) continue;
      }
      if (hit.scope !== 'heads' || hits.some(x => x !== hit && x.ref === hit.ref)) hit.sha = hit.tip;
      verified.push(hit);
    }
    check(id,ctx);
    return verified;
  }

  // This is only a small vocabulary for query matching, never for owner/repo or ref equality.
  const variants = new Map(('軟软 體体 網网 絡络 資资 訊讯 開开 項项 輕轻 級级 質质 聲声 樂乐 圖图 畫画 視视 覽览 購购 費费 學学 習习 實实 驗验 經经 濟济 書书 單单 冊册 讀读 寫写 記记 錄录 個个 導导 門门 線线 離离 連连 結结 靜静 態态 無无 內内 設设 備备 漢汉 語语 簡简 轉转 換换 碼码 編编 輯辑 問问 題题 對对 話话 應应 運运 裝装 機机 類类 別别 倉仓 庫库 標标 籤签 樓楼 與与 為为 後后 頁页 賬账 號号 帳账 來来 電电 腦脑 雲云 這这 種种 選选 擇择 證证 曆历 歷历 關关 動动 當当 產产 業业 藝艺 術术 專专 譯译 說说 隱隐 環环 區区 發发 計计 劃划 過过 濾滤 廣广 總总 喚唤 檔档 練练 識识 讓让 賽赛 風风 測测 試试 錢钱 價价 鄉乡 夢梦 達达 車车 營营 養养 課课 尋寻 據据 數数 貓猫').split(' ').map(pair => [...pair]));
  const fold = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\p{Script=Han}]/gu,c => variants.get(c) || c);
  const compact = s => fold(s).replace(/[\s._\-·、，。:：/()（）「」《》]+/gu,'');
  const tokens = s => [...new Set(fold(String(s).replace(/([a-z])([A-Z])/g,'$1 $2')).match(/[a-z0-9+#]+|[\p{Script=Han}]+/gu) || [])];
  const numericId = x => number(x?.repoId) ? x.repoId : undefined;
  const aliasFor = (a,x) => same(a.id,x.id) && (!a.repoId || !numericId(x) || a.repoId === x.repoId);
  // Keep project names and intent separate. A query for several alternatives
  // is not a demand that one description contain all of their names.
  const teamPhrase = /(?:多(?:个|個)?|并行|并发|协同|协作)\s*(?:ai\s*)?(?:编程|编码)?\s*(?:智能体|代理|agents?\b)|(?:智能体|agents?\b)[\s-]*(?:团队|协作|协同|编排|工作台|并行)|\b(?:multi|parallel|multiple|orchestrat(?:e|ing)|collaborative)[ -]*(?:coding[ -]+|ai[ -]+)?agents?\b|\bagents?[ -]+(?:teams?|orchestrat\w*|workbench|workspaces?|collaboration|swarm)\b/i;
  function teamwork(value) {
    const s=fold(value).replace(/協/g,'协').replace(/並/g,'并');
    return teamPhrase.test(s) || /\b(?:team|fleet|swarm) of (?:coding )?agents\b|\bagents? (?:working )?in parallel\b/.test(s) ||
      /\b(?:coding[ -]agents|ai[ -]agents)\b/.test(s) && /\b(?:workspaces?|worktrees?|orchestration|workbench|parallel|delegate)\b/.test(s);
  }
  const ideas = [
    [/语音识别|语音转(?:文字|文本)|音频转写/, 'speech recognition', /speech[ -]to[ -]text|speech recognition|\basr\b|语音识别|转写/],
    [/文字识别|图片转文字|识别图片文字/, 'ocr', /\bocr\b|文字识别/],
    [/(?:相册|照片).*备份|备份.*(?:照片|相册)/, 'photo backup', /\bphoto(?:s)?[ -](?:backup|sync)|备份.*(?:相册|照片)|(?:照片|相册).*备份/],
    [/相册|照片管理/, 'photo gallery', /\bphotos?\b|相册|照片/],
    [/翻译/, 'translation', /translat\w+|翻译/],
    [/笔记/, 'notes', /\bnotes?\b|note[ -]?taking|笔记/],
    [/知识库/, 'knowledge base', /knowledge[ -]base|知识库/],
    [/文件(?:传输|互传|分享)/, 'file transfer', /file[ -](?:sharing|transfer)|文件(?:传输|互传|分享)/],
    [/视频(?:剪辑|编辑)/, 'video editor', /video[ -]edit\w+|视频(?:剪辑|编辑)/],
    [/思维导图/, 'mind map', /mind[ -]?map|思维导图/],
  ];
  const plainName = /^[a-z0-9][a-z0-9._-]{1,48}$/i;
  const generic = /^(?:ai|ml|ide|sdk|api|ui|cli|app|repo|github|open|source|vs|and|or|for|with|find|similar|compare|like|to|the|better|than|alternatives?|tools?|projects?|llms?|multi|agents?|multi-?agents?|claude|codex|cursor|code|coding|teams?|workspaces?|workbench|orchestration|collaborat\w*|parallel|multiple|frameworks?|swarm|desktop|android|ios|macos|linux|windows|web|self-hosted|offline|online|local|docker|python|java|javascript|typescript|rust|kotlin|golang|go|js|ts|ocr|pdf|asr)$/i;
  function intent(text,catalog) {
    const s=fold(text).trim().replace(/協/g,'协').replace(/並/g,'并');
    const syntax=/(?:^|\s)(?:[-\w]+:|[-+"]\S)|[\/\\@?#=]|\b(?:and|not)\b/i.test(s);
    const team=!syntax && teamwork(s);
    const idea=!syntax && !team && ideas.find(([check])=>check.test(s));
    const words=syntax ? [] : (s.match(/[a-z0-9][a-z0-9_.-]*/g)||[]).map(w=>w.replace(/\.+$/,''));
    const named=[...new Set(words.filter(w=>plainName.test(w) && /[a-z]/i.test(w) && !generic.test(w)))];
    const indexed=named.filter(w=>catalog?.has?.(w));
    const comparison=indexed.length>1 || /(?:不如|优于|相比|比较|对比|平替|类似|替代|[、,，<>]|[a-z0-9]\s*[和或与]\s*[a-z]|\b(?:vs\.?|compare|or|alternatives?)\b)/i.test(s);
    const simple=words.length===1 || comparison || /\p{Script=Han}/u.test(s) || team || /\bcoding agents?\b/.test(s);
    const names=simple && named.length<=3 ? named : indexed.slice(0,3);
    const qualifiers=[];
    if (/安卓|\bandroid\b/.test(s)) qualifiers.push('android');
    if (/离线|本机|本地/.test(s)) qualifiers.push('offline');
    if (/自托管|自建|私有部署/.test(s)) qualifiers.push('self-hosted');
    const topic=team ? 'multi-agent' : idea ? idea[1] : '';
    const extra=team ? 'coding agents workspace' : idea && qualifiers.length ? [qualifiers[0],topic].join(' ') : '';
    return {names,team,topic,extra,evidence:idea?.[2],comparison,syntax};
  }
  function relevance(plan,x) {
    const name=x.id.split('/')[1]?.toLowerCase();
    const exact=plan.names.includes(name);
    const summary=fold([name,x.title,x.desc,x.zh,...(x.topics||[])].join(' '));
    const related=plan.team ? teamwork(summary) : !!plan.evidence?.test(summary);
    const workspace=plan.team && related && /工作台|工作区|workspaces?|workbench|worktree|coding[ -]agent/.test(summary);
    return {exact,related,score:(exact?20:0)+(related?4:0)+(workspace?2:0)};
  }
  // At most two additional first-page searches, only after the first succeeds.
  // Never use stored aliases, history or model-generated repository identities.
  function phrases(plan,main,rows=[],catalog,allowed) {
    if(plan.syntax)return [];
    const options=[];
    // Resolve ambiguous names against *packaged public* identities only. Never
    // turn a local favorite, alias or an owner invented by a model into a query.
    if(plan.names.length===1){
      const [word]=plan.names, id=catalog?.get(word);
      if(id && validId(id) && allowed?.(id) && !rows.some(x=>same(x.id,id)))
        options.push(word+' user:'+id.split('/')[0]);
    }
    for(const name of plan.names){
      const exact=rows.some(x=>same(x?.id?.split('/')[1],name));
      if(!exact && !same(name,main))options.push(name+' in:name');
    }
    if(plan.names.some(n=>same(n,main)) && !rows.some(x=>same(x?.id?.split('/')[1],main)))options.push(main+' in:name');
    if(plan.names.length===1 && plan.team) options.push(plan.names[0]+' agents');
    if(!plan.names.length || plan.comparison) options.push(plan.extra,plan.topic);
    return [...new Set(options.filter(q=>q && !same(q,main)))].slice(0,2);
  }
  function primary(text,plan) {
    return plan.names.length>1 && plan.comparison ? plan.names[0]+' in:name' : text;
  }
  function query(text,catalog) {
    const value = compact(text), pieces = tokens(text), plan = intent(text,catalog), literal = fold(text);
    const identifier = !plan.syntax && !plan.comparison && !plan.topic && /^[a-z0-9._ -]{1,100}$/.test(literal) && !!value;
    const pairs = new Set();
    if (/^\p{Script=Han}{4,}$/u.test(value)) for (let i=0;i<value.length-1;i++) pairs.add(value.slice(i,i+2));
    return {value,pieces,pairs:[...pairs],plan,literal,identifier,typos:identifier && value.length>=4 && /[a-z]/.test(value)};
  }
  // One insertion, deletion, substitution or adjacent swap, on the entire
  // public name only. Do not guess short acronyms or change version numbers.
  function oneEdit(a,b) {
    if (b.length<4 || Math.abs(a.length-b.length)>1 || a===b || a.replace(/\D/g,'')!==b.replace(/\D/g,'')) return false;
    let i=0;
    while (i<a.length && a[i]===b[i]) i++;
    if (a.length!==b.length) return a.length>b.length ? a.slice(i+1)===b.slice(i) : b.slice(i+1)===a.slice(i);
    return ((i>0 || a.length>=6) && a.slice(i+1)===b.slice(i+1)) ||
      (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
  }
  function match(q,x,{names=[],translation='',heading,remote=false,readme=false}={}) {
    const [owner,name] = x.id.split('/');
    const {exact,related,score}=relevance(q.plan,x);
    const answer = (tier,reason) => ({tier,reason,score});
    const eq = t => q.value && compact(t) === q.value;
    if (names.some(eq)) return answer(10,'你确认的本机别名');
    if (q.identifier ? same(q.literal,name) : (eq(name) || exact)) return answer(9,'仓库原名完整匹配'+(related?' · 符合用途线索':''));
    const repo = compact(name), login = compact(owner);
    if (q.identifier && same(q.literal,owner)) return answer(8,'作者账号完整匹配');
    if (q.identifier && repo===q.value) return answer(7,'仓库原名近似匹配 · 忽略标点和空格');
    if (q.identifier && login===q.value) return answer(7,'作者账号近似匹配 · 连字符或空格不同，请核对账号');
    if (eq(x.title) && x.title !== translation && x.title !== x.zh) return answer(6,'卡片标题完整匹配');
    if (eq(heading?.text)) return answer(6,'README 标题完整匹配');
    if (q.identifier && q.value.length>=2) {
      if (repo.startsWith(q.value)) return answer(5,'仓库原名前缀匹配');
      if (login.startsWith(q.value)) return answer(5,'作者账号前缀匹配');
      if (repo.includes(q.value)) return answer(4,'仓库原名部分匹配');
      if (login.includes(q.value)) return answer(4,'作者账号部分匹配');
    }
    if (related && (!q.plan.names.length || q.plan.comparison)) return answer(3,q.plan.team?'多智能体协作线索':'相关用途：'+q.plan.topic);
    const fields = [
      ['原名',name],['标题',x.title],['作者',owner],['README 标题',heading?.text],['简介',x.desc],
      ['本机译文',translation],['中文说明',x.zh],['语言',x.lang],['类别',x.cat],
      ...(x.topics || []).map(t => ['主题',t]),...names.map(t => ['本机别名',t]),
    ].filter(([,s]) => typeof s === 'string' && s).map(([source,s]) => [source,compact(s)]);
    if (q.value) {
      const direct = fields.find(([,s]) => s.includes(q.value));
      if (direct) return answer(3,direct[0] + '含搜索短语');
      const where = q.pieces.map(t => fields.find(([,s]) => s.includes(t))?.[0]);
      if (where.length > 1 && where.every(Boolean)) return answer(2,'分词命中：' + [...new Set(where)].join('、'));
      if (q.pairs.length >= 3) {
        const near = fields.find(([,s]) => q.pairs.filter(t => s.includes(t)).length >= q.pairs.length * 0.55);
        if (near) return answer(1,near[0] + '部分相似，需核对作者');
      }
      if (q.typos) {
        const source = oneEdit(q.value,repo) ? '仓库原名' : oneEdit(q.value,login) ? '作者账号' : '';
        if (source) return {...answer(1,source + '近似匹配 · 一处拼写差异，请核对完整仓库名'),typo:true};
      }
    }
    return remote ? answer(0,readme ? 'GitHub README 候选，未核实命中位置' : 'GitHub 搜索候选，未核实命中位置') : null;
  }
  // Merge aliases of the same numeric identity before falling back to case-insensitive full names.
  function distinct(items) {
    const ids = new Set(), slugs = new Set();
    const numbered = new Set(items.filter(numericId).map(x => x.id.toLowerCase()));
    return items.filter(x => {
      const n = numericId(x), slug = x.id.toLowerCase();
      if ((n ? ids.has(n) : numbered.has(slug)) || slugs.has(slug)) return false;
      if (n) ids.add(n);
      slugs.add(slug); return true;
    });
  }
  function ordered(rows,sort) {
    const when = x => Date.parse(x.updatedAt || x.pushedAt) || 0;
    // Relevance bands are hard boundaries. Popularity cannot outrank an exact name or a binding.
    let near=0;
    const shown = rows.sort((a,b) => b.tier - a.tier || (sort === 'stars' ? (b.x.stars || 0) - (a.x.stars || 0) :
      sort === 'updated' ? when(b.x) - when(a.x) : b.score-a.score || Number(b.curated)-Number(a.curated)))
      .filter(r => !r.typo || r.remote || ++near<=12);
    const names = new Map();
    for (const {x} of shown) {
      const raw = x.id.split('/')[1].toLowerCase();
      names.set(raw,(names.get(raw) || 0) + 1);
    }
    for (const row of shown) row.sameName = names.get(row.x.id.split('/')[1].toLowerCase());
    return shown;
  }
  const cleanName = s => typeof s === 'string' ? s.trim().replace(/ +/g,' ') : '';
  function legalName(s) {
    return s && s.length <= 48 && s === cleanName(s) && !invisible.test(s) && !sensitive(s) &&
      !/[/\\:?@=&]|^#|github\.com/i.test(s) && /[\p{L}\p{N}]/u.test(s);
  }
  function directory(opts) {
    const {storage} = opts;
    let raw, rows, issue;
    function load() {
      issue = ''; rows = [];
      if (!storage) return;
      try {
        raw = storage.getItem(key);
        if (raw == null) return;
        if (raw.length > 90000) throw Error();
        const data = JSON.parse(raw), seen = new Set();
        if (data.v !== 1 || !Array.isArray(data.aliases) || data.aliases.length > 200) throw Error();
        for (const a of data.aliases) {
          if (!validId(a.id) || (a.repoId !== undefined && !number(a.repoId)) || !legalName(a.name) || seen.has(compact(a.name))) throw Error();
          seen.add(compact(a.name));
        }
        rows = data.aliases;
      } catch { issue = '本机别名无法读取，已暂停写入。可在设置中清空后重建。'; }
    }
    function commit(next,erase=false) {
      if (opts.stopped?.() || opts.readOnly || (!erase && issue)) throw new Problem(issue || '本机存储暂不可写。');
      if (next.length > 200) throw new Problem('最多可记住 200 个别名，请先解绑不再使用的名称。');
      try {
        if (storage.getItem(key) !== raw) throw new Problem('别名已在另一页面变更，请重新打开后再编辑。');
        const data = JSON.stringify({v:1,aliases:next});
        if (erase) storage.removeItem(key); else storage.setItem(key,data);
        raw = erase ? null : data; rows = next; issue = '';
      } catch (e) { throw e instanceof Problem ? e : new Problem('别名未保存，请检查本机存储空间或权限。'); }
    }
    function bind(name,x,prior) {
      if (!legalName(name) || opts.blocked?.(name)) throw new Problem('请填写 1–48 个字符的简短称呼，不含链接、口令或特殊指令。');
      if (lookup(name) !== prior) throw new Problem('这个别名的归属已变化，请重新确认。');
      commit([{name,id:x.id,repoId:numericId(x)},...rows.filter(a => a !== prior)]);
    }
    const lookup = name => rows.find(a => compact(a.name) === compact(name));
    function sync() {
      if (!storage) return;
      try { if (storage.getItem(key) !== raw) load(); }
      catch { load(); }
    }
    load();
    return {load,sync,lookup,bind,unlink:a => commit(rows.filter(b => a !== b)),erase:() => commit([],true),
      clear(){ raw = null; rows = []; issue = ''; storage?.removeItem(key); },
      get issue(){ return issue; },get rows(){ return rows; }};
  }

  // Only keep a short, verifiable heading, never the README or a rendered fragment of remote markup.
  function readHeading(data) {
    if (data?.type !== 'file' || data.encoding !== 'base64' || typeof data.content !== 'string' ||
        typeof data.path !== 'string' || !data.path.split('/').every(validPart)) throw new Problem(badData);
    const encoded = data.content.replace(/\s/g,'').slice(0,65536);
    let lines;
    try {
      const bytes = Uint8Array.from(atob(encoded),c => c.charCodeAt(0));
      lines = new TextDecoder().decode(bytes).split(/\r?\n/).slice(0,100);
    } catch { throw new Problem(badData); }
    let fence = '', front = false, comment = false;
    for (let i=0;i<lines.length;i++) {
      const line = lines[i].trim();
      if (i === 0 && line === '---') { front = true; continue; }
      if (front) { if (line === '---') front = false; continue; }
      if (line.includes('<!--')) comment = true;
      if (comment) { if (line.includes('-->')) comment = false; continue; }
      if (/^(?:```|~~~)/.test(line)) { fence = fence === line.slice(0,3) ? '' : fence || line.slice(0,3); continue; }
      if (fence || !line || line.length > 240 || /^ {4}|^\t/.test(lines[i])) continue;
      const candidate = line.match(/^#{1,2}\s+(.+)$/)?.[1] || line.match(/^<h[12]\b[^>]*>(.+)<\/h[12]>$/i)?.[1] ||
        (/^={3,}\s*$/.test(lines[i+1]) ? line : '');
      const text = candidate.replace(/<[^>]*>|!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]*)\]\([^)]*\)/g,'$1').replace(/[*`]|\s+#+$/g,'').trim();
      if (text && !sensitive(text) && !invisible.test(text)) return {text,line:i+1,path:data.path};
    }
    return null;
  }

  const el = (tag,className,text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const note = text => el('p','xgf-note',text);
  const row = (...children) => {
    const node = el('div','xgf-row'); node.append(...children); return node;
  };
  const time = ms => ms ? new Date(ms).toLocaleString('zh-CN',{hour12:false}) : '时间未知';
  const sorts = {best:'相关度',stars:'热度',updated:'最近更新'};
  function create(opts={}) {
    const book = directory(opts), memory = new Map();
    let current;
    const active = s => !!s && s === current && !opts.stopped?.();
    const allowed = id => validId(id) && !opts.blocked?.(id) && (!opts.allowed || opts.allowed(id));
    const publicEntry = x => !!x && (x.private===undefined || x.private===false) && (x.visibility===undefined || x.visibility==='public');
    const visible = x => publicEntry(x) && allowed(x.id) &&
      Array.isArray(x.topics || []) && ![x.title,x.desc,x.zh,...(x.topics || [])].some(t => typeof t === 'string' && opts.blocked?.(t));
    // A user: result must belong to that exact account, not a matching name,
    // substring, alias or redirected owner. Check before deduplication/accept.
    const eligible = (s,x) => visible(x) && (!s.item.author || (
      same(x.id.split('/')[0],s.item.author) && (x.full_name===undefined || same(x.full_name,x.id)) &&
      (x.owner===undefined || same(typeof x.owner==='string' ? x.owner : x.owner?.login,s.item.author))));
    const known = id => opts.known?.(id) || opts.projects?.().find(x => same(x.id,id));
    const names = x => book.rows.filter(a => aliasFor(a,x) && !opts.blocked?.(a.name)).map(a => a.name);
    const aliases = id => {
      if (!allowed(id)) return [];
      const x = known(id) || {id};
      return visible(x) ? names(x) : [];
    };
    const confidential = q => !!book.issue || book.rows.some(a => {
      const name=compact(a.name);
      return q.value.includes(name) || q.original===name;
    });
    // The assistant must recognise an alias before parsing it as filters. Return
    // only a visible, compatible ID, never the contents of the local directory.
    function localHint(text) {
      book.sync();
      if (!confidential(query(text))) return null;
      const a = book.lookup(text);
      if (!a || opts.blocked?.(a.name) || !allowed(a.id)) return {localOnly:true};
      const x = known(a.id);
      if (x && (!visible(x) || !aliasFor(a,x))) return {localOnly:true};
      return {localOnly:true,id:a.id};
    }
    const say = msg => opts.toast?.(msg);
    function accept(x) {
      if (!visible(x)) return;
      const old = opts.known?.(x.id);
      if (old && (!visible(old) || (numericId(old) && numericId(x) && old.repoId!==x.repoId))) return;
      const y = opts.accept ? opts.accept(x) : x;
      if (!visible(y) || !same(y.id,x.id) || (numericId(y) && numericId(x) && y.repoId !== x.repoId)) return;
      return y;
    }
    function stop() {
      const s = current;
      current = undefined;
      s?.ctrl?.abort();
    }
    function resetSession() { stop(); memory.clear(); }
    function clear() { resetSession(); book.clear(); }
    function state() {
      const s = current;
      if (!s) return {busy:false,error:'',more:false,status:'',exact:false,localOnly:false};
      const exact = s.item.kind !== 'text';
      return {kind:s.item.kind,exact,localOnly:s.localOnly || s.recovered,busy:!!s.ctrl,error:s.error,
        more:!exact && !s.localOnly && !s.cancelled && !s.recovered && s.hasMore,status:s.task || s.status || ''};
    }
    function remember(s) {
      if (s.item.kind === 'invalid' || s.item.kind === 'multiple') return;
      memory.delete(s.key);
      if (memory.size >= 8) memory.delete(memory.keys().next().value);
      const {sort,readme,remote,hasMore,page,stamp,generated,headings,archive,choice,verified,choices,omitted,expanded,partial} = s;
      memory.set(s.key,{sort,readme,remote,hasMore,page,stamp,generated,headings,archive,choice,verified,choices,omitted,expanded,partial});
    }
    function abort(s) {
      if (!active(s) || !s.ctrl) return;
      const ctrl = s.ctrl; s.ctrl = null; s.task = '';
      if (s.authorTask) { s.authorTask=false; s.authorNotice='已停止查找相近作者。'; }
      else { s.error = ''; s.cancelled = true; }
      ctrl.abort(); paint(s);
    }
    async function work(s,task,action,{authors=false}={}) {
      if (!active(s) || s.ctrl) return;
      const ctrl = new AbortController();
      const live = () => active(s) && s.ctrl === ctrl && !ctrl.signal.aborted;
      const ctx = {signal:ctrl.signal,epoch:globalThis.xgitAccount?.epoch?.(),allowed:id => live() && allowed(id)};
      s.ctrl = ctrl; s.task = task; s.authorTask=authors;
      // An optional account lookup must not replace a repository error/retry
      // or disable pagination when cancelled.
      if (!authors) { s.error = ''; s.cancelled = false; }
      paint(s);
      try { await action(ctx,live); }
      catch (err) {
        if (!live()) return;
        if (authors) s.authorNotice='相近作者暂不可用：' + explain(err);
        else if (s.item.author && (err?.status===422 || /\b422\b/.test(err?.message))) s.error='GitHub 无法按这个账号查找项目，请核对完整账号。';
        else s.error = explain(err);
      }
      finally {
        if (live()) {
          s.ctrl = null; s.task = ''; s.authorTask=false;
          if (!authors) remember(s);
          paint(s);
        }
      }
    }
    function results(s) {
      const queries = s.q;
      const byId = new Map(s.remote.filter(x=>eligible(s,x)).map(x => [x.id.toLowerCase(),x]));
      const local = (opts.projects?.() || []).filter(x => eligible(s,x) &&
        (!s.generated.has(x.id.toLowerCase()) || names(x).length || s.localOnly));
      const locals = new Set(local.map(x => x.id.toLowerCase()));
      const ranked = [];
      for (const x of distinct([...byId.values(),...local])) {
        const k = x.id.toLowerCase(), remote = byId.has(k);
        const heading = s.headings.get(k)?.value;
        const entry = s.item.author ? {tier:8,reason:'作者账号完整匹配',score:0} :
          match(queries,x,{translation:opts.translate?.(x),names:names(x),heading,remote,readme:s.readme});
        if (entry) ranked.push({...entry,x,heading,remote,local:locals.has(k),curated:!!opts.curated?.(x)});
      }
      return ordered(ranked,s.sort);
    }
    function paint(s) {
      if (!active(s)) return;
      s.head.replaceChildren();
      s.status = '';
      if (s.item.kind === 'text') {
        s.rows = results(s);
        s.evidence = new Map(s.rows.map(r => [r.x.id.toLowerCase(),r]));
        keywordHead(s);
      } else exactHead(s);
      if (!s.localOnly && !s.recovered && globalThis.xgitAccount?.channel) s.head.append(note(globalThis.xgitAccount.channel()));
      if (s.ctrl) s.head.append(row(note(s.task),button('停止',() => abort(s))));
      if (s.cancelled) {
        s.head.append(note('已停止，本页已有结果仍可查看。'));
        if (s.retry) s.head.append(button('继续查找',() => more()));
      }
      if (s.error) s.head.append(el('p','xgf-warn',s.error));
      s.draw(s.rows.map(r => r.x));
      opts.footer?.();
    }
    async function locate(s) {
      if (!active(s) || s.ctrl || s.item.kind !== 'repo') return;
      const {id,type,href} = s.item;
      const old = s.archive, chosen = s.choice;
      s.verified = false; s.choices = []; s.choice = null; s.target = null; s.recovered = false;
      s.localOnly = false; s.changedRef = '';
      return work(s,'正在核对公开仓库身份…',async (ctx,live) => {
        const saved = book.rows.find(a => same(a.id,id) && a.repoId);
        const previous = numericId(old?.card) || saved?.repoId || numericId(known(id));
        let info;
        try { info = await metadata(id,previous,ctx); }
        catch (e) {
          if (live() && (e.status === 404 || e.message === denied || e.message === mismatch)) s.archive = null;
          throw e;
        }
        if (!live()) return;
        const x = card(info);
        if (!visible(x)) { s.archive = null; throw new Problem(denied); }
        if (!same(x.id,id)) {
          s.target = {id:x.id,repoId:x.repoId,href:web + x.id + href.slice(web.length + id.length)};
          return;
        }
        const accepted = accept(x);
        if (!accepted) { s.archive = null; throw new Problem(denied); }
        s.archive = {card:x,accepted,at:Date.now()};
        s.verified = true;
        if (!type) return;
        s.task = '正在核对分支、标签与文件路径…'; paint(s);
        const choices = await resolve({...s.item,id:x.id},{...ctx,branch:x.branch});
        if (!live()) return;
        s.choices = choices;
        if (!choices.length) throw new Problem('指定分支、标签、提交或路径不存在，可能已删除或无权访问。未切换到默认分支。');
        const sameChoice = choices.find(c => c.ref === chosen?.ref && c.scope === chosen.scope && c.path === chosen.path);
        if (chosen && (!sameChoice || sameChoice.tip !== chosen.tip)) {
          s.changedRef = '先前选择的引用已变化或不可用（上次提交 ' + chosen.tip.slice(0,12) + '）。请核对后重新选择。';
        } else s.choice = sameChoice || (choices.length === 1 ? choices[0] : null);
      });
    }
    function localize(s,sort=s.sort) {
      Object.assign(s,{localOnly:true,sort,remote:[],error:'',retry:null,readme:false,page:0,hasMore:false,
        authors:null,authorNotice:'',headings:new Map()});
    }
    async function pageOf(s,op) {
      if (!active(s) || s.ctrl) return;
      book.sync();
      if (s.localOnly || confidential(s.q)) {
        localize(s,op.sort);
        paint(s); return;
      }
      const {sort,page,readme,fresh} = op;
      const q = s.item.author ? s.item.text : readme ? s.item.text+' in:readme' : primary(s.item.text,s.q.plan);
      if (q.length > 240) return say('请缩短关键词后再查 README。');
      const url = term => '/search?page=' + page + '&sort=' + sort + (fresh ? '&fresh=1' : '') + '&q=' + encodeURIComponent(term);
      s.retry = op; s.recovered = false;
      const message = fresh ? '正在刷新首批…' : `正在查找${readme ? ' README' : ''}第 ${page} 页…`;
      return work(s,message,async (ctx,live) => {
        const {signal} = ctx;
        let data = await opts.api(url(q),{signal});
        if (!live()) return;
        checkSession(ctx);
        if (!Array.isArray(data)) throw new Problem(badData);
        const first = page === 1, mainSize=data.length, accepted = [], local = new Set((opts.projects?.() || []).map(x => x.id.toLowerCase()));
        const expanded=[];
        let partial='';
        if(first && !readme && !s.item.author && sort==='best'){
          for(const term of phrases(s.q.plan,q,data.filter(visible),opts.catalog,allowed)){
            book.sync();
            if(!live() || confidential(s.q))break;
            if(confidential(query(term)) || opts.blocked?.(term) || sensitive(term))continue;
            try{
              const extra=await opts.api(url(term),{signal});
              if(!live())return;
              if(!Array.isArray(extra))throw new Problem(badData);
              expanded.push(term);data=data.concat(extra);
            }catch(e){partial='补充搜索未完成：'+explain(e);break;}
          }
        }
        if(!live())return;
        checkSession(ctx);
        book.sync();
        if (confidential(s.q)) return localize(s,sort);
        // An update may mutate a shared db card. Discard case and numeric duplicates before it can.
        const reviewed = data.filter(x=>eligible(s,x) && (!s.item.author || !x.archived)), candidates = distinct(reviewed);
        for (const x of candidates) {
          const y = accept(x);
          if (y) {
            if (!local.has(y.id.toLowerCase())) s.generated.add(y.id.toLowerCase());
            accepted.push(y);
          }
        }
        s.omitted = (first ? 0 : s.omitted) + data.length - reviewed.length + candidates.length - accepted.length;
        s.remote = distinct([...(first ? [] : s.remote),...accepted]);
        if (first) {
          Object.assign(s,{expanded,partial});
          s.headings = new Map(); s.scan = '';
          const stamp = data[0]?.fetchedAt;
          s.stamp = number(stamp) && stamp <= Date.now() ? stamp : null;
        }
        Object.assign(s,{page,sort,readme,hasMore:mainSize >= 24 && page < 40,retry:null});
      });
    }
    async function more(refresh=false) {
      const s = current;
      if (!active(s) || s.ctrl) return;
      if (s.item.kind === 'repo') return locate(s);
      if (s.item.kind !== 'text') return;
      if (!refresh && s.retry) return pageOf(s,s.retry);
      if (refresh || s.hasMore) return pageOf(s,{sort:s.sort,readme:s.readme,page:refresh ? 1 : s.page + 1,fresh:!!refresh});
    }
    function pending(s) {
      return s.rows.filter(r => r.remote && !s.headings.has(r.x.id.toLowerCase())).slice(0,5);
    }
    async function scan(s) {
      book.sync();
      if (!active(s) || s.ctrl || s.localOnly || confidential(s.q)) return;
      const batch = pending(s);
      return work(s,'正在核对 README 标题…',async (ctx,live) => {
        let failed = 0;
        for (const {x} of batch) {
          if (!live()) return;
          const id = x.id, k = id.toLowerCase();
          try {
            const data = await request(id,'/repos/' + id + '/readme',ctx,{limit:768*1024});
            if (!live()) return;
            const h = readHeading(data);
            if (h && !opts.blocked?.(h.text) && !opts.blocked?.(h.path)) s.headings.set(k,{value:h,at:Date.now()});
            else s.headings.set(k,{});
          } catch (e) {
            if (!live()) return;
            if ([401,403,409,429].includes(e.status) || e.message === slow || !e.status && e.message !== badData) {
              s.scan = '已中止核对：' + explain(e); return;
            }
            failed++; s.headings.set(k,{});
          }
          s.task = `已尝试 ${s.headings.size} 个 README，正在核对…`; paint(s);
        }
        s.scan = `本批核对 ${batch.length} 个${failed ? `，${failed} 个无法读取` : ''}。仅取开头 100 行内的首个标题，不代表整篇。`;
      });
    }
    async function start(value,{host,draw,restoring=false,suggestion:hint}={}) {
      stop();
      if (opts.stopped?.()) return;
      book.load();
      let item = parse(value);
      if (item.kind === 'text' && (opts.blocked?.(item.text) || item.author && opts.blocked?.(item.author))) item = invalid('该关键词已被屏蔽，请更换公开关键词。');
      if (item.kind === 'repo' && (!allowed(item.id) || opts.blocked?.(item.parts?.join('/') || ''))) item = invalid(denied);
      if (item.kind === 'repo' && !item.suggestion && typeof hint === 'string') item.suggestion = suggestion(hint);
      const text = item.kind === 'text', q = text ? query(item.text,opts.catalog) : null;
      // Canonicalizing an author marker must not erase an exact local alias.
      if (item.author) q.original=compact(value);
      const k = text ? 'q:' + item.text : item.href;
      const prior = memory.get(k);
      const s = current = {
        key:k,item,q,draw,head:el('section','xgf xgf-head'),rows:[],remote:[],page:0,sort:prior?.sort || (item.author ? 'stars' : 'best'),
        error:'',hasMore:text,task:'',omitted:0,headings:new Map(),readme:false,generated:prior?.generated || new Set(),
        archive:prior?.archive,choice:prior?.choice,choices:[],localOnly:text ? confidential(q) : true,
        recovered:!!restoring,
      };
      host.append(s.head);
      if (restoring && prior && !(text && s.localOnly)) Object.assign(s,prior);
      if (restoring || !['text','repo'].includes(item.kind) || (text && s.localOnly)) { paint(s); return; }
      return more();
    }

    // Native buttons keep touch and keyboard behavior. Stop bubbling inside cards so these
    // actions never trigger the surrounding project's click handler or activity recorder.
    function button(text,action,extra='') {
      const b = el('button','xgf-btn' + (extra ? ' ' + extra : ''),text);
      b.type = 'button';
      if (action) b.addEventListener('click',async event => {
        event.stopPropagation(); event.preventDefault();
        if (opts.stopped?.()) return;
        try { await action(); }
        catch (e) { say(e instanceof Problem ? e.message : '无法完成这个操作，请重试。'); }
      });
      return b;
    }
    function run(kind,id,opt) {
      if (!allowed(id)) return say(denied);
      return opts.run?.(kind,id,opt);
    }
    function title(s,label,refresh) {
      const line = row(el('h2','',label));
      line.classList.add('results-head');
      if (refresh) {
        const reload = button(refresh);
        reload.dataset.act = 'refresh'; reload.disabled = !!s.ctrl; line.append(reload);
      }
      const close = button('✕',null,'clear-search');
      close.setAttribute('aria-label','关闭搜索'); close.dataset.act = 'clearSearch';
      line.append(close); s.head.append(line);
    }
    function identity(id) {
      const label = el('b','xgf-id',id);
      label.dir = 'ltr';
      const copy = button('复制',async () => {
        if (!allowed(id)) return say(denied);
        try { await navigator.clipboard.writeText(id); say('已复制完整仓库名'); }
        catch {
          const sel = window.getSelection(), range = document.createRange();
          range.selectNodeContents(label); sel.removeAllRanges(); sel.addRange(range);
          say('已选中仓库名，请手动复制');
        }
      });
      copy.setAttribute('aria-label','复制 ' + id);
      return row(label,copy);
    }
    function origin(link) {
      const a = el('a','xgf-btn','看原页面 ↗');
      a.href = link.href; a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.referrerPolicy = 'no-referrer'; a.dataset.xrExternal = '';
      a.addEventListener('click',event => {
        event.stopPropagation();
        if (opts.stopped?.() || !allowed(link.id)) event.preventDefault();
      });
      return a;
    }
    function editAlias(s,x,hint,slot) {
      if (!active(s) || !visible(x)) return say(denied);
      if (book.issue || opts.readOnly) return say(book.issue || '本机存储暂不可写。');
      const box = el('div','xgf-edit'), input = el('input'), message = note('');
      box.addEventListener('click',e => e.stopPropagation());
      input.placeholder = '输入常用中文名或别名'; input.autocomplete = 'off'; input.maxLength = 48;
      input.setAttribute('aria-label','本机别名');
      if (legalName(hint) && !opts.blocked?.(hint)) input.value = hint;
      const save = button('确认记住',() => {
        if (!active(s) || !visible(x)) return;
        const name = cleanName(input.value), prior = book.lookup(name);
        if (prior && !aliasFor(prior,x) && !allowed(prior.id)) return say('该名称已绑定不可见仓库，请先在设置中处理。');
        book.bind(name,x,prior); say('已在本机记住 ' + name);
        if (s.q && confidential(s.q)) {
          const ctrl = s.ctrl; s.ctrl = null; ctrl?.abort();
          s.task=''; s.authorTask=false; localize(s);
        }
        remember(s); paint(s);
      },'xgf-em');
      const describe = () => {
        const prior = book.lookup(cleanName(input.value));
        const change = prior && !aliasFor(prior,x);
        save.textContent = change ? '确认改绑' : '确认记住';
        message.textContent = change ? `已绑定 ${allowed(prior.id) ? prior.id : '不可见项目'}。确认后改为 ${x.id}。` :
          `仅在本机将这个称呼关联到 ${x.id}，不上传、不同步。`;
      };
      input.addEventListener('input',describe); describe();
      box.append(input,message,row(save,button('取消',() => box.remove())));
      slot.querySelector('.xgf-edit')?.remove(); slot.append(box); input.focus();
    }
    function aliasButton(s,x,slot) {
      const hint = s.item.suggestion || (/\p{Script=Han}/u.test(s.item.text || '') ? s.item.text : '');
      return button('记住这个中文名',() => editAlias(s,x,hint,slot));
    }
    function settings(host) {
      book.load();
      const panel = el('details','xgf xgf-settings');
      panel.dataset.finderSettings = '';
      function show() {
        panel.replaceChildren(el('summary','',`本机搜索别名 · ${book.rows.length}`),
          note('只在这台设备使用，不上传、不同步，不会自动学习。改绑前请先查到新的公开仓库。'));
        if (book.issue) panel.append(el('p','xgf-warn',book.issue));
        if (opts.readOnly) panel.append(note('存储只读，暂不能修改。'));
        const shown = book.rows.filter(a => allowed(a.id) && !opts.blocked?.(a.name));
        if (shown.length !== book.rows.length) panel.append(note('已隐藏被屏蔽的关联，清空时一并移除。'));
        for (const a of shown) {
          const item = el('div','xgf-binding');
          item.append(el('b','',a.name),note(a.id + (a.repoId ? ' · 仓库编号 ' + a.repoId : '')));
          if (!opts.readOnly) item.append(row(button('改绑',() => {
            const input = el('input'), box = el('div','xgf-edit');
            input.placeholder = '新的 owner/repo'; input.maxLength = 140; input.autocomplete = 'off';
            input.setAttribute('aria-label','改绑仓库');
            box.append(input,row(button('确认改绑',() => {
              const id = input.value.trim();
              const target = allowed(id) && known(id);
              if (!visible(target) || !same(target.id,id)) return say('请先精确查找并核对新仓库。');
              book.bind(a.name,target,a); say('已改绑到 ' + target.id); show();
            }),button('取消',() => box.remove())));
            item.querySelector('.xgf-edit')?.remove(); item.append(box); input.focus();
          }),button('解绑',() => { book.unlink(a); say('已解绑'); show(); })));
          panel.append(item);
        }
        if ((book.rows.length || book.issue) && !opts.readOnly) {
          const erase = button('清空所有别名',() => {
            erase.replaceWith(row(button('确认清空',() => { book.erase(); memory.clear(); say('已清空所有本机别名'); show(); }),button('取消',show)));
          });
          panel.append(erase);
        }
      }
      show(); host.querySelector('[data-finder-settings]')?.remove(); host.append(panel);
    }

    function choose(s) {
      const label = c => `${c.label} ${c.ref} · ${c.tip.slice(0,12)}${c.path ? ' · ' + (c.type === 'tree' ? '目录 ' : '文件 ') + c.path : ''}`;
      if (s.changedRef) s.head.append(el('p','xgf-warn',s.changedRef));
      if (s.choices.length > 1 || s.changedRef) {
        s.head.append(note('请按分支、标签和路径选择要查看的版本：'));
        for (const c of s.choices) {
          const b = button(label(c),() => {
            if (!active(s) || !allowed(s.item.id)) return;
            s.choice = c; s.changedRef = ''; remember(s); paint(s);
          },'xgf-choice');
          b.setAttribute('aria-pressed',String(s.choice === c)); s.head.append(b);
        }
      }
      if (s.choice) {
        const choice = s.choice;
        s.head.append(el('p','xgf-current','当前：' + label(choice)),
          note((choice.sha ? '已锁定提交 ' : '核对时的提交 ') + choice.tip));
      }
    }
    function exactHead(s) {
      const {item,head} = s;
      if (item.kind === 'invalid') {
        title(s,'无法识别输入'); head.append(note(item.message)); return;
      }
      if (item.kind === 'multiple') {
        title(s,'请选择要核对的地址');
        const items = item.items.filter(x => allowed(x.id) && !opts.blocked?.(x.parts?.join('/') || ''));
        head.append(note('尚未联网。只会核对你选择的这一项。'));
        for (const link of items) {
          const suffix = link.href.slice(web.length + link.id.length);
          head.append(button(link.id + decodeURIComponent(suffix),() => {
            if (active(s) && allowed(link.id)) return opts.run?.('search',link.href);
          },'xgf-choice'));
        }
        if (items.length < item.items.length) head.append(note('已隐藏被屏蔽的地址。'));
        return;
      }
      title(s,'指定仓库','重新核对');
      if (!allowed(item.id)) { head.append(note(denied)); return; }
      head.append(identity(item.id));
      const suffix = item.href.slice(web.length + item.id.length);
      if (suffix) head.append(note('指定页面：' + decodeURIComponent(suffix)));
      if (s.target) {
        const target = s.target;
        if (!allowed(target.id)) { head.append(note(denied)); return; }
        head.append(note(`仓库已更名或转移到 ${target.id} · 已按仓库编号 ${target.repoId} 复核。不会自动切换。`),
          button('核对新地址 ' + target.id,() => {
            if (!active(s) || !allowed(target.id)) return;
            return opts.run?.('search',target.href);
          }));
        return;
      }
      const cached = s.archive?.card;
      if (!s.verified || !visible(cached)) {
        const x = cached || known(item.id);
        if (visible(x) && same(x.id,item.id) && ![notFound,denied,mismatch].includes(s.error)) {
          head.append(note(`本机资料 · ${time(s.archive?.at || x.fetchedAt)}，未重新核实。`));
          if (x.desc) head.append(note(x.desc));
        } else if (s.recovered) head.append(note('已恢复地址，尚未联网。请点「重新核对」。'));
        return;
      }
      const x = cached, id = x.id;
      head.append(note(`${s.recovered ? '上次核对' : '已核对'} · ${time(s.archive.at)} · ${id} · 仓库编号 ${x.repoId}`));
      if (x.desc) head.append(el('p','xgf-desc',x.desc));
      const translated = opts.translate?.(x);
      if (translated && translated !== x.desc && !opts.blocked?.(translated)) head.append(note('本机译文：' + translated));
      const labels = [x.fork && 'Fork（未切换到上游）',x.archived && '已归档 · 只读',x.lang,
        (x.starsUnknown ? '—' : x.stars.toLocaleString('zh-CN')) + ' Star',x.branch !== 'HEAD' && '默认分支 ' + x.branch];
      head.append(note(labels.filter(Boolean).join(' · ')));
      if (item.type) choose(s);
      const actions = row();
      if (!item.type || s.choice) {
        const opt = s.choice ? {...s.choice,href:item.href} : {};
        actions.append(button(item.type ? (s.choice.path ? '打开指定路径' : '阅读指定版本') : '阅读项目',() => run('read',id,opt),'xgf-em'),
          button('分支与维护版',() => run('versions',id,opt)));
        if (s.choice) actions.append(button('研究此版本',() => run('study',id,opt)));
      }
      if (item.type && !s.choice && !s.ctrl) head.append(note('未打开任何版本。以下操作只针对整个仓库。'));
      if (!item.type && window.xgitCreator) actions.append(button('找同类 · 写稿',()=>run('creator',id),'xgf-em'));
      actions.append(button(item.type ? '仓库详情' : '看项目',() => run('detail',id)),
        button('收藏仓库',() => run('save',id)),origin(item),aliasButton(s,x,head));
      head.append(actions);
      const local = names(x);
      if (local.length) head.append(note('本机别名：' + local.join('、')));
    }
    const publicLogin = login => validLogin(login) && !opts.blocked?.(login) && !opts.blocked?.('user:'+login) &&
      !confidential({value:compact('user:'+login)});
    const canFindAuthors = term => typeof opts.searchAuthors==='function' && term.length>=2 && publicLogin(term);
    function authorAction(s) {
      if (!active(s) || s.ctrl) return false;
      book.sync();
      if (!s.localOnly && !confidential(s.q)) return true;
      localize(s); paint(s); return false;
    }
    function byAuthor(s,login) {
      if (!authorAction(s)) return;
      if (!publicLogin(login)) return say('账号不可用或含本机别名。未联网。');
      return opts.run?.('search','user:'+login);
    }
    // This is the only account-directory request. Never turn derived names,
    // saved cards, aliases or even a returned candidate into another request.
    function findAuthors(s,term) {
      if (!authorAction(s) || !canFindAuthors(term)) return;
      s.authors=null; s.authorNotice='';
      return work(s,'正在向 GitHub 查找相近的公开账号…',async (ctx,live) => {
        const data=await opts.searchAuthors(term,{signal:ctx.signal});
        if (!live()) return;
        checkSession(ctx); book.sync();
        if (confidential(s.q)) return localize(s);
        if (!Array.isArray(data)) throw new Problem(badData);
        const people=new Map();
        for (const person of data.slice(0,10)) {
          if (!publicEntry(person) || !publicLogin(person.login) || !['User','Organization'].includes(person.type)) continue;
          const {login,type}=person, key=login.toLowerCase();
          if (!people.has(key)) people.set(key,{login,type});
        }
        s.authors=[...people.values()];
      },{authors:true});
    }
    function authorTools(s) {
      if (!opts.run || s.localOnly || confidential(s.q)) return;
      const {item,head}=s, term=item.author || item.text;
      const direct=!item.author && publicLogin(term), nearby=canFindAuthors(term);
      if (!direct && !nearby) return;
      const tools=row();
      if (direct) {
        const b=button('按作者查',()=>byAuthor(s,term));
        b.title='只查 @'+term+' 名下的公开项目'; b.disabled=!!s.ctrl; tools.append(b);
      }
      if (nearby) {
        const b=button('找相近作者',()=>findAuthors(s,term));
        b.title='向 GitHub 查询相近的个人和组织账号'; b.disabled=!!s.ctrl; tools.append(b);
      }
      head.append(tools);
      if (s.authorNotice) head.append(note(s.authorNotice));
      if (!s.authors) return;
      const people=s.authors.filter(a=>publicLogin(a.login));
      if (!people.length) { head.append(note('未找到可显示的公开账号，请试试更短的账号片段。')); return; }
      const choices=el('div','xgf-authors');
      for (const {login,type} of people) {
        const b=button('@'+login+' · '+(type==='Organization'?'组织':'个人'),()=>byAuthor(s,login));
        b.dir='ltr'; b.disabled=!!s.ctrl; choices.append(b);
      }
      head.append(note('GitHub 账号候选 · 请核对完整账号，点选后再查项目。'),choices);
    }
    function keywordHead(s) {
      const {head,rows,item} = s;
      title(s,item.author ? `${item.author} 的项目` : `搜索「${item.text}」`,s.localOnly ? '' : '强制刷新');
      if (item.author) head.append(note(s.localOnly ? '仅显示本机记录中属于该账号的项目。' :
        '按账号精确匹配，联网搜索公开、未归档项目。打开项目可关注作者。'));
      const bar = row();
      bar.setAttribute('role','group'); bar.setAttribute('aria-label','同档排序');
      for (const [value,label] of Object.entries(sorts)) {
        const b = button(label,() => pageOf(s,{page:1,sort:value,readme:s.readme}));
        b.setAttribute('aria-pressed',String(value === s.sort)); b.disabled = !!s.ctrl; bar.append(b);
      }
      head.append(bar);
      if (s.localOnly) {
        head.append(note(book.issue || '本机别名只在这里匹配，不向 GitHub 发送搜索词。'));
        const hit = !item.author && book.lookup(item.text);
        if (hit) {
          if (!allowed(hit.id)) head.append(note(denied));
          else if (!rows.some(r => aliasFor(hit,r.x))) {
            head.append(note(`你确认的本机别名 · ${hit.id}，本机暂无对应资料。`),
              button('仅联网核对 ' + hit.id,() => { if (allowed(hit.id)) return opts.run?.('search',hit.id); }));
          }
        }
      } else {
        authorTools(s);
        if (!item.author) {
          const readme = button(s.readme ? '返回普通搜索' : '查 README',() => pageOf(s,{page:1,sort:s.sort,readme:!s.readme}));
          readme.disabled = !!s.ctrl; bar.append(readme);
        }
        const n = pending(s).length;
        if (s.readme && n) {
          const check = button(`核对前 ${n} 仓标题（${n} 次请求）`,() => scan(s));
          check.disabled = !!s.ctrl; head.append(row(check));
        }
        if (s.readme) head.append(note('当前在 GitHub README 范围找候选。只有点「核对」才会按顺序读取公开 README 的开头。'));
        if (s.expanded?.length) head.append(note('同时查找：'+s.expanded.join('、')+' · 翻页只查主搜索词'));
        if (s.partial) head.append(note(s.partial));
        if (s.scan) head.append(note(s.scan));
      }
      const local = rows.filter(r => r.local).length, remote = rows.filter(r => r.remote).length;
      const tally = ['本机 ' + local,!s.localOnly && s.page && `GitHub ${remote}（${s.page} 页）`,'合并去重 ' + rows.length];
      const details=el('details','xgf-method');
      details.append(el('summary','',tally.filter(Boolean).join(' · ')),note('先分匹配强弱，同档按' + sorts[s.sort] + '排序。'));
      if (rows.some(r=>r.typo)) details.append(note('拼写近似只比较仓库原名和作者账号，最多补充 12 个本机候选。'));
      if (s.page && !s.localOnly) details.append(note('首批资料：' + (s.stamp ? time(s.stamp) : '可能使用约 10 分钟的缓存') + '。重搜回到首批，强制刷新更新首批。'));
      head.append(details);
      if (s.omitted && !s.localOnly) head.append(note(`另有 ${s.omitted} 条因屏蔽或资料不合规未显示。`));
      if (s.recovered) head.append(note('已恢复上次页面，尚未重新联网核实。可重搜或刷新首批。'));
      if (!s.ctrl && !s.error && !s.localOnly && /\p{Script=Han}/u.test(item.text) && !rows.some(r => r.tier >= 4)) {
        head.append(note(s.readme ? '还不能确认对应仓库，请核对作者或换词。' : '中文名未确认，请核对作者或查 README。'));
      }
      s.status = !rows.length ? (s.localOnly ? '本机没有其他匹配。' : item.author ? '没有找到该账号的可见项目，请核对完整账号。' : '没有找到可见项目，请尝试其他关键词。') :
        s.localOnly ? '仅显示本机匹配。' : s.hasMore ? '可加载下一页。' : s.page === 40 ? '已到本次可查页数上限。' : '本次查询暂无更多候选。';
    }
    function decorate(article,x) {
      const s = current;
      if (!active(s) || !s.q || !eligible(s,x)) return;
      const why = s.evidence?.get(x.id.toLowerCase()) || (s.recovered && {local:true,reason:'上次页面的候选，尚未重新核实'});
      if (!why) return;
      const top = el('div','xgf xgf-why'), actions = el('div','xgf xgf-actions');
      const source = why.remote ? (why.local ? '本机与 GitHub' : 'GitHub') : why.curated ? '内置项目' : '本机';
      top.append(identity(x.id),note(source + ' · ' + why.reason));
      if (why.curated && x.starsAsOf) top.append(note('星数快照：'+x.starsAsOf));
      if (why.sameName > 1) top.append(note(`同名 ${why.sameName} 个，请区分作者；同名不代表同源。`));
      if (x.archived) top.append(note('已归档 · 只读'));
      if (why.heading) {
        const {path,line,text} = why.heading;
        top.append(note(`${path} 第 ${line} 行 · ${text} · ${time(s.headings.get(x.id.toLowerCase()).at)}`));
      }
      actions.append(row(button('分支与维护版',() => run('versions',x.id)),aliasButton(s,x,actions)));
      article.querySelector('.xgf-why')?.remove(); article.querySelector('.xgf-actions')?.remove();
      article.prepend(top); article.append(actions);
    }

    return {start,stop,more,state,clear,resetSession,aliases,localHint,settings,decorate};
  }

  // The creator never silently switches the subject of a comparison on a redirect.
  async function lookup(id,repoId,ctx) {
    const value=await metadata(id,repoId,ctx);
    check(id,ctx);
    if (!same(value.full_name,id)) throw new Problem(moved);
    return card(value);
  }
  window.xgitFinder = Object.freeze({key,parse,resolve,create,intent,relevance,phrases,teamwork,distinct,sensitive,lookup});
})();
