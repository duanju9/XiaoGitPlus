// The project the user chose stays at the root. Inspecting an upstream or
// changing the comparison base never changes that entry, its ref or its path.
(() => {
  'use strict';
  const D=window.xgitVersionData;
  if (!D) return;
  const el=(tag,css,...children)=>{
    const n=document.createElement(tag);n.className=css;n.append(...children);return n;
  };
  const box=(css,...kids)=>el('div',css,...kids);
  const small=t=>el('small','',t);
  const bold=t=>el('strong','',t);
  const row=(...kids)=>box('vx-row',...kids);
  const pane=(...kids)=>box('vx-pane',...kids);
  const card=(...kids)=>box('vx-card',...kids);
  const label=t=>el('span','vx-label',t);
  const details=(title,...kids)=>el('details','vx-fold',el('summary','',title),...kids);
  const clip=sha=>sha?.slice(0,9) || '未锁定';
  const stamp=iso=>iso?iso.slice(0,10):'未取得';
  const refName=x=>x.ref || '默认分支待核对';
  const name=x=>`${x.id} @ ${refName(x)}${x.sha && x.ref!==x.sha?' · '+clip(x.sha):''}`;
  const pinRecord=(x,sha=x.sha)=>({id:x.id,...D.option(x,sha),...(!sha && x.point ? {tip:x.point.sha} : {})});
  function btn(action,title,fn,css='') {
    const b=el('button',css,title);b.type='button';b.dataset.version=action;
    b.onclick=e=>{e.stopPropagation();if(b.isConnected && !b.disabled) fn();};return b;
  }
  function field(title,value,maxLength=100) {
    const f=el('input','');f.type='search';f.value=value;f.maxLength=maxLength;f.placeholder=title;
    f.autocomplete='off';f.setAttribute('aria-label',title);return f;
  }
  function select(title,choices,value,change) {
    const s=el('select','');s.setAttribute('aria-label',title);
    for(const [k,v] of choices) s.add(new Option(v,k,false,String(value)===String(k)));
    s.onchange=()=>change(s.value);return s;
  }
  const modes=[['content','内容有补充'],['chapter','新增章节'],['file','变更文件名'],['mobile','手机阅读'],['links','链接更新'],
    ['zh','简体中文'],['recent','近期仍维护'],['software','软件改动'],['install','有安装包'],['owner','仅所有者']];
  const filters=[['all','全部版本'],['match','只看证据命中'],['different','与基准有分歧'],['active','90 天内有提交'],
    ['archived','已归档'],['open','未归档'],['unknown','待核 / 未完成'],['saved','本机已固定']];
  const sorts=[['relevant','按本次需求'],['time','按提交时间'],['name','按名称'],['preferred','首选及固定优先'],['order','载入顺序']];
  const titles={forks:'社区维护版 · Fork',branches:'仓库分支 · Branch',network:'上游网络中的 Fork',family:'上游与同源',pasted:'手动补入的同源版本'};
  const statuses={added:'新增',removed:'删除',modified:'修改',renamed:'改名',copied:'复制',changed:'有变化',unchanged:'未改'};

  function create(o) {
    const store=D.createStore(o);
    let current;
    function close() {
      const old=current;current=null;if (!old) return;
      old.ctl?.abort();if (old.dialog.open) old.dialog.close();old.dialog.remove();
    }
    function clear() {close();store.clear();}
    function preferred(id) {return D.createStore(o).preferred(id);}
    function open(id,opt) {
      if (o.stopped?.()) return;
      try {show(D.explore(o,id,opt));} catch(e) {o.toast?.(D.errorText(e));}
    }
    function library() {if (!o.stopped?.()) show(null);}
    function settings(host) {
      const status=small('');
      function update() {
        store.reload();status.textContent=store.warning || `已固定 ${store.pins.length} 个版本 · ${store.prefs.length} 项本机首选。`;
      }
      const remove=btn('clear','清空本机版本',()=>{
        if (o.stopped?.() || !window.confirm('清空本机固定分支、提交、首选和分支检查记录？不会删除仓库收藏、订阅或离线文档。')) return;
        try {clear();update();} catch {o.toast?.('本机版本清除失败，请检查存储权限。');}
      });
      const block=details('分支与社区维护版',status,small('仅本机保存固定版本和首选，不参与同步、AI 或仓库收藏。主动核查时读取公开分支、Fork、提交、差异或发布信息。登录后使用 GitHub 官方 API 和账号额度。搜索词和差异片段只在本次面板中使用。'),
        row(btn('library','管理固定版本',library),remove));
      block.classList.add('xg2','vx-settings');block.ontoggle=update;update();host.append(block);
    }
    function show(session) {
      close();store.reload();
      const root=session?.root, entry=session?.entry;
      const dialog=el('dialog','xg2 vx'),body=box('xg-body'),status=box('vx-status'),tray=box('vx-tray');
      dialog.id='xgitVersions';dialog.setAttribute('aria-label',session?'分支与维护版':'我的固定版本');
      const backButton=btn('back','‹ 返回',back), heading=bold(''), stop=btn('stop','停止核查',()=>state.ctl?.abort());
      const header=box('xg-head',backButton,heading,btn('close','关闭',close));
      const notice=box('vx-notice',status,stop);status.setAttribute('role','status');
      dialog.append(header,body,tray,notice);
      const state=current={dialog}, live=()=>current===state && dialog.isConnected && dialog.open && !o.stopped?.();
      const history=[], selected=[], checks=new Map(), extras=[];
      let base=entry, view={kind:session?'home':'library'}, q='', mode='content', filter='all', sort='relevant';
      let batchSize=5,budget=15,pasteValue='',searchDraft='';
      function info(message='') {
        status.textContent=message;notice.hidden=!message && !state.ctl;stop.hidden=!state.ctl;
      }
      function back() {
        if (state.ctl) {state.ctl.abort();return;}
        if (!history.length) {close();return;}
        view=history.pop();info();paint(view.top || 0);
      }
      function go(next) {
        if (!live() || state.ctl) return;
        view.top=body.scrollTop;history.push(view);view=next;info();paint(0);
      }
      function change(fn,msg) {
        if (!live() || state.ctl) return;
        try {fn();paint();info(msg);} catch(e) { info(D.errorText(e)); }
      }
      // Disable other actions for the lifetime of a job; cancel and close are
      // outside this region. Late responses can never repaint a different view.
      async function work(label,cap,run,success) {
        if (!live() || state.ctl) return;
        const ctl=state.ctl=new AbortController();
        body.inert=tray.inert=true;
        const progress=j=>info(`${label} · 请求 ${j.calls}/${cap}${j.done?' · 已处理 '+j.done+' 项':''}`);
        const job=D.job(cap,ctl.signal,progress);progress(job);
        let result,issue='';
        try {result=await run(job);} catch(e) {issue=D.errorText(e);}
        if (!live() || state.ctl!==ctl) return;
        body.inert=tray.inert=false;state.ctl=null;
        const msg=ctl.signal.aborted?'已停止，保留已取得的结果。':issue;
        if (!msg && success) success(result);
        paint();
        const quota=job.remaining===null?'':` · ${globalThis.xgitAccount?.requiresApi?.()?'账号':'匿名'}额度余 ${job.remaining}`;
        const count=job.done?` · 处理 ${job.done} 项${job.failed?'，'+job.failed+' 项暂不可比':''}`:'';
        info((msg || (job.limited?job.reason:label+'完成'))+` · ${job.calls} 次请求${count}${quota}`);
      }
      function permitted(x) {return live() && D.allowed(o,x.id) && (!x.repo || session?.visible(x));}
      function external(title,href) {
        const a=el('a','',title+' ↗');a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';
        a.onclick=e=>{
          const u=new URL(href), id=u.pathname.split('/').slice(1,3).join('/');
          if (!live() || u.origin!=='https://github.com' || !D.allowed(o,id)) e.preventDefault();
        };
        return a;
      }
      function accept(x) {
        if (!permitted(x)) return false;
        const c=x.repo?.card;
        if (!c?.branch || !o.accept) return true;
        const target=o.accept(c);
        if (!target || !D.same(target.id,x.id)) {info('无法确认公开仓库身份。');return false;}
        return true;
      }
      function run(kind,x,opt=D.option(x)) {
        if (!accept(x)) return;
        const tip=x.point?.sha || x.tip;
        if (kind==='read' && !opt.sha && tip) opt={...opt,tip};
        close();o.run(kind,x.id,opt);
      }
      function localCopy(x) {
        if (!permitted(x)) return;
        close();
        if (window.xgitBookshelf?.openRef) window.xgitBookshelf.openRef(x.id,D.option(x));
        else window.xgitBookshelf?.open();
      }
      function identity(x) {
        const node=box('vx-id',bold(x.id),el('span','vx-ref',refName(x)));
        if (x.path) node.append(small((x.type==='blob'?'文件 · ':'目录 · ')+x.path));
        if (x.sha) node.append(small('锁定提交 · '+x.sha));
        return node;
      }
      function share(x,sha=x.sha) {
        if (permitted(x)) go({kind:'share',x,sha});
      }
      function sharePanel(x,sha) {
        const href=D.url(x,sha), input=field('版本分享地址',href,4096);input.readOnly=true;input.type='text';
        const copy=btn('copy','复制地址',async()=>{
          if (!permitted(x)) return;
          input.select();
          try {await navigator.clipboard.writeText(href);info('已复制 GitHub 版本链接。');}
          catch {info('请长按已选中的链接复制。');}
        },'primary');
        const controls=row(copy,external('在 GitHub 核对',href));
        if (navigator.share) controls.append(btn('system-share','系统分享',async()=>{
          if (!permitted(x)) return;
          try {await navigator.share({title:name(x),url:href});} catch(e) {if(e.name!=='AbortError')info('请复制链接分享。');}
        }));
        body.append(pane(identity(x),small(sha?'锁定提交 · '+sha:'此链接跟随分支更新。含斜杠分支与文件名可能有歧义，可改分享锁定提交。')),input,controls);
      }
      function savedRow(x,isPref=false) {
        const item=card(identity(x));
        if (isPref) item.prepend(small('本机首选 · '+x.group));
        else if (!x.sha) item.prepend(small('固定分支'+(x.tip?' · 上次记录 '+clip(x.tip):' · 尚未核对提交')));
        const actions=row(btn('open-saved','查看此版本',()=>open(x.id,D.option(x))),btn('read-saved','阅读',()=>run('read',x)),
          btn('share','分享',()=>share(x)));
        if (isPref) actions.append(btn('forget','取消首选',()=>change(()=>store.prefer(x.group,null),'已取消本机首选。')));
        else {
          if (!x.sha) actions.append(btn('check-update','检查分支更新',()=>work('检查分支',2,
            j=>D.explore(o,x.id,D.option(x)).update(x,j),r=>checks.set(D.location(x),r))));
          actions.append(btn('unpin','移除固定',()=>change(()=>store.pin(x,true),'已移除，仓库收藏不变。')));
        }
        item.append(actions);
        if (!x.sha && !isPref) {
          const result=checks.get(D.location(x)), more=row();
          if (result) {
            item.append(small(result.label+' 当前 '+result.tip));
            if (result.tip!==x.tip) more.append(btn('ack-update','确认记录新提交',()=>change(()=>{
              store.pin({...x,tip:result.tip});checks.delete(D.location(x));
            },'已记录新提交。')));
          }
          if (x.tip) more.append(btn('old-tip','读旧提交',()=>run('read',x,D.option(x,x.tip))));
          if (window.xgitBookshelf) more.append(btn('old-copy','找离线副本',()=>localCopy(x)));
          item.append(more);
        }
        return item;
      }
      function shelf() {
        heading.textContent='我的固定版本';
        body.append(pane(bold('仅在本机'),small('固定分支跟随该名称；锁定提交不随更新。检查分支时才联网，与正式 Release 订阅分开。分支改名、消失或强推时仍可找旧版，不自动替换。')));
        if (store.warning) body.append(small(store.warning));
        const prefs=store.prefs,pins=store.pins;
        if (!prefs.length && !pins.length) body.append(small('还没有可见的固定版本。打开项目的「分支与维护版」，在具体版本里固定。'));
        for (const x of prefs) body.append(savedRow(x,true));
        for (const x of pins) body.append(savedRow(x));
      }

      function enter(x) {go({kind:'candidate',x});}
      function startPage(p) {
        go({kind:'list',p,shown:D.perPage});
        if (!p.index && p.kind!=='pasted') load(p);
      }
      function load(p,scan=false) {
        const before=new Set(p.rows);
        const message=p.kind==='family'?'核对上游与源头':scan?'载入下一页并续查':`载入第 ${p.index+1} 页`;
        work(message,scan?budget:2,async j=>{
          if (p.kind==='family') await session.family(j);
          else await session.load(p,j);
          if (!live() || j.signal.aborted) return;
          const fresh=p.rows.filter(x=>!before.has(x));
          view.fresh=before.size && fresh.length ? new Set(fresh) : null;
          view.onlyPage=!!view.fresh && !scan;view.shown=D.perPage;body.scrollTop=0;
          if (scan) await session.batch(base,fresh,config(),j);
        });
      }
      function addFork() {
        const f=field('owner/repo 或 GitHub 仓库主页',pasteValue,512);
        f.oninput=()=>{pasteValue=f.value;};
        const add=()=>work('核对同源关系',2,j=>session.paste(f.value,j),r=>{
          pasteValue='';
          if (r.x) enter(r.x);
          else if (r.independent) {
            if (!extras.some(x=>D.same(x.id,r.independent.id))) extras.unshift(r.independent);
            go({kind:'independent'});
          }
        });
        f.onkeydown=e=>{if(e.key==='Enter' && !e.isComposing){e.preventDefault();add();}};
        const content=details('粘贴 Fork 地址补入',small('仅提交仓库身份，查两端 parent / source，最多 2 次请求。无同源证据的项目另列。'),
          f,row(btn('paste','核对并补入',add)));
        content.open=!!pasteValue;return content;
      }
      function otherProjects() {
        const items=new Map();
        for (const c of [...extras,...(o.projects?.() || [])]) {
          if (!session.visibleCard(c) || session.known(c) || (!extras.includes(c) && c.id.split('/')[1].toLowerCase()!==root.id.split('/')[1].toLowerCase())) continue;
          const key=c.repoId || c.id.toLowerCase();if (!items.has(key)) items.set(key,c);
        }
        return [...items.values()];
      }
      function independent() {
        heading.textContent='同名 / 未证实同源';
        body.append(pane(small('以下为本机同名项目，或手动查询但未证实同源的仓库。不混入 Fork 比较；同名或自称改编不代表同源。')));
        for (const c of otherProjects()) {
          const x={id:c.id,ref:c.branch || '',repo:{card:c}};
          body.append(card(bold(c.id),small(c.desc||''),row(btn('other-detail','查看项目',()=>run('detail',x)),
            btn('other-check','核对同源',()=>{pasteValue=c.id;back();paint();}))));
        }
        body.append(addFork());
      }
      function baseBlock() {
        const selected=pane(label('比较基准'),bold(name(base)));
        if (base.point) selected.append(small('快照 · '+base.point.sha));
        if (base!==entry) selected.append(row(btn('restore-base','用最初入口作基准',()=>setBase(entry))));
        return selected;
      }
      function home() {
        heading.textContent='分支与维护版';
        const current=pane(row(label('最初入口'),small(root.card.archived?'已归档 · 只读':entry.sha?'锁定提交':'未切换仓库')),identity(entry));
        const defaultRef=root.card.branch;
        current.append(small((defaultRef && defaultRef!=='HEAD'?'默认分支 · '+defaultRef:'尚未核实默认分支')+(root.card.repoId?' · 仓库 ID '+root.card.repoId:'')));
        const actions=row();
        if (entry.ref) {
          actions.append(btn('read-entry','阅读此版本',()=>run('read',entry)),btn('entry','固定 / 研究 / 分享',()=>enter(entry)));
        } else actions.append(btn('resolve-entry','核对默认分支',()=>work('核对仓库',1,j=>session.inspect(root,j))));
        current.append(actions);body.append(current);
        if (base!==entry) body.append(baseBlock());
        const pref=store.preferred(entry.id);
        if (pref) body.append(card(label('本机首选 · 不自动替换'),identity(pref),row(btn('use-preferred','打开首选',()=>open(pref.id,D.option(pref))),
          btn('forget','取消首选',()=>change(()=>store.prefer(entry.id,null),'已取消首选。')))));
        body.append(bold('还有谁在维护？'),small('点下方入口，按页查 GitHub。先列身份，不批量下载正文。'));
        const choices=box('vx-choices');
        for (const [kind,title,hint] of [['forks','社区维护版 · Fork','在不同人的仓库里找改动'],
          ['branches','本仓分支','区分大小写，默认分支置顶'],['family','上游与同源','查直接上游、网络源头与其他 Fork']]) {
          const p=session.page(kind), b=btn(kind,title,()=>startPage(p),'vx-choice');
          b.append(small(p.index?`本次已载入 ${p.rows.filter(session.visible).length} 个 · 继续查看`:hint));choices.append(b);
        }
        body.append(choices,addFork());
        const pasted=session.page('pasted');
        if (pasted.rows.some(session.visible)) body.append(row(btn('pasted','手动补入的版本',()=>startPage(pasted))));
        body.append(row(btn('releases','查本仓发布版',()=>release(root)),btn('independent','同名 / 未证实同源',()=>go({kind:'independent'})),
          btn('library','我的固定版本',()=>go({kind:'library'}))));
        body.append(small('上游不等于官方，Fork 关系不代表安全。不会安装或运行第三方构建。'));
      }
      function release(repo) {
        go({kind:'releases',repo});
        if (!repo.releases) work('查本仓发布记录',1,j=>session.releases(repo,j));
      }
      function releasePanel(repo) {
        heading.textContent='仓库发布版';
        if (!D.allowed(o,repo.id)) return;
        const base='https://github.com/'+repo.id+'/releases';
        body.append(pane(bold(repo.id),small('最近一页，最多 30 项，每项最多列 50 个已上传附件。发布与分支并非一一对应，文件名也不代表安全或兼容。'),external('全部发布',base)));
        if (!repo.releases) body.append(btn('retry-releases','重新核查',()=>work('查发布记录',1,j=>session.releases(repo,j))));
        else if (!repo.releases.length) body.append(small('本次未取得可核实的公开发布。'));
        for (const r of repo.releases || []) {
          const item=card(row(label(r.preview?'预发布':'正式版'),bold(r.tag)),small(stamp(r.at)));
          for (const f of r.files) if (!o.blocked?.(f)) item.append(small(f));
          item.append(external('发布说明',base+'/tag/'+r.tag.split('/').map(encodeURIComponent).join('/')));body.append(item);
        }
      }
      function setBase(x) {
        if (!permitted(x)) return;
        const i=selected.indexOf(x);if(i>=0) selected.splice(i,1);
        base=x;paint(0);info('已改为 '+name(x)+'。只使用相对新基准的差异。');
      }
      function pick(x) {
        const index=selected.indexOf(x);
        if (index>=0) selected.splice(index,1);
        else if (selected.length>=3) {info('最多同时对比 3 个版本，请先取消一项。');return;}
        else if (permitted(x) && x!==base) selected.push(x);
        paint();info();
      }
      function pickButton(x) {
        const yes=selected.includes(x), b=btn('pick',yes?'已选 ✓':'选入对比',()=>pick(x));
        b.setAttribute('aria-pressed',String(yes));return b;
      }
      function config() {return {q,mode,count:batchSize};}
      function scan(rows,selectedOnly=false,retry=false) {
        const cfg={...config(),selected:selectedOnly,retry};
        if (selectedOnly) {cfg.mode='content';cfg.count=3;}
        work(selectedOnly?'比对所选版本':mode==='install'?'核对发布附件':'核对版本差异',selectedOnly?12:budget,
          j=>session.batch(base,rows,cfg,j),()=>{view.shown=D.perPage;body.scrollTop=0;});
      }
      function compareNow(x) {
        work('双向核对差异',5,j=>session.compare(base,x,j));
      }
      function dock() {
        tray.replaceChildren();tray.hidden=!session || !selected.length || ['library','compare','share'].includes(view.kind);
        if (!tray.hidden) tray.append(btn('selected',`对比已选 ${selected.length} / 3`,()=>go({kind:'compare'}),'primary'),
          btn('unpick-all','清空选择',()=>{selected.length=0;paint();}));
      }

      function searchTools() {
        const f=field('在版本里找',searchDraft);
        f.oninput=()=>{searchDraft=f.value;};
        function apply() {
          q=searchDraft.trim();view.shown=D.perPage;paint(0);info('仅在已载入的证据里筛选，不外发关键词。');
        }
        f.onkeydown=e=>{if(e.key==='Enter' && !e.isComposing){e.preventDefault();apply();}};
        const inputs=box('vx-search',f,btn('find','查找',apply));
        const choices=box('vx-selects',select('查找目标',modes,mode,k=>{mode=k;apply();}),
          select('筛选版本',filters,filter,k=>{filter=k;apply();}),select('版本排序',sorts,sort,k=>{sort=k;apply();}));
        const area=box('vx-search-area',inputs,choices);
        if (q || filter!=='all' || sort!=='relevant' || mode!=='content') area.append(row(
          small((q?'“'+q+'” · ':'')+modes.find(([k])=>k===mode)[1]),
          btn('reset','重置条件',()=>{q=searchDraft='';mode='content';filter='all';sort='relevant';paint(0);})));
        return area;
      }
      function filterList(items) {
        const pref=store.preferred(entry.id), pins=new Set(store.pins.map(D.location));
        const priority=x=>pref && D.location(pref)===D.location(x) ? 2 : pins.has(D.location(x))?1:0;
        const list=items.filter(r=>{
          if (mode==='owner' && !r.exact) return false;
          switch(filter) {
            case 'match':return r.exact;
            case 'different':return r.different;
            case 'active':return r.active;
            case 'archived':return r.x.repo.card.archived;
            case 'open':return !r.x.repo.card.archived;
            case 'unknown':return mode==='install'?!r.x.repo.releases:!r.d || r.d.pending || r.d.partial || r.d.issue;
            case 'saved':return pins.has(D.location(r.x));
            default:return true;
          }
        });
        const isDefault=x=>view.p.kind==='branches' && x.ref===x.repo.card.branch ? 1 : 0;
        list.sort((a,b)=>{
          const x=a.x,y=b.x;
          if (isDefault(x)!==isDefault(y)) return isDefault(y)-isDefault(x);
          switch(sort) {
            case 'order':return 0;
            case 'name':return name(x).localeCompare(name(y));
            case 'time':return (y.point?.at||'').localeCompare(x.point?.at||'');
            case 'preferred':return priority(y)-priority(x);
            default:return b.score-a.score || (mode==='recent'?(y.point?.at||'').localeCompare(x.point?.at||''):0) || b.signal-a.signal;
          }
        });
        return list;
      }
      function checksPanel(p,rows) {
        const section=box('vx-tools');
        if (mode==='owner') {
          section.append(small('只查已载入的所有者名称，未查仓库正文。'));
          if(p.next) section.append(moreButton(p));
          return section;
        }
        const upcoming=session.queue(base,rows,config());
        const release=mode==='install';
        const caps=box('vx-selects',select('每批候选上限',[5,10,20,30].map(v=>[v,`每批 ${v} 项`]),batchSize,n=>{batchSize=Number(n);paint();}),
          select('请求上限',[8,15,30,60].map(v=>[v,`最多 ${v} 次请求`]),budget,n=>{budget=Number(n);paint();}));
        const explain=small(`核查下一批从${view.onlyPage?'当前页':'本页签已载入的版本'}中选择，包含筛选隐藏的项目。翻页续查只核下一页。${release?'每仓查最近一页发布附件。':'先看分支名、仓库说明和推送线索，逐项锁定提交，查双向差异。'}不发送查找词。只比几项请在下方选入。`);
        const plan=details(`核查范围与预算 · 最多 ${budget} 次请求`,explain,caps);
        for (const x of upcoming) plan.append(small('· '+name(x)));
        const tools=row();
        if (upcoming.length) tools.append(btn('scan',`${release?'查发布':'核查下一批'} · ${upcoming.length} 项`,()=>scan(rows),'primary'));
        else if (session.queue(base,rows,{...config(),retry:true}).length) tools.append(btn('retry-batch','重试未完成项',()=>scan(rows,false,true)));
        if (p.next && p.index) tools.append(btn('more','下一页',()=>load(p)),btn('load-scan','翻页续查',()=>load(p,true)));
        section.append(plan,tools,small('点击后读取 GitHub，可随时停止。'));
        return section;
      }
      function moreButton(p) {
        return btn('more',p.index?`加载下一页 · 第 ${p.index+1} 页`:'重新载入',()=>load(p));
      }
      function folder(text,rows) {
        const group=details(`${text} · ${rows.length} 个`);
        group.ontoggle=()=>{
          if (!group.open || group.children.length>1 || !live()) return;
          let start=0;
          function chunk() {
            for (const r of rows.slice(start,start+D.perPage)) if (session.visible(r.x)) group.append(summary(r));
            start+=D.perPage;
            if (start<rows.length) {
              const b=btn('more-group','展开下一组',()=>{b.remove();chunk();});group.append(b);
            }
          }
          chunk();
        };
        return group;
      }
      function list(p) {
        heading.textContent=titles[p.kind];
        const loaded=p.rows.filter(session.visible),rows=view.onlyPage?loaded.filter(x=>view.fresh.has(x)):loaded;
        const reports=rows.map(x=>session.report(base,x,q,mode));
        const shown=filterList(reports), checked=loaded.filter(x=>x!==base && session.diff(base,x)).length;
        const range=p.kind==='family'?'不自动切换仓库':p.kind==='pasted'?'已核对同源':!p.index?'尚未载入':
          p.next?(p.inferred?'可继续查下一页':'还有下一页'):'接口未给下一页';
        const overview=box('vx-overview',bold(p.repo.id),small(`已载入 ${loaded.length} 个 · 已比对 ${checked} 个 · ${range}`));
        if (p.kind==='branches') overview.append(small('分支名称区分大小写。最近提交人不一定是维护人。'));
        if (p.kind==='forks') overview.append(small('来自该仓库的 Fork 列表；在具体版本里可再核对直接父级。'));
        if (p.kind==='network') overview.append(small('这是上游的 Fork 列表，不一定都是当前仓的直接 Fork。'));
        if (p.kind==='family') {
          if (root.parent && session.visibleCard(root.parent)) overview.append(small('直接上游（parent） · '+root.parent.id));
          if (root.source && session.visibleCard(root.source)) overview.append(small('网络源头（source） · '+root.source.id));
          if (p.index && !rows.length) overview.append(small(root.card.fork?'没有取得可核实的上游，无法扩大同源范围。':'本仓未标为 Fork，可直接查看社区维护版。'));
          overview.append(row(btn('forks','本仓 Fork',()=>startPage(session.page('forks')))));
        }
        if (p.skipped) overview.append(small(`另有 ${p.skipped} 条不可用、身份不符或不在本次范围。`));
        if (view.fresh) {
          const scope=row();
          for (const [only,tag,text] of [[true,'fresh-page',`第 ${p.index} 页新增`],[false,'all-loaded','全部已载入']]) {
            const control=btn(tag,text,()=>{view.onlyPage=only;view.shown=D.perPage;paint(0);});
            control.setAttribute('aria-pressed',String(view.onlyPage===only));scope.append(control);
          }
          overview.append(scope);
        }
        body.append(overview);
        if (!p.index && p.kind!=='pasted') {body.append(moreButton(p));return;}
        if (!rows.length && !p.next) {body.append(small('当前范围没有可见候选。'),addFork());return;}
        body.append(details('当前基准 · '+name(base),baseBlock()),searchTools());
        const metrics=box('vx-metrics',bold(`显示 ${shown.length} / ${rows.length}`),
          small(`证据命中 ${reports.filter(r=>r.exact).length} 项`+(mode==='install'?` · 已查发布 ${rows.filter(x=>x.repo.releases).length}`:'')));
        body.append(metrics);
        body.append(checksPanel(p,rows));
        const reached=reports.filter(r=>r.d?.partial || r.d?.pending || r.d?.issue || r.issue).length;
        body.append(small(`只按当前已取到的证据排列，不按 Star 选冠军。${reached?'部分证据或不可比 '+reached+' 项。':''}未查不等于没有。`));
        const groups=new Map(), normal=[], equal=[], trees=new Map();
        for (const {x} of shown) if (x.point?.tree) trees.set(x.point.sha,x.point.tree);
        for (const r of shown) {
          if (r.equal && r.x!==base && mode!=='install' && mode!=='owner') {equal.push(r);continue;}
          const point=r.x.point, key=point && (trees.has(point.sha)?'tree:'+trees.get(point.sha):'commit:'+point.sha);
          if (key && !['owner','install'].includes(mode)) {
            if (groups.has(key)) {groups.get(key).push(r);continue;}
            groups.set(key,[]);r.duplicates=groups.get(key);
          }
          normal.push(r);
        }
        const items=box('vx-list');
        for (const r of normal.slice(0,view.shown)) {
          const item=summary(r);
          if (r.duplicates?.length) item.append(folder('同一提交或文件树的其他版本',r.duplicates));
          items.append(item);
        }
        body.append(items);
        if (normal.length>view.shown) body.append(btn('more-visible',`展开已载入版本 · 剩余 ${normal.length-view.shown}`,()=>{view.shown+=D.perPage;paint();}));
        if (equal.length) body.append(folder('与基准内容相同',equal));
        if (!shown.length) body.append(small('已载入范围内没有符合当前条件的结果。可继续核查、翻页或重置条件。'));
        if (p.next) body.append(row(moreButton(p)));
        body.append(addFork());
      }
      function facts(r) {
        const {x,d}=r, c=x.repo.card, latest=x.point?.at;
        const section=box('vx-facts');
        if (x===base) section.append(label('比较基准'));
        if (x.ref===c.branch && !x.sha) section.append(label('默认分支'));
        if (c.archived) section.append(label('已归档 · 只读'));
        if (d?.equal && x!==base) section.append(label(d.equal));
        if (d?.ahead!==undefined && x!==base) section.append(label(`独有 ${d.ahead} · 落后 ${d.behind}`));
        if (d?.format) section.append(label('只见排版变化'));
        if (d?.partial || d?.pending || d?.issue || d?.reverse?.partial) section.append(label('部分差异'));
        if (r.issue) section.append(label('暂不可比'));
        section.append(small(latest?'上次提交 · '+stamp(latest):c.pushedAt?'仓库推送 · '+stamp(c.pushedAt)+'（不代表本分支）':'提交时间待核'));
        return section;
      }
      function summary(r) {
        const {x}=r, item=card();item.dataset.repo=x.id;item.dataset.kind=r.kind;
        const open=btn('candidate','',()=>enter(x),'vx-candidate');open.append(identity(x));
        item.append(open,facts(r));
        if (x!==base || mode==='install') item.append(box(r.exact?'vx-hit':'vx-reason',r.issue || r.why));
        const proof=r.proof?.[0];
        if (proof && !o.blocked?.(proof.file) && !o.blocked?.(proof.line?.raw)) item.append(small(proof.file+(proof.line?' · '+proof.line.raw:'')));
        const actions=row();
        if (x!==base) actions.append(pickButton(x));
        actions.append(btn('inspect',r.d && !r.d.equal?'看差异':'查看版本',()=>enter(x)));
        if (view.p?.kind==='family') actions.append(btn('network','看其 Fork',()=>startPage(session.page('network',x.repo))));
        item.append(actions);return item;
      }

      function fileLink(x,path,sha,line) {
        const target={id:x.id,ref:x.ref,path,type:'blob',sha}, href=D.url(target)+(line>0?'#L'+line:'');
        const controls=row(external(line>0?`原文 L${line}`:'原文件',href));
        const binary=/\.(apk|aab|exe|msi|dmg|deb|rpm|tar|gz|xz|zip|7z|rar|bin|jar|so|dll|pdf|epub|mobi|azw3|gif|png|jpe?g|webp|mp[34]|webm|woff2?|ttf)$/i;
        if (D.readerPath(path) && !binary.test(path)) controls.prepend(btn('read-file','读此文件',()=>run('read',x,
          {...D.option(target),...(Number.isSafeInteger(line) && line>0?{line}:{})})));
        return controls;
      }
      function fileEvidence(x,d,title) {
        const files=d.changes.filter(f=>!o.blocked?.(f.name)), dirs=new Set();
        for (const f of files) dirs.add(f.name.includes('/') ? f.name.slice(0,f.name.lastIndexOf('/')) : '仓库根目录');
        const section=details(`${title} · ${files.length} 个文件`,small('目录 · '+([...dirs].slice(0,12).join('、') || '无可展示的文件')+(dirs.size>12?' 等':'')));
        let cursor=0;
        function renderChunk() {
          for (const f of files.slice(cursor,cursor+20)) {
            const diff=details(`${statuses[f.status]} · ${f.name}`);
            diff.ontoggle=()=>{
              if (!diff.open || !diff.isConnected || !live() || diff.children.length>1) return;
              const removed=f.status==='removed', sha=removed?d.merge:x.point.sha;
              if (f.old && !o.blocked?.(f.old)) diff.append(small('原路径 · '+f.old));
              diff.append(small(`+${f.plus??'?'} / −${f.minus??'?'}${f.format?' · 只见排版变化':''}${f.partial?' · 差异缺失、二进制或截断':''}`));
              if (removed) diff.append(small('已删除，仅可查看共同祖先中的旧文件。'));
              diff.append(fileLink(x,f.name,sha));
              const excerpt=box('vx-patch');
              for (const line of f.lines) {
                if (o.blocked?.(line.raw)) continue;
                const sign=line.sign;
                const part=el('div',sign==='+'?'vx-plus':sign==='-'?'vx-minus':'',`${sign} ${line.at || '·'}  ${line.raw}`);
                if (q && D.fold(line.raw).includes(D.fold(q))) part.classList.add('vx-found');
                excerpt.append(part);
              }
              diff.append(excerpt);
            };
            section.append(diff);
          }
          cursor+=20;
          if (cursor<files.length) {
            const next=btn('more-files','更多文件',()=>{next.remove();renderChunk();});section.append(next);
          }
        }
        section.ontoggle=()=>{if (section.open && section.isConnected && !cursor && live()) renderChunk();};
        return section;
      }
      function reasons(r) {
        const {x,d}=r, section=box('vx-evidence');
        section.append(box(r.exact?'vx-hit':'vx-reason',r.issue || r.why));
        if (d?.equal) {
          section.append(small(d.ahead===0?'同一提交，没有独有或落后提交。':'两端文件树相同，历史可能不同，未额外统计提交。'));return section;
        }
        if (!d) return section;
        if (d.ahead) section.append(small(`相对共同祖先，候选有 ${d.ahead} 次独有提交${d.tags.length?' · '+d.tags.join('、'):''}。`));
        if (d.behind) section.append(small(`尚未跟进基准的 ${d.behind} 次提交；可能缺少这些修订。${d.pending?'基准端尚未查完，可继续核对。':''}`));
        if (d.issue) section.append(small('基准端证据不足 · '+d.issue));
        if (d.partial || d.reverse?.partial) section.append(small('只取得部分差异：可能有二进制、大文件或截断。未命中不能证明没有其他改动。'));
        if (d.changes.length) section.append(small('只核查变更文件名、目录和有限差异片段。新增行不表示全仓从未出现该词。'));
        const proof=box('vx-proof');
        for (const hit of r.proof || []) {
          const {line,file,reverse}=hit;
          if (o.blocked?.(file) || o.blocked?.(line?.raw)) continue;
          const target=reverse?base:x, deleted=hit.deleted;
          proof.append(bold((reverse?'基准端 · ':deleted?'原文 · ':'候选端 · ')+file));
          if (line) proof.append(el('p','',line.sign+' '+line.raw));
          proof.append(fileLink(target,file,deleted?d.merge:target.point.sha,line?.at));
        }
        if (proof.children.length) section.append(proof);
        if (d.ahead) section.append(fileEvidence(x,d,'候选独有变化'));
        if (d.behind && d.reverse) section.append(fileEvidence(base,d.reverse,'基准端尚未跟进的变化'));
        section.append(details('核对两端提交',small('共同祖先 · '+d.merge),small('基准 · '+base.point.sha),small('候选 · '+x.point.sha),
          small('文件按共同祖先分别列出，非两端净差；双方都改过的文件需人工核对。'),
          external('GitHub 比较页','https://github.com/'+base.id+'/compare/'+base.point.sha+'...'+x.point.sha)));
        return section;
      }
      function pinActions(x,sha) {
        const target=pinRecord(x,sha), saved=store.saved(target), pref=store.preferred(entry.id);
        const chosen=pref && D.location(pref)===D.location(target);
        const pin=btn(sha?'lock':'pin',saved?'移除固定':sha?'锁定此提交':'固定分支',()=>change(()=>store.pin(target,!!saved),
          saved?'已移除固定。':sha?'已锁定此提交，可在「我的固定版本」中打开。':'已固定分支，仅手动检查更新。'));
        const choose=btn(sha?'prefer-locked':'prefer',chosen?'取消首选':'设为本机首选',()=>change(()=>store.prefer(entry.id,chosen?null:target),
          chosen?'已取消本机首选。':`下次打开 ${entry.id} 时提示此首选，不替换指定入口。`));
        return row(pin,choose);
      }
      function versionActions(x) {
        const block=card(bold('阅读与保留版本'));
        if (!x.sha) {
          block.append(small('跟随分支 · '+x.ref),row(btn('read','读当前分支',()=>run('read',x)),
            btn('study','研究分支',()=>run('study',x)),btn('share','分享分支',()=>share(x))),pinActions(x));
        }
        if (x.point) {
          const sha=x.point.sha;
          block.append(small('固定快照 · '+sha),row(btn('read-sha','读此提交',()=>run('read',x,D.option(x,sha))),
            btn('study-sha','研究此提交',()=>run('study',x,D.option(x,sha))),btn('share-sha','分享提交',()=>share(x,sha))),pinActions(x,sha));
        } else block.append(small('先核对 SHA，才能锁定不可变的快照。'),btn('resolve','核对提交 SHA',()=>resolve(x)));
        const storeActions=row();
        if (x.repo.card.branch) storeActions.append(btn('save','收藏仓库',()=>{
          if (accept(x)) info(o.run('save',x.id)===false?'仓库未能收藏。':'已在仓库收藏中，分支记录不变。');
        }));
        if (window.xgitBookshelf) storeActions.append(btn('old-copy','查找离线副本',()=>localCopy(x)));
        block.append(storeActions,small('仓库收藏、固定版本和首选各自独立。分支改名、消失或强推时，可从固定版本找旧提交。'));
        if (store.warning) block.append(small(store.warning));
        return block;
      }
      function resolve(x) {work('核对具体提交',2,j=>session.resolve(x,j,true));}
      function candidate(x) {
        heading.textContent='查看版本';
        const r=session.report(base,x,q,mode), repo=x.repo, c=repo.card;
        const title=pane(label(repo===root?(x===entry?'最初入口':'本仓分支'):repo.relation),identity(x),facts(r));
        if (c.desc) title.append(small(c.desc));
        if (x.point && !x.sha) title.append(small('本次快照 · '+x.point.sha));
        if (x.moved) title.append(small('查询期间分支已变化，仍以原先锁定的提交作比较。'));
        if (x.point?.author && !o.blocked?.(x.point.author)) title.append(small('最近提交作者 · '+x.point.author+'（不等于维护人）'));
        if (x.point?.message && !o.blocked?.(x.point.message)) title.append(small(x.point.message));
        if (x.point && !x.point.at) title.append(btn('check-commit','查提交时间和作者',()=>resolve(x)));
        body.append(title);
        if (x!==base) {
          const actions=row(pickButton(x),btn('base','设为基准',()=>setBase(x)));
          if (!r.d || r.d.pending || r.d.issue) actions.prepend(btn('compare-one',r.d?'补查基准端':'核对差异',()=>compareNow(x),'primary'));
          body.append(small('相对 '+name(base)),actions,reasons(r));
        } else if (base!==entry) body.append(baseBlock());
        const more=row(btn('child-branches','查这个仓库的分支',()=>startPage(session.page('branches',repo))),
          btn('releases','查本仓发布版',()=>release(repo)),external('GitHub 原文',D.url(x)));
        if (repo!==root) more.append(btn('network','看其 Fork',()=>startPage(session.page('network',repo))));
        if (!repo.meta) more.append(btn('inspect-parent','核对父级与源头',()=>work('核对 Fork 关系',2,async j=>{
          await session.family(j);await session.inspect(repo,j);
        })));
        const relations=box('vx-relation',more);
        if (c.repoId) relations.prepend(small('仓库数字 ID · '+c.repoId));
        if (repo.parent && session.visibleCard(repo.parent)) relations.append(small('直接上游（parent） · '+repo.parent.id));
        if (repo.source && session.visibleCard(repo.source)) relations.append(small('网络源头（source） · '+repo.source.id));
        body.append(versionActions(x),relations,small('核查只读取公开提交及差异。分歧时双向查看，不把提交多当成内容更好。'));
      }
      function comparison() {
        heading.textContent='已选版本对比';
        body.append(baseBlock());
        if (!selected.length) {body.append(small('还没有候选，返回列表选入 1–3 个。'));return;}
        const controls=row(btn('compare','仅核查所选 '+selected.length+' 个',()=>scan(selected,true),'primary'));
        if (mode==='install') controls.append(btn('compare-releases','仅查所选发布',()=>work('查所选仓库附件',3,
          j=>session.batch(base,selected,{...config(),selected:true},j))));
        body.append(controls,small('最多 12 次请求，先固定两端 SHA，再分别核对独有、落后提交及文件。不会读取其他候选。'),searchTools());
        const grid=box('vx-compare');
        for (const x of selected) {
          const r=session.report(base,x,q,mode);
          const item=card(identity(x),facts(r));item.dataset.repo=x.id;
          item.append(row(btn('inspect','查看版本',()=>enter(x)),btn('base','设为基准',()=>setBase(x)),pickButton(x)),reasons(r));
          if (mode==='install') item.append(btn('releases','查此仓发布',()=>release(x.repo)));
          grid.append(item);
        }
        body.append(grid);
      }
      function paint(top=body.scrollTop) {
        if (!live()) return;
        body.replaceChildren();backButton.hidden=!history.length;
        if(globalThis.xgitAccount?.channel)body.append(small(globalThis.xgitAccount.channel()+(globalThis.xgitAccount.requiresApi()?' · 公开性核验另计额度':'')));
        if (session) {
          if (!session.visible(entry) || !session.visible(base) || view.x && !permitted(view.x) || view.p && !D.allowed(o,view.p.repo.id)) {
            body.append(small('该项目不可见或已被屏蔽。'));tray.hidden=true;return;
          }
          for (let i=selected.length-1;i>=0;i--) if (!session.visible(selected[i])) selected.splice(i,1);
        }
        switch(view.kind) {
          case 'home':home();break;
          case 'library':shelf();break;
          case 'list':list(view.p);break;
          case 'candidate':candidate(view.x);break;
          case 'compare':comparison();break;
          case 'independent':independent();break;
          case 'releases':releasePanel(view.repo);break;
          case 'share':heading.textContent='分享版本';if(permitted(view.x))sharePanel(view.x,view.sha);break;
        }
        dock();body.scrollTop=top;
      }
      for (const type of ['click','keydown','wheel','touchstart','touchmove','touchend']) dialog.addEventListener(type,e=>e.stopPropagation());
      dialog.oncancel=e=>{if (state.ctl || history.length) {e.preventDefault();back();}};
      dialog.onclose=()=>{if(current===state) close();};
      document.body.append(dialog);dialog.showModal();info();paint(0);
    }
    return {open,library,preferred,settings,clear,close};
  }
  window.xgitVersions=Object.freeze({create,key:D.key});
})();
