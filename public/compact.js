// Phone shell. The app still owns route state, queries, filters and card actions.
(() => {
  'use strict';
  const narrow = '(max-width:800px), (max-width:960px) and (max-height:500px)';
  const kinds = ['小工具','Skill','给 Agent 用','MCP 服务','AI Agent','大工具','框架','编程语言','底座'];
  const $ = s => document.querySelector(s);
  const el = (tag,cls,...nodes) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    n.append(...nodes);
    return n;
  };
  const svg = (name,attrs) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg',name);
    for (const [key,value] of Object.entries(attrs)) n.setAttribute(key,value);
    return n;
  };
  const paths = {
    menu:'M2 5Q7 3 12 6Q17 3 22 5V20Q17 18 12 21Q7 18 2 20ZM12 6V21',
    search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
    back:'M15 4l-8 8 8 8', close:'M6 6l12 12M6 18L18 6',
    filter:'M3 7h9M16 7h5M3 17h4M11 17h10M12 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
    home:'M3 10l9-8 9 8v11h-6v-7H9v7H3Z',
    categories:'M5 3h3q2 0 2 2v3q0 2-2 2H5q-2 0-2-2V5q0-2 2-2Zm11 0h3q2 0 2 2v3q0 2-2 2h-3q-2 0-2-2V5q0-2 2-2ZM5 14h3q2 0 2 2v3q0 2-2 2H5q-2 0-2-2v-3q0-2 2-2Zm11 0h3q2 0 2 2v3q0 2-2 2h-3q-2 0-2-2v-3q0-2 2-2Z',
    assistant:'M10 4Q10 13 2 13Q10 13 10 22Q10 13 18 13Q10 13 10 4ZM18 2v6M15 5h6',
    saved:'M6 3h12q1 0 1 1v17l-7-5-7 5V4q0-1 1-1Z',
    me:'M16.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0M4 21a8 7 0 0 1 16 0',
    actions:'M5 12h.1M12 12h.1M19 12h.1',
    refresh:'M20 11a8 8 0 1 0-2 6M20 5v6h-6',
    collapse:'M3 4h18v16H3ZM9 4v16M16 9l-3 3 3 3',
    copy:'M8 8h12v13H8ZM4 15V3h12',
  };
  function icon(key) {
    const result = svg('svg',{viewBox:'0 0 24 24',width:22,height:22,fill:'none',stroke:'currentColor',
      'stroke-linecap':'round','stroke-linejoin':'round','stroke-width':key==='actions'?3:1.8,'aria-hidden':'true'});
    result.append(svg('path',{d:paths[key]}));
    return result;
  }

  // Draw each illustration once, then reference it locally. The face lives
  // *under* the app's image slot; a late load or failure needs no observer.
  const scenes = {
    trail: [
      ['#ff8357','M158 41a21 21 0 1 1-42 0 21 21 0 1 1 42 0'],
      ['#e9b66b','M0 36Q38 34 78 44T142 46Q174 55 180 70V118H0Z'],
      ['#68a08a','M0 29C47 38 58 66 100 64Q142 65 180 49V118H0Z'],
      ['#356656','M0 118C18 88 39 80 85 78Q154 76 180 59V118Z'],
      ['#fff3cd','M0 118C35 70 99 84 108 70Q112 63 66 53Q155 68 87 82Q49 91 38 118Z'],
      ['#1d4e44','M26 19L12 53H19L6 75H24V99H28V75H46L33 53H40ZM160 46L149 71H155L143 87H158V101H162V87H176L166 71H171Z'],
      ['none','M65 27q4-4 8 0q4-5 8-3M83 21q5-6 10-2q5-6 11-4','#315653',1.6],
    ],
    relay: [
      ['#115954','M22 34q-1-6 6-7l81-13q6-1 7 6l8 52-94 15Z M21 89L132 71q0 8-7 9L30 96Q23 96 21 89'],
      ['#fbfffa','M27 33L111 19l8 49-84 13Z'],
      ['#ffbb5d','M51 47l13-2 5 5 17-3 3 17-34 6Z'],
      ['#fafff9','M128 24q2-8 9-6l25 6q6 2 4 9l-13 60q-1 7-8 5l-25-6q-7-1-5-8Z','#12665e',3],
      ['none','M140 24l12 3M127 86l13 3','#12665e',2],
      ['none','M78 49Q106 7 141 49L126 45M141 49l-1-15','#fa7053',4],
      ['#51b9a6','M80 0l23 6-4 17-23-6Z'],
      ['#fff','M80 15l6-6 4 5 4-3 3 8Z'],
    ],
    layers: [
      ['#5846bb','M32 71L90 41l58 30v8l-58 30-58-30Z'],
      ['#7966d5','M32 71L90 40l58 31-58 29Z'],
      ['#6655c7','M32 51L90 21l58 30v8L90 89 32 59Z'],
      ['#a191ec','M32 51L90 20l58 31-58 29Z'],
      ['#6552d0','M32 31L90 1l58 30v8L90 69 32 39Z'],
      ['#fefeff','M32 31L90 1l58 30-58 29Z','#6552d0',1.5],
      ['none','M81 25L69 31l12 6M100 25l12 6-12 6M86 43l9-23','#6755de',3.2],
    ],
    terminal: [
      ['#101d33','M28 9H152Q161 9 161 18V90Q161 99 152 99H28Q19 99 19 90V18Q19 9 28 9Z','#4a607c',1.3],
      ['none','M19 29H161','#3c5274',1.2],
      ['#ff816d','M35 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'],
      ['#ffd473','M44 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'],
      ['#6adbc0','M53 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0'],
      ['none','M33 41l6 5-6 5M46 46h33M33 77l6 5-6 5M46 87h7','#eff6ff',2.8],
      ['none','M88 46h29M47 59h16M47 69h37','#63e4c5',3.1],
      ['none','M71 59h21M92 69h36','#7aa7e2',3.1],
    ],
    paper: [
      ['#ffb89c','M25 71a65 65 0 1 1 130 0q0 25-18 47H43Q25 95 25 71Z'],
      ['#bf4a45','M61 6l80 14q6 1 5 8l-16 90H37L56 10Z'],
      ['#fffae8','M56 1l81 14q5 1 4 6l-17 97H30L50 5Q51 0 56 1Z'],
      ['none','M64 3L43 118','#fc9b70',3.3],
      ['none','M75 28l47 8M73 36l35 6','#524134',4.2],
      ['none','M70 52l48 8M69 59l33 6M68 66l47 8M66 79l14 2','#f48a64',1.8],
      ['#167970','M107 90l40-46 6 5-40 46-12 7Z'],
    ],
  };
  function illustrations() {
    const library = svg('svg',{width:0,height:0,'aria-hidden':'true',class:'xgc-artwork'});
    for (const [name,paths] of Object.entries(scenes)) {
      const image = svg('symbol',{id:'xgc-'+name,viewBox:'0 0 180 118',preserveAspectRatio:name==='trail'?'none':'xMidYMax meet'});
      for (const [fill,d,stroke='none',weight=1] of paths) {
        image.append(svg('path',{d,fill,stroke,'stroke-width':weight,'stroke-linecap':'round','stroke-linejoin':'round'}));
      }
      library.append(image);
    }
    return library;
  }
  function poster(x,kind) {
    const [,name] = x.id.split('/');
    const hint = [name,kind,x.cat,x.title,String(x.desc||'').slice(0,180)].join(' ');
    // A visual theme only. No type or feature labels are inferred here.
    const seed = Array.from(x.id).reduce((h,c) => (h * 31 + c.codePointAt(0)) >>> 0,0);
    const scene = /生活|旅行|地图|户外|地理|travel|map\b/i.test(hint) ? 'trail'
      : /框架|底座|编程语言|\bSDK\b|framework/i.test(hint) ? 'layers'
      : /传输|传送|互传|同步|跨端|share|send|sync|transfer/i.test(hint) ? 'relay'
      : /笔记|读书|文档|教程|清单|指南|书单|课程|图书|note|book|tutorial/i.test(hint) ? 'paper'
      : /终端|命令行|推理|\b(?:ai|cli|shell|llm|terminal)\b/i.test(hint) ? 'terminal'
      : Object.keys(scenes)[seed % 5];
    const art = svg('svg',{width:'100%',height:'100%'});
    art.append(svg('use',{href:'#xgc-'+scene}));
    const caption=el('div','xgc-caption',el('b','',name));
    if (typeof x.lang==='string' && x.lang.trim()) caption.append(el('small','',x.lang));
    const face = el('div','xgc-poster xgc-'+scene,art,caption);
    face.setAttribute('aria-hidden','true');
    return face;
  }

  function create(opts) {
    const root = document.documentElement, body = document.body;
    const header = $('body > header'), main = $('body > main'), form = $('#search'), query = $('#query');
    const aside = $('body > aside'), feed = $('#feed');
    if (!header || !main || !form || !query || !aside || !feed) return null;
    const media = window.matchMedia?.(narrow);
    const mobile = () => media?.matches ?? (innerWidth<=800 || (innerWidth<=960 && innerHeight<=500));
    const stopped = () => !!opts.stopped?.();
    const allowed = id => !stopped() && !!id && (!opts.allowed || opts.allowed(id));
    const original = query.placeholder;
    let state = {page:'发现',cat:0}, preview = false, draft = '', sheet, gesture;

    function control(key,label,action,picture='',iconOnly=false) {
      const b = el('button',''); b.type = 'button'; b.dataset.xgc = key;
      if (picture) b.append(icon(picture));
      if (iconOnly) { b.title = label; b.setAttribute('aria-label',label); }
      else b.append(label);
      b.onclick = event => {
        event.stopPropagation();
        if (b.isConnected && !stopped()) action();
      };
      return b;
    }
    const iconButton = (key,title,fn,path=key) => control(key,title,fn,path,true);
    const pressed = (btn,value) => {
      if (btn.getAttribute('aria-pressed')!==String(value)) btn.setAttribute('aria-pressed',String(value));
    };
    function nav(page) { opts.nav(page); }
    function filter() {
      // An exact lookup and non-list routes have no filterable pool. In that
      // case the dock opens the Discovery pool instead of a dead filter sheet.
      if (state.page!=='发现' && !$('#atlasBar')) nav('发现');
      opts.filter?.();
    }
    function assistant() {
      opts.assistant?.();
      // Keep the single-tap local assistant. The second, opt-in model route
      // is offered alongside it; entering the route never starts a query.
      const head = $('#xgit-assistant[open] .xg-head .xg-actions');
      if (!head || head.querySelector('[data-xgc=ai]')) return;
      head.prepend(control('ai','AI 探索',()=>{
        head.querySelector('[data-assist=close]')?.click();
        nav('AI 探索');
      }));
    }
    function onHome() {
      if (state.page==='发现') window.scrollTo(0,0);
      else nav('发现');
    }
    function refresh() {
      if (!stopped() && !state.busy && state.page==='发现' && !$('dialog[open]')) opts.refresh?.();
    }
    const menu = iconButton('menu','小Git书 · 导航与工具',()=>openMenu());
    const search = iconButton('search','打开搜索',focusSearch);
    const exit = iconButton('back','返回搜索前的页面',back);
    const remove = iconButton('clear','清空输入',()=>{
      query.value=''; query.dispatchEvent(new Event('input',{bubbles:true})); query.focus({preventScroll:true});
    },'close');
    const top = el('nav','xgc-top',
      control('following','关注',()=>nav('关注')),
      control('discover','发现',onHome),
      control('trending','热榜',()=>nav('热榜')));
    top.setAttribute('aria-label','浏览');
    menu.setAttribute('aria-haspopup','dialog');
    const fold = iconButton('collapse','收起导航',()=>{
      const closed = body.classList.toggle('xgc-folded');
      fold.setAttribute('aria-expanded',String(!closed));
      fold.title = closed?'展开导航':'收起导航'; fold.setAttribute('aria-label',fold.title);
      opts.changed?.();
    });
    fold.setAttribute('aria-expanded','true');
    const submit = form.querySelector('button');
    if (submit) {
      submit.before(remove); submit.append(el('span','xgc-submit','搜索'));
      submit.setAttribute('aria-label','搜索');
    }
    query.setAttribute('aria-label','搜索关键词、作者或 GitHub 仓库链接');
    query.setAttribute('enterkeyhint','search');
    form.before(fold,menu,top,search,exit);

    const rail = el('nav','xgc-rail',
      control('recommend','推荐',()=>opts.setKind('')),
      control('newest','新项目',()=>opts.newest()));
    rail.setAttribute('aria-label','发现频道');
    for (const kind of kinds) {
      const b = control('kind',kind,()=>opts.setKind(state.kind===kind?'':kind));
      b.dataset.kind=kind; rail.append(b);
    }
    const more = control('more','更多',()=>openMenu(true));
    more.setAttribute('aria-haspopup','dialog'); rail.append(more);
    const refine = iconButton('filter','多维筛选',filter);
    const badge = el('span','xgc-badge'); refine.append(badge);
    refine.setAttribute('aria-haspopup','dialog');
    const channels = el('div','xgc-channels',rail,refine);
    const profile = el('nav','xgc-profile',
      control('history','浏览历史',()=>nav('浏览历史')),
      control('account','GitHub 账号',()=>window.xgitAccount?.open()),
      control('settings','设置',()=>nav('设置')));
    profile.setAttribute('aria-label','个人工具');
    const pull = el('div','xgc-pull'); pull.setAttribute('role','status');
    main.prepend(channels,profile,pull);
    const dock = el('nav','xgc-dock',
      control('home','首页',onHome,'home'),
      control('categories','分类',filter,'categories'),
      control('assistant','助手',assistant,'assistant'),
      control('saved','收藏',()=>nav('收藏'),'saved'),
      control('me','我的',()=>nav('我的'),'me'));
    dock.setAttribute('aria-label','主导航');
    body.append(illustrations(),dock); body.classList.add('xgc-ready');

    // The original form stays mounted, including while results trickle in.
    // A draft is not a page change: cancelling it must not rerender the feed.
    function displaySearch() {
      body.classList.toggle('xgc-query',state.page==='搜索' || preview);
      const hint=mobile()?'项目、@作者或链接':original;
      if (query.placeholder!==hint) query.placeholder=hint;
    }
    function focusSearch() {
      if (stopped() || $('dialog[open]')) return;
      if (mobile() && state.page!=='搜索' && !preview) {
        draft=query.value; preview=true;
      }
      displaySearch();
      query.focus({preventScroll:true});
    }
    function back() {
      if (sheet?.view.open) { closeSheet(); return true; }
      if (stopped() || $('dialog[open]')) return false;
      if (state.page==='搜索') {
        query.blur(); preview=false; opts.backSearch(); return true;
      }
      if (!preview) return false;
      query.blur(); query.value=draft; preview=false; displaySearch();
      search.focus({preventScroll:true}); return true;
    }
    form.addEventListener('submit',event=>{
      if (!mobile()) return;
      if (!query.value.trim()) {
        event.preventDefault(); event.stopImmediatePropagation(); back();
      } else query.blur();
    },true);
    document.addEventListener('keydown',e=>{
      if (!e.isComposing && e.key==='Escape' && !$('dialog[open]') && (preview || (state.page==='搜索' && mobile()))) {
        e.preventDefault(); back();
      }
    });

    function update(next) {
      if (stopped()) return;
      if (state.page!==next.page) {
        preview=false; draft=''; cancelPull(); closeSheet();
      }
      state=next;
      if (body.dataset.xgPage!==state.page) body.dataset.xgPage=state.page;
      const current = state.page;
      const home = current==='发现';
      const section = current==='收藏'?'saved':current==='AI 探索'?'assistant':
        ['我的','设置','浏览历史'].includes(current)?'me':current==='搜索'?'':'home';
      for (const b of dock.children) pressed(b,b.dataset.xgc===section);
      for (const b of top.children) pressed(b,b.textContent===current);
      displaySearch();
      if (!home) return;
      const count = Number.isSafeInteger(state.filters) && state.filters>0 ? state.filters : 0;
      if (badge.textContent!==(count?String(count):'')) {
        badge.textContent=count?String(count):'';
        refine.title=count?`多维筛选，已选 ${count} 项`:'多维筛选'; refine.setAttribute('aria-label',refine.title);
      }
      const selected = state.discover ? 'newest' : state.cat || (state.kind && !kinds.includes(state.kind)) ? 'more'
        : state.kind ? 'kind' : 'recommend';
      const label = state.discover?'更多':state.cat?$('#top .tabs .sel')?.textContent||'更多':
        selected==='more'?state.kind:'更多';
      const renamed=more.textContent!==label;
      if (renamed) more.textContent=label;
      // Don't move the channel rail on an unrelated footer or pagination update.
      for (const b of rail.children) {
        const on = b.dataset.xgc===selected && (selected!=='kind' || b.dataset.kind===state.kind);
        if (on && (b.getAttribute('aria-pressed')!=='true' || (b===more && renamed)) && mobile()) {
          const start=b.offsetLeft, end=start+b.offsetWidth;
          if (start<rail.scrollLeft || end>rail.scrollLeft+rail.clientWidth) rail.scrollLeft=start-12;
        }
        pressed(b,on);
      }
      const refreshButton = sheet?.view.querySelector('[data-xgc=refresh]');
      if (refreshButton) refreshButton.disabled=!!state.busy;
    }
    media?.addEventListener?.('change',()=>{
      if (!mobile()) { closeSheet(); preview=false; }
      else if (document.activeElement===query && state.page!=='搜索') preview=true;
      cancelPull(); displaySearch();
    });
    function columns({page,width,layout,favorites}) {
      if (page==='搜索' || layout==='list') return 1;
      if (!mobile() || favorites || page==='收藏') return 0;
      const style=window.getComputedStyle(root);
      const size=Math.max(16,parseFloat(style.fontSize)||0,parseFloat(style.getPropertyValue('--xg-reader-size'))||0);
      return Math.max(1,Math.min(3,Math.floor((width+8)/(size*10+8))));
    }

    // Borrow the original navigation and channel controls only while open.
    // This keeps custom rules, keyboard behavior and existing handlers intact.
    function closeSheet(current=sheet) {
      if (!current || current!==sheet) return;
      sheet=null;
      if (current.view.open) current.view.close();
      for (const [slot,node] of current.borrowed) slot.replaceWith(node);
      current.view.remove();
    }
    function makeSheet(label,id='') {
      closeSheet();
      const view=el('dialog','xg2'), content=el('div','xg-body');
      view.id='xgcSheet'; view.setAttribute('aria-label',label);
      const current=sheet={view,borrowed:[]};
      const done=()=>closeSheet(current);
      const title=el('div','xg-head',el('strong','',label),iconButton('close','关闭',done));
      view.append(title,content);
      view.oncancel=e=>{e.preventDefault();done();};
      view.onclose=done;
      view.onclick=e=>{
        // These are live app buttons. Dismiss our layer first, then allow the
        // same document handler as on desktop to perform the original action.
        const route=e.target.closest('button[data-act],button[data-nav],button[data-reading]');
        if (route && !stopped() && (!id || allowed(id))) { done(); return; }
        e.stopPropagation();
        if (e.target===view || route) done();
      };
      function borrow(parent,node) {
        if (!node) return;
        const slot=document.createComment('compact');
        node.replaceWith(slot); parent.append(node); current.borrowed.push([slot,node]);
      }
      function offer(key,text,action,picture='') {
        return control(key,text,()=>{done(); if (!id || allowed(id)) action();},picture);
      }
      function show() { body.append(view); view.showModal(); }
      return {content,borrow,offer,show};
    }
    function openMenu(allChannels=false) {
      const {content,borrow,offer,show}=makeSheet(allChannels?'全部频道':'小Git书');
      if (allChannels) {
        const row=el('div','xgc-grid',offer('new','新项目',()=>opts.newest()));
        for (const k of kinds) row.append(offer('category',k,()=>opts.setKind(k)));
        row.append(offer('filters','多维筛选',filter));
        content.append(el('strong','','按类型与用途'),row,el('strong','','主题与自定义频道'));
        borrow(content,$('#top .tabs'));
        content.append(el('small','','用 ＋ 新建频道。选择自定义频道后，可以编辑规则或删除它。'));
      } else {
        const tools=el('div','xgc-grid');
        if (state.page==='发现') {
          const change=offer('refresh','换一批',refresh,'refresh'); change.disabled=!!state.busy;
          tools.append(change,offer('channels','全部频道',()=>openMenu(true)),offer('filters','多维筛选',filter));
          const daily=$('#dailyPicks');
          if (daily) tools.append(offer('daily','今日精选',()=>{daily.open=true;window.scrollTo(0,0);}));
        }
        tools.append(offer('github','GitHub 动态',()=>window.xgitReader?.open()),offer('account','GitHub 账号',()=>window.xgitAccount?.open()));
        if (opts.showVersions) tools.append(offer('library','已存版本',opts.showVersions));
        content.append(tools);
        borrow(content,aside);
        borrow(content,$('#reading:not([hidden]) .reading-modes'));
      }
      show();
    }

    function actions(article,id) {
      if (!article.isConnected || !allowed(id)) return;
      const {content,offer,show}=makeSheet('项目操作',id);
      const identity=el('bdi','xgc-project',id); identity.dir='ltr';
      const stars=article.querySelector('.tag')?.textContent.trim();
      content.append(identity);
      if (stars) content.append(el('small','',`GitHub Star · ${stars}`));
      // A visible project action group supplies the same repository context
      // as a feed card. No synthetic clicks or caching any account state.
      const group=el('article','xgc-grid'); group.dataset.id=id;
      function act(key,text,command) {
        const b=el('button','',text); b.type='button'; b.dataset.xgc=key; b.dataset.act=command;
        group.append(b); return b;
      }
      act('save',opts.saved?.(id)?'修改收藏夹':'收藏到…','收藏');
      act('share','分享','分享'); act('read','项目与帖子','ghRead');
      act('ask','项目提问','labAsk');
      if(window.xgitCreator)group.append(offer('creator','找同类 · 写稿',()=>opts.run('creator',id)));
      const picked=article.querySelector('[data-act=labPick]')?.getAttribute('aria-pressed')==='true';
      const pick=act('pick',picked?'取消对比':'加入对比','labPick');
      pick.dataset.repo=id; pressed(pick,picked);
      const compare=article.querySelector('[data-act=labOpen]:not([hidden])');
      if (compare) act('compare',compare.textContent,'labOpen');
      group.append(offer('versions','分支与维护版',()=>opts.run('versions',id)));
      act('hide','不感兴趣','不感兴趣');
      content.append(group,el('small','','本机收藏、点赞都不会改变 GitHub Star。'));
      show();
    }
    function identityLine(article,id) {
      if (article.querySelector('.xgf-why')) return;
      const label=el('bdi','',id); label.dir='ltr';
      const copy=iconButton('copy','复制完整仓库名',async()=>{
        if (!allowed(id)) return;
        try { await navigator.clipboard.writeText(id); opts.toast?.('已复制仓库名'); }
        catch {
          if (!label.isConnected || stopped()) return;
          const selected=window.getSelection(),range=document.createRange(); range.selectNodeContents(label);
          selected.removeAllRanges(); selected.addRange(range); opts.toast?.('已选中仓库名，请手动复制');
        }
      });
      article.prepend(el('div','xgc-identity',label,copy));
    }
    function decorate(article,x) {
      if (!article || !allowed(x?.id) || x.private || (x.visibility && x.visibility!=='public') ||
          article.classList.contains('xgc-card') || article.classList.contains('xgc-result')) return;
      const page=body.dataset.xgPage || state.page;
      const result=page==='搜索';
      if (result) { article.classList.add('xgc-result'); identityLine(article,x.id); }
      if (!mobile() || page==='收藏' || root.dataset.xgLayout==='list') return;
      const cover=article.querySelector('.cover'), meta=article.querySelector('.meta');
      if (!cover || !meta) return;
      const id=x.id;
      const button=iconButton('actions',`更多操作 · ${id}`,()=>actions(article,id));
      button.setAttribute('aria-haspopup','dialog');
      article.classList.add('xgc-card');
      const heart=meta.querySelector('[data-act="点赞"]');
      if (heart) {
        const liked=heart.classList.contains('on'); pressed(heart,liked);
        heart.setAttribute('aria-label',liked?'取消点赞':'点赞');
      }
      if (result) { meta.append(button); return; }
      const chips=article.querySelector('.xgv-chips');
      cover.prepend(poster(x,chips?.querySelector('.xgv-kind')?.textContent));
      if (chips) cover.append(chips);
      cover.append(button);
      const author=meta.querySelector('.author');
      if (author) {
        const mark=el('b','xgc-initial',id.slice(0,1).toUpperCase());
        mark.setAttribute('aria-hidden','true');
        const [owner,name]=id.split('/');
        const label=el('bdi','xgc-byline',owner+'/',el('wbr'),name); label.dir='ltr';
        author.append(mark,label);
      }
      // Prefer an editorial headline. If the title is just the repository
      // name, put the existing (possibly translated) description in its place.
      // This comparison affects presentation only, never repository identity.
      const title=String(x.title || '').trim().toLowerCase().replace(/[\s_-]+/g,'');
      const repo=id.trim().toLowerCase().replace(/[\s_-]+/g,'');
      if ((!title || title===repo.split('/')[1] || title===repo) && article.querySelector('.project-copy')) {
        article.classList.add('xgc-brief');
      }
      cover.oncontextmenu=e=>{
        if (!mobile() || e.target.closest('a,button') || !allowed(id)) return;
        e.preventDefault(); actions(article,id);
      };
    }

    // Start only on feed content at the top. Never steal a horizontal swipe,
    // pull a dialog, refresh a search, or turn a gesture into an AI request.
    function cancelPull() {
      gesture=null;
      if (pull.textContent) pull.textContent='';
    }
    function canPull() {
      return mobile() && !stopped() && state.page==='发现' && window.scrollY<=0 &&
        !state.busy && !preview && !$('dialog[open]');
    }
    feed.addEventListener('touchstart',e=>{
      cancelPull();
      if (e.touches.length!==1 || !canPull() || e.target.closest('button,a,textarea,input,select')) return;
      const touch=e.touches[0]; gesture={x:touch.clientX,y:touch.clientY,ready:false};
    },{passive:true});
    feed.addEventListener('touchmove',e=>{
      if (!gesture) return;
      if (e.touches.length!==1 || !canPull()) return cancelPull();
      const touch=e.touches[0], dy=touch.clientY-gesture.y, dx=Math.abs(touch.clientX-gesture.x);
      if (dy<0 || (dx>12 && dx>dy)) return cancelPull();
      gesture.ready=dy>=76;
      const label=gesture.ready?'松开换一批':dy>16?'下拉换一批':'';
      if (pull.textContent!==label) pull.textContent=label;
    },{passive:true});
    feed.addEventListener('touchcancel',cancelPull,{passive:true});
    feed.addEventListener('touchend',e=>{
      const go=gesture?.ready && !e.touches.length && canPull();
      cancelPull();
      if (go) refresh();
    },{passive:true});

    function guideTarget(selector) {
      if (!mobile()) return null;
      if (selector==='#search') return search;
      if (selector.includes('.tabs')) return menu;
      if (selector.includes('data-nav=')) {
        const target={'发现':'discover','热榜':'trending','关注':'following','AI 探索':'assistant','收藏':'saved','我的':'me'};
        const key=target[$(selector)?.dataset.nav];
        return key?$(`[data-xgc="${key}"]`):menu;
      }
      return $(selector);
    }
    function clear() {
      closeSheet(); cancelPull(); preview=false; draft=''; query.value='';
      body.classList.remove('xgc-query','xgc-folded');
      fold.setAttribute('aria-expanded','true');
    }
    return Object.freeze({update,columns,decorate,back,focusSearch,guideTarget,clear,mobile});
  }
  window.xgitCompact=Object.freeze({create});
})();
