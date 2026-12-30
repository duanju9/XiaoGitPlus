// UI for the local lens. Values read from repositories only go into text nodes.
(() => {
  'use strict';
  const el = (tag, css, ...kids) => {
    const n = document.createElement(tag); n.className = css; n.append(...kids); return n;
  };
  const box = (cls, ...kids) => el('div', cls, ...kids);
  const small = text => el('small', '', text);
  const bold = text => el('strong', '', text);
  const pressed = (b,on) => b.setAttribute('aria-pressed', String(!!on));
  const action = (name, text, fn, css='') => {
    const b = el('button', css, text); b.type = 'button'; b.dataset.atlas = name;
    b.onclick = e => { e.stopPropagation(); if (b.isConnected) fn(); }; return b;
  };
  const isolate = node => {
    for (const type of ['click','keydown','wheel','touchstart','touchmove','touchend']) node.addEventListener(type,e=>e.stopPropagation());
  };
  const aiAxes = ['form','agent','client'];
  const aiQuick = [['form','Skill'],['agent','给 Agent 用']];
  const skillParts = ['单项 Skill','Skill 合集'];
  const shownForms = values => values.some(v=>skillParts.includes(v)) ? values.filter(v=>v!=='Skill') : values;
  const order = ['kind',...aiAxes,'use','entry','platform','run','cost','theme','field','audience','stage','remix'];
  const shortTitle = {kind:'类型',form:'AI 形态',agent:'Agent 用途',client:'适配助手',use:'用途',entry:'门槛',platform:'平台',run:'运行',cost:'成本',theme:'专题',field:'领域',audience:'人群',stage:'成熟度',remix:'改造'};
  const hints = {
    kind:'按项目的主要用途分类，不按实现语言分类。大、小工具按功能范围划分。不限主类型找技能，请选「AI 形态 → Skill」。',
    form:'Skill 是助手完成任务用的技能包，包括单项、合集和数量未说明的技能。纯索引只列链接，管理器用于安装或整理，都不算 Skill。',
    agent:'给 Agent 用：给现有助手加技能或工具。开发 Agent：用框架等搭建助手。Agent 本体：项目本身就是助手。',
    client:'按项目资料中的适配线索筛选，不代表已安装、实测兼容或通过安全审查。使用前请核对版本、脚本和权限。',
    use:'下载、在线体验、部署和集成是不同路径，不代表当前设备一定能运行。',
    entry:'从安装包和说明推测准备工作；不同功能可能有不同门槛。',
    platform:'目标设备和运行环境。浏览器能访问不代表手机可本地安装。',
    run:'服务端部署、客户端和本地运行可以并存。本地运行不保证完全离线；严格离线要求请在成本与条件中选择「完全离线」。',
    cost:'费用和硬件条件需要明确线索，开源不等于免费。这里的多项条件需同时满足。',
    theme:'按用途、特点和公开说明找项目。专题是推荐线索，不是质量评定。',
    field:'项目主要解决哪一类问题，可以横跨多个领域。',
    audience:'按场景和用途推测适合的人群，不限制谁能使用。',
    stage:'结合公开状态、时间和发布节奏判断。资料不足时先点项目上的标签，再核验公开资料。',
    remix:'根据项目结构和说明估算，不是工时或授权承诺。改造前请阅读原许可。'
  };
  const count = query => Object.values(query).reduce((n,row)=>n+row.length,0);
  const reserved = ['待核实','不适用','资料矛盾'];
  const display = v => v === '待核实' ? '未说明' : v;
  const date = at => new Date(at).toLocaleString('zh-CN');
  const channel = () => globalThis.xgitAccount?.channel?.() || 'GitHub 公开访问 · 未登录';
  const extra = () => globalThis.xgitAccount?.user?.()?.login ? '公开仓库身份校验请求另计。' : '';
  function choose(query,k,v,exclusive=false) {
    let values = query[k] || [];
    if (values.includes(v)) values = values.filter(item => item !== v);
    else if (exclusive || reserved.includes(v)) values = [v];
    else {
      values = values.filter(item => !reserved.includes(item));
      // The umbrella and its subtypes would swallow each other in an OR filter.
      if (k==='form' && v==='Skill') values = values.filter(item=>!skillParts.includes(item));
      if (k==='form' && skillParts.includes(v)) values = values.filter(item=>item!=='Skill');
      values.push(v);
    }
    if (values.length) query[k] = values;
    else delete query[k];
  }
  function create(options) {
    const {lens,stopped,allowed,projects,changed,run,extend,saved=()=>[],visible=()=>pool,
      toast=()=>{},blocked=()=>false} = options;
    const {defs,unknown,na,conflict} = lens;
    let current, bar, query = {}, pool = [], change, selectionPreview;
    const enrich = window.xgitEnrich && window.xgitProbe && window.xgitEnrich.create({...options,notify:showProgress});
    function filters(input) {
      const out={};
      for (const k of order) {
        const values = Array.isArray(input?.[k]) ? input[k].slice(0,50) : [];
        for (const v of new Set(values)) if (defs[k].options.includes(v) || reserved.includes(v)) choose(out,k,v);
      }
      return out;
    }
    function setFilters(value) {
      if (stopped()) return;
      query=filters(value); (change || changed)();
    }
    function showProgress() {
      current?.progress?.();
      if (!bar || !enrich) return;
      const s=enrich.state(), p=s.progress;
      let row=bar.querySelector('.xgv-running');
      if (!s.automatic && !s.active) { row?.remove(); return; }
      if (!row) {
        row=box('xgv-running',small(''),action('halt','停止补全',()=>enrich.stop()));
        row.setAttribute('role','status'); bar.append(row);
      }
      row.firstChild.textContent=s.active ? `补全 ${p.done+p.failed} / ${p.total} · ${p.requests} 次请求` : `前台自动补全 · 余 ${s.left} 仓`;
    }
    function auto(items) {
      if (!enrich?.state().automatic || stopped()) return;
      const epoch=globalThis.xgitAccount?.epoch?.();
      const ids=new Set((items || []).map(x=>x.id));
      const ordered=visible().filter(x=>ids.has(x.id));
      return enrich.auto(ordered)?.then(result=>{
        if (stopped() || epoch!==globalThis.xgitAccount?.epoch?.()) return;
        toast(result.limited ? '已暂停：'+(enrich.state().restriction || 'GitHub 访问受限') :
          `前台补全 ${result.done} 仓 · ${result.requests} 次请求${result.cancelled?' · 已停止':''}`);
      }).catch(()=>toast('已停止前台补全。'));
    }
    function close() {
      const old = current; current = null; selectionPreview = null;
      if (!old) return;
      old.stop?.();
      old.controller?.abort();
      if (old.view.open) old.view.close();
      old.view.remove();
      if (old.dirty && !stopped()) changed();
    }
    window.addEventListener?.('xgit-account-changed',()=>{
      if (current?.view.id==='atlasEnrich' || current?.view.querySelector('[data-atlas=probe],[data-atlas=stop]')) close();
    });
    function shell(title,id) {
      close();
      const view = el('dialog','xg2 xgv'); view.id = id;
      view.setAttribute('aria-label',title);
      const cancel = action('close','关闭',close);
      const header = box('xg-head',bold(title),cancel);
      const body = box('xg-body');
      const state = current = {view,header,body,live:()=>current===state && view.open && view.isConnected && !stopped()};
      isolate(view);
      view.onclose = () => { if (current===state) close(); };
      view.append(header,body); document.body.append(view); view.showModal();
      return state;
    }
    function reset() {
      if (current?.view.id === 'atlasFilters') close();
      if (enrich?.state().active && enrich.state().automatic) enrich.stop();
      bar?.remove(); bar = null; pool = []; query = {}; change = null;
    }
    function subset(items, q) { return count(q) ? items.filter(x=>lens.matches(x,q,true)) : items; }
    function filter(host,items,redraw) {
      pool = items; change = redraw;
      if (!bar || bar.parentElement !== host) {
        bar?.remove(); bar = box('xg2 xgv-bar'); bar.id = 'atlasBar';
        isolate(bar); host.append(bar);
      }
      const results = subset(items,query), n = count(query);
      const scroll = bar.querySelector('.xgv-scroll')?.scrollLeft || 0;
      const opener = action('filters', n ? `筛选 · ${n}` : '多维筛选', openFilters, 'xgv-open');
      opener.setAttribute('aria-haspopup','dialog');
      const quick = box('xgv-scroll');
      function toggle(k,v) { choose(query,k,v); change(); }
      if (!n) {
        for (const [k,v] of [...aiQuick,['kind','小工具'],['kind','大工具'],['kind','框架'],['kind','编程语言'],['kind','底座'],
          ['entry','开箱即用'],['theme','开源平替'],['theme','冷门宝藏'],['theme','隐私优先'],['theme','自建服务']]) {
          quick.append(action('quick',v,()=>toggle(k,v)));
        }
      } else {
        for (const k of order) for (const v of query[k] || []) {
          const label = (reserved.includes(v) ? defs[k].label : '')+display(v);
          const chip = action('remove',label+' ×',()=>toggle(k,v)); chip.setAttribute('aria-label','移除'+label); quick.append(chip);
        }
      }
      const line=box('xgv-line',opener,quick);
      // A small bundled sample is not the whole catalog. Hand the selected
      // facets (not repository names) to a local preview; never auto-search.
      if (extend && n && (aiAxes.some(k=>query[k]?.length) || query.kind?.some(v=>['Agent Skill','AI Agent','MCP 服务'].includes(v)))) {
        const more=action('expand-results','去 GitHub 找更多',()=>extend(filters(query)));
        more.setAttribute('aria-haspopup','dialog');line.append(more);
      }
      bar.replaceChildren(line);
      if (n) {
        const report = box('xgv-note',small(`本机命中 ${results.length} / 已载入 ${items.length}`),action('reset','清空筛选',()=>{query={};change();}));
        report.setAttribute('aria-live','polite'); bar.append(report);
        if (!results.length) {
          const missing=items.some(x=>{
            const r=lens.describe(x);
            return Object.keys(query).some(k=>r.applicable[k] && ((!r.tags[k].length && !r.denials[k]) || r.conflicts[k]));
          });
          bar.append(small(!items.length?'当前未载入项目。':missing?'没有确认命中，部分项目资料不足或有矛盾。':'本机项目未满足所选条件。'));
        }
      }
      quick.scrollLeft = n ? 0 : scroll;
      showProgress();
      selectionPreview?.();
      return results;
    }
    function openFilters(initial=query) {
      if (stopped()) return;
      const {view,body,live} = shell('多维筛选','atlasFilters');
      let draft = filters(initial), axis = order.find(k=>draft[k]) || 'kind';
      const nav = box('xgv-nav'), pane = box('xgv-pane');
      nav.setAttribute('role','group'); nav.setAttribute('aria-label','筛选维度');
      const caption = small(''); caption.setAttribute('aria-live','polite');
      const summary = box('xgv-scroll xgv-selected');
      const apply = action('apply','应用',()=>{ if (!live()) return; close(); setFilters(draft); },'primary');
      const resetButton = action('clear','重置',()=>{draft={}; update();});
      view.insertBefore(caption,body);
      body.classList.add('xgv-split'); body.append(nav,pane);
      const more=box('xgv-more');
      if (enrich) more.append(action('manage','补全公开资料',()=>manage(draft)));
      if (extend) more.append(action('extend','去 GitHub 找更多',()=>{ if (live()) { close(); extend(filters(draft)); } }));
      view.append(summary,more,box('xgv-foot',resetButton,apply));
      for (const k of order) {
        const b = action('axis',defs[k].label,()=>{ axis=k; pane.scrollTop=0; update(); });
        b.dataset.axis = k; nav.append(b);
      }
      function update(focusChoice) {
        if (!live()) return;
        const previous = pane.scrollTop, focused = focusChoice || document.activeElement?.dataset?.choice;
        const label = defs[axis].label;
        for (const b of nav.children) {
          const k = b.dataset.axis; pressed(b,axis===k);
          b.textContent=shortTitle[k];
          if (draft[k]) b.append(el('span','xgv-count',String(draft[k].length)));
          b.setAttribute('aria-label',defs[k].label+(draft[k]?'，已选 '+draft[k].length+' 项':''));
        }
        const other = {...draft}; delete other[axis];
        const candidates = subset(pool,other);
        const mode = axis==='cost' ? '多选需同时满足' : '组内任选，跨组同时满足';
        const list = box('xgv-choices'); list.setAttribute('role','group'); list.setAttribute('aria-label',label);
        pane.replaceChildren(bold(label),small(mode));
        if (axis==='kind') {
          const jumps=box('xgv-jumps');
          for (const [k,v] of aiQuick) {
            const b=action('shortcut',v,()=>{
              if (!draft[k]?.includes(v)) choose(draft,k,v);
              axis=k; pane.scrollTop=0; update(v);
            });
            b.dataset.target=k; b.setAttribute('aria-label',`按${defs[k].label}筛选：${v}`); jumps.append(b);
          }
          pane.append(jumps);
        }
        if (aiAxes.includes(axis)) pane.append(small(hints[axis]),list);
        else pane.append(list,small(hints[axis]));
        const counts = new Map();
        for (const x of candidates) {
          const r=lens.describe(x), tags=[...r.tags[axis]];
          if (r.conflicts[axis]) tags.push(conflict);
          if (!tags.length && !r.denials[axis]) tags.push(r.applicable[axis]?unknown:na);
          for (const v of tags) {
            if ((axis==='platform' || axis==='use') && !lens.matches(x,{...other,[axis]:[v]},true)) continue;
            counts.set(v,(counts.get(v)||0)+1);
          }
        }
        for (const v of [...defs[axis].options,unknown,na,conflict]) {
          const b=action('option',display(v),()=>{choose(draft,axis,v);update();});
          b.dataset.choice=v; b.setAttribute('aria-label',`${label}：${display(v)}`);
          b.setAttribute('aria-description',`本机命中 ${counts.get(v)||0} 个项目`);
          b.append(el('span','',String(counts.get(v)||0))); pressed(b,draft[axis]?.includes(v)); list.append(b);
          if (v===focused) b.focus({preventScroll:true});
        }
        pane.append(small('数字按其他维度筛选后单项统计。未说明、矛盾和不适用不作为肯定证据。'));
        pane.scrollTop=previous;
        summary.replaceChildren();
        for (const k of order) for (const v of draft[k]||[]) {
          summary.append(action('unpick',(reserved.includes(v)?defs[k].label:'')+display(v)+' ×',()=>{choose(draft,k,v);update();}));
        }
        summary.hidden=!count(draft); resetButton.disabled=!count(draft);
        const total=subset(pool,draft).length;
        caption.textContent=`本机命中 ${total} / 已载入 ${pool.length} · 仅筛本页，联网另确认`;
        apply.textContent=`查看 ${total} / ${pool.length} 个项目`;
      }
      selectionPreview=update; update();
      const selected=nav.querySelector('[aria-pressed=true]'); nav.scrollTop=Math.max(0,selected.offsetTop-nav.offsetTop-45);
    }
    function card(x,full=false) {
      const {tags,heading,weak} = lens.describe(x);
      const archived=tags.stage.includes('已归档') && '已归档', ai=aiAxes.some(k=>tags[k].length);
      let labels=[heading,archived || tags.platform[0],!weak && tags.field[0],!weak && tags.entry[0],!weak && tags.use[0]];
      if (ai) {
        // A specific form is more useful than repeating “Agent Skill / Skill”.
        // Prefer the matching assistant in a multi-client repository.
        const selected=(k,values=tags[k])=>query[k]?.find(v=>values.includes(v));
        const forms=shownForms(tags.form);
        const form=selected('form',forms) || forms.find(v=>v==='Skill' || skillParts.includes(v)) || forms[0];
        const role=selected('agent') || tags.agent[0], client=selected('client') || tags.client[0];
        const primary=form || (role==='Agent 本体' ? role : heading || role || client);
        const duplicate=(form==='Skill 索引' && role==='学习与索引') || (form==='Skill 管理' && role==='运行与管理');
        labels=[primary,archived,client,!duplicate && role];
      }
      const tagsSeen=[...new Set(labels.filter(Boolean))].slice(0,ai && full ? 3 : 2);
      const b=action('portrait','',()=>portrait(x),'xgv-chips'+(ai?' xgv-ai':'')+(full?' xgv-full':''));
      b.setAttribute('aria-label',`${x.id} 分类与关系：${tagsSeen.join('、')}`);
      b.setAttribute('aria-haspopup','dialog');
      b.title='查看分类依据与项目关系';
      if (!full && !tagsSeen.length) b.hidden=true;
      if (full) b.append(bold('分类与关系'));
      for (const [i,v] of tagsSeen.entries()) b.append(el('span',i?'':'xgv-kind',v));
      b.append(el('span','xgv-chevron','›')); return b;
    }
    function portrait(project) {
      if (stopped() || !project || !allowed(project.id)) return;
      const ctx=shell('分类与关系','atlasPortrait'), {view,body,live}=ctx;
      const path=[project]; let x=project, tab='overview', warning='';
      const intro=box('xgv-intro'), tabs=box('xgv-tabs');
      view.insertBefore(intro,body); view.insertBefore(tabs,body);
      function go(what,value) {
        if (!live() || !(Array.isArray(value)?value:[value]).every(allowed)) return;
        close(); run(what,value);
      }
      function nav(next) {
        if (!live()) return;
        ctx.controller?.abort(); ctx.controller=null;
        tab=next; warning=''; paint();
      }
      function paint() {
        if (!live() || !allowed(x.id)) return;
        const id=x.id, info=lens.proof(id,x), user=lens.manual(id), result=lens.describe(x);
        const {tags,applicable,conflicts,facts,priority}=result;
        intro.replaceChildren(); tabs.replaceChildren(); body.replaceChildren(); body.scrollTop=0;
        if (path.length>1) intro.append(action('back','‹ 返回',()=>{path.pop();x=path.at(-1);nav('relations');}));
        intro.append(el('b','',id));
        for (const [k,label] of [['overview','项目画像'],['relations','项目关系'],['sources','资料核验']]) {
          const b=action(k,label,()=>nav(k)); pressed(b,k===tab); tabs.append(b);
        }
        if (warning || lens.warning) {
          const msg=box('xgv-banner',[warning,lens.warning].filter(Boolean).join(' ')); msg.setAttribute('role','status'); body.append(msg);
        }
        if (tab==='sources') return sources(info);
        if (tab==='relations') return relations(info);
        const source=info?.cached?'本机结构缓存 · '+date(info.checked):info?'已读取公开资料':'仅用本机卡片';
        const desc=x.zh||info?.desc||x.desc, reading=result.shape==='资料';
        if (desc && !blocked(desc)) body.append(el('p','xgv-brief',String(desc).slice(0,360)));
        const tools=box('xg-actions');
        if (reading) tools.append(action('read','阅读仓库 ↗',()=>go('read',id),'primary'));
        tools.append(action('inspect','核验公开资料',()=>nav('sources')),action('edit','修正分类',()=>edit('kind')),
          action('versions','分支与维护版',()=>go('versions',id)));
        const caution=aiAxes.some(k=>tags[k].length)?'分类不代表已安装、兼容或安全。':'分类不代表实测。';
        body.append(box('xgv-banner',small(`${source}${user?' · 含本机修正':''}。点标签行查看来源与时间。${caution}`),tools));
        const title={资料:'阅读线索',开发:'开发与集成','平台与 AI':'使用与部署',硬件:'硬件与环境',应用:'使用条件',未定:'已知线索'}[result.shape];
        const first=box('xgv-group',bold(title)), more=box('xgv-group'), missing=box('xgv-group');
        if (!tags.form.includes('Skill')) {
          if (tags.form.includes('Skill 索引')) first.append(small('索引是查找技能的目录，不代表本仓库提供技能包。请到链接指向的仓库核对。'));
          else if (tags.form.includes('Skill 管理')) first.append(small('管理工具不等于技能包。请核对它会安装哪些技能、需要哪些权限。'));
        }
        function sourceLine(label,source) {
          return box('xgv-reason',bold(label+' · '+source.status),small(source.source),
            small((/核验|README|缓存|发布/.test(source.source)?'核验时间':'本次判断')+' · '+date(source.at)));
        }
        for (const k of new Set([...priority,...order,'language','update','license','commercial'])) {
          const important=priority.includes(k), fact=facts[k];
          if (fact) {
            if (!important && !fact.value) continue;
            const line=el('details','',el('summary','',small(fact.label),el('span',fact.value?'':'xgv-dim',fact.value||'未说明')));
            line.dataset.fact=k;
            if (fact.value) line.append(sourceLine(fact.label,fact));
            else line.append(small('未获取到明确依据。可核验公开资料，或打开原文确认。'));
            if (k==='contents' && result.outline.length) line.append(small(result.outline.filter(s=>!blocked(s)).join('\n')));
            if (['contents','reading','docs'].includes(k)) line.append(action('read-source','阅读仓库 ↗',()=>go('read',id)));
            (fact.value ? (important?first:more) : missing).append(line);
            continue;
          }
          const values=tags[k], corrected=!!user && Object.hasOwn(user,k), clash=conflicts[k];
          const excluded=Object.keys(result.denials[k] || {}).filter(v=>!clash?.[v]);
          if (aiAxes.includes(k) && !values.length && !corrected && !clash && !excluded.length) continue;
          const label=reading && k==='field'?'内容主题':reading && k==='audience'?'适合读者':defs[k].label;
          const shown=k==='form'?shownForms(values):values;
          const value=k==='kind' && result.weak?result.heading:shown.map(v=>v==='本地离线' && !tags.cost.includes('完全离线')?'本地运行线索':v).join(' · ');
          const summary=el('summary','',small(label),el('span',value?'':'xgv-dim',
            !applicable[k]?na:[value,clash&&conflict].filter(Boolean).join(' · ') || (excluded.length?'已排除：'+excluded.join('、'):'未说明')));
          const line=el('details','',summary); line.dataset.dimension=k;
          if (corrected) summary.dataset.manual='true';
          for (const v of values) line.append(sourceLine(v,result.sources[k][v]));
          for (const v of excluded) line.append(sourceLine(`已排除「${v}」`,{
            status:'资料明确',source:result.denials[k][v],at:info?.checked||result.asOf}));
          for (const [v,[yes,no]] of Object.entries(clash || {})) {
            line.append(box('xgv-reason',bold(v+' · 资料矛盾'),small(`肯定线索：${yes}\n相反线索：${no}`),
              small(`本次比对 · ${date(result.asOf)}。不计入肯定筛选。`)));
          }
          if (!values.length && !clash && !excluded.length) line.append(small(!applicable[k]?'此项与资料阅读无关，不按缺项统计。':
            corrected?'你将本项标成了未说明。':'可用线索不足，不作推断。'));
          line.append(small(hints[k]),action('edit-axis','修正'+defs[k].label,()=>edit(k)));
          if (applicable[k] && !values.length && !clash && !excluded.length && important) missing.append(line);
          else (important && applicable[k] ? first : more).append(line);
        }
        if (first.childElementCount>1) body.append(first);
        if (missing.childElementCount) body.append(el('details','xgv-extra xgv-gaps',el('summary','',`还有 ${missing.childElementCount} 项未说明`),missing,
          action('check-missing','核验缺少的资料',()=>nav('sources'))));
        if (more.childElementCount) body.append(el('details','xgv-extra',el('summary','','展开其余维度与不适用项'),more));
        if (!reading && (info?.lang || x.lang)) body.append(small('实现语言 · '+(info?.lang||x.lang)+'。实现语言不等于项目类型。'));
        body.append(small('没有明确授权时，请勿假定可以分发或商用。'));
        if (!reading && info?.readme) {
          const buildLines=info.readme.slice(0,16000).split(/\r?\n/).flatMap((s,i)=>
            /\b(?:prerequisites|requirements|build from source|building|cmake|gradle|npm run build|cargo build|docker compose|make install)\b|编译|构建|前置条件/i.test(s)?[`${i+1} · ${s.trim().slice(0,140)}`]:[]).slice(0,4);
          body.append(el('details','xgv-extra',el('summary','','构建线索 · README'),small(buildLines.join('\n')||'摘录内未识别出构建步骤，建议查看完整原文。')));
        }
        const actions=box('xg-actions',action('study','项目研究卡',()=>go('study',id)));
        if (!reading) actions.append(action('trial','试用清单',()=>go('trial',id)),action('read','阅读仓库 ↗',()=>go('read',id)));
        body.append(actions);
      }
      function edit(k) {
        const initial=lens.revision, id=x.id, manual=lens.manual(id)||{};
        const automatic=window.xgitAtlas.infer(x,lens.proof(id,x));
        let selection=[...(manual[k]||automatic.tags[k])];
        if (lens.single.includes(k)) selection=selection.slice(0,1);
        const select=el('select',''); select.setAttribute('aria-label','要修正的维度');
        for (const axis of order) select.add(new Option(defs[axis].label+(manual[axis]?' · 已修正':''),axis,false,axis===k));
        select.onchange=()=>edit(select.value);
        const options=box('xgv-choices'), alert=box('xgv-alert'); alert.setAttribute('role','alert');
        const renderValues=()=>{
          for (const b of options.children) pressed(b,b.dataset.choice===unknown?!selection.length:selection.includes(b.dataset.choice));
        };
        for (const v of [...defs[k].options,unknown]) {
          const b=action('manual',display(v),()=>{
            if (v===unknown) selection=[];
            else if (lens.single.includes(k)) selection=[v];
            else if (selection.includes(v)) {
              selection=selection.filter(a=>a!==v && !(k==='form' && v==='Skill' && skillParts.includes(a)));
            } else if (k==='form' && skillParts.includes(v)) {
              selection=[...new Set([...selection.filter(a=>!skillParts.includes(a)),'Skill',v])];
            } else selection.push(v);
            renderValues();
          }); b.dataset.choice=v; options.append(b);
        }
        renderValues();
        function commit(clear=false) {
          if (!live()) return;
          const next={...manual}; if (clear) delete next[k]; else next[k]=selection;
          try { lens.save(id,next,initial); } catch(e) { alert.textContent=e.message; return; }
          ctx.dirty=true; tab='overview'; warning=clear?'已恢复本项自动判断。':'已保存本机修正，关闭后更新筛选结果。';paint();
        }
        const values=k==='form'?shownForms(automatic.tags[k]):automatic.tags[k];
        const facts=values.map(v=>`${v}：${automatic.reasons[k][v]}`);
        const mode=lens.single.includes(k)?'此项单选。':k==='form'?'可多选。选单项或合集会同时选中 Skill，取消 Skill 也会清除这两项。':'此项可多选。';
        body.replaceChildren(box('xgv-edit-title',bold('修正项目画像'),action('cancel-edit','取消',()=>nav('overview'))),
          small('修正仅存本机，优先于自动判断。开启个性化后可用于本机排序，不进入备份、同步或模型请求。切换维度前请保存。'),
          select,small('自动判断：'+(facts.join('\n')||'未说明')),small(hints[k]+mode),options,alert);
        const save=action('save-edit','保存本项',()=>commit(),'primary');
        const actions=box('xg-actions',save); if (manual[k]) actions.append(action('undo','恢复自动判断',()=>commit(true)));
        body.append(actions);
        if (Object.keys(manual).length) {
          const restore=action('undo-project','恢复本项目全部自动判断',()=>{
            restore.replaceWith(action('confirm-undo','确认移除此项目所有修正',()=>{
              if (!live()) return;
              try { lens.save(id,{},initial); } catch(e) { alert.textContent=e.message; return; }
              ctx.dirty=true;tab='overview';warning='本项目已恢复自动判断。';paint();
            }));
          });
          body.append(restore);
        }
        body.scrollTop=0;select.focus({preventScroll:true});
      }
      function relations(info) {
        const all=projects();
        const links=window.xgitRelations?.find(x,{proof:info,projects:all,describe:lens.describe,allowed}) || [];
        body.append(small('只看当前项目的一层关联。引用和相似性都不保证兼容。'));
        if(window.xgitCreator)body.append(action('creator','找同类 · 写稿',()=>go('creator',x.id)));
        body.append(action('versions','查看分支与维护版',()=>go('versions',x.id)));
        if (!links.length) body.append(box('xgv-banner','目前没有可靠的关联线索。可核验 README 或载入更多同类项目。'));
        const byId=new Map(all.map(p=>[p.id.toLowerCase(),p]));
        let lastLevel='';
        for (const item of links) {
          if (!allowed(item.id)) continue;
          if (item.level!==lastLevel) {
            lastLevel=item.level;
            body.append(el('h3','xgv-level',item.level));
          }
          const title=box('xgv-edge',el('b','',item.kind),bold(item.id));
          const row=box('xgv-connection',title,small(item.reason));
          const actions=box('xg-actions');
          if (path.length < 12) actions.append(action('node','看画像',()=>{
            if (!allowed(item.id)) return;
            x=byId.get(item.id.toLowerCase())||{id:item.id}; path.push(x); nav('overview');
          }));
          actions.append(action('visit','阅读 ↗',()=>go('read',item.id)),action('compare','准备对比',()=>go('compare',[x.id,item.id])));
          row.append(actions);body.append(row);
        }
        body.append(box('xg-actions',action('inspect','核验公开资料',()=>nav('sources'))),small('只会准备对比项目，仍需手动检查资料和发送。'));
      }
      function sources(info) {
        const id=x.id;
        const status=enrich?.state();
        const message=small('确认后读取公开仓库信息、README 和最近一页发布（最多 30 条，排除预发布与草稿），常规核验最多 3 次请求。'+extra()+
          '不调用模型，不下载附件。原文仅本次页面内使用，最多保留 16 仓。'+
          (status?.enabled?'已开启结构缓存，结论保留 72 小时。':'不跨会话保存结论。')+'\n'+(status?quotaText(status):channel()));
        const tree=el('input',''); tree.type='checkbox'; tree.dataset.atlas='include-tree';
        const optIn=el('label','xgv-tree',tree,'同时检查 Skill 文件');
        const treeHint=small('仅查默认分支文件名，不下载 Skill 文件内容，不执行代码。勾选后合计最多 4 次资料请求，不含账号额外核验。');
        treeHint.id='atlasTreeHint'; tree.setAttribute('aria-describedby',treeHint.id);
        const start=action('probe',info?'重新核验':'确认联网核验',async()=>{
          if (!live() || ctx.controller || !allowed(id)) return;
          const token=ctx.controller=new AbortController();
          const request={signal:token.signal,includeTree:tree.checked};
          const cancel=action('stop','停止核验',()=>{token.abort();ctx.controller=null;warning='已停止核验。';paint();});
          body.replaceChildren(message,box('xg-actions',bold(request.includeTree?'正在核验公开资料和 Skill 文件名…':'正在核验公开资料…'),cancel));
          try {
            const data=enrich ? await enrich.inspect(x,request) : await window.xgitProbe.inspect(id,{...request,allowed});
            if (!live() || ctx.controller!==token || !allowed(id)) return;
            if (!enrich) lens.remember(id,data);
            ctx.dirty=true;
            warning=data.warnings.length?'部分资料未取到，已按可用线索重新判断。':'已更新分类与关系线索。';
          } catch(e) {
            if (!live() || ctx.controller!==token) return;
            warning=e.message+(info?' 仍显示上次结果。':'');
          } finally {
            if (live() && ctx.controller===token) {ctx.controller=null;paint();}
          }
        },'primary');
        start.disabled=!!status?.limited || !window.xgitProbe;
        tree.disabled=start.disabled;
        const actions=box('xg-actions',start);
        if (info) actions.append(action('discard','忘记本次资料',()=>{
          try { if (enrich) enrich.drop(id); else lens.remember(id); ctx.dirty=true; warning='已移除本项目的核验资料和缓存。'; }
          catch { warning='未能清除，请检查存储权限。'; }
          paint();
        }));
        if (enrich) actions.append(action('manage','批量补全与缓存',()=>manage()));
        body.append(box('xgv-banner',message,optIn,treeHint,actions));
        if (info) {
          for (const w of info.warnings || []) body.append(small(w));
          if (info.cached) body.append(small('这是上次结构缓存，不是最新数据。未保存原文或附件名；核验后可查看完整线索。'));
          const records=box('xgv-group',bold('GitHub · '+date(info.checked)));
          if (info.skillTree) {
            const {count,truncated}=info.skillTree;
            const line=box('xgv-fact',small('SKILL.md'),`${truncated?'至少 ':''}${count} 份`);
            line.dataset.atlas='skill-tree';
            records.append(line,small((truncated?'文件列表不完整。':'')+(count?'':'未找到文件不代表没有技能。')+'文件名不能证明技能兼容或安全。'));
          }
          for (const [name,value] of [['状态',info.archived===true?'已归档':info.archived===false?'未归档':null],['建库',info.created?.slice(0,10)],
            ['最近推送',info.pushed?.slice(0,10)],['实现语言',info.lang],['许可证',info.license],['项目说明',info.readme?'已读 README，按前段内容判断':null],
            ['近期正式版',info.releases?info.releases.length+' 条':info.releaseAt?.slice(0,10)]]) if (value) records.append(box('xgv-fact',small(name),value));
          body.append(records);
          if (info.releases?.length) body.append(el('details','xgv-extra',el('summary','','版本与发布附件'),
            small(info.releases.slice(0,8).map(r=>r.at.slice(0,10)+' · '+r.tag).join('\n')),
            small(info.assets.slice(0,12).join('\n')||'未发现已上传的附件')));
          body.append(small('附件名只是平台线索，不证明当前版本可以安装。日期按 UTC；推送时间不等于持续维护。'));
        }
        body.append(box('xg-actions',action('recheck','查看项目画像',()=>nav('overview')),action('graph','查看关系',()=>nav('relations'))));
      }
      paint();
    }
    function quotaText(s) {
      const when=s.reset?' · 预计 '+date(s.reset)+' 后恢复':'';
      const text=s.limited ? s.restriction || '额度受限，已停止新请求'+when :
        s.quota==null?'额度未知 · 遇限流即停':`最近可用额度约 ${s.quota} 次${when}`;
      return channel()+' · '+text;
    }
    function manage(draft) {
      if (!enrich || stopped()) return;
      const ctx=shell('补全公开资料','atlasEnrich'), {live,body}=ctx;
      let target='page', basic=false, running=false, wasActive=false, message='';
      ctx.stop=()=>{ if (running) enrich.stop(); };
      function report() {
        if (!live()) return;
        const s=enrich.state(), p=s.progress;
        const completed=wasActive && !s.active;
        wasActive=s.active;
        if (completed && !running) return draw();
        if (!p) return;
        const status=body.querySelector('[data-progress]');
        if (!status) return;
        status.textContent=`${s.active?'正在核验':p.limited?'已暂停':p.cancelled?'已停止':'本批结束'} · 已补全 ${p.done} / ${p.total} 仓（含部分资料 ${p.partial}） · 未取到 ${p.failed} · ${p.requests} 次请求\n${quotaText(s)}`;
      }
      ctx.progress=report;
      function notice() {
        const node=small(''); node.dataset.progress=''; node.setAttribute('role','status'); return node;
      }
      function row(...actions) { return box('xg-actions',...actions); }
      function cancel() { message=''; draw(); }
      function confirm(title,text,on,yes) {
        body.replaceChildren(bold(title),small(text),row(action('cancel-enrich','取消',cancel),
          action(on,yes.text,()=>{ if (!live()) return; try {yes.run();} catch (e) {message=e.message;draw();} },'primary')));
        body.scrollTop=0;
      }
      function scope() {
        const items=target==='saved'?saved():pool;
        const plan=enrich.preview(items,{priority:visible(),basic});
        const block=box('xgv-banner',bold(target==='saved'?'只补收藏':'补全当前页'));
        block.append(small(`可补 ${plan.ready} 仓 · 跳过已有或近期核验 ${plan.skipped} 仓。仅确认下面一批，不自动续查。`));
        for (const x of plan.entries) if (allowed(x.id)) block.append(box('xgv-plan',bold(x.id),small(x.basic?'资料 + README':'资料 + README + 发布')));
        block.append(small(`本次 ${plan.entries.length} 仓，最多 ${plan.requests} 次请求。${extra()}${quotaText(enrich.state())}`));
        const begin=action('confirm-batch','确认补全',async()=>{
          if (running || !live()) return;
          running=true;
          body.replaceChildren(notice(),row(action('cancel-batch','停止补全',()=>enrich.stop())));
          try { await enrich.start(plan); }
          catch(e) { message=e.message; }
          finally { running=false; draw(); }
        },'primary');
        begin.disabled=!plan.entries.length || enrich.state().limited;
        body.replaceChildren(block,small('GitHub 会获知上述公开仓库名和你的网络地址，不会收到本机标签、备注或收藏标志。关闭窗口或切到后台也会停止本批。'),
          row(action('cancel-enrich','返回',cancel),begin));
        body.scrollTop=0;
      }
      function draw() {
        if (!live()) return;
        const s=enrich.state();
        body.replaceChildren();
        if (draft) body.append(action('back-filters','‹ 返回筛选',()=>openFilters(draft)));
        if (message || s.warning) body.append(box('xgv-banner',small([message,s.warning].filter(Boolean).join('\n'))));
        if (s.progress) {
          const last=box('xgv-banner',notice());
          for (const r of s.progress.results) if (allowed(r.id)) last.append(small(r.id+' · '+r.status));
          if (s.active) last.append(action('cancel-batch','停止补全',()=>{enrich.stop();draw();}));
          body.append(last); report();
        }
        const load=action('batch-page','补全当前页',()=>{target='page';scope();});
        const savedOnly=action('batch-saved','只补收藏',()=>{target='saved';scope();});
        const simple=action('basic',basic?'仅资料与 README':'按形态补全',()=>{basic=!basic;draw();});
        load.disabled=s.active || !pool.length || s.limited; savedOnly.disabled=s.active || s.limited;
        pressed(simple,basic);
        body.append(bold('手动补全'),small('只核验公开仓库。先列出可见项目，去重后每批最多 5 仓，同时核验 2 仓。资料型项目跳过发布；再次补全可继续下一批。'),
          row(load,savedOnly),row(simple,small(basic?'跳过正式发布与附件':'点此切换为精简核验')),small(quotaText(s)));
        const mode=box('xgv-group',bold(s.automatic?`前台自动 · 本次还可核验 ${s.left} 仓`:'仅手动 · 不自动联网'));
        if (s.automatic) mode.append(action('manual-mode','切回仅手动',()=>{enrich.setAuto(false);draw();}));
        else {
          const enable=action('auto','开启前台自动补全',()=>{
            const names=enrich.preview(visible()).entries.map(x=>x.id).join('、');
            confirm('仅本次前台浏览生效','仅在「发现 / 热榜」中，按可见顺序自动把公开仓库名发给 GitHub，不发送本机分类或笔记。总计最多 5 仓、15 次请求。'+extra()+'转后台、切换账号、限流或点击停止后关闭；不在搜索和收藏自动查询。'+
              (names?'\n当前优先候选：'+names:'')+'\n'+quotaText(s),'confirm-auto',{
              text:'确认开启',run(){enrich.setAuto(true);close();auto(visible());toast('本次前台自动补全已开启，最多 5 仓。');}
            });
          });
          enable.disabled=s.active || s.limited; mode.append(enable);
        }
        const data=box('xgv-group',bold(s.enabled?`本机结构缓存 · ${s.count} 仓`:'跨会话缓存已关闭'),
          small('说明原文仅本次页面使用，内存最多 16 仓。另行开启缓存后，只在本机保留新核验的公开身份、日期、分类结论和来源类型，最多 60 仓，72 小时后失效。不保存整篇 README、私注、凭据或修正，不参与同步与模型请求。'));
        const toggle=action('cache',s.enabled?'关闭并移除结构缓存':'开启结构缓存',()=>confirm(s.enabled?'关闭结构缓存':'开启结构缓存',
          s.enabled?'删除已保存的结构化结论，不动本机分类修正。':'仅缓存以后核验的公开结论，保留 72 小时。即使不记录浏览历史，也会在本机留下这些公开仓库名。','confirm-cache',{
            text:s.enabled?'确认关闭并移除':'确认开启缓存',run(){enrich.setCache(!s.enabled);ctx.dirty=true;draw();}
          }));
        toggle.disabled=s.readOnly || s.active || !!s.warning;
        const erase=action('clear-proofs','清除核验资料',()=>confirm('清除核验资料','停止补全，清除内存资料和结构缓存，恢复仅手动。不会删除收藏和本机修正。','confirm-clear-proofs',{
          text:'确认清除资料',run(){enrich.clear();ctx.dirty=true;message='已清除核验资料。';draw();}
        }));
        data.append(row(toggle,erase));
        body.append(mode,data);
        body.scrollTop=0;
      }
      draw();
    }
    function settings(host) {
      const panel=el('details',''); panel.id='atlasSettings'; isolate(panel); host.append(panel);
      function draw() {
        const note=small('筛选仅对当前列表生效。手动修正独立存在这台设备，最多 500 个项目，清除全部个人数据时一并删除。');
        panel.replaceChildren(el('summary','','项目分类 · 补全与本机修正'),note,small(lens.warning||`已修正 ${lens.count} 个项目。`));
        if (enrich) panel.append(small('默认仅手动核验。前台自动只在本次开启后生效，跨会话缓存需要另行确认。'),action('manage','补全公开资料与缓存',()=>manage()));
        if (!lens.readOnly && (lens.count || lens.warning)) panel.append(action('clear-edits','清空分类修正',()=>{
          const before=lens.revision;
          panel.append(box('xg-actions',action('confirm-clear','确认清空本机分类修正',()=>{
            if (stopped()) return;
            try {lens.reload();if (before!==lens.revision) throw Error();lens.clear(true);draw();}
            catch {panel.append(small('记录已变更或存储不可用，请重新打开设置。'));}
          }),action('cancel-clear','取消',draw)));
          panel.querySelector('[data-atlas=clear-edits]').remove();
        }));
      }
      draw();
    }
    function clear() { close(); if (enrich) enrich.clear(); else lens.forget(); }
    return {filter,card,portrait,settings,reset,close,clear,auto,openFilters,setFilters,getFilters:()=>filters(query),
      clearFilters(){query={};},get active(){return !!count(query);}};
  }
  window.xgitAtlasView=Object.freeze({create});
})();
