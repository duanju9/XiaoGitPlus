// Private notes have their own store. Source records and the search index live only in the open view.
(() => {
  'use strict';
  const key = 'xgit.knowledge.v1', pageSize = 16, maxChars = 1024 * 1024;
  const sources = ['收藏', '试用', '报告', '问答', '离线'];
  const fields = ['uid', 'id', 'title', 'text', 'category', 'tags', 'archived', 'at'];
  const privacy = '只在本机检索。个人笔记不自动同步、不发给 AI，请勿记录密码或密钥。';
  const fold = s => s.normalize('NFKC').toLowerCase();
  const clean = s => s.trim().replace(/\s+/gu, ' ');
  const validRepo = s => typeof s === 'string' && /^[\w-]{1,39}\/(?!\.{1,2}$)[\w.-]{1,100}$/.test(s);
  const validTime = n => Number.isSafeInteger(n) && n >= 0 && n <= 8640000000000000;
  const exact = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k));
  const label = (s, limit) => typeof s === 'string' && s.length <= limit && s === clean(s) &&
    s.replace(/\p{Cf}/gu, '').trim() && !/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(s);
  class Notice extends Error {}
  class Conflict extends Notice {
    constructor(latest) {
      super('另一页面已修改笔记，未覆盖。请返回列表重新读取。');
      this.latest = latest;
    }
  }

  function validate(note) {
    if (!exact(note, fields) || typeof note.uid !== 'string' || !/^[a-f0-9]{32}$/.test(note.uid) ||
        typeof note.archived !== 'boolean' || !validTime(note.at)) throw new Notice('笔记格式无效');
    if (note.id !== '' && !validRepo(note.id)) throw new Notice('请按 owner/repo 格式填写仓库，或留空');
    if (!label(note.title, 100)) throw new Notice('请输入标题，最多 100 字');
    if (typeof note.text !== 'string' || !note.text.trim() || note.text.length > 20000 ||
        /[\x00-\x08\x0b\x0c\x0e-\x1f\p{Cs}]/u.test(note.text)) throw new Notice('请输入有效正文，最多 20000 字');
    // A category is a sequence of display labels, never a filesystem path or an object key.
    if (note.category !== '') {
      const parts = typeof note.category === 'string' ? note.category.split('/') : [];
      if (!parts.length || parts.length > 4 || parts.some(part => !label(part, 32) ||
          part !== part.normalize('NFKC') || /[\\:*?"<>|%\u2215\u2044]|\.$/.test(part) ||
          /^(?:__proto__|constructor|prototype)$/i.test(part))) {
        throw new Notice('分类用 / 分隔，最多 4 层，每层 1–32 字，不能包含非法路径符号');
      }
    }
    if (!Array.isArray(note.tags) || note.tags.length > 12 || note.tags.some(t =>
        !label(t, 24) || /[\s,，、;；]/u.test(t) || t.startsWith('#') || t !== t.normalize('NFKC')) ||
        new Set(note.tags.map(fold)).size !== note.tags.length) throw new Notice('最多 12 个标签，每个 1–24 字');
  }

  function parse(raw) {
    if (raw === null) return [];
    try {
      if (typeof raw !== 'string' || raw.length > maxChars) throw Error();
      const data = JSON.parse(raw);
      if (!exact(data, ['v', 'notes']) || data.v !== 1 || !Array.isArray(data.notes) || data.notes.length > 500) throw Error();
      const ids = new Set();
      for (const note of data.notes) {
        validate(note);
        if (ids.has(note.uid)) throw Error();
        ids.add(note.uid);
      }
      return data.notes;
    } catch { throw new Notice('笔记数据格式异常，已暂停写入，原数据未改动。'); }
  }
  function encode(notes) {
    const value = JSON.stringify({v: 1, notes});
    if (notes.length > 500 || value.length > maxChars) throw new Notice('笔记容量不足（含归档最多 500 篇、约 100 万字符），请先导出再精简。');
    return value;
  }
  function makeUid() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
  }

  // Small, deterministic vocabulary. Keep the literal query as a fallback for identifiers,
  // punctuation and phrases that happen to contain a stop word.
  const aliases = new Map();
  for (const group of [
    ['收藏', '星标', '书签', 'favorite', 'bookmark'], ['试用', '试过', '用过', '体验'],
    ['笔记', '手记', 'note', 'notes'], ['问答', '提问', '问过', '对话', 'qa'],
    ['报告', '调研', '评测', 'report'], ['离线', '本地', '本机', '脱机', 'offline', 'local'],
    ['人工智能', 'ai'], ['大语言模型', '语言模型', '大模型', 'llm', 'llms'],
    ['多智能体协作','多智能体','多代理协作','multi-agent','multiagent','multi agent','agent orchestration','agent teams','parallel agents','team of agents','agents in parallel'],
    ['知识库', 'knowledge base'], ['文字识别', '图片转文字', 'ocr'],
    ['语音识别', '语音转文字', '语音转文本', '转录', 'asr', 'stt', 'speech to text', 'whisper'],
    ['语音合成', '文字转语音', '文本转语音', '朗读', 'tts', 'text to speech'],
    ['翻译', '译文', 'translate', 'translation', 'translator'], ['安卓', 'android'],
    ['苹果手机', 'ios', 'iphone'], ['前端', 'frontend'], ['数据库', 'database'],
    ['视频', 'video'], ['音频', 'audio'], ['图片', '图像', 'image'], ['文档', 'docs', 'readme'],
    ['音乐','music'], ['阅读','阅读器','reader'], ['照片','相册','photo','photos','gallery'],
    ['编辑器','editor'], ['编程','coding','programming'], ['转换','转换器','converter'], ['同步','sync'],
    ['markdown', 'md'], ['js', 'javascript'], ['ts', 'typescript'], ['py', 'python'], ['go', 'golang']
  ]) for (const word of group) aliases.set(word, group);
  const fillers = '麻烦|帮我|帮忙|请问|请|我想要|我想|我|之前|以前|最近|曾经|刚才|已经|查找|查一下|找一下|搜一下|找找|搜索|查询|找|搜|看看|关于|有关|相关|有没有|有哪些|哪些|哪个|什么|可以|适合|能够|支持|能用来|用来|能|运行|使用|工具|项目|仓库|软件|开源|记录|一个|一些|里面|里|过|的|吗|呢|了|和|或';
  const splitWords = new RegExp([...aliases.keys()].filter(s => /^\p{Script=Han}+$/u.test(s))
    .sort((a, b) => b.length - a.length).join('|') + '|' + fillers, 'gu');
  function matcher(word) {
    if (word==='多智能体协作' && globalThis.window?.xgitFinder?.teamwork) return window.xgitFinder.teamwork;
    if (!/^[a-z]{1,3}$/.test(word)) return text => text.includes(word);
    const shortWord = new RegExp('\\b' + word + '\\b');
    return text => shortWord.test(text);
  }
  function search(query) {
    const q = fold(query).trim(), literal = matcher(q);
    const terms = q.replace(splitWords, s => aliases.has(s) ? ` ${s} ` : ' ')
      .replace(/(\p{Script=Han}+)/gu, ' $1 ').split(/[\s,。!?、;:()“”「」]+/u).filter(Boolean);
    const groups = [...new Set(terms.map(t => aliases.get(t) || t))].map(g => Array.isArray(g) ? g.map(matcher) : [matcher(g)]);
    function rank(index, partial) {
      if (!q) return 1;
      if (literal(index)) return groups.length + 1;
      let points = 0;
      for (const group of groups) {
        if (group.some(matches => matches(index))) points++;
        else if (!partial) return 0;
      }
      return points;
    }
    return {rank, terms};
  }

  const clock = new Intl.DateTimeFormat('zh-CN', {dateStyle: 'medium', timeStyle: 'short', hour12: false});
  const date = item => item.at ? clock.format(item.at) : '';
  function revision(item) {
    if (!['报告','离线'].includes(item.kind) || typeof item.ref!=='string' || !item.ref || item.ref==='HEAD') return '';
    const sha=item.sha || item.tip;
    return [item.ref,sha!==item.ref && sha].filter(Boolean).join(' · ');
  }
  function metadata(item) {
    return [item.kind || '笔记', item.id, revision(item), item.kind ? item.status : item.archived ? '已归档' : '', date(item)]
      .filter(Boolean).join(' · ');
  }
  function taxonomy(item) {
    return item.kind ? '' : [item.category || '未分类', ...item.tags.map(t => '#' + t)].join('  ');
  }
  function markdown(items) {
    const limit = 4 * 1024 * 1024;
    const parts = [`# 小Git书 · 本机知识库\n\n共 ${items.length} 条 · 可能含私人内容，请谨慎分享。\n`];
    let chars = parts[0].length;
    const tooLarge = () => new Notice('导出超过 4 MiB，请缩小筛选范围或单条导出。');
    for (const item of items) {
      if (chars + item.text.length > limit) throw tooLarge();
      // Keep all untrusted text in indented code blocks, even Markdown images, HTML and fences.
      const lines = [item.title, metadata(item), taxonomy(item)].filter(Boolean).join('\n') + '\n\n' + item.text;
      const part = `\n## ${parts.length}. ${item.kind || '笔记'}\n\n    ${lines.replace(/\r\n?|\n/g, '\n    ')}\n`;
      chars += part.length;
      if (chars > limit) throw tooLarge();
      parts.push(part);
    }
    const text = parts.join('');
    if (new Blob([text]).size > limit) throw tooLarge();
    return text;
  }

  function el(tag, cls, ...content) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.append(...content);
    return node;
  }
  const row = (...nodes) => el('div', 'xg-actions', ...nodes);
  function hint(text) {
    const node = el('small', '', text);
    node.style.color = 'var(--xg-muted)';
    node.style.display = 'block';
    return node;
  }
  function notice(text = '') {
    const node = el('div', '', text);
    node.setAttribute('role', 'alert');
    node.style.color = 'var(--xg-accent)';
    return node;
  }
  function input(name, value, max, placeholder, multiline = false) {
    const field = el(multiline ? 'textarea' : 'input');
    field.setAttribute('aria-label', name);
    field.autocomplete = 'off';
    field.spellcheck = false;
    field.maxLength = max;
    field.placeholder = placeholder;
    field.value = value;
    if (multiline) field.rows = 8;
    else field.type = 'text';
    return field;
  }

  function create({storage, stopped, toast, records, visit, saveFile}) {
    function read() {
      let raw;
      try { raw = storage.getItem(key); }
      catch { throw new Notice('无法读取本机笔记，请检查存储权限。'); }
      return {raw, notes: parse(raw)};
    }
    function list() {
      try { return read().notes.sort((a, b) => b.at - a.at); }
      catch { return []; }
    }
    // A migration preview is pure: it neither changes the open editor's baseline nor commits data.
    function merge(raw) {
      const incoming = parse(raw), {notes} = read();
      const byId = new Map(notes.map(n => [n.uid, n]));
      let added = 0, conflicts = 0;
      for (const n of incoming) {
        const old = byId.get(n.uid);
        if (!old) { notes.push(n); added++; }
        else if (fields.some(k => JSON.stringify(old[k]) !== JSON.stringify(n[k]))) conflicts++;
      }
      return {value: encode(notes), added, conflicts};
    }
    function commit(base, notes) {
      const next = encode(notes);
      if (stopped()) throw new Notice('已停止保存');
      const latest = read();
      if (latest.raw !== base.raw) throw new Conflict(latest);
      try { storage.setItem(key, next); }
      catch { throw new Notice('保存失败，原笔记未改动。请检查本机存储空间或权限后重试。'); }
    }

    const dialog = el('dialog', 'xg2');
    dialog.id = 'xg-knowledge';
    dialog.setAttribute('aria-labelledby', 'xgk-title');
    dialog.setAttribute('translate', 'no');
    let filters, dismiss, back;
    const fresh = id => ({repo: validRepo(id) ? id : '', query: '', kind: '', category: '', tag: '', page: 0, partial: false});
    const live = node => dialog.open && node.isConnected && !stopped();
    function button(text, action, cls = '') {
      const node = el('button', cls, text);
      node.type = 'button';
      node.onclick = () => { if (!node.disabled && live(node)) action(); };
      return node;
    }
    function reset() {
      filters = dismiss = back = null;
      dialog.replaceChildren();
    }
    function close() {
      reset();
      if (dialog.open) dialog.close();
    }
    function clear() {
      close();
      storage.removeItem(key);
    }
    function frame(title, previous) {
      dismiss = fn => fn();
      back = previous || close;
      const name = el('strong', '', title);
      name.id = 'xgk-title';
      name.tabIndex = -1;
      const head = el('div', 'xg-head', name, button('关闭', () => dismiss(close)));
      if (previous) head.prepend(button('返回', () => dismiss(previous)));
      const body = el('div', 'xg-body');
      body.style.overflowWrap = 'anywhere';
      dialog.replaceChildren(head, body);
      if (dialog.open) name.focus({preventScroll: true});
      return body;
    }
    function confirm(where, prompt, yes, accept, cancel) {
      const no = button('取消', cancel);
      where.replaceChildren(el('div', 'xg-card', prompt, row(no, button(yes, accept))));
      no.focus();
    }
    for (const type of ['click', 'input', 'change', 'keydown', 'wheel', 'touchstart', 'touchmove', 'touchend']) {
      dialog.addEventListener(type, e => e.stopPropagation());
    }
    dialog.addEventListener('cancel', e => { e.preventDefault(); dismiss?.(back); });
    dialog.addEventListener('close', () => {
      if (dialog.open || !dismiss) return;
      // Android hardware back may call dialog.close() directly, bypassing the cancel event.
      if (stopped()) return reset();
      dismiss(close);
      if (dismiss) dialog.showModal();
    });

    function home(message = '') {
      const body = frame('本机知识库');
      const f = filters;
      let base, items = [];
      try { base = read(); items = base.notes.slice(); }
      catch (e) { body.append(notice(e.message)); }
      try {
        for (const r of records()) {
          if (sources.includes(r?.kind) && validRepo(r.id) && typeof r.title === 'string' &&
              typeof r.text === 'string' && validTime(r.at) && (r.status == null || typeof r.status === 'string')) items.push(r);
        }
      } catch { body.append(notice('部分来源暂不可读，当前仅显示已读到的记录。')); }
      const add = button('新建笔记', () => editor(base), 'primary');
      add.disabled = !base;
      const query = input('搜索知识库', f.query, 120, '例如：帮我找之前收藏的安卓翻译工具');
      query.type = 'search';
      const total = el('strong');
      total.setAttribute('role', 'status');
      const results = el('div'), toolbar = row(), warn = notice();
      const index = new Map();
      let hits;
      const exportAll = button('导出 Markdown', () => preview(hits, home, warn));
      body.append(row(add, exportAll), hint(privacy), query, toolbar);
      if (f.repo) body.append(row(el('strong', '', f.repo), button('全部仓库', () => { f.repo = ''; f.page = 0; home(); })));
      const categories = new Map(), tags = new Map();
      for (const n of base?.notes || []) {
        let path = '';
        if (n.category) for (const part of n.category.split('/')) {
          path = path ? path + '/' + part : part;
          categories.set(fold(path), path);
        }
        for (const t of n.tags) tags.set(fold(t), t);
      }
      function select(field, name, choices) {
        const node = el('select');
        node.style.cssText = 'flex:1 1 7em;margin:0';
        node.setAttribute('aria-label', name);
        for (const [value, text] of choices) node.append(new Option(text, value));
        if (!choices.some(([value]) => value === f[field])) f[field] = '';
        node.value = f[field];
        node.onchange = () => {
          f[field] = node.value;
          if (field === 'kind' && sources.includes(f.kind)) f.category = f.tag = '';
          changed();
        };
        toolbar.append(node);
        return node;
      }
      select('kind', '筛选来源', [['', '全部来源'], ...['笔记', ...sources].map(s => [s, s]), ['归档', '已归档笔记']]);
      const category = select('category', '笔记分类', [['', '全部分类'], ['*', '未分类'], ...[...categories].sort()]);
      const tag = select('tag', '笔记标签', [['', '全部标签'], ...[...tags].sort()]);
      const resetFilters = button('清空筛选', () => { filters = fresh(); home(); });
      const explain = hint('');
      if (message) body.append(el('strong', '', message));
      body.append(row(total, resetFilters), explain, warn, results);
      function changed() {
        f.query = query.value;
        f.page = 0;
        f.partial = false;
        render();
      }
      function render() {
        category.value = f.category;
        tag.value = f.tag;
        category.hidden = sources.includes(f.kind) || !base?.notes.length;
        tag.hidden = category.hidden || !tags.size;
        resetFilters.hidden = !f.query && !f.repo && !f.kind && !f.category && !f.tag;
        warn.textContent = '';
        const {rank, terms} = search(f.query);
        const ranked = [];
        for (const item of items) {
          if (f.repo && fold(item.id) !== fold(f.repo)) continue;
          if (f.kind === '归档' ? item.kind || !item.archived : !item.kind && item.archived) continue;
          const savedAnswer = f.kind === '问答' && !item.kind && item.tags.includes('问答');
          if (f.kind && f.kind !== '归档' && !savedAnswer && f.kind !== (item.kind || '笔记')) continue;
          if ((f.category || f.tag) && item.kind) continue;
          if (f.category === '*' ? item.category : f.category && !(fold(item.category) + '/').startsWith(f.category + '/')) continue;
          if (f.tag && !item.tags.some(t => fold(t) === f.tag)) continue;
          if (f.query && !index.has(item)) index.set(item, fold([item.title, metadata(item), taxonomy(item), item.text].join('\n')));
          const score = rank(index.get(item), f.partial);
          if (score) ranked.push({item, score});
        }
        hits = ranked.sort((a, b) => b.score - a.score || b.item.at - a.item.at).map(x => x.item);
        exportAll.disabled = !hits.length;
        total.textContent = `共 ${hits.length} 条`;
        explain.textContent = f.query ? (f.partial ? '任一关键词匹配' : '本机关键词与常用别名匹配') : '';
        results.replaceChildren();
        if (!hits.length) {
          results.append(hint(resetFilters.hidden ? '还没有内容，先写一篇笔记或收藏一个项目。' : '没有匹配的内容，请更换关键词或清空筛选。'));
          if (terms.length > 1 && !f.partial) results.append(button('试试任一关键词', () => { f.partial = true; render(); }));
          return;
        }
        const pages = Math.ceil(hits.length / pageSize);
        f.page = Math.min(f.page, pages - 1);
        for (const item of hits.slice(f.page * pageSize, (f.page + 1) * pageSize)) {
          const actions = row(button('查看全文', () => detail(item, base)));
          if (!item.kind) actions.append(button('编辑', () => editor(base, item)));
          const card = el('div', 'xg-card', hint(metadata(item)), el('strong', '', item.title || item.id));
          if (!item.kind) card.append(hint(taxonomy(item)));
          card.append(el('div', '', item.text.slice(0, 120) + (item.text.length > 120 ? '…' : '')), actions);
          results.append(card);
        }
        if (pages > 1) {
          function move(delta) { f.page += delta; render(); body.scrollTop = 0; }
          const prev = button('上一页', () => move(-1)), next = button('下一页', () => move(1));
          prev.disabled = f.page === 0;
          next.disabled = f.page === pages - 1;
          results.append(row(prev, `${f.page + 1} / ${pages}`, next));
        }
      }
      query.oninput = changed;
      render();
    }

    function detail(item, base) {
      const body = frame(item.kind || '个人笔记', home), warn = notice();
      const text = el('div', 'xg-card', item.text || '此条没有正文');
      text.style.whiteSpace = 'pre-wrap';
      const actions = row(button('导出这一条', () => preview([item], () => detail(item, base), warn)));
      if (item.id) actions.append(button('只看此仓库', () => { filters = fresh(item.id); home(); }));
      body.append(el('strong', '', item.title || item.id), hint(metadata(item)), hint(taxonomy(item)), actions, warn);
      if (item.kind) {
        if (base) actions.append(button('记笔记', () => editor(base, null, item.id, null, revision(item))));
        if (visit) actions.append(button('打开来源（可能联网）', async () => {
          close();
          try { await visit(item); }
          catch { if (!stopped()) toast('暂时无法打开该来源'); }
        }));
      } else {
        const question = el('div');
        function update(remove) {
          try {
            const notes = remove ? base.notes.filter(n => n.uid !== item.uid) : base.notes.map(n =>
              n.uid === item.uid ? {...n, archived: !n.archived, at: Date.now()} : n);
            commit(base, notes);
            home(remove ? '笔记已删除' : item.archived ? '已移回笔记' : '已归档，可在来源中查看已归档笔记');
          } catch (e) { warn.textContent = e.message; }
        }
        actions.append(button('编辑', () => editor(base, item)),
          button(item.archived ? '取消归档' : '归档', () => update(false)),
          button('删除', () => confirm(question, `永久删除「${item.title}」？此操作无法撤销，不影响其他来源。`,
            '确认删除', () => update(true), () => question.replaceChildren())));
        body.append(question);
      }
      body.append(text);
    }

    function editor(base, note, id = filters.repo, draft, source = '') {
      const body = frame(note ? '编辑笔记' : '新建笔记', home), warn = notice();
      const title = input('标题', note?.title ?? draft?.title ?? '', 100, '给这篇笔记起个名字');
      const repo = input('关联仓库', note?.id ?? id, 140, 'owner/repo，可留空');
      const category = input('分类', note?.category ?? (filters.category === '*' ? '' : filters.category), 131, '例如：开发/前端/框架');
      const tags = input('标签', note?.tags.join('，') ?? (draft?.creator ? '创作' : draft ? '问答' : filters.tag), 320, '空格或逗号分隔，最多 12 个');
      const text = input('正文', note?.text ?? draft?.text ?? '', 20000, '写下发现、步骤或下一次想尝试的内容…', true);
      // Keep the existing portable note schema: a new, independent UID and a
      // visible source line, never a shared per-project note or hidden URL.
      const origin=source ? `版本来源：${id} · ${source}\n` : '';
      if (origin) { repo.readOnly=true;text.maxLength=20000-origin.length; }
      const fields = [title, repo, category, tags, text], question = el('div');
      const values = () => JSON.stringify(fields.map(n => n.value));
      const initial = values();
      const cancel = () => question.replaceChildren();
      dismiss = leave => {
        if (values() === initial) leave();
        else confirm(question, '笔记尚未保存，确定放弃修改？', '放弃修改', leave, cancel);
      };
      function store(draft, expected) {
        try {
          const existing = expected.notes.some(n => n.uid === draft.uid);
          if (existing && draft.uid !== note?.uid) throw new Notice('笔记标识重复，请重新保存。');
          const next = existing ? expected.notes.map(n => n.uid === draft.uid ? draft : n) : [draft, ...expected.notes];
          commit(expected, next);
          filters = fresh(draft.id === filters.repo ? filters.repo : '');
          filters.kind = draft.archived ? '归档' : '笔记';
          home('已保存到本机');
        } catch (e) {
          warn.textContent = e.message;
          if (e instanceof Conflict && e.latest.raw !== null) {
            confirm(question, '保留当前草稿为独立的新笔记？不会改动另一页面的版本。',
              '另存副本', () => store({...draft, uid: makeUid(), archived: false}, e.latest), cancel);
          }
        }
      }
      function save() {
        cancel();
        warn.textContent = '';
        try {
          const unique = new Map();
          for (const t of tags.value.normalize('NFKC').split(/[\s,、;]+/u)) {
            const name = t.replace(/^#+/, '');
            if (name && !unique.has(fold(name))) unique.set(fold(name), name);
          }
          if (!text.value.trim()) throw new Notice('请输入笔记正文');
          const draft = {uid: note?.uid || makeUid(), id: repo.value.trim(), title: clean(title.value), text: origin + text.value,
            category: category.value.normalize('NFKC').split('/').map(clean).join('/'), tags: [...unique.values()],
            archived: note?.archived || false, at: Date.now()};
          validate(draft);
          const same = n => ['title', 'id', 'category'].every(k => fold(n[k]) === fold(draft[k]));
          if ((!note || !same(note)) && base.notes.some(same)) {
            confirm(question, '该仓库和分类已有同名笔记。仍要单独保留这篇吗？', '保留同名笔记', () => store(draft, base), cancel);
          } else store(draft, base);
        } catch (e) { warn.textContent = e instanceof Notice ? e.message : '无法保存笔记，请稍后重试。'; }
      }
      body.append(hint(privacy));
      if (origin) body.append(hint('保存时会在正文首行标明'+origin));
      if(draft) body.append(notice(draft.creator?'这是可编辑的创作草稿，保存后成为本机明文笔记。请先核实资料，删除敏感内容。':'这是可编辑的问答草稿。保存后为本机明文笔记，独立于聊天记录，删除聊天不会删除笔记。先核对并删除敏感内容。'));
      for (const field of fields) {
        field.oninput = cancel;
        body.append(el('label', '', field.getAttribute('aria-label'), field));
      }
      body.append(hint('分类最多 4 层，用 / 分隔。正文最多 20000 字。'), warn, question,
        row(button('保存笔记', save, 'primary'), button('取消编辑', () => dismiss(home))));
    }

    function preview(items, previous, error) {
      let text;
      try { text = markdown(items); }
      catch (e) { error.textContent = e.message; return; }
      const body = frame('导出预览', previous), warn = notice();
      const copy = el('textarea');
      copy.setAttribute('aria-label', 'Markdown 预览');
      copy.readOnly = true;
      copy.spellcheck = false;
      copy.rows = 12;
      copy.value = text;
      const save = button('确认导出', async () => {
        save.disabled = true;
        warn.textContent = '正在保存…';
        try {
          const result=await saveFile(`XiaoGit-knowledge-${Date.now()}.md`, text);
          if (live(save)) warn.textContent = result || '已保存 Markdown 文件';
        } catch {
          if (!live(save)) return;
          warn.textContent = '未能导出，请检查存储权限和可用空间后重试。';
          save.disabled = false;
        }
      }, 'primary');
      body.append(el('strong', '', `将导出 ${items.length} 条${items.length > pageSize ? '（含全部分页）' : ''}`),
        hint('文件为明文，可能含私人笔记、收藏备注、报告和问答。请核对全文后再保存，谨慎分享。'),
        copy, warn, row(save, button('取消', previous)));
    }

    function open(id, options={}) {
      if (stopped()) return;
      const show = () => {
        filters = fresh(id);
        filters.query=String(options.query || '').slice(0,120);
        if(sources.includes(options.kind))filters.kind=options.kind;
        if (!dialog.open) document.body.append(dialog);
        if (options.draft) {
          try { editor(read(), null, filters.repo, options.draft); }
          catch { home('笔记存储不可读，未能新建草稿。'); }
        } else home(options.warning || '');
        if (!dialog.open) dialog.showModal();
      };
      if (dialog.open) dismiss(show); else show();
    }
    return {open, list, clear, close, snapshot: () => read().raw, merge};
  }
  window.xgitKnowledge = Object.freeze({create,search});
})();
