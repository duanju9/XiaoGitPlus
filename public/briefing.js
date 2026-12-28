// A read-only view of the inbox. Only the two explicit check buttons use fetch.
(() => {
  'use strict';
  const day = 86_400_000, hour = 3_600_000, maxBytes = 512 * 1024;
  const date = new Intl.DateTimeFormat('zh-CN', {
    year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit'
  }).format;
  const validRepo = repo => typeof repo === 'string' && /^[a-z\d][\w-]{0,38}\/(?!\.{1,2}$)[\w.-]{1,100}$/i.test(repo);
  const validId = id => Number.isSafeInteger(id) && id > 0;
  // Compare has its own `...` syntax. Only link unambiguous refs, even after URL decoding.
  const linkable = tag => !tag.includes('..') && tag.split('/').every(part =>
    /^[\p{L}\p{N}_+@-][\p{L}\p{N}_.+@-]*$/u.test(part) && !part.endsWith('.'));
  class Notice extends Error {}

  function snapshot(rows, now) {
    return rows.slice(0, 20).filter(r => validRepo(r?.repo) && Array.isArray(r.entries)).map(row => {
      const entries = row.entries.slice(0, 30).filter(e => validId(e?.id) && typeof e.tag === 'string' &&
        e.tag.length && e.tag.length <= 255 && typeof e.read === 'boolean' && typeof e.publishedAt === 'string' &&
        Date.parse(e.publishedAt) <= now).map(e => ({repo:row.repo, id:e.id, tag:e.tag, read:e.read,
        name:typeof e.name === 'string' ? e.name.slice(0, 160) : '', time:Date.parse(e.publishedAt)}));
      return {repo:row.repo, owner:row.repo.split('/')[0].toLowerCase(), checkedAt:row.checkedAt,
        entries:entries.sort((a, b) => b.time - a.time || b.id - a.id)};
    });
  }

  function el(tag, cls, ...children) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.append(...children);
    return node;
  }
  const actions = (...children) => el('div', 'xg-actions', ...children);
  const hint = text => el('small', '', text);
  function button(text, click) {
    const b = el('button', '', text);
    b.type = 'button';
    b.onclick = click;
    return b;
  }
  function link(text, path) {
    const a = el('a', '', text + ' ↗');
    a.href = 'https://github.com/' + path;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.dataset.xrExternal = '';
    return a;
  }
  function field(title) {
    const select = el('select');
    select.setAttribute('aria-label', title);
    select.style.cssText = 'width:100%;margin:4px 0 0';
    const label = el('label', '', title, select);
    label.style.cssText = 'min-width:0;flex:1 1 110px;margin:0';
    return {label, select};
  }

  async function readJSON(response, signal) {
    const tooLarge = new Notice('GitHub 返回的内容过大，已停止读取。');
    if (Number(response.headers.get('Content-Length')) > maxBytes) throw tooLarge;
    const reader = response.body?.getReader();
    if (!reader) throw Error();
    const decoder = new TextDecoder('utf-8', {fatal:true});
    let text = '', size = 0;
    try {
      while (!signal.aborted) {
        const {done, value} = await reader.read();
        if (signal.aborted) break;
        if (done) return JSON.parse(text + decoder.decode());
        if ((size += value.byteLength) > maxBytes) throw tooLarge;
        text += decoder.decode(value, {stream:true});
      }
      throw Error();
    } catch (error) {
      reader.cancel().catch(() => {});
      throw error;
    }
  }

  // Keep the budget across dialog openings. No request, retry or redirect on a timer.
  function client(stopped) {
    let attempts = [], pausedUntil = 0;
    return async (repo, id, signal) => {
      if (stopped() || signal.aborted || !validRepo(repo) || (id !== undefined && !validId(id))) throw Error();
      const now = Date.now();
      attempts = attempts.filter(time => time > now - hour);
      if (now < pausedUntil || attempts.length >= 20) throw new Notice('检查过于频繁，请稍后再试。');
      attempts.push(now);
      const url = `https://api.github.com/repos/${repo}` + (id === undefined ? '' : `/releases/${id}`);
      const response = await (globalThis.xgitAccount?.githubFetch || fetch)(url, {
        method:'GET', mode:'cors', credentials:'omit', redirect:'error', cache:'no-store',
        referrerPolicy:'no-referrer', headers:{Accept:'application/vnd.github+json'}, signal
      });
      if (signal.aborted || stopped()) throw Error();
      const {status, headers} = response;
      if (response.redirected || (status >= 300 && status < 400)) throw new Notice('仓库可能已改名或转移，未跟随重定向。');
      if (status === 403 || status === 429 || headers.get('X-RateLimit-Remaining') === '0') {
        const retry = headers.get('Retry-After');
        const until = /^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry) || 0;
        pausedUntil = Math.min(now + hour, Math.max(now + 60_000, until, Number(headers.get('X-RateLimit-Reset')) * 1000 || 0));
      }
      if (status === 404) throw new Notice(id ? '找不到该公开版本，请先更新订阅。' : '未找到公开仓库，可能已改名、转移、删除或转为私有。');
      if (!response.ok) throw Object.assign(new Notice('GitHub 暂时无法提供此内容。'), {status});
      return readJSON(response, signal);
    };
  }

  function maintenance(repo, data) {
    if (data?.private !== false || (data.visibility !== undefined && data.visibility !== 'public') || !validRepo(data.full_name)) {
      throw new Notice('无法确认这是公开仓库。');
    }
    if (data.full_name.toLowerCase() !== repo.toLowerCase()) {
      return `GitHub 返回 ${data.full_name}，仓库可能已改名或转移。未更改订阅。`;
    }
    if (typeof data.archived !== 'boolean' || typeof data.disabled !== 'boolean') throw new Notice('仓库状态不完整。');
    const flags = [data.archived ? '已归档' : '未归档', data.disabled ? '已禁用' : '未禁用'];
    const pushed = typeof data.pushed_at === 'string' ? Date.parse(data.pushed_at) : NaN;
    const days = Math.floor((Date.now() - pushed) / day);
    flags.push(days >= 0 ? `最近推送 ${date(pushed)}` : '推送时间未知');
    if (days >= 180) flags.push(`长时间未推送（${days} 天），不一定已停更`);
    return flags.join(' · ');
  }

  function notes(entry, data) {
    if (data?.id !== entry.id || data.tag_name !== entry.tag || data.draft !== false || data.prerelease !== false ||
        data.private === true || (data.visibility !== undefined && data.visibility !== 'public') ||
        (data.body !== null && typeof data.body !== 'string')) throw new Notice('正式版信息与本机不符，请先更新订阅。');
    // Plain text only. A set difference avoids quadratic work on large release notes.
    return new Set((data.body || '').split(/[\r\n]+/).map(line => line.trim()).filter(Boolean));
  }
  function difference(base, head) {
    if (!base.size && !head.size) return '两个版本都没有发布说明。';
    const added = [...head].filter(line => !base.has(line)), removed = [...base].filter(line => !head.has(line));
    const result = el('div', '', hint('对比说明文字，忽略空行、行首尾空白、重复和顺序；不代表代码变动。'));
    if (!added.length && !removed.length) result.append(el('p', '', '未发现说明行差异。'));
    for (const [label, lines] of [['目标版新增', added], ['仅基准版有', removed]]) {
      if (!lines.length) continue;
      const text = lines.slice(0, 30).map(line => line.length > 320 ? line.slice(0, 320) + '…' : line);
      const content = el('p', '', text.join('\n'));
      content.style.cssText = 'white-space:pre-wrap;user-select:text';
      result.append(el('strong', '', `${label} ${lines.length} 行${lines.length > 30 ? '（仅列前 30 行）' : ''}`), content);
    }
    return result;
  }

  function create({rows, stopped = () => false, toast}) {
    let load = client(stopped), dialog, cancel;
    function close() {
      const old = dialog;
      dialog = null;
      cancel?.();
      if (old?.open) old.close();
      old?.remove();
    }
    window.addEventListener?.('xgit-account-changed', () => {
      close(); load = client(stopped);
    });

    function tools({repo, entries, checkedAt}) {
      const health = el('div'), diff = el('div');
      health.setAttribute('role', 'status');
      diff.setAttribute('role', 'status');
      const check = button('检查维护状态', () => run(health, async get => maintenance(repo, await get())));
      const compare = button('对比发布说明', () => run(diff, async get => {
        const a = notes(base, await get(base.id));
        const b = notes(head, await get(head.id));
        return difference(a, b);
      }));
      let base, head;
      const validPair = () => base && head && base.id !== head.id && base.tag !== head.tag;
      async function run(output, task) {
        const epoch = globalThis.xgitAccount?.epoch?.();
        const visible = () => dialog?.open && output.isConnected && !stopped() && epoch === globalThis.xgitAccount?.epoch?.();
        if (cancel || !visible()) return;
        const controller = new AbortController();
        function finish(result) {
          if (cancel !== abort) return;
          clearTimeout(timer);
          cancel = null;
          check.disabled = false;
          compare.disabled = !validPair();
          output.replaceChildren(result);
        }
        function abort(reason = '') {
          if (cancel !== abort) return;
          controller.abort();
          finish(reason);
        }
        cancel = abort;
        const timer = setTimeout(() => abort('请求超时。本机周报未受影响。'), 10_000);
        check.disabled = compare.disabled = true;
        output.replaceChildren(actions('正在读取 GitHub…', button('取消请求', () => abort('已取消请求。'))));
        try {
          const result = await task(id => {
            if (!visible() || cancel !== abort) throw Error();
            return load(repo, id, controller.signal);
          });
          if (visible()) finish(result);
          else abort();
        } catch (error) {
          const message = [401, 403, 409, 429].includes(error?.status) ?
            globalThis.xgitAccount?.readError?.(error.status) || 'GitHub 访问受限，请稍后再试。' :
            error instanceof Notice ? error.message : '读取失败，请检查网络或核对仓库是否已改名。';
          abort(visible() ? message + '本机周报未受影响。' : '');
        }
      }

      const last = Number.isSafeInteger(checkedAt) && checkedAt > 0 && checkedAt <= 8.64e15 ? date(checkedAt) : '未知';
      const panel = el('div', 'xg-card', el('strong', '', repo), el('div', '', hint(`上次检查版本：${last}`)),
        el('div', '', hint((globalThis.xgitAccount?.channel?.() || 'GitHub 公开访问 · 未登录')+'。点检查或对比时才读取公开数据。')), actions(check), health);
      if (entries.length < 2) {
        panel.append(hint('本机不足两个正式版，暂不能对比。'));
        return panel;
      }
      const from = field('基准版本'), to = field('目标版本'), summary = el('div');
      for (const {select} of [from, to]) {
        for (const entry of entries) select.add(new Option(entry.tag, String(entry.id)));
        select.onchange = update;
      }
      from.select.selectedIndex = 1;
      function update() {
        cancel?.('已取消请求。');
        diff.replaceChildren();
        base = entries[from.select.selectedIndex];
        head = entries[to.select.selectedIndex];
        compare.disabled = !validPair();
        if (!validPair()) return summary.replaceChildren(hint('请选择两个不同的版本。'));
        const describe = e => `${date(e.time)} · ${e.read ? '已读' : '未读'}`;
        summary.replaceChildren(hint(`${describe(base)} → ${describe(head)}`));
        if (linkable(base.tag) && linkable(head.tag)) {
          const refs = `${encodeURIComponent(base.tag)}...${encodeURIComponent(head.tag)}`;
          summary.append(link('在 GitHub 比较代码', `${repo}/compare/${refs}`));
        } else summary.append(el('div', '', hint('标签不适合组成链接，仍可按版本编号对比说明。')));
      }
      update();
      panel.append(hint('可选择本机保留的任意两个正式版。'), actions(from.label, to.label), summary, actions(compare), diff);
      return panel;
    }

    function report(body, subscriptions, now) {
      if (!subscriptions.length) return body.append(el('p', 'xg-card', '还没有订阅。请在项目详情中点「订阅正式版」。'));
      const owner = field('作者'), repo = field('仓库');
      const metrics = el('strong'), list = el('div'), panel = el('div');
      const since = now - 7 * day;
      let candidates, weekly, onlyUnread = false;
      const toggle = button('只看未读', () => { onlyUnread = !onlyUnread; render(); });
      function render(limit = 20) {
        toggle.setAttribute('aria-pressed', String(onlyUnread));
        toggle.textContent = onlyUnread ? '显示全部' : '只看未读';
        const items = onlyUnread ? weekly.filter(e => !e.read) : weekly;
        list.replaceChildren();
        if (!items.length) list.append(el('p', '', onlyUnread ? '近 7 天没有未读更新。' : '近 7 天本机没有正式版记录。'));
        let previous;
        for (const entry of items.slice(0, limit)) {
          if (previous !== entry.read) list.append(el('h3', '', entry.read ? '已读' : '未读重点'));
          previous = entry.read;
          const title = entry.name && entry.name !== entry.tag ? `${entry.name} · ${entry.tag}` : entry.tag;
          const card = el('div', 'xg-card', hint(`${entry.repo} · ${date(entry.time)}`), el('div', '', el('strong', '', title)));
          if (!entry.read) card.style.borderInlineStart = '3px solid var(--xg-accent)';
          if (linkable(entry.tag)) card.append(link('查看发布', `${entry.repo}/releases/tag/${encodeURIComponent(entry.tag)}`));
          list.append(card);
        }
        if (items.length > limit) list.append(button(`查看更多（剩余 ${items.length - limit} 条）`, () => render(limit + 20)));
      }
      function filter() {
        cancel?.();
        const selected = candidates.find(r => r.repo === repo.select.value);
        weekly = (selected ? [selected] : candidates).flatMap(r => r.entries).filter(e => e.time >= since)
          .sort((a, b) => Number(a.read) - Number(b.read) || b.time - a.time);
        metrics.textContent = `${new Set(weekly.map(e => e.repo)).size} 个仓库 · ${weekly.length} 条正式版 · ${weekly.filter(e => !e.read).length} 条未读`;
        panel.replaceChildren(selected ? tools(selected) : hint('选定一个仓库，可对比版本、检查维护状态。'));
        render();
      }
      function byOwner() {
        candidates = subscriptions.filter(r => !owner.select.value || owner.select.value === r.owner);
        repo.select.replaceChildren(new Option('全部仓库', ''), ...candidates.map(r => new Option(r.repo, r.repo)));
        if (candidates.length === 1) repo.select.selectedIndex = 1;
        filter();
      }
      owner.select.add(new Option('全部作者', ''));
      for (const name of new Set(subscriptions.map(r => r.owner))) owner.select.add(new Option(name, name));
      owner.select.onchange = byOwner;
      repo.select.onchange = filter;
      body.append(el('div', 'xg-card', metrics, el('div', '', hint(`近 7 天 · ${date(since)} 至 ${date(now)}`)),
        el('div', '', hint('仅统计本机订阅记录，不自动检查更新。')), actions(owner.label, repo.label), actions(toggle)), panel, list);
      byOwner();
    }

    function open() {
      if (stopped()) return;
      close();
      const now = Date.now(), body = el('div', 'xg-body');
      const modal = dialog = el('dialog', 'xg2', el('div', 'xg-head', el('strong', '', '订阅周报'), button('关闭', close)), body);
      modal.id = 'xgit-briefing';
      modal.setAttribute('aria-label', '订阅周报');
      for (const type of ['click', 'keydown', 'touchstart', 'touchmove', 'touchend', 'wheel']) {
        modal.addEventListener(type, e => e.stopPropagation());
      }
      modal.addEventListener('close', () => { if (dialog === modal && !modal.open) close(); });
      modal.addEventListener('cancel', e => { e.preventDefault(); close(); });
      let data;
      try { data = snapshot(rows(), now); }
      catch { close(); toast?.('无法读取本机订阅，请稍后再试。'); return; }
      report(body, data, now);
      document.body.append(modal);
      modal.showModal();
    }
    return Object.freeze({open, close});
  }
  window.xgitBriefing = Object.freeze({create});
})();
