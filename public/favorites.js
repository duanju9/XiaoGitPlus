// Private organization data never belongs on a project, a feed snapshot, or the sync state.
(() => {
  'use strict';
  const key = 'xgit.favorites.v1';
  const statuses = {later: '稍后试', using: '在使用', parked: '已搁置'};
  const empty = Object.freeze({groups: Object.freeze([]), note: '', status: ''});
  const validRepo = id => typeof id === 'string' && /^[\w-]{1,39}\/(?!\.{1,2}$)[\w.-]{1,100}$/.test(id);
  const fold = value => value.normalize('NFKC').toLowerCase();
  const clean = name => name.trim().replace(/\s+/gu, ' ');
  const fresh = () => ({v: 1, groups: [], items: {}});

  function validateName(name, groups, except) {
    if (!name || !name.replace(/\p{Cf}/gu, '').trim()) throw Error('请输入分组名称');
    if (name.length > 32 || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name)) throw Error('名称限 32 个字符，请去掉控制符');
    if (['全部收藏', '未分组'].includes(fold(name)) ||
        groups.some(g => g.id !== except && fold(g.name) === fold(name))) throw Error('分组名称已存在');
  }
  function validateItem(item, ids) {
    if (typeof item.note !== 'string' || item.note.length > 500) throw Error('备注限 500 个字符');
    if (item.status !== '' && !Object.hasOwn(statuses, item.status)) throw Error('请选择有效状态');
    if (!Array.isArray(item.groups) || item.groups.length > ids.size ||
        item.groups.some(id => !ids.has(id)) || new Set(item.groups).size !== item.groups.length) throw Error('分组已变化，请重新选择');
  }
  function decode(raw) {
    if (raw === null) return fresh();
    const data = JSON.parse(raw);
    if (data.v !== 1 || !Array.isArray(data.groups) || data.groups.length > 100 ||
        !data.items || typeof data.items !== 'object' || Array.isArray(data.items)) throw Error();
    const ids = new Set();
    for (const {id, name} of data.groups) {
      if (typeof id !== 'string' || !/^g\d+$/.test(id) || ids.has(id) || name !== clean(name)) throw Error();
      validateName(name, data.groups, id);
      ids.add(id);
    }
    for (const [repo, item] of Object.entries(data.items)) {
      if (!validRepo(repo) || repo !== repo.toLowerCase()) throw Error();
      validateItem(item, ids);
    }
    return data;
  }

  function createStore(storage) {
    let data, raw, error;
    function reload() {
      data = fresh();
      error = '';
      try {
        raw = storage.getItem(key);
        data = decode(raw);
      } catch {
        error = '本机整理数据无法读取，已暂停写入，原收藏不受影响。';
      }
    }
    reload();
    function commit(groups, items) {
      if (error) throw Error(error);
      if (storage.getItem(key) !== raw) throw Error('另一页面已修改整理数据，请重新打开后再编辑');
      const next = {v: 1, groups, items};
      const encoded = JSON.stringify(next);
      try { storage.setItem(key, encoded); }
      catch { throw Error('未保存：请检查本机存储空间或权限后重试'); }
      raw = encoded;
      data = next;
    }
    function group(id) {
      const found = data.groups.find(g => g.id === id);
      if (!found) throw Error('分组已不存在');
      return found;
    }
    function saveGroup(value, id = '') {
      const name = clean(value);
      validateName(name, data.groups, id);
      if (id) {
        group(id);
        commit(data.groups.map(g => g.id === id ? {id, name} : g), data.items);
      } else {
        if (data.groups.length >= 100) throw Error('最多可建 100 个分组');
        let n = Date.now();
        while (data.groups.some(g => g.id === 'g' + n)) n++;
        id = 'g' + n;
        commit([...data.groups, {id, name}], data.items);
      }
      return id;
    }
    function info(id) { return data.items[id.toLowerCase()] || empty; }
    function change(repos, update, groups = data.groups) {
      const ids = new Set(groups.map(g => g.id));
      const items = {...data.items};
      for (const id of repos) {
        if (!validRepo(id)) throw Error('仓库名无效');
        const repo = id.toLowerCase();
        const item = update(info(repo));
        validateItem(item, ids);
        if (item.note || item.status || item.groups.length) items[repo] = item;
        else delete items[repo];
      }
      commit(groups, items);
    }
    function assign(repos, id, add) {
      group(id);
      change(repos, item => ({...item, groups: add ? [...new Set([...item.groups, id])] : item.groups.filter(g => g !== id)}));
    }
    function removeGroup(id) {
      group(id);
      change(Object.keys(data.items), item => ({...item, groups: item.groups.filter(g => g !== id)}), data.groups.filter(g => g.id !== id));
    }
    function save(id, {groups, note, status}) {
      change([id], () => ({groups: [...groups], note: note.trim(), status}));
    }
    // The caller supplies the current visible favorites in their original order. An
    // unsaved repository's annotations remain dormant until it is saved again.
    function filter(projects, {query = '', group = '', status = ''},aliases=()=>[]) {
      const words = fold(query).split(/\s+/u).filter(Boolean);
      const parsed=query && globalThis.xgitFinder?.parse(query);
      const ids=parsed?.kind==='repo' || parsed?.kind==='multiple' ? new Set((parsed.items||[parsed]).map(x=>fold(x.id))) : null;
      return projects.filter(x => {
        const item = info(x.id);
        if (group === 'none' ? item.groups.length : group && !item.groups.includes(group)) return false;
        if (status && (item.status || 'none') !== status) return false;
        if (!words.length) return true;
        if (ids) return ids.has(fold(x.id));
        const text = fold([x.id, x.title, x.desc, x.zh, item.note, ...aliases(x)].join(' '));
        return words.every(word => text.includes(word));
      });
    }
    return {reload, info, save, filter, saveGroup, removeGroup, assign,
      get groups() { return data.groups; }, get error() { return error; }};
  }

  const pageSize = 24;
  function createView({storage, getProjects, draw, esc, icon, toast, stopped, atlas,aliases}) {
    const store = createStore(storage);
    const panel = document.createElement('dialog');
    panel.id = 'favoritePanel';
    panel.setAttribute('aria-labelledby', 'favoriteTitle');
    document.body.append(panel);
    const selected = new Set();
    const statusOptions = Object.entries(statuses).map(([s, name]) => `<option value="${s}">${name}</option>`).join('');
    const localOnly = '分组、状态和备注仅存本机，不同步，也不发给 AI。';
    let host, results = [], projectPage = 0, batch = false, timer, stale = false;
    let filters = {};
    const active = () => host?.isConnected;
    const inPanel = selector => panel.querySelector(selector);
    const find = selector => host.querySelector(selector);
    const groupOptions = () => store.groups.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('');
    function reset() {
      clearTimeout(timer);
      selected.clear();
      filters = {query:'', group:'', status:''};
      projectPage = 0;
      batch = false;
      host = null;
      results = [];
    }
    reset();
    function mount(target, restoreId) {
      host = target;
      host.innerHTML = `<div class="fav-search">
        <label>${icon('search')}<input id="favQuery" type="search" maxlength="4096" autocomplete="off" spellcheck="false" placeholder="仓库链接、别名或备注" aria-label="搜索本机收藏"></label>
        <select id="favStatus" aria-label="筛选收藏状态"><option value="">全部状态</option>${statusOptions}<option value="none">未设置</option></select>
        </div><div class="fav-groups" role="group" aria-label="按分组筛选"></div>
        <div class="fav-toolbar"><span role="status" id="favCount"></span>
        <button data-fav="reset" hidden>清空筛选</button><button data-fav="manage" class="push">${icon('folder-plus')}管理分组</button>
        <button data-fav="batch">批量</button></div><div class="fav-batch" hidden></div>
        <small class="fav-local"></small>`;
      const query = find('#favQuery'), status = find('#favStatus');
      query.value = filters.query;
      status.value = filters.status;
      query.oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (query.isConnected) applyFilter({query:query.value});
        }, 120);
      };
      status.onchange = () => applyFilter({status:status.value});
      host.onclick = event => {
        event.stopPropagation();
        const button = event.target.closest('button');
        if (!button || stopped()) return;
        const {fav, group} = button.dataset;
        if (group !== undefined) applyFilter({group});
        if (fav === 'manage') manage();
        if (fav === 'reset') {
          status.value = query.value = '';
          atlas?.clearFilters();
          applyFilter({query:'', group:'', status:''});
        }
        if (fav === 'batch') {
          batch = !batch;
          selected.clear();
          refresh();
        }
        if (fav === 'all') {
          if (selected.size === results.length) selected.clear();
          else for (const x of results) selected.add(x.id);
          for (const cb of document.querySelectorAll('#feed [data-fav-check]')) cb.checked = selected.has(cb.value);
          updateSelected();
        }
        if (fav === 'add' || fav === 'remove') {
          const id = find('#favTarget').value;
          if (!id || !selected.size) return;
          try {
            store.assign(selected, id, fav === 'add');
            toast(`已为 ${selected.size} 个项目${fav === 'add' ? '加入' : '移出'}分组`);
            batch = false;
            selected.clear();
            refresh();
          } catch (e) { toast(e.message); }
        }
      };
      refresh(restoreId);
    }
    function applyFilter(change) {
      clearTimeout(timer);
      Object.assign(filters, {query:find('#favQuery').value}, change);
      selected.clear();
      projectPage = 0;
      refresh();
    }
    function refresh(restoreId) {
      if (!active()) return;
      const projects = getProjects();
      const counts = new Map([['', projects.length]]);
      for (const x of projects) {
        const {groups} = store.info(x.id);
        for (const id of groups.length ? groups : ['none']) counts.set(id, (counts.get(id) || 0) + 1);
      }
      const groups = [{id:'', name:'全部收藏'}, {id:'none', name:'未分组'}, ...store.groups];
      if (!groups.some(g => g.id === filters.group)) filters.group = '';
      const strip = find('.fav-groups');
      strip.innerHTML = groups.map(g => `<button data-group="${g.id}" aria-pressed="${g.id === filters.group}"><span>${esc(g.name)}</span> ${counts.get(g.id) || 0}</button>`).join('');
      const current = strip.querySelector('[aria-pressed=true]');
      if (current.offsetLeft < strip.scrollLeft || current.offsetLeft + current.offsetWidth > strip.scrollLeft + strip.clientWidth)
        strip.scrollLeft = current.offsetLeft - 6;
      results = store.filter(projects, filters,aliases);
      // Filter the entire shelf, before cutting pages or selecting in bulk.
      if (atlas) results = atlas.filter(host, results, ()=>applyFilter({}));
      if (restoreId) projectPage = Math.max(0, Math.floor(results.findIndex(x => x.id === restoreId) / pageSize));
      projectPage = Math.min(projectPage, Math.max(0, Math.ceil(results.length / pageSize) - 1));
      const count = results.length;
      find('#favCount').textContent = `${count} 个项目`;
      find('[data-fav=reset]').hidden = !filters.group && !filters.status && !filters.query && !atlas?.active;
      find('.fav-local').textContent = store.error || '分组、状态和备注仅存本机。';
      find('[data-fav=manage]').disabled = !!store.error;
      const toggle = find('[data-fav=batch]');
      toggle.disabled = !batch && (!count || !!store.error);
      toggle.textContent = batch ? '完成' : '批量';
      toggle.setAttribute('aria-pressed', String(batch));
      const tools = find('.fav-batch');
      tools.hidden = !batch;
      if (batch) {
        const visible = new Set(results.map(x => x.id));
        for (const id of selected) if (!visible.has(id)) selected.delete(id);
        const target = find('#favTarget')?.value;
        tools.innerHTML = `<div class="row wrap"><button data-fav="all"></button><strong id="favSelected" role="status"></strong></div>
          <div class="row"><select id="favTarget" aria-label="目标分组">${groupOptions() || '<option value="">请先建组</option>'}</select>
          <button data-fav="add">加入</button><button data-fav="remove">移出</button></div>`;
        if (store.groups.some(g => g.id === (target || filters.group))) find('#favTarget').value = target || filters.group;
        updateSelected();
      } else tools.replaceChildren();
      draw(results.slice(projectPage * pageSize, (projectPage + 1) * pageSize));
    }
    function updateSelected() {
      find('[data-fav=all]').textContent = selected.size && selected.size === results.length ? '取消全选' : '全选筛选结果';
      find('#favSelected').textContent = `已选 ${selected.size} / ${results.length}`;
      for (const b of host.querySelectorAll('[data-fav=add],[data-fav=remove]')) b.disabled = !selected.size || !store.groups.length;
    }
    function selectionList(feed, rows) {
      feed.innerHTML = `<div class="fav-choices">${rows.map(x => `<label><input data-fav-check type="checkbox" value="${esc(x.id)}" ${selected.has(x.id) ? 'checked' : ''}>
        <span><b>${esc(x.id)}</b><small>${esc(x.title)}</small></span></label>`).join('')}</div>`;
      for (const cb of feed.querySelectorAll('[data-fav-check]')) cb.onchange = () => {
        if (cb.checked) selected.add(cb.value); else selected.delete(cb.value);
        updateSelected();
      };
    }
    function footer(end) {
      end.replaceChildren();
      if (!results.length) {
        if (find('[data-fav=reset]').hidden) end.textContent = '还没有可见的收藏。打开项目详情，点书签即可收藏。';
        else {
          end.innerHTML = '没有符合条件的项目<button class="pill">清空筛选</button>';
          end.querySelector('button').onclick = () => find('[data-fav=reset]').click();
        }
        return;
      }
      const pages = Math.ceil(results.length / pageSize);
      if (pages === 1) return;
      end.innerHTML = `<div class="fav-pages"><button class="pill" ${projectPage ? '' : 'disabled'}>上一页</button>${projectPage+1} / ${pages}<button class="pill" ${projectPage+1 < pages ? '' : 'disabled'}>下一页</button></div>`;
      end.querySelectorAll('button').forEach((button, i) => button.onclick = e => {
        e.stopPropagation();
        projectPage += i ? 1 : -1;
        refresh();
        host.scrollIntoView({block:'start'});
      });
    }
    function card(id) {
      const {groups, status, note} = store.info(id);
      const names = store.groups.filter(g => groups.includes(g.id)).map(g => g.name);
      return `<button data-act="editFavorite" class="fav-card" aria-label="整理收藏 ${esc(id)}">
        <span class="fav-tags"><span>${esc(names.join(' · ') || '未分组')}</span>${status ? `<b data-state="${status}">${statuses[status]}</b>` : ''}${icon('pencil-line')}</span>
        ${note ? `<span class="fav-note" dir="auto">${esc(note)}</span>` : ''}</button>`;
    }

    function show(title, body, submit, commit) {
      panel.innerHTML = `<div class="fav-head"><strong id="favoriteTitle">${title}</strong><button class="push" data-cancel>关闭</button></div>
        <div class="fav-body">${body}</div><div class="fav-foot"><small role="alert"></small><button class="primary" data-submit>${submit}</button></div>`;
      panel.onclick = e => {
        e.stopPropagation();
        if (e.target.closest('[data-cancel]')) panel.close();
        if (e.target.closest('[data-submit]')) attempt(commit);
      };
      if (!panel.open) panel.showModal();
    }
    function attempt(fn) {
      if (stopped()) return;
      try {
        if (stale) throw Error('整理数据已变更，请关闭后重新编辑');
        fn();
      } catch (e) { inPanel('[role=alert]').textContent = e.message; }
    }
    function groupField(submit) {
      inPanel('#favName').onkeydown = e => {
        if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submit.click(); }
      };
    }
    const nameInput = '<input id="favName" aria-label="分组名称" maxlength="32" placeholder="分组名，最多 32 字" autocomplete="off" spellcheck="false">';
    function manage(chosen, deleting = false) {
      if (deleting) {
        show('删除分组？', `<p>仅删除「${esc(chosen.name)}」分组，项目仍在全部收藏，备注、状态和其他分组不变。</p>`, '确认删除', () => {
          store.removeGroup(chosen.id);
          refresh();
          manage();
        });
        return;
      }
      const list = store.groups.map((g,i) => `<div class="fav-group-row"><span>${esc(g.name)}</span><button data-rename="${i}">改名</button><button data-delete="${i}">删除</button></div>`).join('');
      show(chosen ? '重命名分组' : '管理分组', `<label>${chosen ? '新名称' : '新建分组'}${nameInput}</label>${chosen ? '' : list || '<small>一个项目可以加入多个分组。</small>'}`, chosen ? '保存名称' : '新建分组', () => {
        store.saveGroup(inPanel('#favName').value, chosen?.id);
        refresh();
        manage();
      });
      if (chosen) inPanel('#favName').value = chosen.name;
      for (const b of panel.querySelectorAll('[data-rename]')) b.onclick = () => manage(store.groups[b.dataset.rename]);
      for (const b of panel.querySelectorAll('[data-delete]')) b.onclick = () => manage(store.groups[b.dataset.delete], true);
      groupField(inPanel('[data-submit]'));
    }
    function edit(id) {
      if (store.error) return toast(store.error);
      const {groups, status, note} = store.info(id);
      const choice = g => `<label><input type="checkbox" value="${g.id}" ${groups.includes(g.id) ? 'checked' : ''}>${esc(g.name)}</label>`;
      show('整理收藏', `<b class="fav-repo">${esc(id)}</b><small>${localOnly}取消收藏后保留，重新收藏时恢复。</small>
        <label>使用状态<select id="favEditStatus"><option value="">未设置</option>${statusOptions}</select></label>
        <label>私人备注<textarea id="favNote" maxlength="500" rows="3" spellcheck="false" autocomplete="off" placeholder="为什么收藏？下次想试什么？"></textarea></label>
        <strong>所属分组 · 可多选</strong><div class="fav-checks">${store.groups.map(choice).join('')}</div>
        <div class="row">${nameInput}<button data-create>新建分组</button></div>`, '保存整理', () => {
        if (inPanel('#favName').value.trim()) throw Error('请先点新建分组，或清空分组名');
        if (!getProjects().some(x => x.id === id)) throw Error('该项目已不在收藏中，请关闭后重试');
        const chosen = Array.from(panel.querySelectorAll('input:checked'), el => el.value);
        store.save(id, {groups:chosen, status:inPanel('#favEditStatus').value, note:inPanel('#favNote').value});
        panel.close();
        refresh();
        toast('已保存到本机');
      });
      inPanel('#favEditStatus').value = status;
      inPanel('#favNote').value = note;
      inPanel('[data-create]').onclick = () => attempt(() => {
        store.saveGroup(inPanel('#favName').value);
        inPanel('.fav-checks').insertAdjacentHTML('beforeend', choice(store.groups.at(-1)));
        inPanel('.fav-checks label:last-child input').checked = true;
        inPanel('#favName').value = '';
        inPanel('[role=alert]').textContent = '';
        refresh();
      });
      groupField(inPanel('[data-create]'));
    }
    panel.onclose = () => {
      if (panel.open) return;
      panel.replaceChildren();
      if (stale) { stale = false; store.reload(); refresh(); }
    };
    window.addEventListener('storage', event => {
      if (event.key !== key || stopped()) return;
      if (panel.open) stale = true;
      else { store.reload(); refresh(); }
    });
    return {mount, reset, active, edit, card, refresh, footer, selectionList,
      position(){
        if(!active())return null;
        // A top-bar search can interrupt the 120 ms input debounce. Snapshot
        // the actual field, not stale results/selection from a different query.
        const query=find('#favQuery').value,pending=query!==filters.query;
        return {filters:{...filters,query},projectPage:pending?0:projectPage,batch,selected:pending?[]:[...selected]};
      },
      restorePosition(pos){
        if(!active())return;
        ({filters,projectPage,batch}=pos);
        find('#favQuery').value=filters.query;find('#favStatus').value=filters.status;
        const stillSaved=new Set(getProjects().map(x=>x.id));
        for(const id of pos.selected)if(stillSaved.has(id))selected.add(id);
        refresh();
      },
      get selecting() { return active() && batch; }, get editing() { return panel.open; }};
  }
  globalThis.xgitFavorites = Object.freeze({key, validRepo, createStore, createView, decode});
})();
