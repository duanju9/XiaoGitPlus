(() => {
  'use strict';

  const account = () => globalThis.xgitAccount;
  const user = () => account()?.user?.() || null;
  const retentionLabel=()=>!user() || !globalThis.xgitMobile?.github || window.xgitDesktop ? '' :
    user().saved?'已在此设备加密保存':'仅本次 · 可在管理账号中开启保持登录';
  const official = () => !!user()?.login || !!account()?.requiresApi?.();
  const channel = () => account()?.channel?.() || (official()?'GitHub 官方 API':'GitHub 公开访问 · 未登录');
  function channelLabel(){const label=note(channel());label.dataset.githubChannel='';return label;}
  const sessionKey = () => JSON.stringify([user()?.login, account()?.epoch?.(), official()]);
  const get = path => account().request(path);
  const login = () => account().open();
  const validLogin = s => typeof s === 'string' && /^[a-z\d][a-z\d-]{0,38}$/i.test(s);
  const validRepo = s => typeof s === 'string' && /^[a-z\d][a-z\d-]{0,38}\/(?!\.{1,2}$)[a-z\d_.-]{1,100}$/i.test(s);
  const validId = n => Number.isSafeInteger(n) && n > 0;
  const same = (a, b) => !!a && typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
  const owned = item => same(user()?.login, item?.user?.login);
  const repoPath = repo => '/repos/' + repo;
  const PAGE = 20;
  let dialog, writing = false, policy = {};
  function configure(options) {
    policy = options || {};
    globalThis.xgitResearch?.configure?.(policy);
    globalThis.xgitBookshelf?.configure?.(policy);
    globalThis.xgitResume?.configure(policy);
  }
  const allowed = id => validRepo(id) && !reserved.test(id.split('/')[0]) && !policy.stopped?.() && (!policy.allowed || policy.allowed(id));
  const specific = p => !!p?.ref && p.ref !== 'HEAD';
  const snapshot = p => p.sha || p.tip;
  const scope = p => specific(p) ? {ref:p.ref,sha:p.sha,tip:p.tip} : {};
  const revision = p => p.sha ? {ref:p.ref,sha:p.sha} : {ref:p.ref};
  const stack = [];
  const current = () => stack[stack.length - 1];
  const isOpen = () => !!dialog?.open;

  // Remote values become text nodes, never action selectors or inline handlers.
  function el(tag, cls, ...children) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.append(...children.filter(v => v != null && v !== false));
    return node;
  }
  const box = (...children) => el('div', 'xr-card', ...children);
  const row = (...children) => el('div', 'xr-row', ...children);
  const note = (...children) => el('div', 'xr-note', ...children);
  const heading = text => el('h2', 'xr-heading', text);
  const translatedHeading = text => el('h2', 'xr-heading xr-translatable', text);
  const grow = (...children) => el('div', 'xr-grow', ...children);
  const meta = (...parts) => note(parts.filter(Boolean).join(' · '));
  function button(label, action, cls = '') {
    const b = el('button', 'xr-btn ' + cls, label);
    b.type = 'button';
    b.onclick = () => { if (b.isConnected && !writing) action(); };
    return b;
  }
  function external(path, label = 'GitHub ↗') {
    const a = el('a', 'xr-link', label);
    a.dataset.xrExternal = '';
    a.href = 'https://github.com/' + path;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  function avatar(person) {
    if (!/^https:\/\/(?:avatars\.githubusercontent\.com\/|github\.com\/[a-z\d-]+\.png(?:\?size=\d+)?$)/i.test(person?.avatar_url || '')) return null;
    const img = el('img', 'xr-avatar');
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.loading = 'lazy';
    img.src = person.avatar_url;
    return img;
  }
  function markdown(text, repo, images = true, path = '', ref = 'HEAD') {
    if (!text) return note('（没有正文）');
    const wrap = el('div', 'xr-copy');
    if (typeof globalThis.xgitMarkdown === 'function') {
      const html = globalThis.xgitMarkdown(String(text), {repo, images, path, ref});
      if (images && official()) {
        // The authenticated text API cannot serve binary images. Keep sanitized
        // Markdown inert until raw embeds become explicit, credential-free links.
        const template=document.createElement('template');
        template.innerHTML=html;
        for(const img of template.content.querySelectorAll('img')) {
          const url=new URL(img.src);
          if (url.hostname!=='raw.githubusercontent.com')continue;
          const [,owner,name,...parts]=url.pathname.split('/');
          const label=img.alt || '在 GitHub 查看图片';
          if (!img.closest('a') && validRepo(`${owner}/${name}`) && parts.length>=2) {
            img.replaceWith(external(`${owner}/${name}/blob/${parts.join('/')}`,label+' ↗'));
          } else img.replaceWith(label);
        }
        wrap.append(template.content);
      } else wrap.innerHTML=html;
      for (const a of wrap.querySelectorAll('a')) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
    } else wrap.append(el('div', 'xr-plain', String(text)));
    if (text.length > 200000) wrap.append(note('内容较长，仅显示前 20 万字符，请到 GitHub 阅读全文。'));
    return wrap;
  }
  function date(iso) {
    const d = new Date(iso);
    return !iso || isNaN(d) ? '' : d.toLocaleString('zh-CN', {
      year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
    });
  }
  function message(error) {
    return error?.message || '暂时无法读取，请检查网络。';
  }
  function versionError(error) {
    const reason = message(error);
    if ([401,403,409,429].includes(error?.status)) return (account()?.readError?.(error.status) || reason)+' 未切换版本。';
    if (error?.status===404 || /404|未找到/.test(reason)) return '指定仓库、分支、提交或路径未找到或无权访问。分支可能已删除或历史已改写；未切换到默认版。';
    if (/访问受限|额度受限|限额|限流|403|429/.test(reason)) return `${channel()} 访问受限，请稍后再试。未切换版本。`;
    if (/超时/.test(reason)) return '读取此版本超时，请重试或查看已有离线副本。';
    return '无法核对或读取指定的公开版本，请检查网络、引用和文件路径。未切换到默认版。';
  }
  function status(text, cls = '') {
    const node = el('div', 'xr-status ' + cls, text);
    node.setAttribute('role', 'status');
    return node;
  }
  function tabs(page, choices) {
    const bar = el('div', 'xr-tabs');
    for (const [id, label] of choices) {
      const b = button(label, () => {
        if (page.tab !== id) go({view: page.view, repo: page.repo, tab: id, ...scope(page),
          ...(specific(page) ? {path:page.path,type:page.type,line:page.line,lastLine:page.lastLine} : {})}, true);
      });
      b.setAttribute('aria-pressed', String(page.tab === id));
      bar.append(b);
    }
    return bar;
  }

  function createDialog() {
    dialog = el('dialog');
    dialog.id = 'xgit-reader';
    dialog.setAttribute('aria-labelledby', 'xr-title');
    for (const type of ['click', 'dblclick', 'keydown', 'keyup', 'input', 'change', 'submit',
      'pointerdown', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'wheel']) {
      dialog.addEventListener(type, event => event.stopPropagation());
    }
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      event.stopPropagation();
      back();
    });
    document.body.append(dialog);
  }
  function close() {
    if (writing || !dialog) return;
    window.xgitImmersive?.mount(null);
    invalidate();
    stack.length = 0;
    dialog.close();
    dialog.replaceChildren();
  }
  function back() {
    if (!isOpen()) return false;
    if (writing) return true;
    if (stack.length < 2) close();
    else {
      dispose(current());
      stack.pop();
      display();
    }
    return true;
  }
  function start(page) {
    if (writing || policy.stopped?.()) return false;
    if (!dialog) createDialog();
    invalidate();
    stack.length = 0;
    go(page);
    if (!isOpen()) dialog.showModal();
    return true;
  }
  function open(repo) {
    return start(repo == null ? {view: 'home', tab: 'stars'} : {view: 'repo', repo, tab: 'readme'});
  }

  // Only routes with a matching native reader view are consumed. Keep system,
  // sign-in, contribution and download links as ordinary browser navigations.
  const reserved = /^(?:about|account|apps|auth|codespaces|collections|contact|copilot|customer-stories|dashboard|discussions|education|enterprise|events|explore|features|gist|github-apps|github-copilot|help|integrations|issues|join|login|logout|marketplace|new|notifications|oauth|organizations|orgs|password_reset|pricing|pulls|readme|resources|search|security|sessions?|settings|signup|site|sponsors|stars|topics|trending|users|watching)$/i;
  const validPart = s => typeof s==='string' && !!s && s.length <= 255 && s !== '.' && s !== '..' && !/[\/\\?#%\p{Cc}\p{Cf}\p{Cs}]/u.test(s);
  const assetFile = /\.(apk|aab|exe|msi|dmg|deb|rpm|tar|gz|xz|zip|7z|rar|bin|jar|so|dll|pdf|gif|png|jpe?g|webp|mp[34]|webm|woff2?|ttf)$/i;
  const fullSha = s => typeof s==='string' && /^[a-f\d]{40}$/i.test(s);
  const codePage = (repo, path = '', ref = 'HEAD', type = 'tree', from) =>
    ({view: 'repo', tab: 'code', repo, path, ref, type, ...scope(from)});
  function refPage(repo, {ref,sha,path='',type,tip,line,lastLine} = {}) {
    const research = globalThis.xgitResearch;
    if (!validRepo(repo) || !research?.version || (ref===undefined && sha===undefined) ||
        (type!==undefined && !['blob','tree'].includes(type)) || (path!=='' && !research.validPath(path)) ||
        (type==='blob' && !path) || ((type || 'blob')==='blob' && assetFile.test(path))) return;
    let target;
    try { target = research.version(ref,sha); } catch { return; }
    if (tip!==undefined && (target.ref==='HEAD' || !fullSha(tip) || (target.sha && target.sha!==tip.toLowerCase()))) return;
    if (tip && !target.sha) target.tip=tip.toLowerCase();
    const page = {view:'repo',repo,...target,path,type:type || (path?'blob':'tree'),tab:type || path?'code':'readme'};
    if (page.type==='blob' && validId(line)) {
      page.line=line;
      if (validId(lastLine) && lastLine>=line) page.lastLine=lastLine;
    }
    return page;
  }
  function openRef(repo,options) {
    const page=options && (options.private===undefined || options.private===false) &&
      (!options.visibility || options.visibility==='public') && allowed(repo) && refPage(repo,options);
    if (!page) {
      policy.toast?.('仓库、版本或路径不可用，未切换到默认版');
      return false;
    }
    return start(page);
  }
  function parseLink(href) {
    if (typeof href !== 'string' || !/^https:\/\/(?:(?:www\.)?github\.com|raw\.githubusercontent\.com)\//i.test(href) ||
        href.length > 4096 || /[\\\p{Cc}\p{Cf}\p{Cs}]/u.test(href)) return;
    // Reject dot segments before URL normalization can turn them into a different repository.
    if (/\/(?:\.|%2e){1,2}(?:\/|$)/i.test(href.split(/[?#]/, 1)[0])) return;
    let url, parts;
    try {
      url = new URL(href);
      parts = url.pathname.slice(1).replace(/\/$/, '').split('/').map(decodeURIComponent);
    } catch { return; }
    const raw = url.hostname === 'raw.githubusercontent.com';
    if (url.protocol !== 'https:' || url.port || url.username || url.password ||
        (!raw && !['github.com', 'www.github.com'].includes(url.hostname)) ||
        !parts.slice(0,2).every(validPart) || reserved.test(parts[0]) || parts.length < 2 ||
        url.searchParams.has('download')) return;
    const repo = parts.splice(0, 2).join('/').replace(/\.git$/i, '');
    if (!validRepo(repo) || /(?:github_pat_|gh[pousr]_|sk-[\w-]{12}|\b(?:token|password|api[-_]?key|secret|authorization)[:=])/i.test([repo,...parts].join('/'))) return;
    const view = raw ? 'raw' : parts.shift();
    if (!view) return {view: 'repo', tab: 'readme', repo, fragment:url.hash};
    if (!['tree','blob','raw'].includes(view) && !parts.every(validPart)) return;
    if (view==='commit' && parts.length===1) {
      if (fullSha(parts[0])) return refPage(repo,{sha:parts[0],type:'tree'});
      if (/^[a-f\d]{7,39}$/i.test(parts[0]) && globalThis.xgitFinder?.resolve)
        return {view:'resolve',repo,parsed:{kind:'repo',id:repo,type:'tree',parts,scope:'sha'}};
    }
    if (view === 'issues' || view === 'discussions') {
      if (!parts.length) return {view: 'repo', tab: view, repo};
      if (parts.length === 1 && /^\d+$/.test(parts[0]) && validId(+parts[0])) {
        return {view: view === 'issues' ? 'issue' : 'discussion', repo, number: +parts[0]};
      }
      return;
    }
    if (view === 'releases') {
      if (!parts.length || (parts.length === 1 && parts[0] === 'latest')) return {view: 'repo', tab: view, repo};
      if (parts.length > 1 && parts[0] === 'tag') return {view: 'repo', tab: view, repo, tag: parts.slice(1).join('/')};
      return;
    }
    if (!['tree', 'blob', 'raw'].includes(view)) return;
    let namespace;
    if (parts[0] === 'refs' && ['heads', 'tags'].includes(parts[1])) namespace=parts.splice(0, 2)[1];
    const ref = parts.shift();
    if (!ref || ref.length > 255 || /[\s~^:?*\[]|\.\./.test(ref) || !ref.split('/').every(validPart) || !parts.every(validPart)) return;
    const path = parts.join('/');
    const tree = view === 'tree' || (view === 'blob' && url.pathname.endsWith('/'));
    if (path.length > 768 || (!tree && (!path || assetFile.test(path)))) return;
    const type=tree?'tree':'blob';
    let page;
    if (ref==='HEAD' && !namespace) page=codePage(repo,path,ref,type);
    else if (fullSha(ref) && !namespace) page=refPage(repo,{ref,path,type});
    else {
      // Preserve *all* the path components until matching refs and contents
      // have been checked. The first segment alone is not a branch identity.
      const parsed={kind:'repo',id:repo,type,parts:[ref,...parts],scope:namespace};
      if (globalThis.xgitFinder?.resolve) page={view:'resolve',repo,parsed};
      else if (namespace!=='tags' && (ref.includes('/') || parts.length<=(tree?0:1))) page=refPage(repo,{ref,path,type});
    }
    if (!page) return;
    const pos = url.hash.match(/^#L(\d+)(?:C\d+)?(?:-L?(\d+)(?:C\d+)?)?$/i);
    if (!tree && pos && validId(+pos[1])) {
      page.line = +pos[1];
      if (validId(+pos[2]) && +pos[2] >= page.line) page.lastLine = +pos[2];
    } else if (!tree && url.hash) page.fragment=url.hash;
    return page;
  }
  function navigate(href) {
    if (writing || policy.stopped?.()) return false;
    const page = parseLink(href);
    if (!page) return false;
    if (!allowed(page.repo)) { policy.toast?.('此仓库不可访问或已被屏蔽'); return true; }
    const prior=current();
    if (specific(prior) && same(prior.repo,page.repo) && page.ref===snapshot(prior)) Object.assign(page,scope(prior));
    if (!dialog) createDialog();
    go(page);
    if (!isOpen()) dialog.showModal();
    return true;
  }
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button > 0 || e.altKey || e.ctrlKey || e.shiftKey || e.metaKey) return;
    const a = e.target.closest?.('a[href]');
    if (!a || a.matches('[download],[data-act],[data-nav],[data-xr-external]') ||
        a.closest('#ghLogin,#share,#notice,#erase,[data-read-repo],[contenteditable=true]')) return;
    const prior=current();
    if (specific(prior) && a.closest('#xgit-reader .xr-copy')) {
      const target=parseLink(a.href);
      if (target && (!same(target.repo,prior.repo) || target.ref!==snapshot(prior))) {
        e.preventDefault();e.stopPropagation();
        if (!allowed(target.repo)) return policy.toast?.('此仓库不可访问或已被屏蔽');
        go({view:'switch',repo:target.repo,target});return;
      }
    }
    if (!navigate(a.href)) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  function park(p) {
    p.article?.favorite?.abort();
    p.follow?.stop();
    p.follow=null;
    if (p.scroll) p.top=p.scroll.scrollTop;
  }
  function dispose(p) {
    park(p);
    p.raw?.abort();
    p.root = p.scroll = p.raw = p.notice = p.article = null;
  }
  function invalidate() { stack.forEach(dispose); }
  function accountChanged(event) {
    stars.clear();
    policy.starsChanged?.();
    const page=current();
    if (!isOpen() || !page || page.session===sessionKey()) return;
    if (page.fromCard) {
      if(!writing)return close();
      invalidate();stack.length=0;dialog.close();dialog.replaceChildren();return;
    }
    invalidate();
    // Never restart an account's in-flight read as a guest or another user.
    const recovered=event?.restored && page.restoring && !page.owner && page.view==='repo' && !!user()?.login;
    if (page.official && !recovered && (!official() || page.owner!==user()?.login)) {
      stack.length=0;
      stack.push({view:'home',tab:'stars'});
    } else while (['compose', 'preview'].includes(current()?.view)) stack.pop();
    display();
  }
  window.addEventListener('xgit-account-changed',accountChanged);
  function go(page, replace = false) {
    if (current()) park(current());
    if (replace) dispose(stack.pop());
    if (stack.length >= 10) dispose(stack.shift());
    stack.push(page);
    display();
  }
  // Plain guides linked by Q&A should open in the reader, not as source code.
  // Keep explicit line anchors and build/dependency files in the exact source viewer.
  const plainGuide=path=>!/(?:^|\/)(?:CMakeLists|requirements[^/]*|constraints[^/]*|packages|checksums?)\.txt$/i.test(path)&&
    /(?:\.(?:txt|rst|adoc|asciidoc|mdown)|(?:^|\/)(?:readme|contributing|changelog|license|authors))$/i.test(path);
  function readingControls(p){
    const engine=window.xgitImmersive, reading=window.xgitReading;
    if(!engine||!reading)return;
    let tools=p.root.querySelector('.xr-language');
    if(['compose','preview'].includes(p.view)||(p.tab==='code'&&(p.type!=='blob'||p.line||(!/\.(mdx?|markdown)$/i.test(p.path)&&!plainGuide(p.path))))){
      engine.mount(null);return;
    }
    if(!tools){
      tools=el('div','xr-language');tools.innerHTML=reading.bar;
      const controls=tools.firstElementChild;
      const info=el('span','xr-translation-status');info.setAttribute('role','status');
      const retry=button('重试',()=>engine.resume(),'xr-retry');retry.hidden=true;
      const label=state=>{
        const off=reading.mode()==='original';retry.hidden=off||state!=='error';
        const offline=!!window.xgitOffline;
        info.textContent=off?'原文阅读':state==='error'?(offline?'离线翻译失败':'本机服务未连接'):state==='busy'?'正在翻译…':offline?'离线翻译':'本机翻译';
      };
      p.readingStatus=label;
      controls.onclick=e=>{const value=e.target.closest('button')?.dataset.reading;if(value){reading.set(value);label('idle');}};
      tools.append(info,retry);p.scroll.before(tools);
    }
    for(const b of tools.querySelectorAll('button[data-reading]'))b.setAttribute('aria-pressed',String(b.dataset.reading===reading.mode()));
    p.readingStatus('idle');
    engine.mount(p.scroll,{mode:reading.mode(),translate:reading.translate,status:p.readingStatus});
  }
  function display() {
    const p = current();
    if (!p) return;
    if (!p.root) {
      p.session=sessionKey();p.official=official();p.owner=user()?.login;
      const titles = {
        home: 'GitHub 账号', events: `@${p.login} 的公开动态`, repo: '仓库阅读',
        issue: `Issue #${p.number}`, discussion: `讨论 #${p.number}`,
        compose: p.draft?.action, preview: '确认操作', star:'GitHub Star', resolve:'核对版本', switch:'打开其他位置',
      };
      const title = el('strong', 'xr-title', titles[p.view]);
      title.id = 'xr-title';
      const bar = el('div', 'xr-bar', button('‹ 返回', back, 'xr-back'), title);
      if (!['home', 'compose', 'preview', 'star'].includes(p.view)) {
        bar.append(button('账号', () => go({view: 'home', tab: 'stars'})));
      }
      const end = button('×', close, 'xr-close');
      end.setAttribute('aria-label', '关闭阅读器');
      bar.append(end);
      const content = el('div', 'xr-content');
      p.scroll = el('div', 'xr-scroll', content);
      p.root = el('div', 'xr-page', bar, p.scroll);
      if ('repo' in p && p.view !== 'home' && !allowed(p.repo)) {
        content.append(status('仓库地址无效、不可访问或已被屏蔽。', 'xr-error'));
      } else {
        if (p.notice) content.append(status(p.notice, 'xr-success'));
        const render = {home, events, repo: repository, issue, discussion, compose, preview, star:starCheck, resolve:resolveLink, switch:switchLink};
        render[p.view](p, content);
      }
    }
    dialog.replaceChildren(p.root);
    readingControls(p);
    window.xgitLab?.sync();
    p.scroll.scrollTop = p.top || 0;
    p.root.querySelector('.xr-back').focus({preventScroll: true});
    follow(p);
  }
  function follow(p) {
    if (!p.article || p.follow || p!==current() || !p.article.copy.isConnected) return;
    refreshSaved();
    const {repo,scroll,ref='HEAD',fragment,article:{copy,path,source}}=p;
    p.follow=window.xgitResume?.attach({scroll,copy,source,fragment,returning:p.top!=null,
      doc:{repo,ref,path,sha:snapshot(p)},active:()=>current()===p && p.session===sessionKey() && allowed(repo)});
  }

  // Bind to the document's repository, never the feed card under the reader,
  // a Markdown link, the current path or a particular branch/commit.
  function refreshSaved(changedId) {
    const p=current(), article=p?.article;
    if (!article?.copy.isConnected || !policy.isSaved || !policy.run || !policy.known || !policy.check) return;
    const {repo}=p, {source}=article;
    if (policy.readOnly || p.session!==sessionKey() || !allowed(repo) || !source.text?.trim() ||
        source.private || (source.visibility && source.visibility!=='public') || (source.full_name && !same(source.full_name,repo))) {
      article.save?.remove();return;
    }
    const save=article.save ||= button('',()=>chooseRepository(p),'xr-save');
    if (!save.isConnected) {
      save.setAttribute('aria-haspopup','dialog');
      (p.root.querySelector('.xr-language') || p.scroll.querySelector('.xr-row')).append(save);
    }
    const saved=policy.isSaved(repo);
    if (same(changedId,repo)) {
      const updated=save.getAttribute('aria-pressed')==='true';
      saveNotice(!saved?'已取消收藏':updated?'已更新收藏夹':'已收藏仓库');
    }
    save.setAttribute('aria-pressed',String(saved));
    save.title=(saved?'已收藏 · 修改收藏夹：':'收藏仓库：')+repo;
    save.setAttribute('aria-label',save.title);
    save.textContent=save.disabled?'核对中…':saved?'已收藏':'收藏仓库';
  }
  function saveNotice(text) {
    const root=current()?.root;
    if (!isOpen() || !root) return;
    root.querySelector('.xr-save-notice')?.remove();
    const info=status(text,'xr-save-notice');
    root.append(info);
    setTimeout(()=>info.remove(),4500);
  }
  async function chooseRepository(p) {
    const {repo,article}=p, {save}=article;
    if (save.disabled || !isOpen() || p!==current()) return;
    const job=article.favorite=new AbortController();
    const active=()=>!job.signal.aborted && article.favorite===job && save.isConnected && isOpen() &&
      p===current() && p.session===sessionKey() && !policy.readOnly && allowed(repo);
    if (!active()) return;
    let card=policy.known(repo);
    if (!card) {
      // A successful raw/possibly cached README isn't public metadata. Reuse
      // the bounded, account-aware repository inspector only on explicit intent.
      const data=globalThis.xgitVersionData;
      if (!data || !policy.accept || (official() && !account()?.githubFetch)) return saveNotice('无法核对公开仓库，未收藏。');
      save.disabled=true;refreshSaved();
      try {
        const view=data.explore(policy,repo);
        const result=await view.inspect(view.root,data.job(1,job.signal));
        const front=document.activeElement?.closest('dialog');
        if (!active() || (front && front!==dialog)) return;
        if (same(result.card.id,repo)) card=policy.accept(result.card);
      } catch (error) {
        if (active()) saveNotice(account()?.needsCheck?.() ? '请先在「账号」核验 GitHub 登录，再收藏此仓库。' : data.errorText(error));
        return;
      } finally {
        if (article.favorite===job) {save.disabled=false;if (p===current()) refreshSaved();}
      }
    }
    if (!active()) return;
    if (!same(card?.id,repo) || !policy.check(card)) return saveNotice('无法核对公开仓库，未收藏。');
    const {repoId}=card;
    if (policy.run('save',card.id,{active:()=>active() && card.repoId===repoId})===false)
      saveNotice('未能打开收藏夹，请检查本机收藏数据。');
  }

  // Only idempotent reads use retry controls. Each loader owns its own DOM slot.
  function load(p, slot, render) {
    const root = p.root;
    const active=()=>root===p.root && p.session===sessionKey() && (!p.repo || allowed(p.repo));
    async function run(check=false) {
      if (!active()) return;
      slot.replaceChildren(status(check?'正在核验原 GitHub 账号…':'正在读取…', 'xr-loading'));
      let verified=false;
      try {
        if(check){
          p.restoring=!user();
          try {await account().recheck();} finally {p.restoring=false;}
          if(!active())return;
          if(current()!==p || !isOpen()){
            slot.replaceChildren(status('登录已核验。'),button('重新读取',()=>run(),'xr-wide'));
            return;
          }
          verified=true;slot.replaceChildren(status('登录已核验，正在重新读取…','xr-loading'));
        }
        const result = await render(active);
        if (active()) { slot.replaceChildren(result); follow(p); }
      } catch (error) {
        if (root !== p.root || p.session!==sessionKey()) return;
        const verify=!!account()?.recheck && official() && (error?.status===401 || check&&!verified || account().needsCheck?.() && !error?.status);
        const reason=check&&!verified ? message(error) : verified && error?.status===401 ? '登录已核验，但 GitHub 仍拒绝读取此内容（401）。请检查仓库权限。' :
          specific(p) || p.parsed ? versionError(error) : error?.status===401 ? account()?.readError?.(401)||message(error) : message(error);
        slot.replaceChildren(status(reason, 'xr-error'),button('重新读取',()=>run(verify),'xr-wide'));
        if(verify)slot.append(button(check && !verified && error?.status===401?'重新授权':'管理 GitHub 账号',
          check && !verified && error?.status===401 ? account().renew : login,'xr-soft'));
      }
    }
    run();
  }
  function pages(p, host, read, empty, first = 1) {
    const slot = el('div', 'xr-pager');
    host.append(slot);
    let shown = 0;
    function more(cursor) {
      load(p, slot, async active => {
        const {items, next} = await read(cursor);
        if (!active()) return;
        slot.before(...items);
        window.xgitLab?.sync();
        shown += items.length;
        if (next != null) return button('加载更多', () => more(next), 'xr-wide');
        return shown ? note('已读到末尾') : status(empty);
      });
    }
    more(first);
  }
  function list(p, host, path, render, empty) {
    pages(p, host, async n => {
      const sep = path.includes('?') ? '&' : '?';
      const result = path==='/user/starred' ? await myStars(n) : await get(`${path}${sep}per_page=${PAGE}&page=${n}`);
      if (!Array.isArray(result)) throw new Error('GitHub 列表格式异常。');
      const more = result.hasNextPage ?? result.length === PAGE;
      return {items: result.map(render).filter(Boolean), next: more ? n + 1 : null};
    }, empty);
  }
  function cardButton(action, ...children) {
    const b = button('', action, 'xr-entry xr-card');
    b.replaceChildren(...children.filter(Boolean));
    return b;
  }
  function repoPage(repo, tab = 'readme') {
    go({view: 'repo', tab, repo});
  }
  function switchLink(p,body) {
    const {target:t}=p;
    const location=t.parsed ? t.parsed.parts.join('/')+'（需核对分支与路径）' :
      t.tab==='code' ? `${t.ref} · ${t.path || '根目录'}` : t.tab==='readme' ? '默认版 README' : '仓库级帖子或发布页';
    body.append(box(heading(t.repo),note(location),note('链接将离开当前版本。返回可继续阅读原文。'),
      row(button('取消',back),button('继续打开',()=>go(t,true),'xr-soft'))));
  }
  function copies(p) {
    const shelf=globalThis.xgitBookshelf;
    if (specific(p) && shelf?.openRef) return button('查找旧副本',()=>shelf.openRef(p.repo,revision(p)),'xr-soft');
    if (shelf?.open) return button('离线书架',()=>shelf.open(),'xr-soft');
  }
  function resolveLink(p,body) {
    const {repo,parsed}=p, slot=el('div','xr-group'), research=globalThis.xgitResearch;
    const label=parsed ? parsed.parts.join('/') : [p.ref,p.path].filter(Boolean).join(' / ');
    body.append(box(heading(repo),note(label),meta(channel(),'核对版本与路径'),row(copies(p))),slot);
    load(p,slot,async active=>{
      const {signal}=p.raw=new AbortController();
      let pages;
      if (parsed) {
        const {branch}=await research.repository(repo,signal);
        if (!active()) return;
        const matches=await globalThis.xgitFinder.resolve(parsed,{signal,allowed,branch});
        if (!active()) return;
        if (!Array.isArray(matches)) throw Error();
        pages=matches.map(match=>{
          if (!match || !fullSha(match.tip) || match.type!==parsed.type ||
              [match.ref,match.path].filter(Boolean).join('/')!==label) return;
          const target=refPage(repo,{...match,line:p.line,lastLine:p.lastLine});
          if (target && p.fragment) target.fragment=p.fragment;
          return target;
        });
      } else {
        const tip=await research.commit(repo,p.ref,signal);
        if (!active()) return;
        pages=[{...p,root:null,scroll:null,raw:null,tip}];
      }
      if (pages.some(page=>!page || !specific(page) || !fullSha(snapshot(page)))) throw Error('版本不一致');
      if (!pages.length) throw Error('未找到');
      if (pages.length===1 && p===current()) { go(pages[0],true); return; }
      const choices=box(heading(pages.length===1?'已核对版本':'链接有多种解释，请选择版本与路径'));
      for(const page of pages) {
        choices.append(cardButton(()=>go(page,true),heading(`${page.sha?'锁定':'分支'} · ${page.ref}`),
          note(page.path || '根目录'),note(snapshot(page))));
      }
      return choices;
    });
  }
  // Temporarily park the reader, so a citation can open a separate reader over Q&A.
  // Return to the original Star page (including its loaded pages and scroll position).
  function ask(repo) {
    const lab=document.getElementById('research');
    if(!lab || !window.xgitLab || writing)return;
    if(lab.open){close(); window.xgitLab.ask(repo);return;}
    const session=sessionKey();
    park(current());
    const parked=stack.splice(0);
    window.xgitImmersive?.mount(null);
    dialog.close();dialog.replaceChildren();
    lab.addEventListener('close',()=>{
      if(isOpen()||session!==sessionKey()||lab.dataset.settings){parked.forEach(dispose);return;}
      stack.push(...parked);dialog.showModal();display();window.xgitLab.sync();
    },{once:true});
    window.xgitLab.ask(repo);
  }
  function researchActions(repo) {
    const pick=button('+ 对比',()=>window.xgitLab.pick(repo),'xr-soft xr-pick');
    pick.dataset.repo=repo;
    const compare=button('开始对比',()=>ask(null),'xr-compare');
    const actions=row(button('提问',()=>ask(repo),'xr-soft xr-ask'),pick,compare);
    actions.classList.add('xr-research');
    return actions;
  }
  function home(p, body) {
    const me = user();
    const address = el('input','xr-field');
    address.placeholder = 'owner/repo 或项目、帖子、代码网址';
    address.setAttribute('aria-label','打开公开仓库');
    address.autocomplete='off'; address.autocapitalize='off'; address.maxLength=4096;
    const problem = note('');
    function visit() {
      const input = address.value.trim();
      problem.textContent = '';
      const parsed=globalThis.xgitFinder?.parse?.(input);
      if (parsed?.kind==='multiple') { problem.textContent='请只输入一个仓库地址，或到搜索页选择。';return; }
      if (parsed?.kind==='invalid') { problem.textContent='请核对公开仓库地址，勿包含私人参数或凭据。';return; }
      const fragment=input.match(/#[^\s#]+$/)?.[0] || '';
      const url=parsed?.kind==='repo' && parsed.href ? parsed.href.split('#')[0] + fragment : /^https:\/\//i.test(input)?input:'https://github.com/'+input;
      if (!navigate(url)) {
        problem.textContent = '请输入 owner/repo 或公开的 GitHub 项目、帖子、目录或文本文件链接。';
      }
    }
    address.onkeydown=e=>{ if(e.key==='Enter' && !e.isComposing) visit(); };
    body.append(box(row(grow(address),button('打开项目',visit,'xr-soft')),problem));
    if(!me && official()){
      body.append(box(heading(channel()),note('暂时无法读取已保存的登录，没有退出账号。请解锁设备后在「管理账号」中检查登录。'),button('管理账号',login,'xr-soft')));
      return;
    }
    if (!me) {
      const quick=!!globalThis.xgitMobile?.github;
      const save=el('input');save.type='checkbox';
      body.append(box(heading('连接 GitHub'),
        note('登录后可查看我的 Star、关注的开发者和收到的公开动态，也可以在公开仓库参与 Issue。'),
        quick&&note('一键登录将复制 8 位设备码并打开 GitHub 官网。在第一个格子粘贴，核对公开仓库读写和讨论读取权限后授权。'),
        quick&&!window.xgitDesktop&&el('label','xr-row',save,'在此设备保持登录'),
        quick&&!window.xgitDesktop&&note('勾选后用 Android 密钥库加密保存，重启后可恢复。未勾选时，系统回收应用后需重新登录。'),
        quick&&window.xgitDesktop&&note('电脑端登录仅在本次运行中有效，退出程序后请重新连接。'),
        quick&&button('一键登录 GitHub',()=>account().open(true,save.checked),'xr-primary xr-wide'),
        button(quick?'其他登录方式':'登录 GitHub', login, quick?'xr-wide':'xr-primary xr-wide')));
      return;
    }
    const kept=note(retentionLabel());kept.dataset.githubRetention='';
    body.append(box(row(avatar(me), grow(heading('@' + me.login), external(me.login, '个人主页 ↗')),
      button('管理账号', login, 'xr-soft')),kept.textContent && kept),
      tabs(p, [['stars', '我的 Star'], ['following', '我的关注'], ['feed', '收到的动态']]));
    if (p.tab === 'stars') {
      body.append(note('仅显示公开仓库，与本机收藏分开。'));
      list(p, body, '/user/starred', r => {
        if (!allowed(r.full_name) || r.private !== false || (r.visibility && r.visibility !== 'public')) return null;
        const count=r.stargazers_count;
        const entry=box(cardButton(() => repoPage(r.full_name), heading(r.full_name),
          r.description && el('div', 'xr-summary', r.description), meta(r.language, `★ ${Number.isSafeInteger(count)&&count>=0?count.toLocaleString('en-US'):'—'}`)),researchActions(r.full_name));
        entry.classList.add('xr-star-item');
        return entry;
      }, '还没有为公开仓库加星。');
    } else if (p.tab === 'following') {
      list(p, body, '/user/following', person => {
        if (!validLogin(person.login)) return null;
        return cardButton(() => go({view: 'events', login: person.login}),
          row(avatar(person), grow(heading('@' + person.login)), note('公开动态 ›')));
      }, '尚未关注开发者。');
    } else {
      body.append(note('来自 GitHub 收到的公开事件，可能有延迟，与首页个性化推荐不同。'));
      eventList(p, body, `/users/${me.login}/received_events/public`);
    }
  }
  function events(p, body) {
    body.append(row(grow(heading('@' + p.login)), external(p.login, '个人主页 ↗')),
      note('仅显示 GitHub 近期公开事件，可能有延迟。'));
    eventList(p, body, `/users/${p.login}/events/public`);
  }
  function eventList(p, body, path) {
    const kinds = {
      WatchEvent: '加星', ForkEvent: '派生仓库', PushEvent: '推送提交', ReleaseEvent: '发布版本',
      IssuesEvent: '更新 Issue', IssueCommentEvent: '评论', PullRequestEvent: '更新合并请求',
      PullRequestReviewEvent: '评审合并请求', PullRequestReviewCommentEvent: '评论代码',
      CreateEvent: '创建', DeleteEvent: '删除', PublicEvent: '公开仓库', MemberEvent: '更新协作者',
      GollumEvent: '更新 Wiki', CommitCommentEvent: '评论提交', DiscussionEvent: '更新讨论',
    };
    list(p, body, path, event => {
      const repo = event.repo?.name;
      if (event.public !== true || !allowed(repo)) return null;
      const data = event.payload || {};
      const target = data.issue || data.pull_request || data.discussion;
      const detail = target ? `#${target.number} ${target.title || ''}` : data.release?.tag_name || data.ref;
      const action = () => {
        if (validId(data.issue?.number) && !data.issue.pull_request) go({view: 'issue', repo, number: data.issue.number});
        else if (validId(data.discussion?.number)) go({view: 'discussion', repo, number: data.discussion.number});
        else repoPage(repo, event.type === 'ReleaseEvent' ? 'releases' : 'readme');
      };
      return cardButton(action, meta('@' + (event.actor?.login || '未知'), kinds[event.type] || '公开活动', date(event.created_at)),
        heading(repo), detail && el('div', 'xr-summary', detail));
    }, '暂无近期公开动态。');
  }

  function repository(p, body) {
    const {repo} = p;
    if (specific(p) && !snapshot(p)) return resolveLink(p,body);
    if (['readme','code'].includes(p.tab)) p.raw=new AbortController();
    if (specific(p)) {
      const actions=row();
      if (policy.run) {
        actions.append(button('分支与维护版',()=>policy.run('versions',repo,{...revision(p),tip:snapshot(p),path:p.path,type:p.type}),'xr-soft'),
          button('研究此提交',()=>policy.run('study',repo,{ref:p.ref,sha:snapshot(p)}),'xr-soft'));
      }
      actions.append(...[copies(p),button('查看默认版',()=>repoPage(repo))].filter(Boolean));
      body.append(box(row(grow(heading(repo)),external(`${repo}/tree/${snapshot(p)}`,'GitHub 此版本 ↗')),
        channelLabel(),p.ref!==snapshot(p) && note('引用 · '+p.ref),note((p.sha?'锁定提交 · ':'本次提交 · ')+snapshot(p)),actions,
        note('项目问答和普通对比仅支持默认分支。帖子和发布记录属于整个仓库。')),
        tabs(p,[['readme','README'],['code','代码']]));
    } else {
      const star = el('div', 'xr-star');
      body.append(row(grow(heading(repo), external(repo, 'GitHub 原版 ↗'),channelLabel()), star),
        researchActions(repo),
        tabs(p, [['readme', 'README'], ['issues', 'Issues'], ['discussions', '讨论'], ['releases', '发布'], ['code', '代码']]));
      if (user()) {
        if (account()?.request) readStar(p, star);
      }
      else star.append(button('登录加星', login, 'xr-soft'));
    }
    if (p.tab === 'readme') {
      const slot = box();
      body.append(slot);
      load(p, slot, async active => {
        const at=snapshot(p) || 'HEAD';
        const source=await globalThis.xgitResearch.readmeDocument(repo,at,p.raw.signal);
        if (active()) {
          const {text,path}=source;
          if (specific(p) && (source.sha!==at || typeof text!=='string' || !text.trim())) throw Error('版本未确认');
          const page=markdown(text,repo,true,path,at);
          if (!specific(p) && !official() && p===current()) {
            policy.illustrations?.(repo,Array.from(page.querySelectorAll('.xg-md img'),img=>img.src));
          }
          const links=globalThis.xgitEntries?.entries(text,repo,path,'',at);
          if(links?.length)page.prepend(globalThis.xgitEntries.entryCard(links));
          if(path && path!=='README.md')page.prepend(note('项目说明 · '+path));
          const offline = globalThis.xgitBookshelf?.controls(repo, path, p.ref || 'HEAD', source, true, snapshot(p),p.raw.signal);
          if (offline) page.prepend(offline);
          p.article={copy:page,path,source};
          return page;
        }
      });
    } else if (p.tab === 'issues') issues(p, body);
    else if (p.tab === 'discussions') discussions(p, body);
    else if (p.tab === 'code') codeBrowser(p, body);
    else releases(p, body);
  }
  function codeBrowser(p, body) {
    const {repo, ref = 'HEAD', path = '', type = 'tree'} = p;
    const isFile = type === 'blob';
    const at=snapshot(p) || ref;
    const encoded = [at, ...(path ? path.split('/') : [])].map(encodeURIComponent).join('/');
    const crumb = row(grow(note(ref === 'HEAD' ? '默认分支 · HEAD' : '版本 · ' + ref)),
      external(`${repo}/${type}/${encoded}`, '在 GitHub 查看 ↗'));
    const location = row(grow(heading(path || '根目录')));
    if (path) {
      const parent = path.split('/').slice(0, -1).join('/');
      location.append(button('上级目录', () => {
        const prev = stack[stack.length - 2];
        if (prev?.tab === 'code' && prev.repo === repo && (prev.ref || 'HEAD') === ref && snapshot(prev)===snapshot(p) &&
            (prev.path || '') === parent && prev.type !== 'blob') back();
        else go(codePage(repo, parent, ref, 'tree', p));
      }, 'xr-up xr-soft'));
    }
    const slot = el('div', 'xr-group');
    body.append(box(crumb, location), slot);
    const ask = file => ref === 'HEAD' && globalThis.xgitResearch?.selectable?.(file) && typeof window.xgitAskFile === 'function'
      ? button('加入问答', () => window.xgitAskFile(repo, file, ref), 'xr-ask-file xr-soft') : null;
    load(p, slot, async active => {
      if (isFile) {
        const source = await globalThis.xgitResearch.file(repo, path, at, p.raw?.signal);
        if (!active()) return;
        if (typeof source?.text !== 'string') throw Error('未读到文本文件。');
        if (!source.text) return status('文件为空。');
        function sourcePanel(title){
          const raw=el('details','xr-release',el('summary','',title));
          raw.addEventListener('toggle',()=>{if(raw.open&&raw.childElementCount===1)raw.append(codeViewer(p,source,ask(path)));});
          return raw;
        }
        if(!p.line&&(/\.(mdx?|markdown)$/i.test(path)||globalThis.xgitResearch.isReadmePath?.(path))){
          const doc=markdown(source.text,repo,true,path,at),raw=sourcePanel('查看 Markdown 源码');
          const offline = globalThis.xgitBookshelf?.controls(repo, path, ref, source, false, snapshot(p),p.raw.signal);
          if (offline) doc.prepend(offline);
          p.article={copy:doc,path,source};
          return box(raw,doc);
        }
        if(!p.line&&plainGuide(path)){
          const doc=el('div','xr-copy'),raw=sourcePanel('查看原文件和行号');
          const rows=source.text.split(/\r?\n/),more=button('继续阅读',append,'xr-wide');
          let pos=0;
          function append(){
            more.remove();
            const until=Math.min(rows.length,pos+120);
            for(;pos<until;pos++)if(rows[pos].trim())doc.append(el('div','xr-plain',rows[pos]));
            if(pos<rows.length)doc.append(more);
            else if(source.truncated)doc.append(note('仅显示已读取的开头部分。'));
          }
          append();return box(raw,doc);
        }
        return codeViewer(p, source, ask(path));
      }
      const entries = await globalThis.xgitResearch.list(repo, path, at, false, p.raw?.signal);
      if (!active()) return;
      if (!Array.isArray(entries)) throw Error('目录格式异常。');
      const prefix = path ? path + '/' : '';
      const files = entries.filter(item => ['tree', 'blob'].includes(item?.type) &&
        typeof item.path === 'string' && item.path.startsWith(prefix) && validPart(item.path.slice(prefix.length)))
        .sort((a, b) => a.type === b.type ? a.path.localeCompare(b.path) : a.type === 'tree' ? -1 : 1);
      if (!files.length) return status('此目录暂无可浏览的文件。');
      const list = el('div', 'xr-card xr-directory');
      let cursor = 0;
      const more = button('显示更多', append, 'xr-wide');
      function append() {
        more.remove();
        for (const item of files.slice(cursor, cursor + 80)) {
          const folder = item.type === 'tree';
          const name = item.path.slice(prefix.length);
          const entry = button(name, () => go(codePage(repo, item.path, ref, item.type, p)),
            folder ? 'xr-tree-entry' : 'xr-file-entry');
          entry.setAttribute('aria-label', `${folder ? '目录' : '文件'} ${name}`);
          const wrap = row(entry);
          if (!folder) {
            const use = ask(item.path);
            if (use) wrap.append(use);
          }
          list.append(wrap);
        }
        cursor += 80;
        if (cursor < files.length) list.append(more);
      }
      append();
      return list;
    });
  }

  // Render a bounded window of text nodes; even a file full of newlines should
  // not create tens of thousands of DOM elements on a phone.
  function codeViewer(p, source, ask) {
    const lines = source.text.split(/\r\n?|\n/);
    if (lines[lines.length - 1] === '') lines.pop();
    const size = 300;
    let first = 1;
    const panel = el('div', 'xr-group xr-source');
    const numbers = note('');
    const input = el('input', 'xr-line-input');
    input.placeholder = '行号';
    input.inputMode = 'numeric';
    input.maxLength = 10;
    input.setAttribute('aria-label', '行号');
    const feedback = status('', 'xr-error');
    const code = el('pre', 'xr-code');
    code.setAttribute('aria-label', p.path);
    code.tabIndex = 0;
    const prev = button('上一段', () => show(first - size), 'xr-soft');
    const next = button('下一段', () => show(first + size), 'xr-soft');
    const jump = () => {
      const n = input.value.trim();
      if (show(/^\d+$/.test(n) ? +n : 0, true)) input.blur();
    };
    input.onkeydown = event => { if (event.key === 'Enter' && !event.isComposing) jump(); };
    const tools = row(input, button('定位', jump, 'xr-jump xr-soft'));
    if (ask) tools.append(ask);
    if (source.truncated) panel.append(note('文件较大，仅显示已读取的开头部分。未显示的行请到 GitHub 查看。'));
    panel.append(tools, feedback, numbers, code);
    if (lines.length > size) panel.append(row(prev, next));
    function show(n, highlight = false, last = n) {
      if (!validId(n) || n > lines.length) {
        feedback.textContent = `请输入 1 到 ${lines.length} 之间的行号。`;
        return false;
      }
      feedback.textContent = '';
      first = 1 + Math.floor((n - 1) / size) * size;
      const end = Math.min(lines.length, first + size - 1);
      prev.disabled = first <= 1;
      next.disabled = end >= lines.length;
      numbers.textContent = `${first}–${end} 行 · ${source.truncated ? '已读取' : '共'} ${lines.length} 行`;
      const fragment = document.createDocumentFragment();
      for (let i = first; i <= end; i++) {
        const active = highlight && i >= n && i <= last;
        const line = el('span', active ? 'xr-line xr-hit' : 'xr-line', lines[i - 1]);
        line.dataset.line = i;
        fragment.append(line);
      }
      code.replaceChildren(fragment);
      code.scrollTop = code.scrollLeft = 0;
      if (highlight) {
        input.value = n;
        const hit = code.querySelector('.xr-hit');
        const position = () => {
          if (hit.isConnected && p === current()) {
            code.scrollTop = Math.max(0, hit.offsetTop - Math.floor(code.clientHeight / 3));
          }
        };
        if (code.isConnected) position();
        else if (window.requestAnimationFrame) window.requestAnimationFrame(position);
        else window.setTimeout(position, 0);
      } else input.value = '';
      return true;
    }
    if (!p.line || p.line > lines.length) show(1);
    if (p.line) show(p.line, true, p.lastLine);
    return panel;
  }

  // Personal state never enters cards, snapshots, recommendation history or
  // backups. A partial list proves membership only, never absence. New exact
  // checks and confirmed writes win over older in-flight list responses.
  const stars=new Map();
  let order=0;
  function mark(repo, value, seq=++order, notify=true) {
    const key=repo.toLowerCase();
    if(stars.get(key)?.seq>seq)return;
    stars.delete(key);
    if(stars.size>=1000)stars.delete(stars.keys().next().value);
    stars.set(key,{...value,seq});
    if(notify)policy.starsChanged?.(repo);
  }
  function starInfo(repo,repoId) {
    const entry=stars.get(repo.toLowerCase());
    return user() && entry && (!repoId || !entry.id || entry.id===repoId) ? entry : {state:'unknown'};
  }
  async function myStars(n=1) {
    const session=sessionKey(),seq=++order;
    const rows=await get(`/user/starred?per_page=${PAGE}&page=${n}`);
    if(session!==sessionKey() || !user() || !Array.isArray(rows))throw new Error('账号或 Star 列表已变化。');
    for(const r of rows) {
      if(!allowed(r?.full_name) || r.private!==false || (r.visibility && r.visibility!=='public'))continue;
      if(stars.get(r.full_name.toLowerCase())?.state==='checking')continue;
      mark(r.full_name,{state:'on',id:r.id,count:r.stargazers_count},seq,false);
    }
    if(rows.length)policy.starsChanged?.();
    return rows;
  }
  function openStar(repo,repoId) {
    if(isOpen() || !allowed(repo))return false;
    if(!user() || account().needsCheck?.())return login();
    return start({view:'star',repo,repoId,fromCard:true});
  }
  function starCheck(p,body) {
    const slot=el('div','xr-group');
    body.append(box(heading(p.repo),note(`为 @${p.owner} 核对公开仓库和 Star 状态。不会自动加星。`)),slot);
    readStar(p,slot);
  }
  async function readStar(p,slot) {
    const {repo,root,session}=p;
    let id=p.repoId || policy.known?.(repo)?.repoId;
    if(typeof p.justStarred==='boolean'){
      const confirmed=p.justStarred;delete p.justStarred;
      return offerStar(p,slot,confirmed,id);
    }
    const seq=++order, previous=starInfo(repo,id);
    mark(repo,{state:'checking',id,count:previous.count},seq);
    slot.replaceChildren(status('读取 Star…'));
    let starred;
    try {
      if(await account().request('/user/starred/'+repo,{repoId:id,onStarTarget:n=>{id=n;}})!==true)throw new Error('GitHub 未确认状态。');
      starred=true;
    } catch(error) {
      if(session!==sessionKey())return;
      if(error?.status===404)starred=false;
      else {
        mark(repo,{state:'unknown',id,count:previous.count},seq);
        if(root!==p.root)return;
        const check=account()?.needsCheck?.();
        slot.replaceChildren(status('Star 未核实。'+message(error),'xr-error'),
          button(check?'检查登录':'重查 Star',check?login:()=>readStar(p,slot),'xr-soft'));
        return;
      }
    }
    if(session!==sessionKey())return;
    mark(repo,{state:starred?'on':'off',id,count:previous.count},seq);
    if(root!==p.root)return;
    p.repoId=id;
    offerStar(p,slot,starred,id);
  }
  function offerStar(p,slot,starred,id) {
    const {repo,root,session,owner,fromCard}=p;
    const previewStar=()=>{
      if(current()!==p || session!==sessionKey() || root!==p.root)return;
      const draft={kind:'star',action:starred?'取消加星':'加星',login:owner,starred,repoId:id};
      go({view:'preview',repo,draft,fromCard},!!fromCard);
    };
    if(fromCard)return previewStar();
    slot.replaceChildren(button(starred?'★ 取消加星':'☆ 加星',previewStar,starred?'xr-starred':'xr-soft'));
  }
  async function starTotal(repo,id,session,seq) {
    // Read the new public total separately. Never add 1 to an old snapshot
    // or replay the mutation if this read fails.
    try {
      const meta=await get(repoPath(repo));
      if(session!==sessionKey() || !same(meta.full_name,repo) || (id && meta.id!==id))return;
      const entry=stars.get(repo.toLowerCase());
      if(entry?.seq===seq && Number.isSafeInteger(meta.stargazers_count) && meta.stargazers_count>=0){
        entry.count=meta.stargazers_count;policy.starsChanged?.(repo);
      }
    } catch {} // The confirmed state is still valid; the total remains a snapshot.
  }
  function releases(p, body) {
    body.append(row(grow(heading('版本发布')), external(p.repo + '/releases')));
    if (p.tag) body.append(row(grow(note('指定版本 · ' + p.tag)),
      external(`${p.repo}/releases/tag/${encodeURIComponent(p.tag)}`, '在 GitHub 查看与下载 ↗')));
    list(p, body, `${repoPath(p.repo)}/releases`, release => {
      if (release.draft) return null;
      const tag = release.tag_name;
      const card = box(translatedHeading(release.name || tag), meta(release.prerelease ? '预发布' : '正式版', tag, date(release.published_at)));
      if (p.tag && tag === p.tag) card.classList.add('xr-selected-release');
      if (release.body) {
        const details = el('details', 'xr-release', el('summary', '', '版本说明'));
        details.addEventListener('toggle', () => {
          if (details.open && details.childElementCount === 1) details.append(markdown(release.body, p.repo));
        });
        card.append(details);
        if (p.tag && tag === p.tag) details.open = true;
      }
      card.append(external(`${p.repo}/releases/tag/${encodeURIComponent(tag)}`, '在 GitHub 查看与下载 ↗'));
      return card;
    }, '尚未发布版本。');
  }
  function issues(p, body) {
    const {repo} = p;
    body.append(row(grow(external(`${repo}/issues`, '全部 Issues ↗')),
      button(user() ? '新建 Issue' : '登录发 Issue', () => edit(p, 'new'), 'xr-primary')),
      note('包含已关闭的 Issue，不含合并请求。'));
    list(p, body, `${repoPath(repo)}/issues?state=all`, item => {
      if (item.pull_request || !validId(item.number)) return null;
      return cardButton(() => go({view: 'issue', repo, number: item.number}),
        row(state(item), note(`#${item.number}`), note(`${item.comments || 0} 条评论`)), translatedHeading(item.title),
        meta(item.user?.login, date(item.created_at)));
    }, '暂无 Issue。');
  }
  function state(item) {
    const closed = item.state === 'closed';
    return el('span', 'xr-state' + (closed ? ' xr-closed' : ''), closed ? '已关闭' : '开放中');
  }
  function issue(p, body) {
    const {repo, number} = p;
    const path = `${repoPath(repo)}/issues/${number}`;
    const slot = el('div', 'xr-group');
    body.append(row(grow(heading(repo)), external(`${repo}/issues/${number}`)), slot);
    load(p, slot, async active => {
      const item = await get(path);
      if (!active()) return;
      if (item.pull_request || item.number !== number) return status('此条目不是 Issue，请在 GitHub 查看。');
      const head = row(state(item), grow(meta(item.user?.login, date(item.created_at))));
      if (owned(item)) head.append(button('编辑', () => edit(p, 'issue', item), 'xr-soft'));
      const group = el('div', 'xr-group', box(head, translatedHeading(item.title), markdown(item.body, repo)),
        row(grow(heading(`评论 · ${item.comments || 0}`)),
          button(user() ? '写评论' : '登录评论', () => edit(p, 'reply'), 'xr-primary')));
      if (item.comments !== 0) list(p, group, path + '/comments', comment => {
        const top = row(grow(meta(comment.user?.login, date(comment.created_at))));
        if (owned(comment) && validId(comment.id)) top.append(button('编辑', () => edit(p, 'comment', comment), 'xr-soft'));
        return box(top, markdown(comment.body, repo));
      }, '还没有评论。');
      else group.append(status('还没有评论。'));
      return group;
    });
  }

  const queries = {
    discussions: 'query ReaderDiscussions($owner:String!,$name:String!,$after:String){repository(owner:$owner,name:$name){isPrivate hasDiscussionsEnabled discussions(first:20,after:$after,orderBy:{field:UPDATED_AT,direction:DESC}){pageInfo{hasNextPage endCursor} nodes{number title updatedAt author{login} category{name} comments{totalCount}}}}}',
    discussion: 'query ReaderDiscussion($owner:String!,$name:String!,$number:Int!,$after:String){repository(owner:$owner,name:$name){isPrivate discussion(number:$number){number title body createdAt author{login} comments(first:20,after:$after){pageInfo{hasNextPage endCursor} edges{cursor node{id body createdAt author{login} replies(first:5){pageInfo{hasNextPage endCursor} nodes{body createdAt author{login}}}}}}}}}',
    replies: 'query ReaderReplies($owner:String!,$name:String!,$number:Int!,$parent:String,$after:String){repository(owner:$owner,name:$name){isPrivate discussion(number:$number){comments(first:1,after:$parent){nodes{id replies(first:20,after:$after){pageInfo{hasNextPage endCursor} nodes{body createdAt author{login}}}}}}}}',
  };
  async function graph(p, kind, after, parent) {
    const [owner, name] = p.repo.split('/');
    const variables = {owner, name, after};
    if (kind !== 'discussions') variables.number = p.number;
    if (kind === 'replies') variables.parent = parent;
    const response = await account().request('/graphql', {method: 'POST', body: {query: queries[kind], variables}});
    const repo = response?.data?.repository;
    if (repo?.isPrivate !== false || response.errors?.length) throw new Error('无法读取公开讨论，请检查账号权限或前往 GitHub。');
    return repo;
  }
  const cursor = connection => connection.pageInfo?.hasNextPage ? connection.pageInfo.endCursor : null;
  function discussionAccess(p, body) {
    const path = `${p.repo}/discussions` + (p.number ? '/' + p.number : '');
    body.append(row(grow(heading(p.number ? p.repo : 'Discussions')), external(path, '前往 GitHub 参与 ↗')));
    if (user()) return true;
    body.append(box(note('应用内阅读讨论需要登录，也可直接在 GitHub 查看。'), button('登录 GitHub', login, 'xr-primary')));
    return false;
  }
  function discussions(p, body) {
    if (!discussionAccess(p, body)) return;
    pages(p, body, async after => {
      const data = await graph(p, 'discussions', after);
      if (!data.hasDiscussionsEnabled) return {items: [status('仓库未开启讨论。')]};
      const items = data.discussions.nodes.filter(d => validId(d?.number)).map(d =>
        cardButton(() => go({view: 'discussion', repo: p.repo, number: d.number}),
          meta(d.category?.name, `#${d.number}`, `${d.comments?.totalCount || 0} 条评论`),
          translatedHeading(d.title), meta(d.author?.login, date(d.updatedAt))));
      return {items, next: cursor(data.discussions)};
    }, '还没有讨论。', null);
  }
  function discussion(p, body) {
    if (!discussionAccess(p, body)) return;
    const reply = r => el('div', 'xr-nested', meta(r.author?.login, date(r.createdAt)), markdown(r.body, p.repo));
    pages(p, body, async after => {
      const {discussion: d} = await graph(p, 'discussion', after);
      if (!d) throw new Error('找不到这条讨论。');
      const items = [];
      if (after === null) items.push(box(translatedHeading(d.title), meta(d.author?.login, date(d.createdAt)), markdown(d.body, p.repo)), heading('回复'));
      if (after === null && !d.comments.edges.length) items.push(status('还没有回复。'));
      d.comments.edges.forEach(({node}, i, edges) => {
        if (!node) return;
        const card = box(meta(node.author?.login, date(node.createdAt)), markdown(node.body, p.repo),
          ...node.replies.nodes.filter(Boolean).map(reply));
        const next = cursor(node.replies);
        if (next) {
          // Limit reply lookups to this public repository and verify the parent did not move.
          const parent = i ? edges[i - 1].cursor : after;
          const more = button('展开更多回复', () => {
            more.remove();
            pages(p, card, async token => {
              const result = await graph(p, 'replies', token, parent);
              const hit = result.discussion?.comments.nodes[0];
              if (hit?.id !== node.id) throw new Error('讨论顺序已变化，请返回后重新打开。');
              return {items: hit.replies.nodes.filter(Boolean).map(reply), next: cursor(hit.replies)};
            }, '没有更多回复。', next);
          }, 'xr-soft');
          card.append(more);
        }
        items.push(card);
      });
      return {items, next: cursor(d.comments)};
    }, '没有更多回复。', null);
  }

  const actions = {new: '新建 Issue', issue: '编辑 Issue', reply: '发表评论', comment: '编辑评论'};
  function edit(p, kind, original) {
    const me = user();
    if (!me) return login();
    if (original && !owned(original)) return;
    const draft = {kind, action: actions[kind], original, login: me.login, number: p.number};
    go({view: 'compose', repo: p.repo, draft});
  }
  function destination(p) {
    const d = p.draft;
    const number = d.number ? ` · Issue #${d.number}` : '';
    const comment = d.kind === 'comment' ? ` · 评论 #${d.original.id}` : '';
    return box(note(`@${d.login} 将在公开仓库执行「${d.action}」`), heading(p.repo + number + comment));
  }
  function compose(p, body) {
    const d = p.draft;
    const hasTitle = d.kind === 'new' || d.kind === 'issue';
    const title = el('input', 'xr-field');
    title.value = d.original?.title || '';
    title.placeholder = '简要描述问题';
    title.maxLength = 256;
    const input = el('textarea', 'xr-field');
    input.rows = 9;
    input.placeholder = '支持 Markdown，请勿输入令牌等敏感信息';
    input.maxLength = 65536;
    input.value = d.original?.body || '';
    const error = el('div', 'xr-error');
    error.setAttribute('role', 'alert');
    const review = button('预览并核对', () => {
      const subject = title.value.trim();
      if (hasTitle && !subject) return error.replaceChildren('请输入 Issue 标题。');
      if (!hasTitle && !input.value.trim()) return error.replaceChildren('评论不能为空。');
      if (!same(user()?.login, d.login)) return error.replaceChildren('账号已变更，请重新打开编辑页。');
      if (d.original && input.value === (d.original.body || '') && (!hasTitle || subject === d.original.title)) {
        return error.replaceChildren('尚未修改内容。');
      }
      error.replaceChildren();
      go({view: 'preview', repo: p.repo, draft: {...d, title: subject, body: input.value}});
    }, 'xr-primary xr-wide');
    body.append(destination(p), box(hasTitle && el('label', 'xr-label', '标题', title),
      el('label', 'xr-label', hasTitle ? '正文（可选）' : '评论', input), error,
      note('下一步仅预览，不会发送到 GitHub。'), review));
  }
  function preview(p, body) {
    const d = p.draft;
    body.append(destination(p));
    if (d.kind === 'star') {
      body.append(note(d.starred ? '★ 你已加星。确认后将从你的 GitHub Star 列表移除，不影响本机收藏。' :
        '☆ 你尚未加星。确认后将加入你的 GitHub Star 列表，其他人可以看到。不影响本机收藏。'));
    } else {
      const raw = el('details', 'xr-release', el('summary', '', '核对 Markdown 原文'), el('div', 'xr-plain', d.body));
      body.append(box(d.title && heading(d.title), markdown(d.body, p.repo, false), raw),
        note('确认后内容将公开。请检查标题、正文和链接，切勿提交个人信息或凭据。'));
    }
    const info = status('');
    const cancel = button(d.kind === 'star' ? '取消' : '返回修改', back, 'xr-soft');
    const confirm = button('确认' + d.action, async () => {
      if (current() !== p || confirm.disabled) return;
      writing = true;
      confirm.disabled = cancel.disabled = true;
      info.replaceChildren('正在核对公开仓库与账号…');
      let sent = false;
      let result;
      try {
        const {path, options} = await prepareWrite(p);
        if (current() !== p || p.session!==sessionKey() || !same(user()?.login, d.login) || !allowed(p.repo)) throw new Error('账号或仓库已变更。');
        sent = true;
        info.replaceChildren('正在提交，请勿重复操作…');
        // Deliberately once only: a failed connection does not imply a failed write.
        result = await account().request(path, options);
        if(d.kind==='star' && result!==true)throw new Error('GitHub 未确认操作。');
      } catch (error) {
        if(d.kind==='star' && p.session===sessionKey()){
          mark(p.repo,{state:'unknown',id:d.repoId});
          const prior=stack[stack.length-2], slot=prior?.root?.querySelector('.xr-star');
          if(slot)slot.replaceChildren(button('重查 Star',()=>readStar(prior,slot),'xr-soft'));
        }
        info.classList.add('xr-error');
        info.replaceChildren(message(error) + (sent ? ' 未自动重发。请先在 GitHub 核实结果，避免重复提交。' : ' 未提交。'));
        confirm.remove();
        cancel.disabled = false;
        const target = p.repo + (d.number ? '/issues/' + d.number : d.kind === 'new' ? '/issues' : '');
        info.append(external(target, '在 GitHub 核实 ↗'));
        return;
      } finally {
        writing = false;
      }
      if (current() !== p || p.session!==sessionKey()) return;
      if(d.kind==='star'){
        mark(p.repo,{state:d.starred?'off':'on',id:d.repoId});
        void starTotal(p.repo,d.repoId,p.session,order);
        if(p.fromCard){close();policy.toast?.(`GitHub · ${d.action}成功`);return;}
        const prior=stack[stack.length-2];
        if(prior?.view==='repo' && same(prior.repo,p.repo))prior.justStarred=!d.starred;
      }
      stack.pop();
      if (current()?.view === 'compose') stack.pop();
      invalidate();
      if (d.kind === 'new' && validId(result?.number)) stack.push({view: 'issue', repo: p.repo, number: result.number});
      current().notice = `${d.action}成功。`;
      current().top = 0;
      display();
    }, 'xr-primary');
    body.append(row(cancel, confirm), info);
  }
  async function prepareWrite(p) {
    const {repo, draft: d} = p;
    const base = repoPath(repo);
    if (d.kind === 'star') {
      // request() revalidates the target immediately before the sole write.
      return {path:'/user/starred/'+repo,options:{method:d.starred?'DELETE':'PUT',repoId:d.repoId}};
    }
    const info = await get(base);
    if (info?.private !== false || (info.visibility && info.visibility !== 'public') || !same(info.full_name, repo)) {
      throw new Error('只能操作目标明确的公开仓库。');
    }
    const issuesPath = base + '/issues';
    const issuePath = issuesPath + '/' + d.number;
    const body = {body: d.body};
    if (d.kind === 'new' || d.kind === 'issue') body.title = d.title;
    if (d.kind === 'new') return {path: issuesPath, options: {method: 'POST', body}};
    if (!validId(d.number)) throw new Error('Issue 编号无效。');
    if (d.kind === 'reply') return {path: issuePath + '/comments', options: {method: 'POST', body}};
    const comment = d.kind === 'comment';
    const before = d.original;
    if (!['issue', 'comment'].includes(d.kind) || !owned(before) || (comment && !validId(before.id))) {
      throw new Error('只能编辑本人的 Issue 或评论。');
    }
    const path = comment ? `${issuesPath}/comments/${before.id}` : issuePath;
    const latest = await get(path);
    const matches = comment ? same(latest?.issue_url, 'https://api.github.com' + issuePath) :
      latest?.number === d.number && !latest.pull_request;
    if (!matches || !owned(latest) || latest.id !== before.id || latest.user.id !== before.user.id) {
      throw new Error('作者或目标不匹配，不能编辑该内容。');
    }
    if (latest.body !== before.body || latest.title !== before.title || latest.updated_at !== before.updated_at) {
      throw new Error('原内容已更新，请重新打开后再编辑。');
    }
    return {path, options: {method: 'PATCH', body}};
  }

  window.xgitReader = {configure, open, openRef, navigate, accountChanged, isOpen, back, close, refreshSaved, retentionLabel, openStar, starInfo, myStars};
})();
