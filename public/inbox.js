// Public release announcements. Only the shared GitHub transport handles login.
(() => {
  'use strict';
  const autoKey = 'xgit.android.check.v1';
  const sources = 'https://github.com/duanju9/XiaoGitPlus/releases';
  const version = document.querySelector('meta[name=xgit-android]')?.content;
  const epoch = () => globalThis.xgitAccount?.epoch?.();
  const channel = () => globalThis.xgitAccount?.channel?.() || 'GitHub 公开访问 · 未登录';
  const date = time => new Date(time).toLocaleString('zh-CN', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'});
  function create({storage, esc, toast, goToInbox, stopped, allowed=()=>true}) {
    const api = window.xgitReleases.create(storage);
    const briefing=window.xgitBriefing?.create({rows:api.list,stopped,toast});
    let batch;
    let box, busy = false, message = '', onlyUnread = true;
    let checking = false, appMessage = '', latest;
    const total = () => api.list().reduce((n, row) => n + row.unread, 0);
    const tracked = repo => api.list().some(x => x.repo.toLowerCase() === repo.toLowerCase());
    function label() {
      const n = total();
      return n ? `更新 ${n > 99 ? '99+' : n}` : '更新';
    }
    const detailLabel = repo => tracked(repo) ? '已订阅 · 管理' : '订阅正式版';
    function refresh() {
      const tab = document.querySelector('.favorites-page [data-act=tab2]');
      if (tab) tab.title = tab.textContent = label();
      const detail = document.querySelector('dialog[open] [data-watch]');
      if (detail) {
        detail.disabled = busy;
        detail.textContent = detailLabel(detail.dataset.watch);
      }
      if (!box?.isConnected) return;
      box.querySelector('[data-release-channel]').textContent = channel();
      const rows = api.list();
      const entries = rows.flatMap(r => r.entries.map(entry => ({...entry, repo:r.repo})))
        .filter(entry => !onlyUnread || !entry.read)
        .sort((a,b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
      const btn = (cmd, text, repo, id = '') => `<button data-cmd="${cmd}" data-repo="${esc(repo)}" data-release="${id}">${text}</button>`;
      const url = ({repo,tag}) => `https://github.com/${repo}/releases/tag/${encodeURIComponent(tag)}`;
      const items = entries.map(entry => `<div class="release-entry ${entry.read ? '' : 'is-new'}">
        <small>${esc(entry.repo)} · ${date(entry.publishedAt)}</small>
        <strong>${esc(entry.name || entry.tag)}</strong>${entry.name && entry.name !== entry.tag ? `<small>${esc(entry.tag)}</small>` : ''}
        <div class="row wrap"><a data-xr-external rel="noopener noreferrer" target="_blank" href="${esc(url(entry))}">查看原文 ↗</a>
        ${entry.read ? '<small>已读</small>' : btn('read','标为已读',entry.repo,entry.id)}</div></div>`).join('');
      const subscriptions = rows.map(row => `<div class="release-sub">
        <b>${esc(row.repo)}</b><small>${row.unread} 条未读 · 上次检查 ${date(row.checkedAt)}</small>
        <div class="row wrap">${btn('check','检查',row.repo)}${row.unread ? btn('read','全标已读',row.repo) : ''}${btn('cancel','取消订阅',row.repo)}</div></div>`).join('');
      const slot = box.querySelector('.release-results');
      slot.innerHTML = `<div class="row wrap release-filters"><button data-cmd="unread" aria-pressed="${onlyUnread}">未读 ${total()}</button>
        <button data-cmd="all" aria-pressed="${!onlyUnread}">全部</button>
        <button class="push" data-cmd="refresh" ${rows.length ? '' : 'disabled'}>检查更新</button></div>
        <div class="row wrap">${briefing?'<button data-cmd="briefing">订阅周报 · 版本对比</button>':''}${batch?'<button data-cmd="stop">停止检查</button>':''}</div>
        <small role="status"></small>${items || `<p>${!rows.length ? '还没有订阅，可以在项目详情中点「订阅正式版」。' : onlyUnread ? '没有未读更新。' : '暂无正式版记录。'}</p>`}
        <h3>我的订阅 · ${rows.length}</h3>${subscriptions}`;
      slot.querySelector('[role=status]').textContent = api.error || message;
      for (const el of box.querySelectorAll('input,button')) {
        el.disabled = el.dataset.cmd!=='stop' && (busy || !!api.error || (el.dataset.cmd === 'refresh' && !rows.length));
      }
    }
    async function run(task, progress) {
      if (busy || stopped()) return;
      const session = epoch();
      busy = true;
      message = progress;
      refresh();
      let result;
      try { result = await task(); }
      catch (e) { result = e?.message || '检查失败，请稍后重试'; }
      if (session !== epoch()) return;
      message = result; batch = null; busy = false;
      if (!stopped()) {
        refresh();
        if (document.querySelector('dialog[open] [data-watch]')) toast(message);
      }
    }
    async function subscribe(repo, input) {
      if (tracked(repo)) return '此项目已在订阅列表中';
      const session = epoch();
      await api.subscribe(repo);
      if (input && session === epoch()) input.value = '';
      return '已订阅，后续正式版将出现在「收藏 → 更新」';
    }
    function watch(repo) {
      if (tracked(repo)) return goToInbox();
      if (busy) return toast('正在检查订阅，请稍后再试');
      return run(() => subscribe(repo), '正在建立订阅…');
    }
    function mount(element) {
      box = element;
      box.innerHTML = `<div class="row release-add"><input autocomplete="off" spellcheck="false" aria-label="公开 GitHub 仓库名或链接" maxlength="4096" placeholder="作者/仓库 或链接"><button data-cmd="subscribe">订阅</button></div>
        <small><span data-release-channel></span>。首次订阅不标未读。手动检查最近 30 条发布中的正式版，1 分钟内复用结果。最多 20 个仓库，订阅仅存本机。</small>
        <div class="release-results"></div>`;
      const input = box.querySelector('input');
      input.onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) box.querySelector('[data-cmd=subscribe]').click();
      };
      box.onclick = e => {
        e.stopPropagation();
        const b = e.target.closest('button');
        if (!b || stopped()) return;
        const {cmd, repo, release} = b.dataset;
        if(cmd==='stop' && batch) {
          batch.cancelled=true; if(batch.repo)api.cancel(batch.repo);
          b.disabled=true; b.textContent='正在停止…'; return;
        }
        if(busy)return;
        if(cmd==='briefing')return briefing.open();
        if (cmd === 'subscribe') {
          const parsed=window.xgitFinder?.parse(input.value);
          if(parsed && parsed.kind!=='repo'){
            message='请只填写一个公开 GitHub 仓库名或链接。';return refresh();
          }
          const id=parsed?.id || input.value.trim().replace(/^https:\/\/github\.com\//i,'').replace(/\/$/,'').replace(/\.git$/i,'');
          if(!allowed(id)){message='请检查仓库名或屏蔽设置。';return refresh();}
          if(parsed && (parsed.href!=='https://github.com/'+id || !/^(?:https:\/\/github\.com\/)?[\w-]+\/[\w.-]+\/?$/i.test(input.value.trim()))) {
            input.value=id;
            message=`再次点订阅以确认：仅检查 ${id} 的正式发布，不跟踪分支更新。`;return refresh();
          }
          return run(() => subscribe(id, input), '正在建立订阅…');
        }
        if (cmd === 'all' || cmd === 'unread') { onlyUnread = cmd === 'unread'; refresh(); return; }
        if (cmd === 'cancel') { b.dataset.cmd = 'confirm'; b.textContent = '确认移除订阅及记录'; return; }
        if (cmd === 'confirm' || cmd === 'read') {
          try {
            if (cmd === 'confirm') api.unsubscribe(repo);
            else api.markRead(repo, release || undefined);
            message = cmd === 'confirm' ? '已取消订阅，收藏不变' : '已标为已读';
          } catch (e) { message = e.message; }
          refresh();
          return;
        }
        if (cmd === 'check' || cmd === 'refresh') {
          const task=batch={cancelled:false,session:epoch()};
          return run(async () => {
          const rows = cmd === 'check' ? [{repo}] : api.list();
          let count = 0, checked = 0;
          const failed=[];
          for (const row of rows) {
            if (task.cancelled || task.session!==epoch() || stopped() || element !== box || !element.isConnected) break;
            task.repo=row.repo;
            message = `正在检查 ${checked+failed.length+1}/${rows.length} · ${row.repo}`;
            element.querySelector('[role=status]').textContent = message;
            try { count += await api.check(row.repo); checked++; }
            catch (e) {
              if(task.cancelled)break;
              failed.push(`${row.repo}：${e.message}`);
              if(api.error || [401,403,409,429].includes(e.status) || /受限|频繁|存储|已停止|未保存/.test(e.message) || failed.length>=3)break;
            }
          }
          return `${task.cancelled?'已停止。':''}已检查 ${checked}/${rows.length} 个项目，新增 ${count} 条正式版。${failed.length?'未完成：'+failed.join('；'):''}`;
        }, '正在检查…');
        }
      };
      refresh();
    }

    // Only Android injects the manifest version. No checks on web, Windows or iOS.
    function preference() {
      try { return JSON.parse(storage.getItem(autoKey) || 'null'); } catch { return null; }
    }
    function showApp() {
      const panel = document.querySelector('#androidUpdate');
      if (!version || !panel) return;
      panel.querySelector('[data-release-channel]').textContent = channel();
      const output = panel.querySelector('[role=status]');
      output.textContent = checking ? '正在检查 Android 正式版…' : appMessage;
      panel.querySelector('button').disabled = checking;
      panel.querySelector('input').checked = preference()?.enabled === true;
      const link = panel.querySelector('a');
      link.href = latest ? `${sources}/tag/${latest.tag}` : sources;
      link.textContent = latest ? `查看 ${latest.tag} 发布页 ↗` : '查看全部版本 ↗';
      const details = panel.querySelector('details');
      details.hidden = !latest?.body;
      details.querySelector('p').textContent = latest?.body || '';
    }
    async function checkApp(automatic) {
      if (!version || checking || stopped()) return;
      const session = epoch();
      if (preference()?.enabled === true) {
        try { storage.setItem(autoKey, JSON.stringify({enabled:true, checked:Date.now()})); }
        catch { if (automatic) return; }
      }
      checking = true;
      latest = null;
      showApp();
      try {
        const result = await api.checkApp(version);
        if (stopped() || session !== epoch()) return;
        latest = result?.newer ? result : null;
        appMessage = latest ? `发现 Android ${latest.version}` : result ? '未发现更高版本的 Android 正式包。' : '近期发布中未找到匹配的 Android 正式包。';
        if (automatic && latest && preference()?.enabled === true) toast(appMessage + '，请在设置查看');
      } catch (e) { if (session === epoch()) appMessage = e.message || '无法检查，请稍后重试'; }
      finally { if (session === epoch()) { checking = false; if (!stopped()) showApp(); } }
    }
    function settings() {
      if (!version) return;
      const panel = document.createElement('section');
      panel.id = 'androidUpdate'; panel.className = 'prefs';
      panel.innerHTML = `<h3>应用更新 · Android ${esc(version)}</h3>
        <div class="row wrap"><button class="pill">检查新版</button><a data-xr-external target="_blank" rel="noopener noreferrer"></a></div>
        <p role="status"></p><details hidden><summary>更新说明</summary><p></p></details>
        <label><input type="checkbox">启动时检查新版（每天最多一次）</label>
        <small><span data-release-channel></span>。检查 duanju9/XiaoGitPlus 的正式 APK。仅提示，不下载或安装；请核对包名 local.xiaogit.reader、版本及原签名，切勿卸载旧版。</small>`;
      document.querySelector('#top .panel').prepend(panel);
      panel.onclick = e => e.stopPropagation();
      panel.querySelector('button').onclick = () => checkApp(false);
      panel.querySelector('input').onchange = e => {
        try {
          if (e.target.checked) storage.setItem(autoKey, JSON.stringify({enabled:true, checked:0}));
          else storage.removeItem(autoKey);
        } catch { toast('未能保存，请检查本机存储'); }
        showApp();
      };
      showApp();
    }
    function start() {
      if (!version) return;
      const pref = preference();
      if (pref?.enabled === true && Date.now() - pref.checked >= 86400000) void checkApp(true);
    }
    function accountChanged() {
      if (batch) batch.cancelled = true;
      batch = null;
      message = busy ? '账号已切换，已停止检查。' : '';
      appMessage = checking ? '账号已切换，已停止检查。' : '';
      busy = checking = false; latest = null;
      if (!stopped()) { refresh(); showApp(); }
    }
    window.addEventListener('xgit-account-changed', accountChanged);
    function clear() {
      window.removeEventListener('xgit-account-changed', accountChanged);
      briefing?.close();
      api.stop();
      storage.removeItem(autoKey);
      storage.removeItem(window.xgitReleases.key);
    }
    return {label, mount, watch, detailLabel, settings, start, clear, list:api.list, brief:()=>briefing?.open()};
  }
  window.xgitInbox = Object.freeze({create});
})();
